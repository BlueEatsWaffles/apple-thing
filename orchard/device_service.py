"""Everything that talks to iPhones and iPads.

Orchard does not ship its own USB driver. It talks to the Apple Mobile Device
service (usbmuxd) that the Apple Devices app or iTunes installs, through the
open-source pymobiledevice3 library.

pymobiledevice3 is async, so all device work runs on one asyncio loop in a
background thread. The UI layer calls `DeviceManager.call(...)` from its own
threads; long work runs as a `Job` that reports progress through `emit`.
"""

from __future__ import annotations

import asyncio
import base64
import logging
import os
import plistlib
import posixpath
import queue
import threading
import time
import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, AsyncIterator, Awaitable, Callable, Optional

from pymobiledevice3 import usbmux
from pymobiledevice3 import exceptions as pmd_exc
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.afc import AfcService
from pymobiledevice3.services.crash_reports import CrashReportsManager
from pymobiledevice3.services.diagnostics import DiagnosticsService
from pymobiledevice3.services.installation_proxy import InstallationProxyService
from pymobiledevice3.services.mobilebackup2 import Mobilebackup2Service
from pymobiledevice3.services.springboard import SpringBoardServicesService
from pymobiledevice3.services.syslog import SyslogService

from .settings import Settings

log = logging.getLogger("orchard.devices")

LABEL = "Orchard"
POLL_SECONDS = 1.5
RETRY_SECONDS = 2.5
REFRESH_SECONDS = 30

Emit = Callable[[str, Any], None]


# --------------------------------------------------------------------------- errors


class UserFacingError(Exception):
    """An error whose message is already written for the person using the app."""


def friendly_error(exc: BaseException) -> str:
    if isinstance(exc, UserFacingError):
        return str(exc)
    if isinstance(exc, pmd_exc.PasswordRequiredError):
        return "Your device is locked. Unlock it and try again."
    if isinstance(exc, (pmd_exc.NotPairedError, pmd_exc.NotTrustedError, pmd_exc.InvalidHostIDError)):
        return "This PC isn't trusted by the device yet. Unlock it and tap Trust."
    if isinstance(exc, pmd_exc.ConnectionFailedToUsbmuxdError):
        return "The Apple Mobile Device service isn't running. Install or open Apple Devices from the Microsoft Store."
    if isinstance(
        exc,
        (
            pmd_exc.NoDeviceConnectedError,
            pmd_exc.DeviceNotFoundError,
            pmd_exc.ConnectionTerminatedError,
            pmd_exc.ConnectionFailedError,
            ConnectionResetError,
            ConnectionAbortedError,
            BrokenPipeError,
        ),
    ):
        return "The device was disconnected."
    if isinstance(exc, pmd_exc.NotEnoughDiskSpaceError):
        return "There isn't enough free space for this backup."
    if isinstance(exc, pmd_exc.WallpaperImageUnavailableError):
        return "This version of iOS doesn't share its wallpaper with computers."
    if isinstance(exc, pmd_exc.AppInstallError):
        return f"The app couldn't be installed: {exc}"
    if isinstance(exc, pmd_exc.AfcFileNotFoundError):
        return "That file or folder no longer exists on the device."
    if isinstance(exc, asyncio.TimeoutError):
        return "The device took too long to respond."
    text = str(exc).strip()
    return text or exc.__class__.__name__


# --------------------------------------------------------------------------- models


@dataclass
class Device:
    udid: str
    connection: str  # usbmux connection type: "USB" or "Network"
    status: str = "connecting"  # connecting | ready | trust | locked | denied | error
    message: str = ""
    info: dict[str, Any] = field(default_factory=dict)
    busy: bool = False
    last_attempt: float = 0.0
    last_refresh: float = 0.0

    def summary(self) -> dict[str, Any]:
        return {
            "udid": self.udid,
            "connection": "USB" if self.connection == "USB" else "Wi-Fi",
            "status": self.status,
            "message": self.message,
            **self.info,
        }


@dataclass
class Job:
    id: str
    kind: str
    title: str
    udid: str
    status: str = "running"  # running | done | error | cancelled
    progress: Optional[float] = None  # 0-100, or None when unknown
    message: str = ""
    path: Optional[str] = None  # folder or file to open when finished
    task: Optional[asyncio.Task] = None
    _last_emit: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "kind": self.kind,
            "title": self.title,
            "udid": self.udid,
            "status": self.status,
            "progress": self.progress,
            "message": self.message,
            "path": self.path,
        }


