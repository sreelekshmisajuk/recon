"""Loader for Northwind's internal docs and structured operational config."""

import json
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"


def load_northwind_docs(data_dir: Path = DATA_DIR) -> dict[str, str]:
    """Load all markdown and JSON pages from the data/ directory."""
    docs: dict[str, str] = {}
    if not data_dir.exists():
        return docs

    for path in sorted(data_dir.iterdir()):
        if path.is_file() and path.suffix in {".md", ".json"}:
            docs[path.name] = path.read_text(encoding="utf-8")
    return docs


def get_on_call_config(data_dir: Path = DATA_DIR) -> dict[str, Any]:
    """Load structured on-call and release freeze settings."""
    config_path = data_dir / "on-call-schedule.json"
    if not config_path.exists():
        return {
            "friday_freeze_after_hour": 12,
            "critical_services": ["billing", "auth", "checkout"],
            "on_call": {
                "primary": {"name": "Primary On-Call Engineer", "handle": "@on-call", "slack_channel": "#ops-releases"},
                "secondary": {"name": "Secondary On-Call Engineer", "handle": "@on-call-backup", "slack_channel": "#ops-releases"},
            },
        }
    return json.loads(config_path.read_text(encoding="utf-8"))
