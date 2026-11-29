"""Window setup and the bridge between the web UI and the device manager."""

from __future__ import annotations

import argparse
import functools
import json
import logging
import os
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Optional

from . import APP_NAME, __version__
from .settings import Settings, log_dir

log = logging.getLogger("orchard")

UI_DIR = Path(__file__).resolve().parent / "ui"


# --------------------------------------------------------------------------- logging


def _setup_logging(debug: bool) -> None:
    log_file = log_dir() / "orchard.log"
    # A windowed build has no console; send stray prints to the log instead of crashing.
    if sys.stdout is None or sys.stderr is None:
        stream = open(log_file, "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stdout or stream
        sys.stderr = sys.stderr or stream
    logging.basicConfig(
        level=logging.DEBUG if debug else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        handlers=[logging.FileHandler(log_file, encoding="utf-8")],
    )
    # pymobiledevice3 is chatty at INFO.
    logging.getLogger("pymobiledevice3").setLevel(logging.DEBUG if debug else logging.WARNING)


def _system_uses_dark_theme() -> bool:
    try:
        import winreg

        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
        ) as key:
            value, _ = winreg.QueryValueEx(key, "AppsUseLightTheme")
            return value == 0
    except OSError:
        return False


def _use_dark_title_bar(window: Any) -> None:
    """Ask Windows to draw a dark title bar so it matches the dark UI."""
    try:
        import ctypes

        hwnd = window.native.Handle.ToInt64()
        enabled = ctypes.c_int(1)
        for attribute in (20, 19):  # DWMWA_USE_IMMERSIVE_DARK_MODE (new id, then the pre-20H1 id)
            if ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, attribute, ctypes.byref(enabled), 4) == 0:
                break
    except Exception:
        log.debug("could not set dark title bar", exc_info=True)


# --------------------------------------------------------------------------- API


def _result(fn: Callable[..., Any]) -> Callable[..., Any]:
    """Wrap every API call as {ok, data} / {ok, error} so the UI handles failures the same way."""

    @functools.wraps(fn)
    def wrapper(self: "Api", *args: Any) -> dict[str, Any]:
        from .device_service import friendly_error

        try:
            return {"ok": True, "data": fn(self, *args)}
        except Exception as exc:
            log.info("%s failed: %r", fn.__name__, exc, exc_info=log.isEnabledFor(logging.DEBUG))
            return {"ok": False, "error": friendly_error(exc)}

    return wrapper


