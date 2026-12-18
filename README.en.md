# MxPage-Pro · AI e-commerce image workspace

New product copy, Xiaohongshu posts, planning explanations and translations share a natural-writing policy: remove filler and repetition, preserve the brand or account voice, and never invent experience or sources. Local editorial hints appear in Xiaohongshu checks and detail-page prompt previews without rewriting or blocking approval. Facts, qualifiers, source evidence and approved wording take priority. See [research and implementation](docs/natural-writing-research-2026-12-18.md).

The Xiaohongshu publish dialog checks the title, body and tags as you edit. It saves the copy per project in the current browser and offers a reset to the generated draft. Reloading requires preparing the creator draft and confirming again.

The task center keeps all action-needed jobs regardless of age. Finished history supports name search, type filters and pagination. Per-image history shows when the current image was saved, whether task records contain a receipt, and what recovery options are available. It lists matching calls from the latest 5,000 usage logs separately, including response status, duration and provider or estimated USD cost. Failed calls can incur charges; viewing history never starts generation or authorizes retries.

Create e-commerce hero images and detail pages from product photos, translate existing product images, or make Xiaohongshu (RED) posts. Projects and tasks are stored locally; AI processing uses the model service you configure.

[Source setup](#run-and-configure) · [Examples](#examples) · [Walkthrough](docs/screenshots/v0.4.1/walkthrough.mp4) · [简体中文](README.md)

[![MxPage-Pro workflow from product photos through planning to a full set of hero images and detail pages](docs/mxpage-banner.webp)](docs/screenshots/README.md)

## What it does

| Feature | Use it for | Main output |
| --- | --- | --- |
| Product hero and detail images | Build a product image set from source photos and known facts | 0–10 hero images and 0–20 detail images per set, with at least one image selected; edit individual images, keep versions, and export a ZIP or stitched detail image |
| Xiaohongshu (RED) posts | Create an illustrated post from a brief | 1–8 portrait cards, five by default; title, caption and hashtags; optional references, content goal, account voice and verified source notes |
| Image translation | Translate one product image, a set or a folder | Multiple target languages, original/result comparison, and language-specific ZIP or stitched image exports |
| Folder batches | Process several products or translate several image sets | Separate progress and results for each product or language, with recovery for unfinished work |

## Make a product detail page

New commerce tasks move through five steps:

1. **Upload references:** add product photos and known specifications, then choose a platform, image language and image counts.
2. **Review product facts:** check recognized model numbers, values and units. Open a source photo and select small print to reread it. Compare conflicting sources, enter a value yourself or skip it. Supplemental suggestions require your individual approval; unknown information is not silently treated as confirmed fact. You can optionally use your own Brave Search API key to look up a matching model; only the product name and (if provided) full model number you enter are searched, and results remain suggestions until you approve them. Missing information also opens a checklist of details to fill in.
3. **Preview views and prompts:** review the product identity card when needed, then check each page’s visual plan and complete prompt. Edit the on-image copy or prompt.
4. **Approve one sample:** generate one detail style image, or one hero image for a hero-only task. Compare it with the source and check the product, text and style. Approve it before releasing the remaining images.
5. **Review and export:** browse the set in a phone preview, edit or download individual images, or export a ZIP or stitched detail image.

New V5.4 tasks use an image model to generate text and visuals together, without fixed font sizes, coordinates or local text overlays. Historical tasks continue with their saved workflow and prompts. Sample approval releases later generation; it does not automatically verify product facts or image quality. Review the output before publishing.

[Five-step screenshots and walkthrough](docs/screenshots/README.md) · [V5.4 detail workflow](docs/detail-experience/five-step-workflow.md)

## Create a Xiaohongshu post

The **Xiaohongshu** new-post page suggests an editable topic inspired by published Xiaohongshu trends. Pick another topic or open your last project from the same page. Verified source notes start empty, and you can add facts from completed product projects while retaining their sources. Add up to four reference images and specify card count, style, audience, tone or language. Generation starts when you click the generate button.

The result page offers copy and image downloads, flags missing or mismatched sources, and shows up to three similar matches from the last 100 posts. It also reminds you to label AI-generated artwork when publishing.

The desktop app includes a publishing dialog. For the local web app, add `XHS_LOCAL_WEB_PUBLISH=1` to `.env`, restart, and open `http://127.0.0.1:3000`. Edit the title, caption and topics in the dialog, then fill the draft and images into the creator center in a separate browser profile. Sign in there on first use. The app selects exact topic matches and pauses if it cannot verify one. Review the draft before confirming publication. If the outcome is unclear, check your account before retrying.

[Xiaohongshu guide](docs/xiaohongshu-one-click.md)

## Translate existing product images

Open **Image Translation** to upload one image, a set, or a folder and preview its grouping. You can select multiple target languages from the ten available languages at once. Every language is translated directly from the original and saved separately. The result page shows upload and per-image progress, with original comparison, long-page preview, ZIP and stitched-image exports.

After stopping or interruption, resume processes images that have not started. Requests with uncertain outcomes are not automatically sent again; choose retry explicitly. Review translated text and small or blurry print yourself.

[Batch translation guide](docs/translation-workflow.md)

## Run and configure

### Run from source

You need Git, Node.js 24 and npm:

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

Copy .env.example to .env and set your own APP_SECRET, then initialize and start the app:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run docs:sync
npm run dev
```

Use Copy-Item .env.example .env in Windows PowerShell, or cp .env.example .env on macOS or Linux. Open [http://127.0.0.1:3000](http://127.0.0.1:3000), open **API Configuration** from the avatar menu in the lower-left corner, and enter your model service endpoint and API key. Discover available models, then set defaults for text, vision, image generation and image editing.

[Provider compatibility](docs/provider-compatibility.md) · [Live API coverage](docs/provider-live-acceptance.md)

### Desktop app and local data

Windows x64 and Apple silicon Macs have desktop installers and archives in [GitHub Releases](https://github.com/MonochromeCode/MxPage/releases/latest). The desktop app does not require a separate Node.js installation. Existing data stays in %APPDATA%/MxPage/ on Windows or ~/Library/Application Support/MxPage/ on macOS.

For source installs, the default database is prisma/dev.db and assets are stored in storage/. See [.env.example](.env.example) for deployment and path options. **Settings → Data Management** supports local backups, checked recovery previews and recycle-bin restoration. Backups are not uploaded automatically; copy them to another drive for safekeeping.

## Cost, privacy and recovery

- API usage and CNY cost are estimates; the model provider’s bill is authoritative. [Billing guide](docs/api-billing.md)
- API keys are kept in the current browser configuration and supplied to the local service with each request. Product images and text needed for model calls are sent to the provider you choose. Local hosting does not mean offline inference.
- Tasks save progress. Resume reuses saved results and continues unfinished work. A request with an uncertain outcome may already have been billed, so the app will not resend it automatically; you choose whether to retry. [Task queue](docs/global-task-queue.md) · [V4 recovery rules](docs/workflow-v4-reliability.md)
- The V4 queue distinguishes recovering an existing image, authorizing a retry, and regenerating one missing image. Saving a replacement updates the overall progress.
- A page image accepts only one generation or redraw task at a time. Xiaohongshu submission rechecks the creator draft's title, body, topics, and image order; changes require preparing the draft again.
- Deleted projects go to the recycle bin. Backup recovery adds missing project data; it does not replace the database or import browser model keys and settings. [Data management](docs/data-management.md)

## Examples

[![Canister vacuum example showing the appliance, dust bin, hose and floor brush](docs/examples/canister-vacuum/preview.jpg)](docs/examples/canister-vacuum/README.md)

One source photo produced 4 hero images and 8 detail images. [See the source and outputs](docs/examples/canister-vacuum/README.md) · [View the eight-panel detail image](docs/examples/canister-vacuum/detail-long.jpg)

[Articulated lamp](docs/examples/v0.4.1/lamp/README.md) · [Crescent crossbody bag](docs/examples/v0.4.1/bag/README.md) · [Over-ear headphones](docs/examples/v0.4.1/headphones/README.md) · [Kitchen timer](docs/examples/v0.4.1/timer/README.md) · [Full gallery](docs/examples/README.md)

## Relationship to the original MxPage

MxPage-Pro is an independently maintained fork of [MxPage](https://github.com/ziguishian/MxPage), an open-source project by 灵矩绘境. This fork is maintained at [MonochromeCode/MxPage](https://github.com/MonochromeCode/MxPage) with its own product name, repository and release files. The original project remains maintained by 灵矩绘境. This fork builds on its foundations and continues separate improvements to product fact review, detail-page planning, Xiaohongshu creation and task recovery. Existing desktop data paths remain compatible.

[Changes in this fork](docs/releases/unreleased.md) · [Original project baseline](https://github.com/ziguishian/MxPage/tree/9351bc2d84b42442ad988038d1e94192c1db86a4)

## Development and feedback

The project uses Next.js 14, React 18, TypeScript, Prisma/SQLite and Electron. Read [AGENTS.md](AGENTS.md) before contributing. Automated tests use isolated data and mock model services; they do not replace human review of images generated from real products. Product recognition can be evaluated locally against human-labeled examples; the sample fixture is synthetic and does not claim an accuracy score.

```bash
npm test
npm run test:detail
npm run lint
```

Example evaluation command: node scripts/evaluate-product-analysis.cjs tests/fixtures/product-analysis-evaluation.example.json. The fixture is synthetic and does not claim an accuracy score. Build a Windows x64 desktop ZIP with npm run dist:green, or an Apple silicon Mac DMG and ZIP with npm run dist:mac. Check an unpacked build with npm run smoke:desktop. [Browser regression guide](docs/browser-regression.md) · [Documentation index](llms.txt)

The source uses the [MIT license](LICENSE). Product assets and generated images remain subject to their respective rights and model service terms. When reporting an issue, include the version, reproduction steps and a redacted error.
