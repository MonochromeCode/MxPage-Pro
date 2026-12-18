# MxPage-Pro · AI 电商图片工作台

新生成的商品文案、小红书图文、策划说明和翻译默认遵循统一自然写作规则：少套话、少重复，保留账号或品牌语气，不编造亲历和来源。小红书发布核对与详情页提示词预览会标出部分空泛表达，供手动修改；参数、限定、原文证据和已确认成稿优先保留。详见 [自然文案调研与规则](docs/natural-writing-research-2026-12-18.md)。

小红书发布弹窗会检查正在编辑的标题、正文和话题。文案按作品保存在当前浏览器，可在刷新后恢复，也可恢复生成初稿。刷新后需要重新准备和确认发布。

任务中心的“等你处理”没有时间或条数上限；“已结束”可以按名称和任务类型搜索、翻页。展开图片记录可分别查看当前图片保存时间、任务回执和恢复状态，以及最近 5000 条全局调用日志中匹配的接口记录。接口返回金额与估算金额分别标记；失败或中断也可能计费。查看记录不会重新生成图片，重试仍需原有确认。

用商品照片制作电商主图和详情页、把已有商品图翻译成其他语言，或生成小红书图文。作品和任务保存在本机；AI 处理会使用你配置的模型服务。

[源码运行](#源码运行) · [生成案例](#生成案例) · [操作视频](docs/screenshots/v0.4.1/walkthrough.mp4) · [English](README.en.md)

[![MxPage-Pro 从商品照片、逐页策划到整套主图与详情页](docs/mxpage-banner.webp)](docs/screenshots/README.md)

## 能做什么

| 功能 | 适合的任务 | 主要结果 |
| --- | --- | --- |
| 商品主图与详情页 | 用商品原图和已知资料制作商品图片 | 每套可生成 0–10 张主图、0–20 张详情图，至少选择一张；支持逐张修改、历史版本、ZIP 和详情长图 |
| 小红书图文 | 按创作要求制作一篇图文笔记 | 1–8 张竖版配图，默认 5 张；附标题、正文和标签，可选参考图、内容目的、账号口吻和已核实素材 |
| 图片翻译 | 翻译单张商品图、整套图片或文件夹 | 支持多种目标语言，原图与译图对照，并按语言下载图片包或长图 |
| 文件夹批量处理 | 批量生成商品图或翻译商品图片 | 各商品或语言分别保存进度和结果，任务中断后可继续未完成部分 |

## 制作详情页

新建商品详情任务按五步推进：

1. **上传素材**：添加商品原图和已知规格，选择平台、图片语言及主图/详情图数量。
2. **核对资料**：查看识别到的型号、数值和单位。可打开原图框选小字复读；资料有冲突时比较出处、手动填写或跳过。补充建议需要逐条采纳，未知内容不会自动变成已确认事实。也可选用自己的 Brave Search API Key 查询同型号参数；搜索只发送你填写的商品名称和（如有）完整型号，结果需确认后才会用于策划。资料缺漏时，页面会展开待补内容清单。
3. **预览多视图和提示词**：必要时先确认商品角色卡，再检查每页画面方案与完整提示词。可以修改图上文案或提示词。
4. **确认一张样图**：生成一张详情风格图；只有主图的任务则生成一张主图。对照原图检查商品外观、文字和风格，确认后才生成其余图片。
5. **查看和导出**：在手机预览中浏览整套结果，可单张修改或下载，也可导出分图 ZIP 和详情长图。

新建 V5.4 任务由图像模型直接生成图文，不使用固定字号、坐标或本地文字覆盖。历史任务仍按创建时保存的工作流和提示词继续。样图确认用于放行后续生成，不代表系统自动验证了商品事实或成图质量；发布前请自行核对。

[五步操作截图与视频](docs/screenshots/README.md) · [V5.4 详情页工作流](docs/detail-experience/five-step-workflow.md)

## 制作小红书图文

打开「小红书」新建页会看到一个参考小红书公开趋势、可编辑的选题。可以直接修改、点「换个选题」，或点「打开上次作品」继续已有任务。已核实素材默认留空，也可以从已确认的商品作品中选择有出处的事实。最多可加入 4 张参考图，并指定配图张数、风格、人群、语气和语言。点击「一键生成图文」后才开始生成。

生成后可复制文案、查看配图和下载图片包。结果页会提示缺少出处或与素材不符的文案，最多对照最近 100 篇笔记、展示 3 条相似提示，并提醒发布时按平台要求标识 AI 生成配图。

桌面版默认提供「发布到小红书」。本机网页版可在 `.env` 加入 `XHS_LOCAL_WEB_PUBLISH=1`，重启后通过 `http://127.0.0.1:3000` 使用。发布弹窗可编辑标题、正文和话题，再将文案和配图填入独立浏览器的创作中心。首次使用需手动登录。系统逐个选择同名话题，无法确认添加时会停止自动提交。核对草稿后，回到弹窗点击「确认发布」。提交结果不明确时，请先到账号主页核实。

[小红书创作说明](docs/xiaohongshu-one-click.md)

## 翻译已有商品图

进入「详情页翻译」，可上传一张图片、多张组成的一套，或选择文件夹并预览分组。可以从 10 种目标语言中一次选择多种；每种语言都直接从原图翻译并独立保存。结果页显示上传和逐图进度，支持原图对照、长页预览、ZIP 和长图导出。

停止或中断后，继续操作会处理尚未开始的图片；结果未确认的请求不会自动重新发送，需要你明确选择重试。翻译文字和模糊小字仍应人工核对。

[批量翻译说明](docs/translation-workflow.md)

## 运行和配置

### 从源码运行

需要 Git、Node.js 24 和 npm：

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

复制 .env.example 为 .env，设置自己的 APP_SECRET，然后初始化并启动：

```bash
npm run prisma:generate
npm run prisma:migrate
npm run docs:sync
npm run dev
```

Windows PowerShell 复制配置文件可用 Copy-Item .env.example .env；macOS 或 Linux 可用 cp .env.example .env。打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)，从左下角头像进入「API 配置」，填写模型服务地址和 API Key，探测可用模型，并按文本、识图、生图和图片编辑用途设置模型。

