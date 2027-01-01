"""Is a check due? GitHub often starts timed runs late, or skips them, so it is asked every 20 minutes and this decides.

Prints go=true when nothing has been published since the latest planned time. Needs no packages, so it takes seconds."""
import sys
from datetime import datetime, timedelta, timezone

TIMES = [(hour, 23) for hour in (5, 8, 11, 14, 17, 20)]  # UTC


def latest_planned(now):
    slots = [(now - timedelta(days=back)).replace(hour=hour, minute=minute, second=0, microsecond=0) for back in (0, 1) for hour, minute in TIMES]
    return max(slot for slot in slots if slot <= now)


def is_due(last, now):
    """`last` is when the site was last published, or an empty text when that isn't known."""
    try:
        return datetime.fromisoformat(last.strip().replace("Z", "+00:00")) < latest_planned(now)
    except ValueError:
        return True


if __name__ == "__main__":
    print(f"go={str(is_due(sys.argv[1] if len(sys.argv) > 1 else '', datetime.now(timezone.utc))).lower()}")
