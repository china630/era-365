#!/usr/bin/env bash
# ERA cloud agent: system layer (runs as root inside `docker build`, see .cursor/Dockerfile).
# Idempotent. Versions come from env (Dockerfile ARG -> ENV) with the defaults below.
# Pins mirror: ci.yml (Node 22, Postgres 16, Redis 7), apps/era-lab-connector/go.mod (go >= 1.26),
# package-lock (@playwright/test), box validation 2026-12-06 (Node 22.23.5, Go 1.27.3, pwsh 7.7.0).
set -euxo pipefail

NODE_VERSION="${NODE_VERSION:-22.23.5}"
GO_VERSION="${GO_VERSION:-1.27.3}"
PWSH_VERSION="${PWSH_VERSION:-7.7.0}"
# sha256 of powershell-${PWSH_VERSION}-linux-x64.tar.gz. Empty => taken from the GitHub release asset digest.
PWSH_SHA256="${PWSH_SHA256-c89d9c682d2c403dfe726f3df948e359675235a5bd6fab535776de69729ca0cb}"
PLAYWRIGHT_VERSION="${PLAYWRIGHT_VERSION:-1.61.1}"
PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-/opt/pw-browsers}"
export DEBIAN_FRONTEND=noninteractive

# --- no services may auto-start inside the image build ---------------------------------
printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d && chmod +x /usr/sbin/policy-rc.d
mkdir -p /etc/postgresql-common
printf 'create_main_cluster = false\n' > /etc/postgresql-common/createcluster.conf

# --- apt layer --------------------------------------------------------------------------
apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl wget gnupg git openssh-client sudo xz-utils unzip zip jq tmux ripgrep \
  procps lsof less vim-tiny openssl tzdata locales \
  build-essential pkg-config python3 python3-venv \
  libicu74 libssl3t64 zlib1g \
  libgtk-4-dev libwebkitgtk-6.0-dev \
  postgresql-16 postgresql-client-16 postgresql-contrib \
  redis-server redis-tools \
  fonts-liberation fonts-noto-core fonts-noto-color-emoji
locale-gen en_US.UTF-8
rm -rf /var/lib/apt/lists/*

# --- Node (official tarball, sha256 verified) ------------------------------------------
if ! command -v node >/dev/null || [ "$(node -v)" != "v${NODE_VERSION}" ]; then
  cd /tmp
  curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz"
  curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt" | grep " node-v${NODE_VERSION}-linux-x64.tar.xz\$" | sha256sum -c -
  tar -xJf "node-v${NODE_VERSION}-linux-x64.tar.xz" -C /usr/local --strip-components=1 --no-same-owner
  rm -f "node-v${NODE_VERSION}-linux-x64.tar.xz"
fi

# --- Go (official tarball, sha256 from go.dev json) ------------------------------------
if [ ! -x /usr/local/go/bin/go ] || ! /usr/local/go/bin/go version | grep -q "go${GO_VERSION} "; then
  cd /tmp
  GO_TGZ="go${GO_VERSION}.linux-amd64.tar.gz"
  GO_SHA="$(curl -fsSL 'https://go.dev/dl/?mode=json&include=all' | jq -r --arg f "$GO_TGZ" '.[].files[] | select(.filename==$f) | .sha256' | head -1)"
  [ -n "$GO_SHA" ]
  curl -fsSLO "https://go.dev/dl/${GO_TGZ}"
  echo "${GO_SHA}  ${GO_TGZ}" | sha256sum -c -
  rm -rf /usr/local/go && tar -xzf "$GO_TGZ" -C /usr/local
  rm -f "$GO_TGZ"
fi

# --- PowerShell (era-ship.ps1 / prepush wrappers), sha256 verified --------------------
if ! command -v pwsh >/dev/null; then
  cd /tmp
  PS_TGZ="powershell-${PWSH_VERSION}-linux-x64.tar.gz"
  if [ -z "$PWSH_SHA256" ]; then
    PWSH_SHA256="$(curl -fsSL "https://api.github.com/repos/PowerShell/PowerShell/releases/tags/v${PWSH_VERSION}" | jq -r --arg n "$PS_TGZ" '.assets[] | select(.name==$n) | .digest' | sed 's/^sha256://')"
  fi
  [ -n "$PWSH_SHA256" ]
  curl -fsSLO "https://github.com/PowerShell/PowerShell/releases/download/v${PWSH_VERSION}/${PS_TGZ}"
  echo "${PWSH_SHA256}  ${PS_TGZ}" | sha256sum -c -
  mkdir -p /opt/microsoft/powershell/7 && tar -xzf "$PS_TGZ" -C /opt/microsoft/powershell/7
  chmod +x /opt/microsoft/powershell/7/pwsh
  ln -sf /opt/microsoft/powershell/7/pwsh /usr/local/bin/pwsh
  rm -f "$PS_TGZ"
fi

# --- Playwright: Chromium + OS deps, browsers outside $HOME so every user sees them ----
if [ ! -d "${PLAYWRIGHT_BROWSERS_PATH}" ] || [ -z "$(ls -A "${PLAYWRIGHT_BROWSERS_PATH}" 2>/dev/null)" ]; then
  mkdir -p "${PLAYWRIGHT_BROWSERS_PATH}"
  PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH}" npx --yes "playwright@${PLAYWRIGHT_VERSION}" install --with-deps chromium
  chmod -R a+rX "${PLAYWRIGHT_BROWSERS_PATH}"
  rm -rf /var/lib/apt/lists/* /root/.npm
fi

# --- user: Ubuntu images already have `ubuntu` (uid 1000); create it on bare bases ------
id -u ubuntu >/dev/null 2>&1 || useradd -m -s /bin/bash -u 1000 ubuntu
echo 'ubuntu ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/ubuntu && chmod 0440 /etc/sudoers.d/ubuntu
mkdir -p /home/ubuntu && chown ubuntu:ubuntu /home/ubuntu

# --- login-shell PATH (Dockerfile ENV covers non-login shells) --------------------------
cat > /etc/profile.d/era-cloud.sh <<'PROFILE'
export PATH="/usr/lib/postgresql/16/bin:/usr/local/go/bin:$HOME/go/bin:$PATH"
PROFILE

rm -f /usr/sbin/policy-rc.d
echo "provision-system: ok"
