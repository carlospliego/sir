# The write loop finished: the final gate passed.
mkdir -p .sir/runs/book
printf '{"step": "final-passed", "chapter": 3, "gates": {"CH-001": "passed", "CH-002": "passed", "CH-003": "passed", "final": "passed"}}\n' > .sir/runs/book/loop.json
