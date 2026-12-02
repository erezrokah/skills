#!/usr/bin/env bash
set -euo pipefail

mkdir -p .github/workflows

cat > .github/workflows/deploy.yml <<'YAML'
name: Deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
      - run: aws s3 sync ./public s3://fixture-app-assets
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
YAML

cat > vercel.json <<'JSON'
{ "framework": "nextjs" }
JSON

cat > package.json <<'JSON'
{ "name": "fixture-app", "version": "1.0.0", "private": true }
JSON
