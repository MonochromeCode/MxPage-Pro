![MxPage · From a product photo to a storyboard and a complete set of hero images and detail pages](docs/mxpage-banner.webp)

# MxPage · AI e-commerce image workspace

[Original project](https://github.com/ziguishian/MxPage)

## Changelog

**[v0.4.1](docs/releases/v0.4.1.md) · Latest release**

The five-step workflow includes per-page prompt review, a style proof and export. Interrupted storyboards can resume with missing pages, and CloseAI users can save their default image models.

Generation now selects product references per page. Detail pages favor the relevant close-up or view, while generated prompts remove source prefixes such as packaging or image annotations and block internal notes from appearing in the artwork.

Review planned shots side by side, see similar adjacent compositions, and select the page for the first style proof. Prompts use the chosen image language. Batch review groups products by the confirmation they need and links to the next item.

Review and adopt AI suggestions one at a time, with the current and suggested values shown side by side when they conflict. Edit on-image copy directly in the storyboard. Zoom into the style proof alongside an original product photo, check the intended copy, and see how many images approval will generate.

Product recognition checks model numbers, values and units against source photos. Product facts use concise wording and show their sources separately. Open a source photo to zoom in and select small print. The AI reads the selected area and lets you adopt the result. When sources disagree on a field, compare the values and original wording, then pick a value, enter one manually, or skip it.

One-click detail creation asks only about gaps that affect the finished pages. Each field gets one short question. Unreadable fields link to the relevant source image when available, and conflicting values share one card with their sources.

Detail pages, standalone image generation, Xiaohongshu cards and image translation use short labels and concrete statements. The prompts avoid rhetorical questions, speculative wording and filler. Detail-page prompt approval and direct proof regeneration check identifiable on-image copy. Published copy retains sourced specifications, conditions of use and necessary warnings.

Xiaohongshu captions lead with details and keep the user's voice. The Markdown export puts publication copy before the page scripts and skips empty sections.

Product fact review offers optional web search by brand or product name and full model number. Supply a Brave Search API key for in-app results, or search in a browser. The key stays in the request context. AI can suggest missing specifications from matching model excerpts, with the original wording and a source link. Adopt and confirm a suggestion to use it in the detail pages.

Product facts in progress are saved in the current browser and restored after a refresh. Confirm the facts to use them in planning. Recognition results stay attached to their original crop. After changing the selection, return to the last crop or submit the new one. The five-step workspace pauses progress polling while hidden and syncs when you return.

When adjacent image-model detail pages use the same poster layout, the workflow adjusts the product and copy placement on the later page. Resume the current step to reuse an existing plan that stopped at this check.

<details>
<summary>Show earlier releases</summary>

- [v0.4.0](docs/releases/v0.4.0.md) · Five-step image workflow, CloseAI image models and desktop installers.
- [v0.3.3](docs/releases/v0.3.3.md) · Custom storyboard counts, a dedicated prompt review and recovery.
- [v0.3.2](docs/releases/v0.3.2.md) · Updated Xiaohongshu layouts and results gallery.
- [v0.3.1](docs/releases/v0.3.1.md) · A shared prompt approval step before generation.
- [v0.3.0](docs/releases/v0.3.0.md) · Rebuilt detail-page workflow and portable desktop packages.
- [v0.2.0](docs/releases/v0.2.0.md) · Support for up to 10 hero images and 20 detail pages.

</details>

[Vacuum cleaner case study](docs/examples/canister-vacuum/README.md) · [Desktop downloads](#desktop-downloads) · [45-second walkthrough](docs/screenshots/v0.4.1/walkthrough.mp4) · [Source setup](#source-setup) · [FAQ](#frequently-asked-questions) · [简体中文](README.md) · [Unreleased source changes](docs/releases/unreleased.md)

MxPage is an MIT-licensed, locally deployable workspace for product hero images, complete e-commerce detail pages, batch image translation and Xiaohongshu / RED posts.

Built for e-commerce operators, cross-border sellers, designers and self-hosting teams. Start with product reference photos and known facts, generate or edit images, translate existing visuals, then download a ZIP or a stitched detail image. The source is MIT-licensed; model calls use your own API account and are billed separately.

| Task | Entry point | Output |
| --- | --- | --- |
| Product hero images and detail pages | One-click detail page | Images, per-image ZIP and stitched detail image |
| Multiple product sets | Batch mode, grouped by folder | Separate projects and progress per product |
| Translate existing product images | Image translation | Translated images and original/result comparison |
| Xiaohongshu / RED content | Xiaohongshu workspace | 1–8 portrait images, title, caption and hashtags |

New product detail generation uses the **bounded V5 workflow**; existing V4 tasks keep their recovery behavior. Source changes may not be included in published desktop archives; check the matching release notes.

Historical V4 runs retain `detail-page-patterns-v1` and approved prompts. V5 freezes its own industry rules, research modules, prompt versions and local layouts in the existing JSON checkpoints without a database migration.

## Features

Reliability improvements separate failures, uncertain outcomes and pending upstream queries. New single-image/edit/RED operations retain query-only recovery information; documented capabilities constrain UI options while unknown providers retain compatibility.  Recent logs use bounded tail reads and idle pages poll less often. See [scope and acceptance](docs/optimization-acceptance.md). Automated regression uses mocks. Separately authorized CloseAI and EvoLink live checks cover single-product and batch detail images, editing, whole-set and standalone translation, and RED posts; exact models and limits are documented in the [live acceptance record](docs/provider-live-acceptance.md).

Text/vision automatically support Responses, Chat Completions, Anthropic Messages and native Gemini. Images retain standard Images and existing Gemini routes, with documented EvoLink parameter contracts for GPT Image, Seedream, Nano Banana, Qwen Image and other families. Successful routes take priority; per-model protocols and contracts survive task snapshots and catalog refreshes. Detail/translation checkpoints retain upstream task IDs; resuming pending jobs only queries existing results. Business failures never trigger protocol switching or resubmission. Specialized operations and undocumented private APIs have explicit limits; see [compatibility](docs/provider-compatibility.md). Automated verification uses mock providers; separate live checks cover only the models and operations in the [acceptance record](docs/provider-live-acceptance.md).



Desktop drivers are integrated but control defaults to off. Windows input/save acceptance is blocked by strict focus checks; macOS ARM64/x64 have not been tested on real machines. None is marked GUI-accepted. See the linked acceptance record.

- Evidence-based product planning, buyer needs, selling points, scenarios, confirmed specifications and complete visual storyboards.
- Category/platform prompts, 0–10 hero images and 0–20 detail images per detail task; the combined count must be at least one.
- Sequential confirmation dialogs: concrete suggested answers plus custom input. Suggestions require selection; unknown dimensions are not silently treated as measured facts.
- First hero image precedes the rest; image concurrency is capped at two.
- Phone mockup preview, per-image editing/version history, ZIP and stitched detail-page exports.
- Independent fixed-prompt translation: single images, multiple images, folders, multiple languages and source/result comparison. Submission opens a dedicated progress and preview page; each image set saves one result project per language, without an extra source-only project. IndexedDB upload checkpoints survive refresh; stable request IDs prevent duplicate projects and uploads after lost responses. Legacy duplicate source-only uploads are hidden from work lists while their files and comparison sources remain intact.
- Shared task queue, stage/per-image timing, API cost and stability charts, CNY estimates with editable conversion.
- Local avatar/profile, rolling 12-month usage heatmap, model settings and appearance.

Presets do not publish to marketplaces. This is an image-production workspace, not a storefront builder.

## Current screenshots and walkthrough

Follow one lamp photo through a three-hero, four-detail project. The 45-second recording covers selecting the page count, reviewing product facts and prompts, approving the style sample, and downloading the ZIP and stitched detail image.

[![Walkthrough excerpt showing upload, prompts, the style sample and phone preview](docs/screenshots/v0.4.1/preview.webp)](docs/screenshots/v0.4.1/walkthrough.mp4)

**[▶ Watch the v0.4.1 walkthrough (MP4, Chinese captions)](docs/screenshots/v0.4.1/walkthrough.mp4)** · [Eight screenshots and step-by-step guide](docs/screenshots/README.md)

| Upload the reference | Review the style sample |
| --- | --- |
| [![Upload a lamp photo](docs/screenshots/v0.4.1/01-upload.jpg)](docs/screenshots/v0.4.1/01-upload.jpg) | [![Review the lamp style sample](docs/screenshots/v0.4.1/06-style.jpg)](docs/screenshots/v0.4.1/06-style.jpg) |

Recorded in v0.4.1 with saved model responses from the lamp run. The interface actions, image saves and both downloads were performed during recording.

## Real generated examples

### Canister vacuum · 4 hero images and 8 detail pages

One reference photo became a 12-image set. The hero gallery introduces the vacuum, its cleaning attachments, the transparent dust bin and the home setting. The detail sequence moves from the floor head and hose connections to the motion of pushing the brush across a floor. Four of the saved outputs appear below.

[![Selected outputs showing the vacuum, dust bin, hose connection and floor brush in use](docs/examples/canister-vacuum/preview.jpg)](docs/examples/canister-vacuum/README.md)

[Browse the reference and all 12 images](docs/examples/canister-vacuum/README.md) · [View the eight detail pages stitched together](docs/examples/canister-vacuum/detail-long.jpg)

### Four projects run in MxPage

Each project started with an original AI-generated product photo and produced three hero images and four detail panels in MxPage. Open a product to compare its reference with all seven outputs and the stitched detail page.

[![First hero image from each MxPage project](docs/examples/v0.4.1/workflow-preview.jpg)](docs/examples/README.md)

[Lemon-yellow articulated lamp](docs/examples/v0.4.1/lamp/README.md) · [Plum crescent crossbody](docs/examples/v0.4.1/bag/README.md) · [Cobalt over-ear headphones](docs/examples/v0.4.1/headphones/README.md) · [Pine-green kitchen timer](docs/examples/v0.4.1/timer/README.md)

### Four original designs inspired by best-selling categories

A rolling cart, salad spinner, yoga mat and woven placemat highlight different design decisions, from a moving part to a woven edge. These additional sets were made directly with an image model. Each case links to the retailer’s best-seller listing that inspired the category.

[![Four editorial product designs](docs/examples/v0.4.1/category-preview.jpg)](docs/examples/README.md)

[Tomato-red utility cart](docs/examples/v0.4.1/cart/README.md) · [Mint hand-crank salad spinner](docs/examples/v0.4.1/spinner/README.md) · [Terracotta yoga mat](docs/examples/v0.4.1/yoga/README.md) · [Indigo-edged woven placemat](docs/examples/v0.4.1/placemat/README.md)

[All product sets and earlier examples](docs/examples/README.md)

## Desktop downloads

Open Releases in the original project linked above and choose the package for your operating system.

| Platform | v0.4.1 asset |
| --- | --- |
| Windows x64 installer | `MxPage-0.4.1-windows-x64.exe` |
| macOS Apple Silicon disk image | `MxPage-0.4.1-macos-arm64.dmg` |
| Windows x64 | `MxPage-0.4.1-windows-x64.zip` |
| macOS Apple Silicon | `MxPage-0.4.1-macos-arm64.zip` |
| macOS Intel | `MxPage-0.3.2-macos-x64.zip` |

Extract the entire ZIP and open `MxPage.exe` or `MxPage.app`. No separate Node.js installation is needed. The Mac app can be moved to Applications. These are installation-free archives; user data stays in the OS data directory rather than beside the executable:

- Windows: `%APPDATA%/MxPage/`
- macOS: `~/Library/Application Support/MxPage/`

Quit and back up that directory before replacing application files. Packages have no commercial signing certificate or Apple notarization; macOS uses ad-hoc signing. The OS may require confirmation of the trusted source. Verify downloads with `SHA256SUMS.txt`.

## First run

CloseAI's root and `/v1` endpoints offer GPT Image 2.6, 2.5, 2, 1.5, 1 mini and DALL·E in model settings. Marketplace entries missing from the key's catalog are labeled for manual selection. CloseAI determines access when a request is submitted. GPT Image uses standard Images endpoints. Native Claude and Gemini requests use the documented `/anthropic` and `/google` prefixes.

Catalog HTTP 401 means the provider did not accept the key; 403 means access was denied. Missing local credentials have a separate error and never reach the upstream. Failed refreshes/saves preserve browser credentials, and changing services does not reuse the previous service's key. Catalog-only refresh checks access without invoking models.

Business operations such as product recognition also report missing browser credentials as a configuration error (400), rather than a generic 500. The product configuration page links to credential settings. Browser storage is separate across browsers, devices, and `localhost` / `127.0.0.1` origins.

Catalog-listed Gemini Image / Nano Banana models support editing with images and instructions, making them available for editing and translation. This does not imply mask support. Detection preserves original provider IDs and never invents missing catalog entries.

Xiaohongshu posts default to five portrait cards. Request 1–8 cards in the brief using “张” or “页” (for example, “8 张”). The task saves the title, caption and hashtags as it progresses.

**What if the task says the previous `PLAN` request is unconfirmed?** `PLAN` is the step that outlines the post. The app did not receive a plan it could save. The provider may already have processed the request.

1. On the original task page, select **查看本任务的 API 调用记录** (view this task’s API calls). Use the request time and model to check the charge in your provider’s dashboard.
2. If the task has moved on to storyboarding or image generation, follow its progress on the same page.
3. If it is still waiting for a plan and you want to submit again, select **重试结果未确认的请求，可能再次计费** (retry and accept a possible additional charge), then **重试并继续** (retry and continue).

New Xiaohongshu tasks include five layout prompt presets: editorial infographics, dark system magazines, photographic lifestyle magazines, whitespace handbooks and warm line-art stories. The planner selects by topic while respecting explicit user preferences. Planning controls content density; art direction sets a shared palette, typography and margins with distinct cover, process and comparison layouts, without extra model calls. Rules are saved with each task; existing tasks retain their original prompts. Results use a thumbnail overview and a full-image gallery with arrow-key navigation, thumbnail jumps, original-size viewing, individual downloads and ZIP export.

1. Bottom-left avatar menu → API configuration: enter your own compatible endpoint/key.
2. Discover models and check the connection. Use “仅刷新模型列表” (refresh catalog only) to update the catalog without text, vision or image calls. CloseAI also offers labeled marketplace image models for manual selection.
3. Model choices save automatically. New operations use the selected role defaults; queued and resumed tasks keep their saved settings. Only discovered model IDs are listed. Connection checks allow up to 60 seconds per text or vision model. After a timeout, you decide whether to probe again. Lightweight text/vision checks automatically resolve protocols and output formats, without manual compatibility controls. Official native origins use their native formats; general gateways prefer Responses. Business requests never switch protocol or resend on failure. Responses image tools and specialized image operations are not supported. See [provider compatibility](docs/provider-compatibility.md).
4. Upload references and known facts, then confirm supplemental answers. Specification tables may declare a shared unit in the question; invalid candidates show the validation reason, and existing valid choices need no regeneration.
5. Start with a small set at low quality and review cost/output before scaling up.

Model credits and fees are separate. Discovering a model does not verify every image parameter supported by a gateway.

Either hero or detail image counts can be zero to generate only the other type; they cannot both be zero. Single-product and batch tasks share this validation, and saving, reopening or regenerating preserves zero.

## Historical V4 workflow and recovery

```text
PREPARE → PLAN → WAITING_INPUT (if needed) → ART_DIRECTION
        → WAITING_PROMPTS (preview, edit and approve each page's prompt)
        → GENERATE (missing images only)
        → COMPLETED / PARTIAL / FAILED
```

V4 detail tasks pause after storyboarding. All complete image prompts are available on one page for editing, with a shared save and approval action to begin generation. Saved edits survive refresh and resume. Duplicate approvals do not dispatch images again. Approved prompts override the original visual direction and visible copy during generation.

Resume reuses completed plans, storyboards and assets. Request IDs are persisted before dispatch; heartbeat leases guard writes. Stop prevents new dispatches while issued requests drain and retain results.

Product planning allows up to 180 seconds for a complete response. HTTP 200 or an opened stream does not imply completion. A local deadline reports the wait limit and pauses with an uncertain request; retry still requires explicit authorization.

**Uncertain paid requests are not automatically resent.** Timeouts, disconnects and invalid responses require explicit retry authorization. Quality review is disabled; existing images remain unchanged on resume. Canonical text comes from `textBlocks[].text`; local code wraps text and preserves known parameters, units and table cells while allowing natural rephrasing.

All images saved means generation is complete. Historical review failures no longer block completion, and no new review result is fabricated. Supplemental requests, manual edits and authorized retries may add calls. Earlier workflow versions remain viewable/exportable and do not enter V4 automatically. [Recovery details](docs/workflow-v4-reliability.md).

## Source setup

Requires Git, **Node.js 24** and npm.

```bash
git clone https://github.com/MonochromeCode/MxPage.git
cd MxPage
npm ci
```

Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS/Linux), set your own `APP_SECRET`, then:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run docs:sync
npm run dev
```

Open `http://localhost:3000`. Source defaults: `prisma/dev.db` and `storage/`. Production uses `npm run build` then `npm start`; first stop any dev server sharing `.next`. Desktop output uses `.next-desktop` separately.

Repeated startup reuses the workspace service. Unrelated port conflicts fail without changing ports or clearing caches. The default binding is `127.0.0.1:3000`; explicit `--hostname` / `--port` overrides are supported. Clearing browser site data removes unfinished IndexedDB upload drafts.

`DATABASE_URL` and `STORAGE_ROOT` configure data paths. `LOCK_BASE_URL` optionally fixes a private gateway. `NEXT_PUBLIC_SITE_URL` supplies an optional public origin for brand metadata; leave unset locally. It does not publish a marketing website: all workspace routes, including `/`, remain `noindex` and outside the sitemap. Only the static `/llms.txt` is crawlable when a public origin is configured. Robots directives are not access control: add authentication, TLS and isolation before publicly exposing this personal workspace.

## Frequently asked questions

### Is MxPage a free AI e-commerce image generator?

The source is MIT-licensed and can be self-hosted. Model credits are not included. Recognition, planning, image generation, editing and translation may incur provider charges. Start with one image and review your provider's bill before scaling up. [Billing details](docs/api-billing.md).

### Can I generate only hero images or only detail images?

Yes. Detail tasks accept 0–10 hero images and 0–20 detail images, with at least one image in total. Xiaohongshu tasks independently accept 1–8 portrait cards, defaulting to five.

### Which providers and protocols work?

Configure an endpoint and your existing API key, discover models, then choose a saved provider and model separately for text, vision, image generation and editing. Each browser remembers its provider choices. Choose the current service to follow future switches. For an existing provider, save its browser key independently of model discovery. Text/vision support automatic Responses, Chat Completions, Anthropic Messages and Gemini compatibility. Images use standard Images, Gemini or documented EvoLink async contracts. A provider's pricing catalog does not prove access for your key. See [compatibility limits](docs/provider-compatibility.md) and the separate [live acceptance scope](docs/provider-live-acceptance.md).

The Model Settings overview shows the provider, model and browser key status for each task. Add a connection in the Model Services section and expand its catalog to see model capabilities. Run a catalog check for one service or all services. If a key is missing, open its configuration from the service or task card. Default assignments save automatically. Deleting a service requires confirmation and removes its model configuration and the key saved in this browser.

### Does image translation rerun product planning?

No. Translation has its own fixed-prompt workflow and retains original/result comparison. Review generated wording and visual fidelity before publishing; pixel-perfect preservation is not guaranteed. [Translation workflow](docs/translation-workflow.md).

### Will resuming after a timeout repeat paid requests?

Completed steps reuse checkpoints. Saved upstream task IDs are queried instead of reposted. Uncertain requests are not automatically resent; they require explicit handling. The provider's bill remains authoritative. [Recovery rules](docs/workflow-v4-reliability.md).

### Does local deployment keep all images offline?

No. Projects and the database can stay local, but model requests send the needed images and descriptions to your configured provider. API keys stay in the current browser and are supplied to the local server per request. Browsers, devices and `localhost` / `127.0.0.1` have separate storage.

### Does it publish to marketplaces or control my desktop?

Platform presets produce images and copy; they do not publish to seller accounts.

## Develop and package

```bash
npm test
npm run test:detail
npm run typecheck
npm run build:desktop
npm run dist:green       # Windows x64 ZIP on Windows
npm run dist:mac         # Current native architecture ZIP on macOS
npm run smoke:desktop   # Packaged SQLite/Prisma/sharp and local HTTP routes
```

Future runs of the [release pipeline](.github/workflows/desktop-release.yml) build and smoke-test on native Windows x64 and macOS Apple Silicon runners, publishing the EXE, DMG, both ZIPs and SHA256 sums only after all checks pass. Developer data, keys and local test reports are excluded.

Stack: Next.js 14, React 18, TypeScript, Prisma/SQLite, OpenAI SDK and Electron. V4 is in `lib/detail-runs/`, translation in `lib/translation/`, usage/billing in `lib/monitor/`, desktop startup in `desktop/`.

Read [AGENTS.md](AGENTS.md) before code changes. [llms.txt](llms.txt) is the editable product/AI index; `npm run docs:sync` copies it to the app's `/llms.txt`. Older design documents remain historical; current code, tests and V4 documentation take precedence.

## Costs and data

Upload checkpoints update small records while original Files are stored once, with legacy draft recovery. Work cards use cached WebP thumbnails without replacing original/result images. `npm run test:all` runs isolated service tests, type checks and browser regression. See [Browser regression](docs/browser-regression.md).

Settings → Data management shows storage paths, creates local database/asset backups, previews verified recovery of missing projects, and restores recycled works. Recovery preserves existing project IDs and edits. Uploads validate actual format, size and pixel limits without rewriting original bytes. See [Data management](docs/data-management.md).

Completed translation results stop polling and sync once when the page regains focus. The idle global queue checks every 30 seconds and pauses while hidden. Work covers prefer the current selected result in section order, falling back to the source image. Original comparison images and existing assets remain available.

- MIT software does not include model credits. Generation, edits, translation and authorized retries may cost money.
- Monitoring distinguishes returned amounts, usage-based estimates, rough estimates and unpriced records. CNY conversion is configurable, not a live settled bill. [Billing](docs/api-billing.md).
- API keys stay in the current browser's local storage and request context, not the project database. Desktop and ordinary browser settings are separate.
- Files can remain local, but inference images/text go to the configured provider. Generation is not fully offline.
- Review product identity, translations, parameters and claims before publication. Selected simulated suggestions retain provenance and must not be represented as measured/certified facts.

[Translation](docs/translation-workflow.md) · [Task queue](docs/global-task-queue.md) · [MIT license](LICENSE)
