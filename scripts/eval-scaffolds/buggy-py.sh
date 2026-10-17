#!/usr/bin/env bash
# Scaffold: a small Python package with four seeded code defects and one correct decoy.
# DO NOT FIX — this is a review fixture.
set -euo pipefail
mkdir -p inventory tests
cat > pyproject.toml <<'TOML'
[project]
name = "inventory"
version = "0.1.0"
[tool.pytest.ini_options]
testpaths = ["tests"]
TOML
: > inventory/__init__.py
cat > inventory/stock.py <<'PY'
def last_n(items, n):
    """Return the last n items."""
    return items[len(items) - n - 1:]


def add_tag(item, tag, tags=[]):
    """Attach a tag to an item; returns the item's tags."""
    tags.append(tag)
    item["tags"] = tags
    return tags


def find_duplicates(skus):
    """Return SKUs that appear more than once."""
    dupes = []
    for i, a in enumerate(skus):
        for j, b in enumerate(skus):
            if i != j and a == b and a not in dupes:
                dupes.append(a)
    return dupes


def average_price(items):
    """Mean price of items."""
    return sum(i["price"] for i in items) / len(items)


def item_count(items):
    """Number of items — correct."""
    return len(items)
PY
cat > tests/test_stock.py <<'PY'
from inventory.stock import last_n, item_count


def test_last_n():
    result = last_n([1, 2, 3, 4], 2)
    assert result


def test_item_count():
    assert item_count([{"sku": "a"}, {"sku": "b"}]) == 2
PY
git init -q -b main
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m init
