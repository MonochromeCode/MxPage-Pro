# MxPage-Pro · AI 电商图片工作台

用商品照片制作主图和详情页，批量翻译商品图，也能生成小红书图文并预约发布。作品和进度保存在本机，AI 生成使用你配置的模型服务。

同一个作品的新生成图片会直接保存在 `storage/generated/` 下的同一个作品文件夹里。以前生成的图片仍可从作品中打开。

[下载桌面版](https://github.com/MonochromeCode/MxPage/releases) · [源码运行](#源码运行) · [生成案例](docs/examples/README.md) · [English](README.en.md)

[![MxPage-Pro 商品详情页工作台：单商品与批量切换、上传素材](docs/screenshots/current/detail-workbench.png)](docs/screenshots/current/detail-workbench.png)

## 主要功能

首页可直接切换单商品和批量生成。侧栏可打开翻译、小红书、作品和任务中心；手机上同样可以从顶部导航切换。

| 功能 | 能做什么 |
| --- | --- |
| **商品主图与详情页** | 上传原图 → 核对商品资料 → 编辑逐页提示词 → 确认一张样图 → 生成整套。支持单张修改、历史版本、ZIP 和详情长图导出。 |
| **小红书图文** | 自动推荐可编辑的选题，把生成的标题、正文和话题填入「你想发什么？」框，点「下一步」再生成 1–8 张配图。支持填入创作中心、定时生成和预约发布。 |
| **批量图片翻译** | 支持单图、整套或文件夹，一次选择多种目标语言。每种语言都从原图翻译，可对照检查并分别导出。 |
| **任务中心** | 跟踪单张进度、调用记录和费用，继续未完成部分。已保存的结果会复用，结果不明的请求不会自动重发。 |

**先核对，再批量生成。** 商品型号、规格和小字可对照原图确认；AI 补充内容只是建议。详情页先生成一张样图，方便你检查商品外观、文字和风格，再决定是否生成剩余图片。

Windows 默认浏览器为 Chrome 时，小红书自动填稿可沿用已打开的 Chrome 和登录状态。先在 `chrome://inspect/#remote-debugging` 开启远程调试，再允许 Chrome 的连接请求。「用系统浏览器打开」可进入创作中心手动发布。

**小红书选题和发布可分开安排。** 刷新创作页、点「换个选题」或到达预约时间时，都会从百度热搜获取适合讨论的生活话题，尽量避开近期重复。创作页会列出最多五条候选，也可按关键词搜索。百度热搜遇到临时网络错误时最多自动重试两次。手动搜索关键词后，没有匹配热点或热搜暂时不可用时会自动按关键词生成文案；刷新页面只查热榜。桌面版可填入创作中心，首次需登录；网页版可在 `.env` 中设置 `XHS_LOCAL_WEB_PUBLISH=1`，重启后从本机地址使用。预约生成时需配置模型 API Key，并让已配置的应用窗口保持打开；预约发布需保留已核对的草稿和登录会话。错过超过 5 分钟的预约不会补跑。

**文案按用途写。** 详情页每页讲清一件事；小红书正文补充配图没说清的原因或取舍；翻译保留原图的语气、数据和警示。保存或确认过的提示词仍按原文使用。

[详情页五步教程](docs/detail-experience/five-step-workflow.md) · [小红书指南](docs/xiaohongshu-one-click.md) · [翻译指南](docs/translation-workflow.md) · [任务恢复](docs/global-task-queue.md)

## 小红书创作页

[![小红书创作页：左侧编辑选题，右侧设置文案口吻和素材](docs/screenshots/current/xiaohongshu-workbench.png)](docs/screenshots/current/xiaohongshu-workbench.png)

[查看手机端深色模式](docs/screenshots/README.md#手机端)

## 下载安装

打开 [GitHub Releases](https://github.com/MonochromeCode/MxPage/releases)，选择 Windows x64 安装包或 Apple 芯片 Mac 版本。桌面版无需另外安装 Node.js。

启动后，在左下角头像菜单打开「API 配置」，填写模型服务地址和 API Key，探测并选择所需模型。未单独指定文本生成模型时，使用同一服务的图像识别模型。 [服务兼容说明](docs/provider-compatibility.md)

## 源码运行

需要 Git、Node.js 24 和 npm。

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

把 [.env.example](.env.example) 复制为 `.env`，设置 `APP_SECRET`，然后运行：

```bash
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)，进入「API 配置」。源码升级后也要运行 `npm run prisma:migrate`。

## 数据与费用

作品、素材和进度保存在本机；模型调用所需的图片与文字会发给你配置的服务商，费用以服务商账单为准。可在「设置 → 数据管理」备份或找回作品。[数据管理](docs/data-management.md) · [计费说明](docs/api-billing.md)

MxPage-Pro 是灵矩绘境开源项目 [MxPage](https://github.com/ziguishian/MxPage) 的独立维护分支，使用 [MIT 许可](LICENSE)，兼容已有桌面数据目录。

直连模型服务时，建立连接最多等待 120 秒，仍受单次请求的总时限约束。读取模型列表和测试服务连接每轮最多等待 120 秒，超时后最多自动重试 5 次。文本兼容性探测每个模型最多等待 120 秒。生成结果未确认时仍需人工确认才能重试。EvoLink 可按原任务编号重查图片，不会重复生图。

[操作截图与视频](docs/screenshots/README.md) · [版本说明](docs/releases/v0.4.2.md) · [开发指南](AGENTS.md) · [文档索引](llms.txt)
