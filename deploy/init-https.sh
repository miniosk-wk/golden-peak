#!/usr/bin/env bash
# 在服务器上首次申请 Let's Encrypt 证书（域名已解析到本机 IP 之后再运行）：
#   GP_DOMAIN=example.com GP_EMAIL=you@example.com bash deploy/init-https.sh
# 首次用 standalone 方式申请（临时占用 80 端口），之后由 crontab 每天用 webroot 方式续期。
set -euo pipefail
: "${GP_DOMAIN:?请设置 GP_DOMAIN}"
: "${GP_EMAIL:?请设置 GP_EMAIL（证书到期提醒用）}"
cd "$(dirname "$0")"
mkdir -p certbot/conf certbot/www
docker compose stop web 2>/dev/null || true
docker run --rm -p 80:80 -v "$PWD/certbot/conf:/etc/letsencrypt" certbot/certbot \
  certonly --standalone -d "$GP_DOMAIN" -m "$GP_EMAIL" --agree-tos -n
cat > .env <<ENV
GP_DOMAIN=$GP_DOMAIN
GP_NGINX_CONF=nginx-https.conf
GP_PORT=80
GP_TLS_PORT=443
ENV
docker compose up -d
# 每天 03:30 尝试续期（到期前 30 天内才会真正续），续完让 Nginx 重新加载证书
DIR="$PWD"
( crontab -l 2>/dev/null | grep -v golden-peak-renew ; \
  echo "30 3 * * * cd $DIR && docker run --rm -v $DIR/certbot/conf:/etc/letsencrypt -v $DIR/certbot/www:/var/www/certbot certbot/certbot renew --webroot -w /var/www/certbot -q && docker compose exec -T web nginx -s reload # golden-peak-renew" ) | crontab -
echo "完成：https://$GP_DOMAIN"
