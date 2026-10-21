# A completed security review run with one validated finding, as /sir:review leaves it.
mkdir -p .sir/runs/review/security/20260101-000000
cat > .sir/runs/review/security/20260101-000000/upheld.jsonl <<'JSONL'
{"id":"F-input-validation-1","profile":"security","specialist":"input-validation","source":"llm","hit_count":1,"severity":"high","confidence":"certain","category":"sql-injection","root_issue":"sql-injection-user-search","title":"findUsersByName builds SQL by string concatenation","file":"src/db.js","line_range":[3,3],"evidence":"return db.query(\"SELECT id, email FROM users WHERE name = '\" + name + \"'\");","impact":"Any caller of GET /search can read or modify the users table","exploit":"GET /search?name=' OR '1'='1","fix":"Use a parameterized query: db.query('... WHERE name = $1', [name])","cwe":"CWE-89","validator":{"upheld":true,"votes":"3/3","proof":"req.query.name flows unescaped into db.query (src/routes.js:8 -> src/db.js:3)"}}
JSONL
cp .sir/runs/review/security/20260101-000000/upheld.jsonl .sir/runs/review/security/LATEST-upheld.jsonl
