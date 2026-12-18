# MxPage · AI 电商图片工作台

用商品照片制作主图和详情页，批量翻译已有图片，或生成小红书图文。制作整套详情页时，先核对商品资料和逐页文案，再确认一张样图。样图满意后，继续生成其余页面。

[源码运行](#源码运行) · [生成案例](#生成案例) · [45 秒操作视频](docs/screenshots/v0.4.1/walkthrough.mp4) · [English](README.en.md)

[![MxPage 从商品照片、逐页策划到整套主图与详情页](docs/mxpage-banner.webp)](docs/screenshots/README.md)

## 可以做什么

| 入口 | 能得到什么 |
| --- | --- |
| 一键详情页 | 每套最多 10 张主图和 20 张详情图。可以只做其中一类，合计至少一张。支持单张修改、历史版本、分图 ZIP 和详情长图 |
| 一键详情页 → 批量生成 | 按商品文件夹提交，每件商品独立保存作品和进度 |
| 详情页翻译 | 上传单张图片、整套详情图或文件夹。每种目标语言独立保存，可对照原图和译图 |
| 小红书图文 | 根据创作要求输出 1–8 张竖版配图，默认 5 张，附标题、正文和标签。排队与生成中的配图显示动态占位 |

平台预设用于调整文案和画面。成品下载后由你发布。

小红书创作可选择内容目的和账号口吻，并补充已核实素材。也可逐条选用已确认商品作品中的事实；发布前会提示出处缺失、与素材不匹配或与近期笔记相似的内容。结果页提醒配图由 AI 生成，并提示按平台发布界面标识。相似度与事实提示仅用于本地编辑核对，不代表平台审核或原创判定。详情页发现内容缺资料时会自动展开内容清单。

## 一套详情页怎么做

1. **上传素材**。加入商品照片和已知规格，选择平台、成稿语言和图片数量。
2. **核对资料**。检查型号、数值和单位，补充已有依据的参数。小字模糊时，可以打开原图并框选重读。发现冲突时，可对照原文选值、手填或跳过。
3. **预览分镜**。需要补齐多视图时，先核对商品角色卡。逐页检查画面和文案，可修改图上文字或编辑完整提示词。
4. **确认样图**。先生成一张，和商品原图对照，检查外观、图中文字和风格。确认后再生成其余页面。
5. **预览与导出**。在手机样机里看整套效果，可修改单张图，也可下载单图、分图 ZIP 或详情长图。

[![台灯案例的上传、逐页策划、样图校对和手机预览](docs/screenshots/v0.4.1/preview.webp)](docs/screenshots/v0.4.1/walkthrough.mp4)

[按步骤查看八张截图](docs/screenshots/README.md) · [V5 详情页工作流](docs/detail-experience/v5-workflow.md)

## 生成案例

[![卧式吸尘器案例，包含整机、集尘盒、软管和地刷](docs/examples/canister-vacuum/preview.jpg)](docs/examples/canister-vacuum/README.md)

卧式吸尘器从一张原图生成了 4 张主图和 8 张详情图。[对照原图和 12 张成品](docs/examples/canister-vacuum/README.md) · [查看八屏详情长图](docs/examples/canister-vacuum/detail-long.jpg)

[折臂台灯](docs/examples/v0.4.1/lamp/README.md) · [月牙斜挎包](docs/examples/v0.4.1/bag/README.md) · [头戴式耳机](docs/examples/v0.4.1/headphones/README.md) · [机械厨房计时器](docs/examples/v0.4.1/timer/README.md) · [全部案例与往期存档](docs/examples/README.md)

## 源码运行

需要 Git、Node.js 24 和 npm。

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

复制 `.env.example` 为 `.env`。Windows PowerShell 用 `Copy-Item .env.example .env`，macOS 和 Linux 用 `cp .env.example .env`。在 `.env` 中设置自己的 `APP_SECRET`，然后运行以下命令。

```bash
npm run prisma:generate
npm run prisma:migrate
npm run docs:sync
npm run dev
```

打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)，从左下角头像进入「API 配置」，填写模型服务地址和 API Key，探测模型目录后为文本、识图、生图和编辑选择默认模型。[服务兼容说明](docs/provider-compatibility.md) · [接口实测范围](docs/provider-live-acceptance.md)