# --------------------------------------------------------------------------- helpers


def _model_name(product_type: Optional[str]) -> Optional[str]:
    from pymobiledevice3.irecv_devices import IRECV_DEVICES

    for dev in IRECV_DEVICES:
        if dev.product_type == product_type:
            return dev.display_name
    return None


def _num(value: Any) -> Optional[float]:
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def _dir_size(path: Path) -> int:
    total = 0
    stack = [path]
    while stack:
        current = stack.pop()
        try:
            with os.scandir(current) as it:
                for entry in it:
                    try:
                        if entry.is_dir(follow_symlinks=False):
                            stack.append(Path(entry.path))
                        else:
                            total += entry.stat(follow_symlinks=False).st_size
                    except OSError:
                        pass
        except OSError:
            pass
    return total


def _read_plist(path: Path) -> dict[str, Any]:
    try:
        with open(path, "rb") as fh:
            data = plistlib.load(fh)
        return data if isinstance(data, dict) else {}
    except (OSError, plistlib.InvalidFileException, ValueError):
        return {}


def _iso(value: Any) -> Optional[str]:
    return value.isoformat() if isinstance(value, datetime) else None


# --------------------------------------------------------------------------- manager


class DeviceManager:
    def __init__(self, emit: Emit, settings: Settings) -> None:
        self._emit_raw = emit
        self.settings = settings
        self._devices: dict[str, Device] = {}
        self._jobs: dict[str, Job] = {}
        self._service_ok: Optional[bool] = None
        self._console_task: Optional[asyncio.Task] = None
        self._loop = asyncio.new_event_loop()
        self._thread = threading.Thread(target=self._run_loop, name="orchard-devices", daemon=True)
        self._events: "queue.Queue[tuple[str, Any]]" = queue.Queue()
        self._emitter = threading.Thread(target=self._run_emitter, name="orchard-emitter", daemon=True)

    # ----- threading plumbing

    def start(self) -> None:
        self._thread.start()
        self._emitter.start()
        asyncio.run_coroutine_threadsafe(self._watch(), self._loop)

    def _run_loop(self) -> None:
        asyncio.set_event_loop(self._loop)
        self._loop.run_forever()

    def _run_emitter(self) -> None:
        # Sending to the window can block briefly, so it never happens on the device loop.
        while True:
            name, payload = self._events.get()
            try:
                self._emit_raw(name, payload)
            except Exception:  # the window may be closing
                log.debug("emit failed", exc_info=True)

    def emit(self, name: str, payload: Any) -> None:
        self._events.put((name, payload))

    def call(self, coro: Awaitable[Any], timeout: Optional[float] = 120) -> Any:
        """Run a coroutine on the device loop from another thread and wait for it."""
        future = asyncio.run_coroutine_threadsafe(coro, self._loop)
        return future.result(timeout)

    # ----- device list

    def state(self) -> dict[str, Any]:
        return {
            "service": self._service_ok,
            "devices": [d.summary() for d in self._devices.values()],
            "jobs": [j.to_dict() for j in self._jobs.values() if j.status == "running"],
        }

    def _publish(self) -> None:
        self.emit("devices", self.state())

    async def _watch(self) -> None:
        while True:
            try:
                await self._scan()
            except Exception:
                log.exception("device scan failed")
            await asyncio.sleep(POLL_SECONDS)

    async def _scan(self) -> None:
        changed = False
        try:
            mux_devices = await usbmux.list_devices()
            service_ok = True
        except (pmd_exc.ConnectionFailedToUsbmuxdError, pmd_exc.MuxException, OSError):
            mux_devices = []
            service_ok = False
        if service_ok != self._service_ok:
            self._service_ok = service_ok
            changed = True

        # One entry per device, preferring the USB connection over Wi-Fi.
        seen: dict[str, str] = {}
        for mux in mux_devices:
            if mux.serial not in seen or mux.is_usb:
                seen[mux.serial] = mux.connection_type

        for udid in list(self._devices):
            if udid not in seen:
                del self._devices[udid]
                changed = True

        now = time.monotonic()
        for udid, connection in seen.items():
            dev = self._devices.get(udid)
            if dev is None:
                dev = Device(udid=udid, connection=connection)
                self._devices[udid] = dev
                changed = True
            elif dev.connection != connection:
                dev.connection = connection
                changed = True

            if dev.busy:
                continue
            if dev.status == "denied":
                continue  # wait until the person unplugs and reconnects
            if dev.status != "ready" and now - dev.last_attempt > RETRY_SECONDS:
                dev.busy = True
                asyncio.create_task(self._probe(dev))
            elif dev.status == "ready" and now - dev.last_refresh > REFRESH_SECONDS:
                dev.busy = True
                asyncio.create_task(self._refresh(dev))

        if changed:
            self._publish()

    def _set_status(self, dev: Device, status: str, message: str = "") -> None:
        if dev.status != status or dev.message != message:
            dev.status, dev.message = status, message
            self._publish()

    async def _probe(self, dev: Device) -> None:
        retry_now = False
        try:
            ld = await create_using_usbmux(
                serial=dev.udid, connection_type=dev.connection, autopair=False, label=LABEL
            )
            try:
                if not dev.info:
                    dev.info = self._basic_info(ld.all_values)
                if not ld.paired:
                    self._set_status(dev, "trust", "Unlock your device and tap Trust on the pop-up.")
                    await ld.pair(timeout=180)
                    self._set_status(dev, "connecting", "Trusted. Connecting…")
                    retry_now = True  # connect again right away with the new pairing
                    return
                dev.info = await self._read_summary(ld)
                dev.last_refresh = time.monotonic()
                self._set_status(dev, "ready")
            finally:
                await ld.close()
        except pmd_exc.PasswordRequiredError:
            self._set_status(dev, "locked", "Unlock your device to continue.")
        except pmd_exc.UserDeniedPairingError:
            self._set_status(dev, "denied", "Trust was declined. Unplug the device and connect it again to retry.")
        except pmd_exc.PairingDialogResponsePendingError:
            self._set_status(dev, "trust", "Unlock your device and tap Trust on the pop-up.")
        except Exception as exc:
            log.info("probe %s failed: %r", dev.udid, exc)
            self._set_status(dev, "error", friendly_error(exc))
        finally:
            dev.last_attempt = 0.0 if retry_now else time.monotonic()
            dev.busy = False

    async def _refresh(self, dev: Device) -> None:
        try:
            async with self._lockdown(dev.udid) as ld:
                dev.info = await self._read_summary(ld)
            self._publish()
        except Exception as exc:
            log.info("refresh %s failed: %r", dev.udid, exc)
        finally:
            dev.last_refresh = time.monotonic()
            dev.busy = False

    @staticmethod
    def _basic_info(values: dict[str, Any]) -> dict[str, Any]:
        product_type = values.get("ProductType")
        return {
            "name": values.get("DeviceName") or values.get("DeviceClass") or "Apple device",
            "model": _model_name(product_type) or product_type or values.get("DeviceClass") or "",
            "product_type": product_type,
            "device_class": values.get("DeviceClass") or "iPhone",
            "ios": values.get("ProductVersion"),
            "build": values.get("BuildVersion"),
        }

    async def _read_summary(self, ld) -> dict[str, Any]:
        values = await ld.get_value()
        info = self._basic_info(values)
        battery = await self._safe(ld.get_value(domain="com.apple.mobile.battery")) or {}
        disk = await self._safe(ld.get_value(domain="com.apple.disk_usage")) or {}
        info.update(
            {
                "battery": _num(battery.get("BatteryCurrentCapacity")),
                "charging": bool(battery.get("BatteryIsCharging")),
                "storage_total": _num(disk.get("TotalDiskCapacity")),
                "storage_free": _num(disk.get("TotalDataAvailable")),
                "color": values.get("DeviceEnclosureColor") or values.get("DeviceColor"),
            }
        )
        return info

    @staticmethod
    async def _safe(coro: Awaitable[Any]) -> Any:
        try:
            return await coro
        except Exception as exc:
            log.debug("optional query failed: %r", exc)
            return None

    @asynccontextmanager
    async def _lockdown(self, udid: str) -> AsyncIterator[Any]:
        dev = self._devices.get(udid)
        if dev is None:
            raise UserFacingError("That device is no longer connected.")
        if dev.status != "ready":
            raise UserFacingError(dev.message or "The device isn't ready yet.")
        ld = await create_using_usbmux(serial=udid, connection_type=dev.connection, autopair=False, label=LABEL)
        try:
            if not ld.paired:
                raise UserFacingError("This PC isn't trusted by the device yet. Unlock it and tap Trust.")
            yield ld
        finally:
            await ld.close()

    # ----- jobs

    def _job_update(self, job: Job, force: bool = False, **changes: Any) -> None:
        for key, value in changes.items():
            setattr(job, key, value)
        now = time.monotonic()
        if force or job.status != "running" or now - job._last_emit > 0.15:
            job._last_emit = now
            self.emit("job", job.to_dict())

    def start_job(self, kind: str, title: str, udid: str, work: Callable[[Job], Awaitable[None]]) -> dict:
        job = Job(id=uuid.uuid4().hex[:10], kind=kind, title=title, udid=udid)
        self._jobs[job.id] = job

        async def runner() -> None:
            self._job_update(job, force=True, message="Starting…")
            try:
                await work(job)
                self._job_update(job, status="done", progress=100)
            except asyncio.CancelledError:
                self._job_update(job, status="cancelled", message="Cancelled")
            except Exception as exc:
                log.exception("job %s failed", kind)
                self._job_update(job, status="error", message=friendly_error(exc))

        def schedule() -> None:
            job.task = asyncio.create_task(runner())

        self._loop.call_soon_threadsafe(schedule)
        return job.to_dict()

    def cancel_job(self, job_id: str) -> bool:
        job = self._jobs.get(job_id)
        if job is None or job.task is None or job.task.done():
            return False
        self._loop.call_soon_threadsafe(job.task.cancel)
        return True

    # ----- overview

    async def overview(self, udid: str) -> dict[str, Any]:
        async with self._lockdown(udid) as ld:
            values = await ld.get_value()
            summary = await self._read_summary(ld)
            disk = await self._safe(ld.get_value(domain="com.apple.disk_usage")) or {}
            backup = await self._safe(ld.get_value(domain="com.apple.mobile.backup")) or {}
        model_number = values.get("ModelNumber")
        if model_number and values.get("RegionInfo"):
            model_number = f"{model_number}{values.get('RegionInfo')}"
        dev = self._devices.get(udid)
        if dev:
            dev.info = summary
        return {
            **summary,
            "udid": udid,
            "connection": dev.summary()["connection"] if dev else "USB",
            "serial": values.get("SerialNumber"),
            "model_number": model_number,
            "imei": values.get("InternationalMobileEquipmentIdentity"),
            "imei2": values.get("InternationalMobileEquipmentIdentity2"),
            "phone_number": values.get("PhoneNumber"),
            "wifi_address": values.get("WiFiAddress"),
            "bluetooth_address": values.get("BluetoothAddress"),
            "cpu": values.get("CPUArchitecture"),
            "hardware_model": values.get("HardwareModel"),
            "activation": values.get("ActivationState"),
            "baseband": values.get("BasebandVersion"),
            "timezone": values.get("TimeZone"),
            "storage_system": _num(disk.get("TotalSystemCapacity")),
            "storage_data": _num(disk.get("TotalDataCapacity")),
            "backup_encrypted": bool(backup.get("WillEncrypt")),
        }

    async def storage_breakdown(self, udid: str) -> dict[str, Any]:
        async with self._lockdown(udid) as ld:
            async with InstallationProxyService(ld) as ip:
                apps = await ip.get_apps(application_type="User", calculate_sizes=True)
            app_bytes = sum(
                int(a.get("StaticDiskUsage") or 0) + int(a.get("DynamicDiskUsage") or 0) for a in apps.values()
            )
            async with AfcService(ld) as afc:
                photo_bytes = 0
                for folder in ("/DCIM", "/PhotoData"):
                    size = await self._safe(afc.get_size_of_path_contents(folder))
                    photo_bytes += int((size or {}).get("st_size", 0))
                media = await self._safe(afc.get_size_of_path_contents("/"))
                media_bytes = max(0, int((media or {}).get("st_size", 0)) - photo_bytes)
        return {"apps": app_bytes, "photos": photo_bytes, "media": media_bytes}

    async def rename(self, udid: str, name: str) -> dict[str, Any]:
        name = name.strip()
        if not name:
            raise UserFacingError("The name can't be empty.")
        async with self._lockdown(udid) as ld:
            await ld.set_value(name, key="DeviceName")
            dev = self._devices.get(udid)
            if dev:
                dev.info = await self._read_summary(ld)
        self._publish()
        return {"name": name}

    # ----- battery

    async def battery(self, udid: str) -> dict[str, Any]:
        async with self._lockdown(udid) as ld:
            basic = await self._safe(ld.get_value(domain="com.apple.mobile.battery")) or {}
            async with DiagnosticsService(ld) as diag:
                info = await diag.get_battery_info()
                raw = await self._safe(diag.get_battery()) or {}
        design = info.design_capacity if info else None
        full = info.full_charge_capacity if info else None
        nominal = _num(raw.get("NominalChargeCapacity")) or _num((raw.get("BatteryData") or {}).get("NominalChargeCapacity"))
        capacity_now = nominal or full
        health = None
        if design and capacity_now:
            health = max(0, min(100, round(capacity_now / design * 100)))
        return {
            "level": (info.level if info and info.level is not None else _num(basic.get("BatteryCurrentCapacity"))),
            "charging": bool(info.is_charging if info and info.is_charging is not None else basic.get("BatteryIsCharging")),
            "external": bool(info.external_connected) if info else bool(basic.get("ExternalConnected")),
            "fully_charged": bool(info.fully_charged) if info else False,
            "cycle_count": info.cycle_count if info else None,
            "design_capacity": design,
            "full_capacity": capacity_now,
            "health": health,
            "temperature": info.temperature if info else None,
            "voltage": info.voltage if info else None,
            "amperage": info.instant_amperage if info else None,
        }

    # ----- apps

    async def apps(self, udid: str) -> list[dict[str, Any]]:
        async with self._lockdown(udid) as ld:
            async with InstallationProxyService(ld) as ip:
                apps = await ip.get_apps(application_type="User", calculate_sizes=True)
        result = []
        for bundle_id, app in apps.items():
            static = int(app.get("StaticDiskUsage") or 0)
            dynamic = int(app.get("DynamicDiskUsage") or 0)
            result.append(
                {
                    "bundle": bundle_id,
                    "name": app.get("CFBundleDisplayName") or app.get("CFBundleName") or bundle_id,
                    "version": app.get("CFBundleShortVersionString") or app.get("CFBundleVersion") or "",
                    "app_size": static,
                    "data_size": dynamic,
                    "size": static + dynamic,
                    "file_sharing": bool(app.get("UIFileSharingEnabled")),
                }
            )
        result.sort(key=lambda a: a["name"].lower())
        return result

    async def app_icons(self, udid: str, bundles: list[str]) -> dict[str, str]:
        icons: dict[str, str] = {}
        async with self._lockdown(udid) as ld:
            async with SpringBoardServicesService(ld) as sb:
                for bundle in bundles:
                    png = await self._safe(sb.get_icon_pngdata(bundle))
                    if png:
                        icons[bundle] = "data:image/png;base64," + base64.b64encode(png).decode("ascii")
        return icons

    async def uninstall(self, udid: str, bundle: str) -> bool:
        async with self._lockdown(udid) as ld:
            async with InstallationProxyService(ld) as ip:
                await ip.uninstall(bundle)
        return True

    def install_ipa(self, udid: str, ipa_path: str) -> dict:
        async def work(job: Job) -> None:
            self._job_update(job, message="Copying the app to the device…")
            async with self._lockdown(udid) as ld:
                async with InstallationProxyService(ld) as ip:

                    def on_progress(percent: Any, *_: Any) -> None:
                        if _num(percent) is not None:
                            self._job_update(job, progress=float(percent), message=f"Installing… {int(percent)}%")

                    await ip.install_from_local(Path(ipa_path), handler=on_progress)
            self._job_update(job, message="Installed")

        return self.start_job("install", f"Installing {Path(ipa_path).name}", udid, work)

    # ----- files

    async def list_dir(self, udid: str, path: str) -> dict[str, Any]:
        path = path or "/"
        async with self._lockdown(udid) as ld:
            async with AfcService(ld) as afc:
                names = await afc.listdir(path)
                gate = asyncio.Semaphore(24)

                async def stat(name: str) -> Optional[dict[str, Any]]:
                    async with gate:
                        try:
                            st = await afc.stat(posixpath.join(path, name))
                        except Exception:
                            return None
                    is_dir = st.get("st_ifmt") == "S_IFDIR"
                    mtime = st.get("st_mtime")
                    return {
                        "name": name,
                        "path": posixpath.join(path, name),
                        "dir": is_dir,
                        "size": None if is_dir else st.get("st_size"),
                        "modified": mtime.isoformat() if isinstance(mtime, datetime) else None,
                    }

                entries = [e for e in await asyncio.gather(*(stat(n) for n in names)) if e]
        entries.sort(key=lambda e: (not e["dir"], e["name"].lower()))
        return {"path": path, "entries": entries}

    def download(self, udid: str, remote_paths: list[str], dest_dir: str) -> dict:
        async def work(job: Job) -> None:
            count = 0

            def on_file(src: str, dst: str) -> None:
                nonlocal count
                count += 1
                self._job_update(job, message=f"Copied {count} file{'s' if count != 1 else ''}")

            async with self._lockdown(udid) as ld:
                async with AfcService(ld) as afc:
                    for index, remote in enumerate(remote_paths):
                        self._job_update(job, progress=index / len(remote_paths) * 100)
                        await afc.pull(remote, dest_dir, callback=on_file, progress_bar=False, ignore_errors=True)
            self._job_update(job, path=dest_dir, message=f"Saved to {dest_dir}")

        label = posixpath.basename(remote_paths[0]) if len(remote_paths) == 1 else f"{len(remote_paths)} items"
        return self.start_job("download", f"Copying {label} to PC", udid, work)

    def upload(self, udid: str, local_paths: list[str], remote_dir: str) -> dict:
        async def work(job: Job) -> None:
            async with self._lockdown(udid) as ld:
                async with AfcService(ld) as afc:
                    for index, local in enumerate(local_paths):
                        self._job_update(
                            job, progress=index / len(local_paths) * 100, message=f"Uploading {Path(local).name}"
                        )
                        await afc.push(local, remote_dir, progress_bar=False)
            self._job_update(job, message="Upload finished")

        label = Path(local_paths[0]).name if len(local_paths) == 1 else f"{len(local_paths)} items"
        return self.start_job("upload", f"Copying {label} to device", udid, work)

    # ----- photos

    def export_photos(self, udid: str, dest_dir: str) -> dict:
        async def work(job: Job) -> None:
            dest = Path(dest_dir)
            dest.mkdir(parents=True, exist_ok=True)
            async with self._lockdown(udid) as ld:
                async with AfcService(ld) as afc:
                    self._job_update(job, message="Looking for photos and videos…")
                    files: list[str] = []
                    async for root, _dirs, names in afc.walk("/DCIM"):
                        for name in names:
                            if not name.startswith("."):
                                files.append(posixpath.join(root, name))
                        self._job_update(job, message=f"Found {len(files)} items…")
                    if not files:
                        self._job_update(job, message="No photos or videos found on the device")
                        return
                    copied = skipped = 0
                    for index, src in enumerate(files):
                        rel = posixpath.relpath(src, "/DCIM")
                        target = dest.joinpath(*rel.split("/"))
                        if target.exists():
                            remote = await self._safe(afc.stat(src))
                            if remote and remote.get("st_size") == target.stat().st_size:
                                skipped += 1
                                continue
                        target.parent.mkdir(parents=True, exist_ok=True)
                        await afc.pull(src, str(target), progress_bar=False)
                        copied += 1
                        self._job_update(
                            job,
                            progress=(index + 1) / len(files) * 100,
                            message=f"{index + 1} of {len(files)}",
                        )
            done = f"Copied {copied} new item{'s' if copied != 1 else ''}"
            if skipped:
                done += f", skipped {skipped} already on this PC"
            self._job_update(job, path=dest_dir, message=done)

        return self.start_job("photos", "Exporting photos and videos", udid, work)

    # ----- backups

    async def backups(self, udid: str) -> dict[str, Any]:
        root = self.settings.backup_dir

        def scan() -> list[dict[str, Any]]:
            found = []
            if not root.is_dir():
                return found
            for folder in root.iterdir():
                info = _read_plist(folder / "Info.plist")
                if not info:
                    continue
                manifest = _read_plist(folder / "Manifest.plist")
                found.append(
                    {
                        "udid": folder.name,
                        "path": str(folder),
                        "this_device": folder.name == udid,
                        "name": info.get("Device Name") or info.get("Display Name") or folder.name,
                        "model": _model_name(info.get("Product Type")) or info.get("Product Type"),
                        "ios": info.get("Product Version"),
                        "date": _iso(info.get("Last Backup Date")),
                        "encrypted": bool(manifest.get("IsEncrypted")),
                        "size": _dir_size(folder),
                    }
                )
            found.sort(key=lambda b: b["date"] or "", reverse=True)  # newest first
            found.sort(key=lambda b: not b["this_device"])  # this device's backup on top
            return found

        items = await asyncio.to_thread(scan)
        encrypted = None
        try:
            async with self._lockdown(udid) as ld:
                async with Mobilebackup2Service(ld) as mb:
                    encrypted = await mb.get_will_encrypt()
        except Exception as exc:
            log.info("could not read backup encryption: %r", exc)
        return {"folder": str(root), "backups": items, "will_encrypt": encrypted}

    def backup(self, udid: str) -> dict:
        async def work(job: Job) -> None:
            root = self.settings.backup_dir
            root.mkdir(parents=True, exist_ok=True)
            self._job_update(job, message="Preparing… If asked, enter your passcode on the device.")
            async with self._lockdown(udid) as ld:
                async with Mobilebackup2Service(ld) as mb:

                    def on_progress(value: Any) -> None:
                        if _num(value) is not None and value >= 0:
                            self._job_update(job, progress=float(value), message=f"Backing up… {int(value)}%")

                    await mb.backup(full=False, backup_directory=root, progress_callback=on_progress)
            self._job_update(job, path=str(root / udid), message="Backup complete")

        return self.start_job("backup", "Backing up", udid, work)

    # ----- tools

    async def power(self, udid: str, action: str) -> bool:
        async with self._lockdown(udid) as ld:
            async with DiagnosticsService(ld) as diag:
                if action == "restart":
                    await diag.restart()
                elif action == "shutdown":
                    await diag.shutdown()
                elif action == "sleep":
                    await diag.sleep()
                else:
                    raise UserFacingError(f"Unknown action: {action}")
        return True

    async def wallpaper(self, udid: str) -> bytes:
        async with self._lockdown(udid) as ld:
            async with SpringBoardServicesService(ld) as sb:
                return await sb.get_wallpaper_pngdata()

    def crash_logs(self, udid: str, dest_dir: str) -> dict:
        async def work(job: Job) -> None:
            async with self._lockdown(udid) as ld:
                manager = CrashReportsManager(ld)
                try:
                    self._job_update(job, message="Collecting crash and diagnostic logs…")
                    await manager.pull(dest_dir, progress_bar=False)
                finally:
                    await manager.aclose()
            self._job_update(job, path=dest_dir, message=f"Saved to {dest_dir}")

        return self.start_job("crashlogs", "Exporting crash logs", udid, work)

    # ----- live console

    async def console_start(self, udid: str) -> bool:
        await self.console_stop()

        async def stream() -> None:
            batch: list[str] = []
            last = time.monotonic()
            try:
                async with self._lockdown(udid) as ld:
                    async with SyslogService(ld) as syslog:
                        async for line in syslog.watch():
                            if isinstance(line, bytes):
                                line = line.decode("utf-8", "replace")
                            batch.append(line)
                            now = time.monotonic()
                            if len(batch) >= 400 or now - last > 0.25:
                                self.emit("console", {"udid": udid, "lines": batch})
                                batch, last = [], now
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self.emit("console", {"udid": udid, "lines": batch, "error": friendly_error(exc)})

        self._console_task = asyncio.create_task(stream())
        return True

    async def console_stop(self) -> bool:
        task, self._console_task = self._console_task, None
        if task and not task.done():
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass
        return True
