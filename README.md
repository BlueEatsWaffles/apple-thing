# Orchard

A clean, modern device manager for iPhone and iPad on Windows. It covers the everyday
things a device manager does, plus extras for people who want to see more of what's going on.

## What it does

| Screen | What you can do |
| --- | --- |
| **Overview** | See which device is connected (name, model, iOS version, storage, battery), rename it, copy the serial number, IMEI or UDID |
| **Battery** | Live battery health %, charge cycles, temperature, voltage, current, design vs. current capacity |
| **Apps** | List installed apps with icons and sizes, search and sort, delete apps, install `.ipa` files |
| **Files** | Browse the device's media area, copy files and folders to the PC, upload files to the device |
| **Photos** | Export every photo and video in full quality; running it again copies only new items |
| **Backups** | Back up the device to the PC, see past backups, choose the backup folder |
| **Console** | Stream the device's live system log, filter it, save it to a file |
| **Tools** | Restart, shut down or lock the device, save the wallpaper, export crash logs |

## Requirements

- Windows 10 or 11 (64-bit)
- **Apple Devices** from the Microsoft Store (or iTunes). Orchard uses Apple's device driver
  (Apple Mobile Device Service) to talk to the phone; it doesn't install its own.

## Install

Run `dist\installer\Orchard-Setup-<version>.exe`. It installs for your user account, so no
admin prompt, and adds Orchard to the Start menu. Uninstall it from **Settings > Apps**.

## Build it yourself

```powershell
.\build.ps1
```

This creates `.venv` if needed, builds `dist\Orchard\Orchard.exe` with PyInstaller, then the
installer with [Inno Setup 6](https://jrsoftware.org/isinfo.php) (`winget install JRSoftware.InnoSetup`).
Use `.\build.ps1 -SkipInstaller` to build only the app folder.

## Develop

```powershell
.\.venv\Scripts\python.exe run_orchard.py            # real devices
.\.venv\Scripts\python.exe run_orchard.py --demo     # sample iPhone, no device needed
.\.venv\Scripts\python.exe scripts\ui_dev_server.py  # UI in a browser at http://localhost:8765
```

Logs go to `%LOCALAPPDATA%\Orchard\logs\orchard.log`; settings live in `%APPDATA%\Orchard`.

### How it's put together

- `orchard/device_service.py` does all the device work through
  [pymobiledevice3](https://github.com/doronz88/pymobiledevice3), on one asyncio loop in a
  background thread. It watches for devices, handles the Trust prompt, and runs long tasks
  (backups, exports, installs) as jobs that report progress.
- `orchard/app.py` opens the window with [pywebview](https://pywebview.flowrl.com/) (Edge WebView2)
  and exposes the `Api` class to the page.
- `orchard/ui/` holds the interface: plain HTML, CSS and JavaScript, no build step. It follows
  the Windows light or dark setting.
- `orchard/demo.py` holds the sample data behind `--demo`.

Orchard is an independent project and isn't affiliated with or endorsed by Apple.
iPhone and iPad are trademarks of Apple Inc.
