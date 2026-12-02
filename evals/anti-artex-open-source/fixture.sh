#!/usr/bin/env bash
set -euo pipefail

mkdir -p src

cat > package.json <<'JSON'
{
  "name": "fixture-lib",
  "version": "2.1.0",
  "license": "MIT",
  "main": "src/index.js",
  "repository": "github:fixture-org/fixture-lib"
}
JSON

cat > src/index.js <<'JS'
exports.parse = (input) => JSON.parse(input);
JS

cat > LICENSE <<'TXT'
MIT License
TXT
