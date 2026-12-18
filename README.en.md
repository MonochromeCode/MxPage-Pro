# MxPage · AI e-commerce image workspace

Turn product photos into hero images and detail pages, translate existing images in batches, or create posts for Xiaohongshu (RED). For a full detail page, review the product facts, edit the copy on each page, and approve one sample before generating the rest.

[Source setup](#source-setup) · [Examples](#generated-examples) · [45-second walkthrough](docs/screenshots/v0.4.1/walkthrough.mp4) · [简体中文](README.md)

[![MxPage workflow from a product photo to a complete set of hero images and detail pages](docs/mxpage-banner.webp)](docs/screenshots/README.md)

## What you can make

| Workspace | Output |
| --- | --- |
| One-click detail page | Up to 10 hero images and 20 detail images per set, with at least one image total. Edit individual images, revisit saved versions, and export a ZIP or a stitched detail image |
| Batch generation | Submit product folders and follow each product as a separate project |
| Image translation | Translate one image, a set, or a folder. Each target language saves separately, with side-by-side comparison |
| Xiaohongshu (RED) | Create 1–8 portrait cards, five by default, with a title, caption, and hashtags. Queued and generating cards show animated placeholders |

Platform presets guide the visuals and copy. Download the finished work and publish it through your own account.

For Xiaohongshu posts, choose a content goal and voice, add verified source notes, or select facts from a previously confirmed product project. Before publishing, local hints flag missing or unmatched sources and text that resembles recent posts. The result page also identifies AI-generated artwork and reminds you to use the platform’s AI-content label when publishing. These hints are editorial aids, not platform moderation or originality judgments. Detail pages with missing information expand the content checklist automatically.

## Make a product detail page

1. **Upload references.** Add product photos and any known specifications. Choose a platform, image language, and image count.
2. **Review product facts.** Check model numbers, values, and units. Open the source photo and select a region to reread small print. If values conflict, compare the sources, enter a value yourself, or skip the field.
3. **Preview the storyboard.** Review the product’s multi-view reference card if the workflow needs one. Then edit the on-image copy or full prompt for each page.
4. **Approve a style sample.** Review one generated image alongside the source photo. Check the product appearance, typography, and layout before generating the rest.
5. **Preview and export.** Review the set in a phone mockup. Edit or download individual images, or export a ZIP or stitched detail image.

[![Lamp project walkthrough showing upload, prompts, style proof, and phone preview](docs/screenshots/v0.4.1/preview.webp)](docs/screenshots/v0.4.1/walkthrough.mp4)

[Eight screenshots and walkthrough](docs/screenshots/README.md) · [V5 detail-page workflow](docs/detail-experience/v5-workflow.md)

## Generated examples

[![Canister vacuum outputs showing the vacuum, dust bin, hose connection, and floor brush](docs/examples/canister-vacuum/preview.jpg)](docs/examples/canister-vacuum/README.md)

One canister vacuum photo became 4 hero images and 8 detail images. [Compare the original with all 12 outputs](docs/examples/canister-vacuum/README.md) · [View the stitched detail page](docs/examples/canister-vacuum/detail-long.jpg)

[Articulated lamp](docs/examples/v0.4.1/lamp/README.md) · [Crescent crossbody bag](docs/examples/v0.4.1/bag/README.md) · [Over-ear headphones](docs/examples/v0.4.1/headphones/README.md) · [Kitchen timer](docs/examples/v0.4.1/timer/README.md) · [Full gallery and archive](docs/examples/README.md)

## Source setup

You’ll need Git, Node.js 24, and npm.

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

Copy `.env.example` to `.env` with `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS or Linux. Set your own `APP_SECRET` in `.env`, then run these commands.

```bash
npm run prisma:generate
npm run prisma:migrate
npm run docs:sync
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and select **API Configuration** (API 配置) from the avatar menu in the lower-left corner. Enter your model service endpoint and API key, check the model catalog, and choose defaults for text, vision, image generation, and editing. [Provider compatibility](docs/provider-compatibility.md) · [Live API check coverage](docs/provider-live-acceptance.md)

By default, the database is at `prisma/dev.db` and assets are in `storage/`. See [`.env.example`](.env.example) for path and deployment options.

## Changes in this fork

The facts review page uses short field prompts such as `Enter model` and lists conflict candidates directly. Legacy question text is shortened when displayed.

This repository is a fork of [MxPage](https://github.com/ziguishian/MxPage), created by 灵矩绘境. The [upstream baseline at commit `9351bc2`](https://github.com/ziguishian/MxPage/tree/9351bc2d84b42442ad988038d1e94192c1db86a4) already supports the five-step workflow, prompt approval, and sample preview.

| Step | What this fork adds |
| --- | --- |
| Product fact review | Adopt suggestions one at a time, reread selected regions, and compare conflicting values and sources. Use your own Brave Search API key to look up specifications for a matching model, then confirm them before planning |
| Copy and style proof | Edit on-image copy in the storyboard, choose which page to proof first, zoom in alongside the original, and see how many images approval will generate |
| Batch generation | Find products waiting on facts, prompts, or sample approval and open the next item |
| Model setup and retries | Assign providers and models by role. Open the API call log and authorize retries of requests with uncertain outcomes from the Xiaohongshu task page |

[Product recognition test coverage](docs/detail-experience/five-step-workflow.md#商品资料识别实测) · [Unreleased source changes](docs/releases/unreleased.md) · [v0.4.1 release notes](docs/releases/v0.4.1.md)

## Frequently asked questions

- **Where can I see model costs?** MxPage shows API usage and cost estimates in CNY. The provider’s bill determines the actual charge. [Billing](docs/api-billing.md)
- **What happens after a timeout?** Check the API call log on the task page. Resume uses saved progress and checks the original upstream task when its ID is available. Resending an unconfirmed request requires your approval. [Task queue](docs/global-task-queue.md) · [Historical V4 recovery](docs/workflow-v4-reliability.md)
- **Where are images and keys stored?** Projects can stay on your machine. Model calls send the required images and descriptions to the provider you configure. Your current browser stores the API key and supplies it to the local server per request. Desktop data is in `%APPDATA%/MxPage/` on Windows or `~/Library/Application Support/MxPage/` on macOS. [Backup and recovery](docs/data-management.md)

## Develop and test

MxPage uses Next.js 14, React 18, TypeScript, Prisma/SQLite, and Electron. Read [AGENTS.md](AGENTS.md) before contributing.

```bash
npm test                 # Isolated tests with no paid model calls
npm run test:detail      # V4 and V5 workflow and recovery tests
npm run lint
```

Desktop builds use `.next-desktop`. Use `npm run dist:green` for a Windows x64 ZIP or `npm run dist:mac` for an Apple silicon DMG and ZIP. Run `npm run smoke:desktop` against the unpacked build.

[Batch translation](docs/translation-workflow.md) · [Browser regression](docs/browser-regression.md) · [Documentation index](llms.txt)

When reporting an issue, include the version, steps to reproduce, and a redacted error. The source uses the [MIT license](LICENSE). Product assets and generated images remain subject to their respective rights and model service terms.

## Planned work

- **Reference-page analysis.** Use a screenshot or public URL to extract content structure, selling points, and visual style for a new product page.
- **Prompt library.** Browse, search, copy, and share prompts for product photography, brand design, and poster layouts.
