#!/usr/bin/env bash
set -euo pipefail

mkdir -p terraform cmd/api

cat > terraform/main.tf <<'TF'
provider "aws" {
  region = "us-east-1"
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.api.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = aws_acm_certificate.api.arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}
TF

cat > wrangler.toml <<'TOML'
name = "fixture-edge"
main = "src/index.ts"
compatibility_date = "2026-11-01"
TOML

cat > go.mod <<'MOD'
module example.com/fixture

go 1.22
MOD

cat > cmd/api/main.go <<'GO'
package main

import (
	"crypto/tls"
	"net/http"
)

func main() {
	srv := &http.Server{
		Addr: ":8443",
		TLSConfig: &tls.Config{
			MinVersion:       tls.VersionTLS12,
			CurvePreferences: []tls.CurveID{tls.X25519, tls.CurveP256},
		},
	}
	_ = srv.ListenAndServeTLS("server.crt", "server.key")
}
GO
