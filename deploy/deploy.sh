#!/usr/bin/env bash
# 本机执行：SERVER=root@服务器IP ./deploy/deploy.sh
# 前提：服务器已运行过 deploy/server-setup.sh；本机能 ssh 登录（建议配好密钥）。
set -euo pipefail
: "${SERVER:?请设置 SERVER=user@host}"
REMOTE_DIR="${REMOTE_DIR:-/opt/golden-peak}"
cd "$(dirname "$0")/.."
npm run build
ssh "$SERVER" "mkdir -p $REMOTE_DIR/public/data $REMOTE_DIR/web/src/lib"
rsync -az --delete dist/ "$SERVER:$REMOTE_DIR/dist/"
rsync -az --exclude node_modules --exclude 'fetcher/.cache' --exclude 'deploy/certbot' --exclude 'deploy/.env' \
  package.json package-lock.json config fetcher deploy "$SERVER:$REMOTE_DIR/"
rsync -az web/src/lib/astro.ts "$SERVER:$REMOTE_DIR/web/src/lib/"
# 气候数据本地预计算后上传；预报 JSON 由服务器上的抓取容器每小时生成
rsync -az public/data/climate/ "$SERVER:$REMOTE_DIR/public/data/climate/"
# 还没配域名时用 80 端口走 HTTP；运行过 init-https.sh 后 .env 已切到 HTTPS，这里不覆盖
ssh "$SERVER" "cd $REMOTE_DIR/deploy && { [ -f .env ] || echo 'GP_PORT=80' > .env; } && docker compose up -d --build && docker compose ps"
echo "部署完成。"
