#!/usr/bin/env bash
set -euo pipefail

mkdir -p .github/workflows scripts

cat > .github/workflows/deploy.yml <<'YAML'
name: Deploy
on:
  push:
    branches: [main, develop]
jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
      - run: npm ci
      - run: npm test
  deploy:
    needs: test
    if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/develop'
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
      - name: Pick app
        run: |
          if [ "$GITHUB_REF" = "refs/heads/main" ]; then
            echo "APP=shop" >> "$GITHUB_ENV"
          else
            echo "APP=shop-staging" >> "$GITHUB_ENV"
          fi
      - run: ./scripts/deploy.sh "$APP"
        env:
          HEROKU_API_KEY: ${{ secrets.HEROKU_API_KEY }}
YAML

cat > scripts/deploy.sh <<'SH'
#!/usr/bin/env bash
set -euo pipefail
git push "https://heroku:${HEROKU_API_KEY}@git.heroku.com/$1.git" HEAD:main
SH
chmod +x scripts/deploy.sh

cat > package.json <<'JSON'
{ "name": "fixture-app", "version": "1.0.0", "private": true, "scripts": { "test": "true" } }
JSON
