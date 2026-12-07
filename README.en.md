# MxPage · AI workspace for e-commerce images

**Turn product photos into hero images and detail pages, translate existing images, or create Xiaohongshu posts.** MxPage runs locally and is designed for e-commerce teams, cross-border sellers, and designers. Check the product facts, edit the copy for each image, and approve one style proof before generating the rest.

[Desktop downloads](#desktop-downloads) · [Source setup](#source-setup) · [Generated examples](#generated-examples) · [45-second walkthrough](docs/screenshots/v0.4.1/walkthrough.mp4) · [简体中文](README.md)

[![MxPage from a product photo to a storyboard and a complete image set](docs/mxpage-banner.webp)](docs/screenshots/README.md)

## What you can make

| Task | How it works |
| --- | --- |
| Create a product listing image set | Upload one or more references, then choose a platform, a copy language, and the number of hero and detail images. Review the result in a phone preview |
| Generate sets for several products | Upload products in separate folders. Each product has its own project and progress. Step-based queues show which items need review |
| Translate existing product images | Upload an image, a set, or a folder. Select one or more target languages and compare each saved translation with the originals |
| Create a Xiaohongshu / RED post | Enter a topic, source material, and a style. Generate 1–8 portrait cards with a title, caption, and tags |
| Edit and export images | Edit individual images and keep earlier versions. Download single images, a ZIP of the set, or a stitched detail image |

A product detail task supports up to **10 hero images and 20 detail images**. You can also generate either type by itself. Platform settings guide the images and copy. Download the result to publish it yourself.

## The five-step workflow

1. **Upload source material.** Add product photos, confirmed specifications, or manuals and select the image counts.
2. **Review product facts.** Check model numbers, values, and units. For small print, open the original photo and select the area to reread. When sources disagree, compare the original wording, choose a value, enter one, or skip the field.
3. **Review the storyboard.** Edit the text that will appear on each image or revise the full prompt. For a product shown from one angle, review the multi-view reference first.
4. **Approve a style proof.** Generate one image first and compare it with the source photo. Check the appearance, copy, and style before generating the rest.
5. **Preview and export.** Review the set in a phone mockup, revise individual images if needed, and download the image ZIP or stitched detail image.

[Open the screenshots and walkthrough](docs/screenshots/README.md)

## Generated examples

[![Canister vacuum example showing the vacuum, dust bin, hose, and floor head](docs/examples/canister-vacuum/preview.jpg)](docs/examples/canister-vacuum/README.md)

The **canister vacuum** case started from one source photo and produced four hero images and eight detail images. Compare the source photo with the finished views of the cleaning components and the vacuum in use, or open the [eight-panel detail image](docs/examples/canister-vacuum/detail-long.jpg).

Explore the [desk lamp](docs/examples/v0.4.1/lamp/README.md), [crescent crossbody bag](docs/examples/v0.4.1/bag/README.md), and [over-ear headphones](docs/examples/v0.4.1/headphones/README.md), or browse the [full example gallery](docs/examples/README.md).

## Desktop downloads

- **Ready-to-install packages.** The [original project's v0.4.1 release](https://github.com/ziguishian/MxPage/releases/tag/v0.4.1) provides Windows x64 and Apple Silicon Mac installers and portable ZIPs. Intel Macs can use the [archived v0.3.2 package](https://github.com/ziguishian/MxPage/releases/tag/v0.3.2).
- **This fork's features.** Follow the source setup below.

Open **API Configuration** from the menu in the lower-left corner. Enter your provider URL and API key, refresh the catalog, and select models for text, vision, image generation, and editing. Each role can use a different provider. See [provider compatibility](docs/provider-compatibility.md) and the [live acceptance record](docs/provider-live-acceptance.md).

Your provider determines the cost of model requests. You can store projects locally, and the app sends the inputs needed for recognition and generation to the configured model provider. Resuming uses saved results and requires confirmation before resending a request with an uncertain outcome. [Billing](docs/api-billing.md) · [Recovery](docs/workflow-v4-reliability.md)

## Source setup

Install Git, **Node.js 24**, and npm.

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

Copy `.env.example` to `.env` with `Copy-Item .env.example .env` in Windows PowerShell or `cp .env.example .env` on macOS or Linux. Set your own `APP_SECRET`, then run these commands.

```bash
npm run prisma:generate
npm run prisma:migrate
npm run docs:sync
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Projects use a local SQLite database by default, and image assets go into `storage/`. Configure both paths in `.env`.

## Comparison with the original project

**Lingju Huijing (灵矩绘境)** developed MxPage. This repository is a fork of [ziguishian/MxPage](https://github.com/ziguishian/MxPage), compared here with [upstream commit `9351bc2`](https://github.com/ziguishian/MxPage/tree/9351bc2d84b42442ad988038d1e94192c1db86a4).

| Task | Original project | This fork |
| --- | --- | --- |
| Review product facts | Fill gaps by hand and adopt AI suggestions as a group | Adopt individual suggestions, reread selected regions, and compare conflicting values with the original wording |
| Edit copy and approve a proof | Edit full prompts and preview a style proof | Edit copy in the storyboard, choose which page to proof, zoom in beside an original photo, and check how many images remain |
| Review a product batch | Open individual product projects and track progress | Group pending items by review step and continue to the next product |
| Configure models and retry | Assign default models and handle uncertain requests in the workspace | Assign providers by model role and open the API log or authorize a retry from the Xiaohongshu task page |

Mock-provider and browser tests cover regional rereads and conflict handling. A [side-by-side accuracy test on real product photos](docs/detail-experience/five-step-workflow.md#商品资料识别实测) is still pending.

## Development and documentation

MxPage uses Next.js, React, TypeScript, Prisma, SQLite, and Electron. See [AGENTS.md](AGENTS.md) for development guidelines.

```bash
npm test
npm run test:detail
npm run lint
```

Run `npm run build:desktop` to prepare a desktop build. Build Windows x64 or macOS ZIPs with `npm run dist:green` or `npm run dist:mac`, then check the unpacked package with `npm run smoke:desktop`. [Original release pipeline](https://github.com/ziguishian/MxPage/blob/9351bc2d84b42442ad988038d1e94192c1db86a4/.github/workflows/desktop-release.yml)

[Release notes](docs/releases/v0.4.1.md) · [Source changelog](docs/releases/unreleased.md) · [Batch translation](docs/translation-workflow.md) · [Backup and restore](docs/data-management.md) · [Documentation index](llms.txt)

The source is available under the [MIT license](LICENSE). Product assets and generated images are subject to their applicable rights and provider terms.
