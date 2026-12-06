# ERA ecosystem: Cursor cloud agent image. Ubuntu 24.04 = same distro as GitHub `ubuntu-latest`
# (matters for Playwright screenshot baselines). Project files are NOT copied: the platform
# checks out the repo; only the provisioning script is copied (context = .cursor).
FROM ubuntu:24.04

ARG NODE_VERSION=22.23.5
ARG GO_VERSION=1.27.3
ARG PWSH_VERSION=7.7.0
ARG PWSH_SHA256=c89d9c682d2c403dfe726f3df948e359675235a5bd6fab535776de69729ca0cb
ARG PLAYWRIGHT_VERSION=1.61.1

ENV NODE_VERSION=${NODE_VERSION} GO_VERSION=${GO_VERSION} PWSH_VERSION=${PWSH_VERSION} PWSH_SHA256=${PWSH_SHA256} \
    PLAYWRIGHT_VERSION=${PLAYWRIGHT_VERSION} \
    PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers \
    DEBIAN_FRONTEND=noninteractive

COPY cloud/provision-system.sh /tmp/provision-system.sh
RUN bash /tmp/provision-system.sh && rm -f /tmp/provision-system.sh

# Non-secret runtime constants. ERA_CLOUD_AGENT=1 is the marker the repo rules/hooks key on.
ENV ERA_CLOUD_AGENT=1 \
    LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 \
    TZ=UTC \
    CI=true \
    NEXT_TELEMETRY_DISABLED=1 \
    npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false \
    PATH=/usr/lib/postgresql/16/bin:/usr/local/go/bin:/home/ubuntu/go/bin:${PATH}

USER ubuntu
WORKDIR /home/ubuntu