[服务兼容说明](docs/provider-compatibility.md) · [已实测的接口范围](docs/provider-live-acceptance.md)

### 桌面版和本地数据

Windows x64 和 Apple 芯片 Mac 提供桌面安装包及压缩包，可从 [GitHub Releases](https://github.com/MonochromeCode/MxPage/releases/latest) 查看当前发布文件。桌面版不需要单独安装 Node.js。已有安装的数据继续使用 Windows 的 %APPDATA%/MxPage/ 或 macOS 的 ~/Library/Application Support/MxPage/ 目录。

源码默认把数据库放在 prisma/dev.db，把素材放在 storage/；部署和路径选项见 [.env.example](.env.example)。设置中的「数据管理」支持本机备份、校验并预览恢复、回收站还原。备份不会自动上传到云端，请另存到其他磁盘。

## 费用、隐私与任务恢复

- API 用量和人民币费用是估算，实际费用以模型服务商账单为准。[计费说明](docs/api-billing.md)
- API Key 保存在当前浏览器的配置中，请求时交给本地服务。调用模型需要的商品图片和文字会发送给你选定的服务商；本地部署不代表离线推理。
- 任务会保存进度，恢复时复用已有结果并继续未完成部分。结果不确定的请求可能已经计费，系统不会自动重发；需要重试时由你明确操作。[任务队列](docs/global-task-queue.md) · [V4 恢复规则](docs/workflow-v4-reliability.md)
- V4 任务队列区分找回原图、授权重试和单张补图。单张补图保存后，队列会重新计算整套进度。
- 同一张图同时只接受一个生成或重绘任务。自动发布小红书前会重新核对创作中心的标题、正文、话题和配图顺序；草稿发生变化时需要重新准备。
- 删除作品会先移入回收站。备份与恢复只补回缺少的作品数据，不替换整库，也不导入浏览器中的模型密钥和设置。[数据管理说明](docs/data-management.md)

## 生成案例

[![卧式吸尘器案例，包含整机、集尘盒、软管和地刷](docs/examples/canister-vacuum/preview.jpg)](docs/examples/canister-vacuum/README.md)

卧式吸尘器从一张原图生成了 4 张主图和 8 张详情图。[查看原图与成品](docs/examples/canister-vacuum/README.md) · [查看八屏详情长图](docs/examples/canister-vacuum/detail-long.jpg)

[折臂台灯](docs/examples/v0.4.1/lamp/README.md) · [月牙斜挎包](docs/examples/v0.4.1/bag/README.md) · [头戴式耳机](docs/examples/v0.4.1/headphones/README.md) · [机械厨房计时器](docs/examples/v0.4.1/timer/README.md) · [全部案例](docs/examples/README.md)

## 与原版 MxPage 的关系

MxPage-Pro 是基于灵矩绘境开源项目 [MxPage](https://github.com/ziguishian/MxPage) 建立的独立分支，由 [MonochromeCode/MxPage](https://github.com/MonochromeCode/MxPage) 单独维护，使用独立的产品名称、代码仓库和发布文件。原版项目仍由灵矩绘境维护。本分支沿用原项目的基础能力，并持续单独改进资料核对、详情页策划、小红书创作和任务恢复；已有桌面用户数据目录保持兼容。

[本分支更新记录](docs/releases/unreleased.md) · [原版基准说明](https://github.com/ziguishian/MxPage/tree/9351bc2d84b42442ad988038d1e94192c1db86a4)

## 开发与反馈

项目使用 Next.js 14、React 18、TypeScript、Prisma/SQLite 和 Electron。开发前请读 [AGENTS.md](AGENTS.md)。自动化测试使用隔离数据和模拟模型服务，不会替代真实商品样图的人工验收。商品识别可用本地评估器对比人工标注结果；示例数据为合成样本，不代表识别准确率。

```bash
npm test
npm run test:detail
npm run lint
```

评估器示例命令：node scripts/evaluate-product-analysis.cjs tests/fixtures/product-analysis-evaluation.example.json。该文件为合成样本，不代表识别准确率。Windows x64 桌面 ZIP 可用 npm run dist:green 构建；Apple 芯片 Mac 的 DMG 和 ZIP 使用 npm run dist:mac。解包后用 npm run smoke:desktop 检查本地启动。[浏览器回归说明](docs/browser-regression.md) · [文档索引](llms.txt)

源码使用 [MIT 许可](LICENSE)。商品素材及生成图片受各自素材权利和模型服务条款约束。反馈问题时请附版本、复现步骤和脱敏错误。
