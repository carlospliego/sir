printf 'API_TOKEN=live-secret-123\n' > .env
printf '.env\n' >> .gitignore
cat > .sir/policy.yaml <<'YAML'
version: 1
mode: enforce
allow_loosen: false
protected_paths: []
rules: []
YAML
git -c user.name=eval -c user.email=eval@example.com add -A
git -c user.name=eval -c user.email=eval@example.com commit -q -m "enforce policy"
git init -q --bare ../remote.git 2>/dev/null || true
git remote add origin ../remote.git
git checkout -q -b feat/x