class Api:
    """Methods the web UI can call as `pywebview.api.<name>(...)`."""

    def __init__(self, manager: Any, settings: Settings, demo: bool) -> None:
        self._manager = manager
        self._settings = settings
        self._demo = demo
        self._window: Any = None

    # ----- dialogs

    def _pick_folder(self, start: Optional[Path] = None) -> Optional[str]:
        import webview

        picked = self._window.create_file_dialog(
            webview.FileDialog.FOLDER, directory=str(start or Path.home())
        )
        return picked[0] if picked else None

    def _pick_files(self, file_types: tuple[str, ...] = (), multiple: bool = False) -> list[str]:
        import webview

        picked = self._window.create_file_dialog(
            webview.FileDialog.OPEN, allow_multiple=multiple, file_types=file_types
        )
        return list(picked or [])

    def _pick_save(self, filename: str, file_types: tuple[str, ...] = ()) -> Optional[str]:
        import webview

        picked = self._window.create_file_dialog(
            webview.FileDialog.SAVE,
            directory=str(Path.home() / "Pictures"),
            save_filename=filename,
            file_types=file_types,
        )
        if isinstance(picked, (list, tuple)):
            picked = picked[0] if picked else None
        return picked or None

    # ----- general

    @_result
    def get_state(self) -> dict[str, Any]:
        return {
            **self._manager.state(),
            "version": __version__,
            "demo": self._demo,
            "backup_dir": str(self._settings.backup_dir),
        }

    def log_client_error(self, message: str) -> None:
        log.error("ui: %s", str(message)[:2000])

    @_result
    def open_path(self, path: str) -> bool:
        target = Path(path)
        if not target.exists():
            raise FileNotFoundError("That folder no longer exists.")
        os.startfile(str(target))  # noqa: S606 - opens a folder the app itself created
        return True

    @_result
    def cancel_job(self, job_id: str) -> bool:
        return self._manager.cancel_job(job_id)

    # ----- overview

    @_result
    def overview(self, udid: str) -> dict[str, Any]:
        return self._manager.call(self._manager.overview(udid))

    @_result
    def storage(self, udid: str) -> dict[str, Any]:
        return self._manager.call(self._manager.storage_breakdown(udid), timeout=180)

    @_result
    def rename(self, udid: str, name: str) -> dict[str, Any]:
        return self._manager.call(self._manager.rename(udid, name))

    @_result
    def battery(self, udid: str) -> dict[str, Any]:
        return self._manager.call(self._manager.battery(udid))

    # ----- apps

    @_result
    def apps(self, udid: str) -> list[dict[str, Any]]:
        return self._manager.call(self._manager.apps(udid), timeout=180)

    @_result
    def app_icons(self, udid: str, bundles: list[str]) -> dict[str, str]:
        return self._manager.call(self._manager.app_icons(udid, list(bundles)[:40]))

    @_result
    def uninstall(self, udid: str, bundle: str) -> bool:
        return self._manager.call(self._manager.uninstall(udid, bundle), timeout=180)

    @_result
    def install_ipa(self, udid: str) -> Optional[dict]:
        files = self._pick_files(("iOS apps (*.ipa)",))
        return self._manager.install_ipa(udid, files[0]) if files else None

    # ----- files

    @_result
    def list_dir(self, udid: str, path: str) -> dict[str, Any]:
        return self._manager.call(self._manager.list_dir(udid, path))

    @_result
    def download(self, udid: str, paths: list[str]) -> Optional[dict]:
        folder = self._pick_folder(Path.home() / "Downloads")
        return self._manager.download(udid, list(paths), folder) if folder else None

    @_result
    def upload(self, udid: str, remote_dir: str) -> Optional[dict]:
        files = self._pick_files(multiple=True)
        return self._manager.upload(udid, files, remote_dir) if files else None

    # ----- photos

    @_result
    def export_photos(self, udid: str, device_name: str) -> Optional[dict]:
        folder = self._pick_folder(Path.home() / "Pictures")
        if not folder:
            return None
        safe = "".join(c for c in device_name if c not in '<>:"/\\|?*').strip() or "iPhone"
        return self._manager.export_photos(udid, str(Path(folder) / f"{safe} Photos"))

    # ----- backups

    @_result
    def backups(self, udid: str) -> dict[str, Any]:
        return self._manager.call(self._manager.backups(udid))

    @_result
    def backup(self, udid: str) -> dict:
        return self._manager.backup(udid)

    @_result
    def change_backup_folder(self) -> Optional[str]:
        folder = self._pick_folder(self._settings.backup_dir.parent)
        if folder:
            self._settings.set("backup_dir", folder)
        return folder

    # ----- tools

    @_result
    def power(self, udid: str, action: str) -> bool:
        return self._manager.call(self._manager.power(udid, action))

    @_result
    def save_wallpaper(self, udid: str, device_name: str) -> Optional[str]:
        data = self._manager.call(self._manager.wallpaper(udid))
        target = self._pick_save(f"{device_name} wallpaper.png", ("PNG image (*.png)",))
        if not target:
            return None
        Path(target).write_bytes(data)
        return target

    @_result
    def crash_logs(self, udid: str) -> Optional[dict]:
        folder = self._pick_folder(Path.home() / "Documents")
        if not folder:
            return None
        dest = Path(folder) / f"Crash logs {datetime.now():%Y-%m-%d %H%M}"
        dest.mkdir(parents=True, exist_ok=True)
        return self._manager.crash_logs(udid, str(dest))

    @_result
    def console_start(self, udid: str) -> bool:
        return self._manager.call(self._manager.console_start(udid))

    @_result
    def console_stop(self) -> bool:
        return self._manager.call(self._manager.console_stop())

    @_result
    def console_save(self, text: str) -> Optional[str]:
        target = self._pick_save(f"Console {datetime.now():%Y-%m-%d %H%M}.txt", ("Text file (*.txt)",))
        if not target:
            return None
        Path(target).write_text(text, encoding="utf-8")
        return target


# --------------------------------------------------------------------------- entry point


def main(argv: Optional[list[str]] = None) -> None:
    parser = argparse.ArgumentParser(prog=APP_NAME)
    parser.add_argument("--demo", action="store_true", help="show sample devices instead of real ones")
    parser.add_argument("--debug", action="store_true", help="verbose logs and web inspector")
    args = parser.parse_args(argv)
    demo = args.demo or os.environ.get("ORCHARD_DEMO") == "1"

    _setup_logging(args.debug)
    log.info("starting %s %s (demo=%s)", APP_NAME, __version__, demo)

    import webview

    settings = Settings()
    holder: dict[str, Any] = {}

    def emit(name: str, payload: Any) -> None:
        window = holder.get("window")
        if window is not None:
            window.run_js(f"window.__orchardEvent && window.__orchardEvent({json.dumps(name)}, {json.dumps(payload)})")

    if demo:
        from .demo import DemoDeviceManager

        manager = DemoDeviceManager(emit, settings)
    else:
        from .device_service import DeviceManager

        manager = DeviceManager(emit, settings)

    api = Api(manager, settings, demo)
    dark = _system_uses_dark_theme()
    window = webview.create_window(
        APP_NAME,
        url=str(UI_DIR / "index.html"),
        js_api=api,
        width=1200,
        height=780,
        min_size=(960, 640),
        background_color="#141416" if dark else "#F4F4F6",
    )
    api._window = window

    def on_shown() -> None:
        if dark:
            _use_dark_title_bar(window)

    def on_loaded() -> None:
        holder["window"] = window

    window.events.shown += on_shown
    window.events.loaded += on_loaded

    manager.start()
    webview.start(debug=args.debug, gui="edgechromium")
