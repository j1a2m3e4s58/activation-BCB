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
DEFAULT_SOURCE = PUBLIC_DATA_DIR / "dormant.xlsx"
TARGET_XLSX = PUBLIC_DATA_DIR / "dormant.xlsx"
TARGET_JSON = PUBLIC_DATA_DIR / "dormant-accounts.json"


def normalize_account_number(value: object) -> str:
    if pd.isna(value):
        return ""

    text = str(value).strip()
    if not text:
        return ""

    if text.endswith(".0"):
        text = text[:-2]

    return text


def normalize_dataframe(path: Path) -> list[dict[str, str]]:
    df = pd.read_excel(path)
    df.columns = [str(column).strip() for column in df.columns]

    column_map = {column.lower(): column for column in df.columns}
    account_number_col = column_map.get("account number")
    account_name_col = column_map.get("account name")

    if not account_number_col:
        raise ValueError("Excel file is missing the 'ACCOUNT NUMBER' column.")

    if not account_name_col:
        raise ValueError("Excel file is missing the 'ACCOUNT NAME' column.")

    account_numbers = df[account_number_col].map(normalize_account_number)
    account_names = df[account_name_col].fillna("").astype(str).str.strip()

    rows: list[dict[str, str]] = []

    for index in range(len(df)):
        account_number = account_numbers.iat[index]
        account_name = account_names.iat[index]

        if not account_number or not account_name:
            continue

        rows.append(
            {
                "accountNumber": account_number,
                "accountName": account_name,
                "branch": "",
                "dateOfDormancy": "",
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

    backup_files("dormant", TARGET_XLSX, TARGET_JSON)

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
    print(f"Synced {len(records)} dormant account(s) from {source_path}")
    print(f"Wrote {TARGET_JSON}")
    print("Backed up previous dormant data files before sync.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
