"""Sample data so the interface can be tried without a device (run with --demo)."""

from __future__ import annotations

import asyncio
import random
from datetime import datetime, timedelta
from typing import Any

from .device_service import Device, DeviceManager, Job, UserFacingError

DEMO_UDID = "00008120-DEMO0000DEMO0000"

_APPS = [
    ("com.example.notes", "Field Notes", "3.2.1", 48_000_000, 210_000_000),
    ("com.example.music", "Soundwave", "8.14", 180_000_000, 2_400_000_000),
    ("com.example.maps", "Trailhead", "2.0.4", 96_000_000, 64_000_000),
    ("com.example.photo", "Lumen Camera", "5.6", 122_000_000, 830_000_000),
    ("com.example.chat", "Parley", "24.11", 210_000_000, 1_250_000_000),
    ("com.example.bank", "Ledger", "1.9.2", 72_000_000, 18_000_000),
    ("com.example.fit", "Stride", "4.4", 64_000_000, 120_000_000),
    ("com.example.read", "Bookshelf", "7.1", 88_000_000, 540_000_000),
]


class DemoDeviceManager(DeviceManager):
    async def _watch(self) -> None:
        self._service_ok = True
        await asyncio.sleep(0.6)
        dev = Device(udid=DEMO_UDID, connection="USB", status="ready")
        dev.info = self._demo_summary()
        self._devices[DEMO_UDID] = dev
        self._publish()
        while True:
            await asyncio.sleep(20)
            dev.info["battery"] = max(5, min(100, dev.info["battery"] + random.choice((-1, 0, 1))))
            self._publish()

    @staticmethod
    def _demo_summary() -> dict[str, Any]:
        return {
            "name": "Sample iPhone",
            "model": "iPhone 15 Pro",
            "product_type": "iPhone16,1",
            "device_class": "iPhone",
            "ios": "18.1",
            "build": "22B83",
            "battery": 82,
            "charging": True,
            "storage_total": 256_000_000_000,
            "storage_free": 97_400_000_000,
            "color": "1",
        }

    def _dev(self, udid: str) -> Device:
        dev = self._devices.get(udid)
        if not dev:
            raise UserFacingError("That device is no longer connected.")
        return dev

    async def overview(self, udid: str) -> dict[str, Any]:
        await asyncio.sleep(0.3)
        dev = self._dev(udid)
        return {
            **dev.info,
            "udid": udid,
            "connection": "USB",
            "serial": "DEMO123SERIAL",
            "model_number": "MTUV3LL/A",
            "imei": "350000000000000",
            "imei2": None,
            "phone_number": "+1 (555) 010-0199",
            "wifi_address": "aa:bb:cc:00:11:22",
            "bluetooth_address": "aa:bb:cc:00:11:23",
            "cpu": "arm64e",
            "hardware_model": "D83AP",
            "activation": "Activated",
            "baseband": "2.10.02",
            "timezone": "America/New_York",
            "storage_system": 12_000_000_000,
            "storage_data": 244_000_000_000,
            "backup_encrypted": False,
        }

    async def storage_breakdown(self, udid: str) -> dict[str, Any]:
        await asyncio.sleep(1.2)
        return {"apps": 74_000_000_000, "photos": 51_000_000_000, "media": 9_500_000_000}

    async def rename(self, udid: str, name: str) -> dict[str, Any]:
        if not name.strip():
            raise UserFacingError("The name can't be empty.")
        self._dev(udid).info["name"] = name.strip()
        self._publish()
        return {"name": name.strip()}

    async def battery(self, udid: str) -> dict[str, Any]:
        await asyncio.sleep(0.3)
        level = self._dev(udid).info["battery"]
        return {
            "level": level,
            "charging": True,
            "external": True,
            "fully_charged": False,
            "cycle_count": 312,
            "design_capacity": 3274,
            "full_capacity": 2980,
            "health": 91,
            "temperature": 30.4,
            "voltage": 4120,
            "amperage": 1240,
        }

    async def apps(self, udid: str) -> list[dict[str, Any]]:
        await asyncio.sleep(0.6)
        return [
            {
                "bundle": b,
                "name": n,
                "version": v,
                "app_size": s,
                "data_size": d,
                "size": s + d,
                "file_sharing": i % 3 == 0,
            }
            for i, (b, n, v, s, d) in enumerate(_APPS)
        ]

    async def app_icons(self, udid: str, bundles: list[str]) -> dict[str, str]:
        return {}

    async def uninstall(self, udid: str, bundle: str) -> bool:
        await asyncio.sleep(1)
        return True

    async def list_dir(self, udid: str, path: str) -> dict[str, Any]:
        await asyncio.sleep(0.2)
        now = datetime.now()
        if path in ("", "/"):
            names = ["DCIM", "Books", "Downloads", "Podcasts", "Recordings", "iTunes_Control"]
            entries = [{"name": n, "path": "/" + n, "dir": True, "size": None, "modified": now.isoformat()} for n in names]
        else:
            entries = [
                {
                    "name": f"IMG_{4000 + i}.HEIC",
                    "path": f"{path}/IMG_{4000 + i}.HEIC",
                    "dir": False,
                    "size": random.randint(1_200_000, 4_800_000),
                    "modified": (now - timedelta(days=i)).isoformat(),
                }
                for i in range(18)
            ]
        return {"path": path or "/", "entries": entries}

    async def backups(self, udid: str) -> dict[str, Any]:
        await asyncio.sleep(0.3)
        return {
            "folder": str(self.settings.backup_dir),
            "will_encrypt": False,
            "backups": [
                {
                    "udid": udid,
                    "path": str(self.settings.backup_dir),
                    "this_device": True,
                    "name": "Sample iPhone",
                    "model": "iPhone 15 Pro",
                    "ios": "18.1",
                    "date": (datetime.now() - timedelta(days=3, hours=2)).isoformat(),
                    "encrypted": False,
                    "size": 38_400_000_000,
                }
            ],
        }

    async def power(self, udid: str, action: str) -> bool:
        await asyncio.sleep(0.5)
        return True

    async def wallpaper(self, udid: str) -> bytes:
        raise UserFacingError("Demo mode has no wallpaper to save.")

    async def console_start(self, udid: str) -> bool:
        await self.console_stop()

        async def stream() -> None:
            procs = ["SpringBoard", "locationd", "backboardd", "mediaserverd", "wifid", "symptomsd"]
            while True:
                await asyncio.sleep(0.4)
                stamp = datetime.now().strftime("%b %d %H:%M:%S")
                lines = [
                    f"{stamp} Sample-iPhone {random.choice(procs)}[{random.randint(30, 900)}] <Notice>: "
                    f"demo event {random.randint(1000, 9999)}"
                    for _ in range(random.randint(1, 4))
                ]
                self.emit("console", {"udid": udid, "lines": lines})

        self._console_task = asyncio.create_task(stream())
        return True

    def _fake_job(self, kind: str, title: str, udid: str, seconds: float = 6, path: str | None = None) -> dict:
        async def work(job: Job) -> None:
            steps = 40
            for i in range(steps):
                await asyncio.sleep(seconds / steps)
                self._job_update(job, progress=(i + 1) / steps * 100, message=f"{int((i + 1) / steps * 100)}%")
            self._job_update(job, message="Done (demo, nothing was copied)", path=None)

        return self.start_job(kind, title, udid, work)

    def install_ipa(self, udid: str, ipa_path: str) -> dict:
        return self._fake_job("install", "Installing app", udid)

    def download(self, udid: str, remote_paths: list[str], dest_dir: str) -> dict:
        return self._fake_job("download", "Copying to PC", udid, 3)

    def upload(self, udid: str, local_paths: list[str], remote_dir: str) -> dict:
        return self._fake_job("upload", "Copying to device", udid, 3)

    def export_photos(self, udid: str, dest_dir: str) -> dict:
        return self._fake_job("photos", "Exporting photos and videos", udid, 8)

    def backup(self, udid: str) -> dict:
        return self._fake_job("backup", "Backing up", udid, 10)

    def crash_logs(self, udid: str, dest_dir: str) -> dict:
        return self._fake_job("crashlogs", "Exporting crash logs", udid, 3)
