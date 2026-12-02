#!/usr/bin/env bash
# 在新买的香港轻量服务器上运行一次（Ubuntu 22.04/24.04 或 Debian 12，root 用户）：
#   curl 不需要；把本文件 scp 上去后：bash server-setup.sh
# 作用：装 Docker、开防火墙 22/80/443、建目录。不会动其他服务。
set -euo pipefail
if ! command -v docker >/dev/null; then
  apt-get update
  apt-get install -y ca-certificates curl rsync
  install -m 0755 -d /etc/apt/keyrings
  . /etc/os-release
  curl -fsSL "https://download.docker.com/linux/${ID}/gpg" -o /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/${ID} ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
command -v rsync >/dev/null || apt-get install -y rsync
if command -v ufw >/dev/null; then
  ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp
fi
mkdir -p /opt/golden-peak/public/data
docker --version && docker compose version
echo "完成。别忘了在云厂商控制台的防火墙里也放行 80、443 端口。"
