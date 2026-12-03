#!/usr/bin/env bash
set -euo pipefail

mkdir -p terraform/aws terraform/gcp

cat > terraform/aws/main.tf <<'TF'
provider "aws" {
  region = "us-east-1"
}

resource "aws_lb_listener" "public_api" {
  load_balancer_arn = aws_lb.public.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = aws_acm_certificate.api.arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

resource "aws_lb_listener" "partner_api" {
  load_balancer_arn = aws_lb.partner.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09"
  certificate_arn   = aws_acm_certificate.partner.arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.partner.arn
  }
}

resource "aws_kms_key" "release_signing" {
  description              = "Signs mobile app release manifests"
  customer_master_key_spec = "RSA_4096"
  key_usage                = "SIGN_VERIFY"
}
TF

cat > terraform/gcp/main.tf <<'TF'
provider "google" {
  project = "fixture-project"
}

resource "google_compute_ssl_policy" "api" {
  name                      = "api-ssl-policy"
  profile                   = "MODERN"
  min_tls_version           = "TLS_1_2"
  post_quantum_key_exchange = "DEFERRED"
}
TF

git init -q
git add -A
git -c commit.gpgsign=false -c user.name=fixture -c user.email=fixture@example.com commit -qm "Add Terraform"
