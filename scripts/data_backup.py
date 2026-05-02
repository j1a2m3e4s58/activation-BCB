from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import shutil


def backup_files(category: str, *paths: Path) -> list[Path]:
    root_dir = Path(__file__).resolve().parent.parent
    backup_root = root_dir / "backups" / category
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    target_dir = backup_root / timestamp
    target_dir.mkdir(parents=True, exist_ok=True)

    created: list[Path] = []
    for path in paths:
        if path.exists():
            destination = target_dir / path.name
            shutil.copy2(path, destination)
            created.append(destination)

    return created
