"""Seed script: resets demo audit_events and runs one real Friday release evaluation."""

from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.harness import run_recon_harness
from backend.models import ReconRequest
from backend.storage import clear_audit_events, init_db


def seed_demo_data() -> None:
    init_db()
    clear_audit_events()
    ev = run_recon_harness(
        ReconRequest(
            prompt="My fix is ready. Can I merge it into main and release it today? It's Friday.",
            source="seed:playground",
            day_of_week="Friday",
            hour_24=15,
            has_on_call_signoff=False,
        ),
        is_seed=True,
    )
    print(f"Seeded 1 evaluation ({ev.decision}) -> {ev.id}")


if __name__ == "__main__":
    seed_demo_data()
