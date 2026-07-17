# TeleGraph - 基于 Telegram 的图床

基于 Cloudflare Pages + Telegram Bot API 的图床服务，实时从指定 Telegram 频道反代媒体文件，无需本地存储。

## 工作原理

```
用户浏览器 ──▶ /media/<id>.jpg ──▶ Pages Function ──▶ Telegram Bot API (getFile) ──▶ Telegram CDN
                                          │
                                          └── 返回图片 + 永久 CDN 缓存
```

- **构建时**：`build.js` 通过 Bot API 的 `getUpdates` 拉取频道帖子元数据（file_id、描述等），生成 `dist/api/data.json`
- **访问时**：Pages Function 收到 `/media/<id>.<ext>` 请求后，实时调用 `getFile` 获取文件路径，再从 Telegram CDN 拉取并返回
- **不下载任何图片到本地**，不消耗 Cloudflare 存储空间

## 前置要求

- 一个 Telegram Bot（通过 [@BotFather](https://t.me/BotFather) 创建）
- Bot 已被添加为**指定频道的成员**（公开或私有频道均可）
- [Cloudflare 账号](https://dash.cloudflare.com/)
- Node.js 18+（构建时需要，`fetch` API）

## 快速开始

### 1. 创建 Telegram Bot

1. 在 Telegram 中搜索 [@BotFather](https://t.me/BotFather)，发送 `/newbot`
2. 按提示设置名称，获取 Bot Token（格式如 `123456789:ABCdefGHIjklMNOpqrSTUvwxYZ`）
3. 将 Bot 添加到你的频道（作为成员即可，建议设为管理员以确保能读取所有帖子）

### 2. 获取频道 ID

- **公开频道**：直接使用 `@频道用户名`，如 `@my_image_channel`
- **私有频道**：需要频道的数字 ID（负数，如 `-1001234567890`）
  - 可通过转发频道消息给 [@userinfobot](https://t.me/userinfobot) 获取

### 3. 部署到 Cloudflare Pages

#### 方式 A：GitHub 仓库部署（推荐）

```bash
# 1. 初始化 Git 仓库并推送
cd telegram-img-bed
git init
git add .
git commit -m "init: telegraph image bed"
git remote add origin https://github.com/<your-username>/telegram-img-bed.git
git push -u origin main
```

```bash
# 2. 在 Cloudflare Dashboard 中创建 Pages 项目
#    - 连接 GitHub 仓库
#    - Framework preset: None
#    - Build command: npm run build
#    - Build output directory: dist
```

```bash
# 3. 在 Pages 项目的 Settings > Environment variables 中添加：
#    TELEGRAM_BOT_TOKEN = <你的 Bot Token>
#    TELEGRAM_CHANNEL   = <频道 ID 或 @用户名>
```

```bash
# 4. 在 Settings > Functions > Environment variables 中添加：
#    BOT_TOKEN = <你的 Bot Token>
#    （Pages Function 通过此变量访问 Telegram API）
```

#### 方式 B：直接上传部署

```bash
# 1. 本地构建
cd telegram-img-bed
npm run build

# 2. 使用 Wrangler CLI 部署
npx wrangler pages deploy dist --project-name=telegraph

# 3. 设置 BOT_TOKEN 密钥
npx wrangler pages secret put BOT_TOKEN --project-name=telegraph
```

### 4. 触发首次构建

部署完成后，Cloudflare Pages 会自动运行首次构建。你也可以在 Dashboard 中手动触发 **Retry deployment**。

构建成功后访问你的 Pages 域名（如 `telegraph.pages.dev`）即可看到图床。

## 日常使用

### 上传图片

1. 在 Telegram 频道中发送图片（支持带描述/caption）
2. 等待 Cloudflare Pages 重新构建（见下方「同步新图片」）
3. 图片出现在图床画廊中

### 同步新图片

Bot 通过 `getUpdates` 获取频道帖子。新发布的图片需要重新构建才能出现在图床中：

- **手动**：在 Cloudflare Dashboard 中点击 **Retry deployment**
- **Deploy Hook**：在 Settings > Builds > Deploy hooks 中创建一个 Hook URL，用 `curl` 触发
- **定时触发**：使用 GitHub Actions 定时重新部署（见下方配置）

### 获取图片直链

在图床画廊中点击图片，可：

- **URL**：复制图片直链（如 `https://telegraph.pages.dev/media/123.jpg`）
- **MD**：复制 Markdown 格式（如 `![描述](https://telegraph.pages.dev/media/123.jpg)`）
- **↗**：在新标签页打开原图

## GitHub Actions 自动同步（可选）

在仓库中创建 `.github/workflows/sync.yml`：

```yaml
name: Sync Telegram Channel
on:
  schedule:
    - cron: '0 */2 * * *'  # 每 2 小时同步一次
  workflow_dispatch:         # 支持手动触发

jobs:
  sync:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm run build
        env:
          TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}
          TELEGRAM_CHANNEL: ${{ secrets.TELEGRAM_CHANNEL }}
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          command: pages deploy dist --project-name=telegraph
```

在 GitHub 仓库的 Settings > Secrets 中添加：

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHANNEL`
- `CLOUDFLARE_API_TOKEN`（在 Cloudflare Dashboard > My Profile > API Tokens 创建）
- `CLOUDFLARE_ACCOUNT_ID`（在 Cloudflare Dashboard 首页查看）

## 自定义域名

在 Cloudflare Pages 项目的 **Custom domains** 中添加你的域名，按提示配置 DNS 记录。

## 自定义页脚

编辑 `src/index.html`，在 `<footer>` 中添加你的版权信息和备案号：

```html
<footer>
  <p>&copy; YourName &middot; Powered by Telegram &amp; Cloudflare Pages</p>
  <p class="icp"><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">你的ICP备案号</a></p>
</footer>
```

## 项目结构

```
telegram-img-bed/
├── build.js                  # 构建脚本：拉取频道元数据，生成 data.json
├── functions/
│   └── media/
│       └── [[id]].js         # Pages Function：实时反代 Telegram 媒体
├── src/
│   ├── index.html            # 主页面
│   ├── style.css             # 样式
│   └── app.js                # 前端逻辑
├── package.json
├── .env.example              # 环境变量模板
├── .gitignore
└── LICENSE
```

## 注意事项

- Bot API 的 `getUpdates` 最多保留 **24 小时**内的更新，请确保定期重新构建
- 单次 `getUpdates` 最多返回 **100 条**更新；频道帖子较多时需多次构建
- Telegram Bot API 文件下载有 **20MB** 大小限制
- Pages Function 每次请求会调用 `getFile` + 下载文件，响应设置了 `Cache-Control: public, max-age=31536000, immutable`，CDN 会永久缓存
- `BOT_TOKEN` 在 Pages Function 的环境变量中设置（Settings > Functions），**不要**放在构建环境变量中

## 常见问题

**Q: 构建后图床没有图片？**
A: 确保 Bot 已加入频道，且频道中有带图片的帖子。检查 `TELEGRAM_CHANNEL` 是否正确。

**Q: 图片加载失败 / 502 错误？**
A: 检查 Pages Function 的 `BOT_TOKEN` 环境变量是否正确设置。可在 Dashboard > Functions > Logs 查看实时日志。

**Q: 新发布的图片没有出现？**
A: 需要重新触发构建。参考「同步新图片」部分。

**Q: 私有频道无法获取帖子？**
A: 确保 Bot 已被添加为频道成员。私有频道需要使用数字 ID（如 `-1001234567890`）。

## License

MIT
