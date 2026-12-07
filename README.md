# MxPage · AI 电商图片工作台

**用商品照片做主图、详情页，也能翻译已有的商品图和制作小红书图文。** MxPage 面向电商运营、跨境卖家和设计师，支持本地运行。你可以先核对商品参数，逐页改文案，再确认一张样图，满意后生成剩余图片。

[下载桌面版](#下载与首次使用) · [源码运行](#源码运行) · [生成案例](#生成案例) · [45 秒操作视频](docs/screenshots/v0.4.1/walkthrough.mp4) · [English](README.en.md)

[![MxPage 从商品照片、逐页策划到整套主图与详情页](docs/mxpage-banner.webp)](docs/screenshots/README.md)

## 可以做什么

| 你想做的事 | 在 MxPage 里怎么做 |
| --- | --- |
| 给一个商品做主图和详情页 | 打开「一键详情页」，上传一张或多张原图，选平台、文案语言和张数。生成后可在手机样机里预览 |
| 给多个商品批量出图 | 按商品整理文件夹后上传。每个商品有独立作品和进度，可按资料、提示词和样图等环节处理待办 |
| 翻译现有图片 | 在「详情页翻译」上传单张图片、一组图片或文件夹。可选多种目标语言，每种语言分别保存，可对照原图与译图 |
| 做小红书图文 | 输入主题、资料与风格要求，生成 1–8 张竖版配图，以及标题、正文和标签 |
| 修改并交付成品 | 单张修改并保留历史版本。可下载单张图片、整套分图 ZIP 或拼接后的详情长图 |

一个详情页任务最多可生成 **10 张主图和 20 张详情图**，也可以只生成其中一类。平台选项用于调整视觉和文案，成品下载后由你发布。

## 一套详情页怎么做

1. **上传素材**。加入商品照片、已知规格或说明书，选择需要的图片数量。
2. **核对资料**。确认 AI 找到的型号、数值和单位。小字看不清时，从资料来源打开原图，框选铭牌或标签单独复读。遇到冲突可对照原文选值、手填或跳过。
3. **检查逐页策划**。浏览整套分镜，直接改图上文案，也可以编辑完整提示词。只有一个整机视角时，会先请你核对商品多视图。
4. **确认风格样图**。先生成一张样图，在同一个窗口对照商品原图，确认外观、文案和风格后再生成其余页面。
5. **预览与导出**。用手机样机查看主图和详情图，按需修改单张，最后下载分图 ZIP 或详情长图。

[查看五步流程的截图和录屏](docs/screenshots/README.md)

## 生成案例

[![卧式吸尘器案例，包含整机、集尘盒、软管和地刷](docs/examples/canister-vacuum/preview.jpg)](docs/examples/canister-vacuum/README.md)

**卧式吸尘器**从一张原图开始做了 4 张主图、8 张详情图。可以对照商品原图、清洁组件特写和使用场景图，也可以直接看[八屏详情长图](docs/examples/canister-vacuum/detail-long.jpg)。

另外可以看[折臂台灯](docs/examples/v0.4.1/lamp/README.md)、[月牙斜挎包](docs/examples/v0.4.1/bag/README.md)和[头戴式耳机](docs/examples/v0.4.1/headphones/README.md)的原图与成品。[查看全部案例](docs/examples/README.md)

## 下载与首次使用

- **想直接安装**。到[原项目 v0.4.1 发布页](https://github.com/ziguishian/MxPage/releases/tag/v0.4.1)下载 Windows x64 安装包、Apple 芯片 Mac 安装包或对应的便携 ZIP。Intel Mac 可用[原项目 v0.3.2 的历史安装包](https://github.com/ziguishian/MxPage/releases/tag/v0.3.2)。
- **想体验本分支的改动**。按下面的步骤运行源码。

打开工作台后，从左下角的「API 配置」填写模型服务地址和自己的 API Key，刷新模型列表，再为文本、识图、生图和编辑选择模型。可以为不同用途选不同提供商。模型支持范围和实测记录见[服务兼容说明](docs/provider-compatibility.md)和[真实接口验收](docs/provider-live-acceptance.md)。

模型请求按服务商规则计费。作品可以存在本地，识图与生成所需的图片和描述仍会发送给已配置的模型服务。任务恢复会复用已保存的结果，状态不明的请求须经确认才会再次提交。[计费说明](docs/api-billing.md) · [恢复规则](docs/workflow-v4-reliability.md)

## 源码运行

需要 Git、**Node.js 24** 和 npm。

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

复制 `.env.example` 为 `.env`。Windows PowerShell 使用 `Copy-Item .env.example .env`，macOS 或 Linux 使用 `cp .env.example .env`。把 `APP_SECRET` 改成自己的密钥，然后在项目目录运行以下命令。

```bash
npm run prisma:generate
npm run prisma:migrate
npm run docs:sync
npm run dev
```

打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)。默认使用 SQLite 保存作品，素材保存在 `storage/`。数据库和素材的路径可通过 `.env` 设置。

## 与原项目对比

MxPage 由**灵矩绘境**开发。本仓库是 [ziguishian/MxPage](https://github.com/ziguishian/MxPage) 的分支。以下对照[原项目提交 `9351bc2`](https://github.com/ziguishian/MxPage/tree/9351bc2d84b42442ad988038d1e94192c1db86a4)。

| 环节 | 原项目 | 本分支 |
| --- | --- | --- |
| 核对资料 | 手填缺失项，整批采用 AI 建议 | 逐条采用、框选复读，并对照冲突值与原文 |
| 改文案与校样 | 编辑完整提示词、预览风格样图 | 在分镜直接改文案，指定校样页，放大对照原图并查看剩余张数 |
| 批量出图 | 按商品查看作品与进度 | 按待确认的环节分组，可接着处理下一件商品 |
| 模型与重试 | 配置默认模型，在工作台处理未确认请求 | 按模型用途分配提供商，小红书任务页可查看调用记录并明确授权重试 |

框选识别和冲突处理已通过模拟接口和浏览器回归。真实商品图的识别率尚未做[同批图片对照实测](docs/detail-experience/five-step-workflow.md#商品资料识别实测)。

## 开发与文档

技术栈为 Next.js、React、TypeScript、Prisma、SQLite 和 Electron。开发前请读 [AGENTS.md](AGENTS.md)。

```bash
npm test
npm run test:detail
npm run lint
```

桌面构建用 `npm run build:desktop`，Windows x64 和 macOS 的 ZIP 分别用 `npm run dist:green` 和 `npm run dist:mac`，解包后用 `npm run smoke:desktop` 验证。[原项目发布流水线](https://github.com/ziguishian/MxPage/blob/9351bc2d84b42442ad988038d1e94192c1db86a4/.github/workflows/desktop-release.yml)

[版本说明](docs/releases/v0.4.1.md) · [源码更新记录](docs/releases/unreleased.md) · [批量翻译](docs/translation-workflow.md) · [数据备份与恢复](docs/data-management.md) · [文档索引](llms.txt)

源码使用 [MIT 许可](LICENSE)。商品素材和生成图片适用各自的素材权利与模型服务条款。
