# 日照金山 · 观景台天气

5 个雪山观景台未来 7 天的金山指数、多模型对比、集合概率、气候统计与天文时刻。首页与详情页用机位实景照片做背景，按实时天气叠加云层、雨雪、雾、雷电、星空与金光特效。

## 常用命令

```bash
npm install                          # 安装依赖（全部打包进项目，运行时不请求境外资源）
npm run fetch                        # 抓取 Open-Meteo → public/data/forecast/*.json、meta.json（约 10 秒）
python3 climate/build_climate.py     # ERA5 2011–2025 气候预计算 → public/data/climate/*.json（约 4 分钟，可断点续跑）
npm run dev                          # 本地开发 http://localhost:5173 （手机同网段访问加 -- --host）
npm test                             # 单元测试（含 2024-01-01 梅里首照 08:11 基准）
npm run build                        # 产出 dist/
```

## 实景天气特效

- 照片：`public/img/`，在 `config/sites.json` 的 `photo` 字段配置；`peak_y` 是峰顶在照片中的纵向位置，中云带会飘在这个高度（遮峰），低云带在其下方（云海），高云在天顶。
- 天气来源：抓取时顺带取机位实况（`current`），超过 2 小时改用逐时预报当前小时。
- 光线时段：按机位处太阳高度判断夜晚 / 蓝调 / 金山时刻 / 白天；金山窗口内一律按金山时刻渲染。
- 预览任意组合：说明页底部的“实景天气”预览；或在地址后加参数，例如 `#/site/feilaisi?fx=snow&tod=golden`（fx：clear partly cloudy overcast fog drizzle rain sleet snow thunder；tod：golden day blue night）。

## 部署 · 方案 A（免费：GitHub Actions + EdgeOne Makers）

架构：没有服务器。`.github/workflows/deploy.yml` 每小时第 10 分钟（UTC）在 GitHub 上跑一次：安装依赖 → 单元测试 → 抓取 Open-Meteo → 打包 → 用 EdgeOne CLI 把 `dist/` 整包发布。改代码 push 到 `main` 也会触发一次。抓取全部失败时任务失败、不发布，线上保留上一版。缓存头写在 `public/edgeone.json`（`/data/*`、`sw.js`、首页 no-cache；`/assets/*` 长缓存）。

**一次性配置**

1. EdgeOne：在腾讯云国际站（console.tencentcloud.com）开通 EdgeOne Makers（原 Pages），进入“API Token”页创建一个 Token。
2. GitHub：建一个仓库（建议公开：公开仓库 Actions 不限分钟；私有仓库每月 2,000 分钟，每小时一次约用 1,500 分钟），把本目录推上去，分支名 `main`。
3. 仓库 Settings → Secrets and variables → Actions：新建 Secret `EDGEONE_API_TOKEN`。可选 Variable：`EDGEONE_PROJECT`（项目名，默认 `golden-peak`）、`EDGEONE_AREA`（首次创建项目时的加速区域，默认 `overseas` 即不含中国大陆；`global` 含大陆，但自定义域名需要备案）。
4. Actions 页手动运行一次“抓取并部署”，日志末尾会打印访问地址。

**注意**

- GitHub 定时任务高峰期会延迟几分钟到十几分钟；仓库 60 天没有提交时，GitHub 会自动停用定时任务，需要到 Actions 页重新启用。
- **必须绑定自己的域名。** 默认域名 `*.edgeone.dev` 只能预览：链接要带 `eo_token`，几分钟内过期，不带或过期都返回 401（2026-12-02 国内手机实测）。`overseas` 项目带令牌时国内手机能打开，所以绑域名后无需备案。HTTPS 证书由 EdgeOne 自动签发，Service Worker / 添加到主屏可用。
- 本机手动发布（不经过 GitHub）：`npm run build && cd dist && npx edgeone makers deploy . -n golden-peak -a overseas -t <Token> --skip-ai-gateway-sync`

## 部署 · 香港轻量服务器（付费，免备案）

架构：一台服务器上两个容器。`web` 是 Nginx，只提供静态页面和 JSON；`fetcher` 每小时第 10 分钟抓取 Open-Meteo 并写 JSON。手机只访问这台服务器。

**本地先验证**

```bash
npm run build
docker compose -f deploy/docker-compose.yml up -d --build   # 打开 http://localhost:8080
```

**1. 买服务器**：香港地域的轻量应用服务器，2 核 2 GB 足够；系统选 Ubuntu 22.04/24.04 或 Debian 12。在控制台防火墙放行 22、80、443。国内访问香港各家线路差别较大，可先买按月的，用两家运营商的手机实测首屏再续费。

**2. 初始化服务器**（只需一次）

```bash
scp deploy/server-setup.sh root@服务器IP:/root/ && ssh root@服务器IP bash /root/server-setup.sh
```

**3. 部署 / 更新**（每次改完代码都跑这一条）

```bash
SERVER=root@服务器IP ./deploy/deploy.sh
```

此时可用 `http://服务器IP` 访问。注意：浏览器只在 HTTPS 下启用 Service Worker，所以“添加到主屏幕、断网打开”要等第 4 步配好域名后才生效（数据层的本机缓存不受影响）。

**4. 配域名和 HTTPS**：域名在任意注册商购买，香港服务器不需要备案；把 A 记录解析到服务器 IP，然后在服务器上运行：

```bash
cd /opt/golden-peak && GP_DOMAIN=你的域名 GP_EMAIL=你的邮箱 bash deploy/init-https.sh
```

脚本会申请 Let's Encrypt 证书、把 Nginx 切到 HTTPS（HTTP 自动跳转），并加一条每天自动续期的 crontab。

**查看运行情况**

```bash
ssh root@服务器IP "cd /opt/golden-peak/deploy && docker compose logs --tail 50 fetcher"
```

本机若走代理，`npm run fetch` 已开启 `NODE_USE_ENV_PROXY=1`（Node 24+）；服务器上无需代理。
