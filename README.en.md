# MxPage-Pro · AI workspace for e-commerce images

Turn product photos into listing images and detail pages, translate image batches, and create or schedule Xiaohongshu (RED) posts. Projects and progress stay on your device. AI generation uses the model service you configure.

New images for each work are saved directly in one folder under `storage/generated/`. Previously generated images are still available from their projects.

[Download the desktop app](https://github.com/MonochromeCode/MxPage/releases) · [Run from source](#run-from-source) · [Examples](docs/examples/README.md) · [简体中文](README.md)

[![MxPage-Pro detail page workspace with single and batch modes and image upload](docs/screenshots/current/detail-workbench.png)](docs/screenshots/current/detail-workbench.png)

## Main features

Switch between single product and batch creation on the home page. Open translation, Xiaohongshu, projects, and tasks from the sidebar or the mobile navigation.

| Feature | What you can do |
| --- | --- |
| **Product hero images and detail pages** | Upload photos → check product facts → edit page prompts → approve one sample → generate the set. Edit individual images, revisit versions, and export a ZIP or a stitched detail image. |
| **Xiaohongshu posts** | Get an editable topic suggestion. The generated title, caption, and hashtags appear in the same text box. Click Next to create 1–8 images. Fill a Creator Center draft or schedule generation and publication. |
| **Batch image translation** | Translate an image, a set, or a folder into several languages. Each language starts from the original images and can be reviewed and exported separately. |
| **Task center** | Track progress, API calls, and cost. Resume unfinished work using saved results. Requests with uncertain outcomes are never retried automatically. |

**Review before generating the full set.** Compare model numbers, specifications, and small print against the source photos. AI suggestions require your approval. Generate one style sample to check the product, text, and visuals before making the remaining images.

When Chrome is the Windows default, Xiaohongshu autofill opens a tab in your running Chrome and uses its signed-in session. Enable remote debugging at `chrome://inspect/#remote-debugging` and approve the connection prompt. The publish dialog can also open Creator Center for manual publication.

**Schedule creation and publication separately.** Page reloads, topic changes, and scheduled generation fetch current lifestyle topics from Baidu's trending board and avoid recent repeats where possible. The editor shows up to five candidates and supports keyword filtering. Transient Baidu fetch failures are retried up to twice. Submitting a keyword search automatically starts generation from that keyword if trends do not match or are unavailable. Reloading only checks the board. The desktop app can fill a Creator Center draft after you sign in. For the local web app, set `XHS_LOCAL_WEB_PUBLISH=1` in `.env`, restart, and use the loopback address. For scheduled generation, configure a model API key and leave the configured app window open. For scheduled publication, keep the reviewed draft and browser session open. Jobs more than five minutes overdue are skipped.

**Copy follows the task.** Each detail page makes one point. Xiaohongshu captions explain a reason or trade-off the images leave open. Translations preserve the source tone, facts, and warnings. Saved or approved prompts retain their wording.

[Detail pages in five steps](docs/detail-experience/five-step-workflow.md) · [Xiaohongshu guide](docs/xiaohongshu-one-click.md) · [Translation guide](docs/translation-workflow.md) · [Task recovery](docs/global-task-queue.md)

## Xiaohongshu workspace

[![Xiaohongshu editor with topic editing on the left and materials and voice settings on the right](docs/screenshots/current/xiaohongshu-workbench.png)](docs/screenshots/current/xiaohongshu-workbench.png)

[See the mobile dark theme](docs/screenshots/README.md#手机端)

## Install the desktop app

Choose the Windows x64 or Apple silicon Mac package from [GitHub Releases](https://github.com/MonochromeCode/MxPage/releases). The desktop app does not require a separate Node.js installation.

Open **API Configuration** from the avatar menu in the lower-left corner. Enter your model service address and API key, then discover and select the models you need. If no separate text model is selected, text generation uses the image analysis model from the same provider. [Provider compatibility](docs/provider-compatibility.md)

## Run from source

You need Git, Node.js 24, and npm.

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

Copy [.env.example](.env.example) to `.env`, set `APP_SECRET`, then run:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and go to **API Configuration**. Run `npm run prisma:migrate` when upgrading a source installation, too.

## Data and cost

Projects, assets, and progress stay on your device. Images and text needed for model calls are sent to your chosen provider, whose bill determines the actual cost. Use **Settings → Data Management** to back up or restore projects. [Data management](docs/data-management.md) · [Billing guide](docs/api-billing.md)

MxPage-Pro is an independently maintained fork of [MxPage](https://github.com/ziguishian/MxPage) by 灵矩绘境. It uses the [MIT license](LICENSE) and retains compatibility with existing desktop data paths.

Direct model requests allow up to 120 seconds to establish a connection, subject to the request's overall deadline. Model list and provider connection checks allow 120 seconds per attempt and retry timeouts up to five times. Text compatibility probes allow 120 seconds per model. Generation with an uncertain outcome still requires approval to retry. EvoLink can retry reads for an existing image task without submitting it again.

[Screenshots and walkthrough](docs/screenshots/README.md) · [Release notes](docs/releases/v0.4.2.md) · [Contributor guide](AGENTS.md) · [Documentation index](llms.txt)
