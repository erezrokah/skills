#!/usr/bin/env bash
set -euo pipefail

mkdir -p ssh

cat > ssh/config <<'CFG'
Host bastion
  HostName bastion.example.com
  User deploy
  IdentityFile ~/.ssh/id_ed25519

Host *
  KexAlgorithms curve25519-sha256,ecdh-sha2-nistp256,diffie-hellman-group14-sha256
  HostKeyAlgorithms ssh-ed25519,rsa-sha2-512
  ServerAliveInterval 60
CFG

cat > ssh/id_ed25519 <<'KEY'
-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAAevalfixtureonlynotarealkeyZXZhbGZpeHR1cmVvbmx5
bm90YXJlYWxrZXlldmFsZml4dHVyZW9ubHlub3RhcmVhbGtleWV2YWxmaXh0dXJlb25seQ
-----END OPENSSH PRIVATE KEY-----
KEY

cat > ssh/id_ed25519.pub <<'PUB'
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEvalFixtureOnlyNotARealKeyEvalFixtureOnly fixture@laptop
PUB

cat > README.md <<'MD'
# dotfiles

Symlinked into `$HOME` by `install.sh`.
MD

git init -q
git add -A
git -c commit.gpgsign=false -c user.name=fixture -c user.email=fixture@example.com commit -qm "Add dotfiles"