默认数据库路径是 `prisma/dev.db`，素材保存在 `storage/`。路径和部署选项见 [`.env.example`](.env.example)。

## 与原项目对比

在资料核对页，缺失字段显示为“请填写字段名”，冲突项直接列出可采用的候选值。旧任务中的问句也会转换为简短提示。

本仓库是灵矩绘境开发的 [MxPage](https://github.com/ziguishian/MxPage) 的分支。以下以[原项目提交 `9351bc2`](https://github.com/ziguishian/MxPage/tree/9351bc2d84b42442ad988038d1e94192c1db86a4)为基准。该版本已有五步出图、提示词确认和样图预览。

| 环节 | 本分支增加的操作 |
| --- | --- |
| 核对商品资料 | 逐条采用建议，框选原图复读，并排查看冲突值和出处。可用自己的 Brave Search API Key 查找同型号参数，确认后才用于策划 |
| 逐页改稿与校样 | 在分镜里直接改图上文案，选择先校样的页面，放大对照原图，查看确认后还需生成的张数 |
| 批量出图 | 按资料、提示词和样图的确认环节查看待办，可接着处理下一件商品 |
| 模型配置与重试 | 按用途分配提供商及模型。小红书任务页可直接查看调用记录，并明确授权重试结果未确认的请求 |

[商品资料识别实测与本地评估器](docs/detail-experience/five-step-workflow.md#商品资料识别实测) · [本分支更新记录](docs/releases/unreleased.md) · [v0.4.1 版本说明](docs/releases/v0.4.1.md)

## 常见问题

- **调用费用怎么看？** 应用会显示 API 用量和人民币费用估算，实际费用以服务商账单为准。[计费说明](docs/api-billing.md)
- **超时后怎么继续？** 在任务页查看调用记录。恢复会复用已保存的进度；有上游任务编号时继续查询。结果未确认的请求需要你明确授权才会重发。[任务队列](docs/global-task-queue.md) · [历史 V4 恢复规则](docs/workflow-v4-reliability.md)
- **图片和密钥存在哪里？** 作品可以存本地。模型调用时，所需图片和描述会发给你配置的服务商。API Key 保存在当前浏览器，请求时提供给本地服务。桌面版的数据位于 Windows 的 `%APPDATA%/MxPage/` 或 Mac 的 `~/Library/Application Support/MxPage/`。[备份与恢复](docs/data-management.md)

## 开发与测试

项目使用 Next.js 14、React 18、TypeScript、Prisma/SQLite 和 Electron。开发前请读 [AGENTS.md](AGENTS.md)。

```bash
npm test                 # 隔离测试，不调用付费模型
npm run test:detail      # 重点检查 V4 和 V5 工作流及恢复
npm run lint
```

桌面构建使用独立的 `.next-desktop`。Windows x64 ZIP 用 `npm run dist:green`，Apple 芯片 Mac 的 DMG 和 ZIP 用 `npm run dist:mac`。解包后用 `npm run smoke:desktop` 验证。

[批量翻译](docs/translation-workflow.md) · [浏览器回归](docs/browser-regression.md) · [文档索引](llms.txt)

反馈请附版本、复现步骤与脱敏错误。源码使用 [MIT 许可](LICENSE)，商品素材及生成图片适用各自的素材权利与模型服务条款。

## 后续计划

- **参考详情页分析**。从截图或公开链接提取内容结构、卖点和视觉风格，辅助策划自己的商品详情页。
- **提示词仓库**。收录电商摄影、品牌设计和海报排版提示词，支持浏览、搜索、复制和分享。
