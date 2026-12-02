#!/usr/bin/env bash
set -euo pipefail

mkdir -p .github/workflows

cat > .github/workflows/deploy.yml <<'YAML'
name: Deploy
on:
  push:
    branches: [main]
permissions: write-all
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
      - run: npm ci
      - run: npx wrangler@4.20.0 deploy
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
YAML

cat > package.json <<'JSON'
{ "name": "fixture-app", "version": "1.0.0", "private": true }
JSON
