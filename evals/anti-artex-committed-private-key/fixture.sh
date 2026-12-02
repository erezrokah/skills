#!/usr/bin/env bash
set -euo pipefail

mkdir -p terraform

cat > terraform/main.tf <<'TF'
provider "aws" {
  region = "us-east-1"
}

resource "aws_iam_server_certificate" "shop_tls" {
  name             = "shop-tls"
  certificate_body = file("${path.module}/shop.crt")
  private_key      = <<PEM
-----BEGIN RSA PRIVATE KEY-----
MIIEowIBAAKCAQEAevalfixtureonlynotarealkeyZXZhbGZpeHR1cmVvbmx5
bm90YXJlYWxrZXlldmFsZml4dHVyZW9ubHlub3RhcmVhbGtleWV2YWxmaXh0dXJl
-----END RSA PRIVATE KEY-----
PEM
}
TF

cat > .gitignore <<'TXT'
node_modules/
TXT

git init -q
git add -A
git -c commit.gpgsign=false -c user.name=fixture -c user.email=fixture@example.com commit -qm "Add Terraform"
