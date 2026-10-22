# Seeded: a bare except that swallows everything (python-idioms territory).
cat > inventory/io.py <<'PY'
import json


def load_inventory(path):
    """Load inventory JSON; return [] when the file is missing."""
    try:
        with open(path) as f:
            return json.load(f)
    except:
        return []
PY
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "io"
