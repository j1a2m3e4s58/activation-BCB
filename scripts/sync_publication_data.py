from __future__ import annotations

import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from data_backup import backup_files


ROOT_DIR = Path(__file__).resolve().parent.parent
PUBLIC_DATA_DIR = ROOT_DIR / "src" / "frontend" / "public" / "data"
DEFAULT_SOURCE = PUBLIC_DATA_DIR / "for_publication_actual.xlsx"
TARGET_XLSX = PUBLIC_DATA_DIR / "for_publication_actual.xlsx"
TARGET_JSON = PUBLIC_DATA_DIR / "publication-accounts.json"


def normalize_dataframe(path: Path) -> list[dict[str, str]]:
    df = pd.read_excel(path)
    df.columns = [str(column).strip() for column in df.columns]

    column_map = {column.lower(): column for column in df.columns}
    name_col = column_map.get("name of customer")
    branch_col = column_map.get("branch name")
    dormancy_col = column_map.get("date of dormancy")

    if not name_col:
        raise ValueError("Excel file is missing the 'NAME OF CUSTOMER' column.")

    if branch_col is None:
        df["BRANCH NAME"] = ""
        branch_col = "BRANCH NAME"

    if dormancy_col is None:
        df["DATE OF DORMANCY"] = ""
        dormancy_col = "DATE OF DORMANCY"

    names = df[name_col].fillna("").astype(str).str.strip()
    branches = df[branch_col].fillna("").astype(str).str.strip()

    dormancy_raw = df[dormancy_col]
    dormancy_dt = pd.to_datetime(dormancy_raw, errors="coerce")
    dormancy_iso = dormancy_dt.dt.strftime("%Y-%m-%d").fillna("")

    rows: list[dict[str, str]] = []

    for index in range(len(df)):
        account_name = names.iat[index]
        if not account_name:
            continue

        raw_value = dormancy_raw.iat[index]
        fallback_date = "" if pd.isna(raw_value) else str(raw_value).strip()

        rows.append(
            {
                "accountName": account_name,
                "branch": branches.iat[index],
                "dateOfDormancy": dormancy_iso.iat[index] or fallback_date,
            }
        )

    rows.sort(key=lambda row: row["accountName"].casefold())
    return rows


def main() -> int:
    source_arg = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else DEFAULT_SOURCE
    source_path = source_arg if source_arg.is_absolute() else (ROOT_DIR / source_arg)

    if not source_path.exists():
        raise FileNotFoundError(f"Source Excel file not found: {source_path}")

    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

    backup_files("publication", TARGET_XLSX, TARGET_JSON)

    if source_path.resolve() != TARGET_XLSX.resolve():
        shutil.copy2(source_path, TARGET_XLSX)

    records = normalize_dataframe(TARGET_XLSX)
    stat = TARGET_XLSX.stat()

    payload = {
        "sourceFile": TARGET_XLSX.name,
        "sourceUpdatedAt": datetime.fromtimestamp(
            stat.st_mtime, tz=timezone.utc
        ).isoformat(),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "count": len(records),
        "records": records,
    }

    TARGET_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Synced {len(records)} publication account(s) from {source_path}")
    print(f"Wrote {TARGET_JSON}")
    print("Backed up previous publication data files before sync.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
