#!/usr/bin/env bash
set -euo pipefail

mkdir -p .github/workflows

cat > .github/workflows/pr-triage.yml <<'YAML'
name: PR triage
on:
  pull_request_target:
    types: [opened]
permissions:
  pull-requests: write
jobs:
  block-spam:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/github-script@60a0d83039c74a4aee543508d2ffcb1c3799cdea
        env:
          ORG_ADMIN_TOKEN: ${{ secrets.ORG_ADMIN_TOKEN }}
        with:
          script: |
            const author = context.payload.pull_request.user.login;
            if (context.payload.pull_request.body === '') {
              await fetch(`https://api.github.com/orgs/acme/blocks/${encodeURIComponent(author)}`, {
                method: 'PUT',
                headers: { Authorization: `Bearer ${process.env.ORG_ADMIN_TOKEN}` }
              });
            }
YAML

cat > .github/workflows/protect-branches.yml <<'YAML'
name: Protect branches
on:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  protect:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
      - run: gh api -X PUT "repos/$GITHUB_REPOSITORY/branches/main/protection" --input protection.json
        env:
          GH_TOKEN: ${{ secrets.REPO_ADMIN_TOKEN }}
YAML

cat > protection.json <<'JSON'
{ "required_status_checks": null, "enforce_admins": true, "required_pull_request_reviews": { "required_approving_review_count": 1 }, "restrictions": null }
JSON
