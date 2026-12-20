import fs from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright-core";

import { prisma } from "@/lib/db/prisma";
import { visibleProjectsWhere } from "@/lib/services/project-visibility";
import { env } from "@/lib/utils/env";
import { canUseXhsPublisher } from "@/lib/services/xhs-publisher-access";
import { XHS_CREATOR_URL } from "@/lib/services/xhs-creator-url";
import { readOpenChromeEndpoint, resolveWindowsXhsBrowser } from "@/lib/services/xhs-windows-browser";
import { findXhsPublishButton } from "@/lib/services/xhs-publish-button";
import { normalizeXhsTopics, type XhsPublishStatus, xhsPublishContentHash, xhsPublishFailureStatus } from "@/lib/detail-runs/xhs-publish";
import { assertXhsTopicsPresent, fillXhsTopics } from "@/lib/services/xhs-publish-topics";
import { assertXhsDraftMatches, fillXhsDraftBody, normalizeDraftText, readXhsDraft, readXhsImagePreviews, waitForXhsDraftImages, type XhsDraftSnapshot } from "@/lib/services/xhs-publish-draft";

const creatorUrl = new URL(XHS_CREATOR_URL);
type StoredState = { status: XhsPublishStatus; projectId?: string; contentHash?: string; updatedAt: string; message?: string };
type DraftReview = { approvalId: string; scheduledSession?: string; title: Locator; editor: Locator; topics: string[]; snapshot: XhsDraftSnapshot; imageDigest: string };
type Runtime = { context?: BrowserContext; openChrome?: Browser; executablePath?: string; page?: Page; preparedPage?: Page; draftReview?: DraftReview; state?: StoredState; busy: boolean };
const runtime: Runtime = (globalThis as typeof globalThis & { __mxpageXhsPublisher?: Runtime }).__mxpageXhsPublisher ?? { busy: false };
(globalThis as typeof globalThis & { __mxpageXhsPublisher?: Runtime }).__mxpageXhsPublisher = runtime;

function statePath() { return path.join(path.resolve(process.cwd(), env.STORAGE_ROOT), "xiaohongshu-publisher", "state.json"); }
async function saveState(state: StoredState) {
  const filename = statePath();
  const temporary = filename + ".tmp";
  await fs.mkdir(path.dirname(filename), { recursive: true });
  await fs.writeFile(temporary, JSON.stringify(state, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  try {
    await fs.rename(temporary, filename);
  } finally {
    await fs.rm(temporary, { force: true }).catch(() => undefined);
  }
  runtime.state = state;
}
async function loadState(): Promise<StoredState> {
  if (runtime.state) return runtime.state;
  let stored: StoredState;
  try {
    stored = JSON.parse(await fs.readFile(statePath(), "utf8")) as StoredState;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    stored = { status: "idle", updatedAt: new Date().toISOString() };
  }
  runtime.state ??= stored.status === "submitting"
    ? { ...stored, status: "uncertain", message: "上次提交时应用退出。请先去账号主页核实发布结果。" }
    : stored;
  return runtime.state;
}
function profilePath(profile: string) {
  return path.join(env.APP_USER_DATA_DIR || path.join(os.homedir(), ".mxpage-pro"), "xiaohongshu", profile);
}
function chromeExecutableCandidates() {
  if (process.env.XHS_CHROME_EXECUTABLE) return [process.env.XHS_CHROME_EXECUTABLE];
  if (process.platform === "darwin") return [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];
  return ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"];
}
async function resolveBrowser() {
  if (process.platform === "win32") return resolveWindowsXhsBrowser();
  const candidates = await Promise.all(chromeExecutableCandidates().map(async candidate => {
    try { await fs.access(candidate); return candidate; } catch { return null; }
  }));
  const executablePath = candidates.find((candidate): candidate is string => Boolean(candidate));
  if (!executablePath) throw new Error("没有找到 Chrome、Edge 或 Chromium。安装其中一个浏览器后再试。");
  return { executablePath, profile: "browser-profile" };
}
async function ensureBrowser() {
  const { executablePath, profile } = await resolveBrowser();
  if (process.platform === "win32" && path.win32.basename(executablePath).toLowerCase() === "chrome.exe") {
    const endpoint = await readOpenChromeEndpoint();
    if (!runtime.openChrome?.isConnected()) {
      runtime.openChrome = await chromium.connectOverCDP(endpoint, {
        isLocal: true, noDefaults: true, timeout: 60000,
      }).catch(() => {
        throw new Error("未能连接已打开的 Chrome。请重试并在 Chrome 弹出连接请求时点「允许」。如果没有提示，请在 chrome://inspect/#remote-debugging 检查远程调试是否仍开启。");
      });
    }
    const context = runtime.openChrome.contexts()[0];
    if (!context) throw new Error("Chrome 没有可用的浏览窗口，请打开已登录小红书的 Chrome 后重试。");
    const page = runtime.page;
    if (page && page.context() === context && !page.isClosed() && isCreatorEditor(page)) return page;
    runtime.page = watchCreatorPage(await context.newPage());
    return runtime.page;
  }
  if (runtime.context && runtime.executablePath === executablePath && runtime.page && !runtime.page.isClosed()) return runtime.page;
  await runtime.context?.close();
  runtime.context = await chromium.launchPersistentContext(profilePath(profile), { executablePath, headless: false, viewport: null, args: ["--start-maximized"] });
  runtime.executablePath = executablePath;
  runtime.page = watchCreatorPage(runtime.context.pages()[0] ?? await runtime.context.newPage());
  return runtime.page;
}
function watchCreatorPage(page: Page) {
  page.on("framenavigated", frame => {
    if (frame === page.mainFrame() && runtime.preparedPage === page) runtime.preparedPage = undefined;
  });
  return page;
}
function isCreatorEditor(page: Page) {
  const url = new URL(page.url());
  return url.origin === creatorUrl.origin && url.pathname === creatorUrl.pathname;
}
async function projectImages(projectId: string) {
  const visible = await visibleProjectsWhere(prisma);
  const project = await prisma.project.findFirst({
    where: { AND: [visible, { id: projectId, platform: "xiaohongshu" }] },
    include: { sections: { orderBy: { order: "asc" }, include: { currentImageAsset: true } } },
  });
  if (!project) throw new Error("找不到这篇小红书作品。");
  const assets = project.sections.map(section => section.currentImageAsset).filter((asset): asset is NonNullable<typeof asset> => Boolean(asset));
  if (!assets.length || assets.length !== project.sections.length) throw new Error("请先生成全部配图。");
  const root = await fs.realpath(path.resolve(process.cwd(), env.STORAGE_ROOT));
  return Promise.all(assets.map(async asset => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(asset.mimeType || "")) throw new Error("小红书发布暂不支持这类图片格式：" + asset.fileName);
    const filename = await fs.realpath(path.resolve(root, asset.filePath));
    const relative = path.relative(root, filename);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("配图路径无效。");
    await fs.access(filename);
    return filename;
  }));
}
async function imageDigest(files: string[]) {
  const checksums: string[] = [];
  for (const file of files) checksums.push(createHash("sha256").update(await fs.readFile(file)).digest("hex"));
  return checksums.join(":");
}
export async function getXhsPublishState() {
  const state = await loadState();
  return { ...state, browserAttached: Boolean(runtime.preparedPage && !runtime.preparedPage.isClosed()) };
}
async function creatorSession(page: Page) {
  // Keep the signature in process memory, never store browser cookies in the queue.
  const cookies = (await page.context().cookies(creatorUrl.href))
    .filter(cookie => cookie.httpOnly)
    .map(({ domain, name, path, value }) => JSON.stringify([domain, name, path, value])).sort();
  if (!cookies.length) throw new Error("无法核对创作中心登录会话，请在创作中心手动发布。");
  return createHash("sha256").update(JSON.stringify(cookies)).digest("hex");
}
export async function readScheduledPublishApproval(projectId: string, contentHash: string) {
  const state = await loadState();
  const { preparedPage: page, draftReview: review } = runtime;
  if (runtime.busy || state.status !== "draft_ready" || state.projectId !== projectId || state.contentHash !== contentHash
    || !page || page.isClosed() || !isCreatorEditor(page) || !review) throw new Error("请重新准备并核对创作中心草稿。");
  assertXhsDraftMatches(review.snapshot, await readXhsDraft(page, review.title, review.editor));
  const session = await creatorSession(page);
  if (runtime.preparedPage !== page || runtime.draftReview !== review) throw new Error("草稿已切换，请重新核对。");
  if (review.scheduledSession && review.scheduledSession !== session) throw new Error("创作中心登录会话已变化，请重新准备草稿。");
  review.scheduledSession = session;
  return review.approvalId;
}
export async function prepareXhsPublish(input: { projectId: string; title: string; caption: string; hashtags: string[] }) {
  if (!canUseXhsPublisher()) throw new Error("当前运行方式未启用小红书发布。");
  if (runtime.busy) throw new Error("发布流程正在运行，请稍候。");
  runtime.busy = true;
  try {
    const current = await loadState();
    const contentHash = xhsPublishContentHash(input.title, input.caption, input.hashtags);
    if (current.status === "uncertain" || current.status === "submitting") throw new Error("上次提交结果还不确定。请先到小红书创作中心核实，确认未发布后再授权重试。");
    if (current.status === "published" && current.projectId === input.projectId && current.contentHash === contentHash) throw new Error("这篇作品已记录为发布成功。");
    const imagePaths = await projectImages(input.projectId);
    const preparedImageDigest = await imageDigest(imagePaths);
    runtime.preparedPage = undefined;
    runtime.draftReview = undefined;
    const page = await ensureBrowser();
    await page.goto(creatorUrl.href, { waitUntil: "domcontentloaded" });
    await page.bringToFront();
    const imageInput = page.locator('input.upload-input, input[type="file"][accept*="image"]').first();
    const uploadReady = await imageInput.waitFor({ state: "attached", timeout: 12000 }).then(() => true, () => false);
    if (!uploadReady && /login|signin|passport/i.test(page.url())) {
      await saveState({ status: "login_required", projectId: input.projectId, contentHash, updatedAt: new Date().toISOString(), message: "请在打开的浏览器中登录，再点一次“准备发布”。" });
      return getXhsPublishState();
    }
    if (!uploadReady || !isCreatorEditor(page)) throw new Error("未找到创作中心的图文上传入口，请检查浏览器中的登录和页面状态。");
    if ((await readXhsImagePreviews(page)).length) throw new Error("创作中心已存在配图，请先核对并清空旧草稿，或在创作中心手动发布。");
    await imageInput.setInputFiles(imagePaths, { timeout: 10000 });
    const titleField = page.locator('input[placeholder*="标题"], textarea[placeholder*="标题"]').first();
    const bodyField = page.locator('.tiptap[contenteditable="true"]:visible, .ProseMirror[contenteditable="true"]:visible, textarea[placeholder*="正文"]:visible').first();
    await titleField.fill(input.title.trim(), { timeout: 20000 });
    await fillXhsDraftBody(page, bodyField, input.caption);
    const topics = normalizeXhsTopics(input.hashtags);
    await fillXhsTopics(page, bodyField, topics);
    await assertXhsTopicsPresent(bodyField, topics);
    await waitForXhsDraftImages(page, imagePaths.length);
    const snapshot = await readXhsDraft(page, titleField, bodyField);
    if (snapshot.title !== normalizeDraftText(input.title) || snapshot.images.length !== imagePaths.length) {
      throw new Error("创作中心未保留完整标题或配图，请检查后重新准备发布。");
    }
    await saveState({ status: "draft_ready", projectId: input.projectId, contentHash, updatedAt: new Date().toISOString(), message: "图片和文案已填入小红书创作中心，请核对浏览器里的最终效果。" });
    if (!isCreatorEditor(page)) throw new Error("创作中心页面已切换，请重新准备发布。");
    runtime.preparedPage = page;
    runtime.draftReview = { approvalId: randomUUID(), title: titleField, editor: bodyField, topics, snapshot, imageDigest: preparedImageDigest };
    return getXhsPublishState();
  } finally { runtime.busy = false; }
}
export async function submitXhsPublish(input: { projectId: string; contentHash: string; confirmed: boolean; verifiedNotPublished?: boolean; approvalId?: string }) {
  if (!canUseXhsPublisher()) throw new Error("当前运行方式未启用小红书发布。");
  if (runtime.busy) throw new Error("发布流程正在运行，请稍候。");
  runtime.busy = true;
  try {
    const current = await loadState();
    if (current.status === "uncertain") {
      if (current.projectId !== input.projectId || current.contentHash !== input.contentHash || !input.verifiedNotPublished) throw new Error("上次提交结果还不确定。先核实这篇作品没有发布，再勾选授权重试。");
      await saveState({ status: "idle", updatedAt: new Date().toISOString() });
      return getXhsPublishState();
    }
    if (!input.confirmed) throw new Error("请先确认已在浏览器中核对标题、正文和配图。");
    if (current.status !== "draft_ready" || current.projectId !== input.projectId || current.contentHash !== input.contentHash) throw new Error("当前浏览器草稿与页面文案不一致。请重新准备发布。");
    const page = runtime.preparedPage;
    const review = runtime.draftReview;
    if (!page || !review || page.isClosed() || !isCreatorEditor(page)) throw new Error("发布页面已关闭或切换，请重新准备发布。");
    if (input.approvalId && (review.approvalId !== input.approvalId || review.scheduledSession !== await creatorSession(page))) throw new Error("定时授权对应的草稿或登录会话已失效，请重新核对。");
    const publishButton = await findXhsPublishButton(page);
    try {
      if (await imageDigest(await projectImages(input.projectId)) !== review.imageDigest) throw new Error("作品配图已更新，本次未发布。请重新准备发布。");
      await assertXhsTopicsPresent(review.editor, review.topics);
      assertXhsDraftMatches(review.snapshot, await readXhsDraft(page, review.title, review.editor));
    } catch (error) {
      runtime.preparedPage = undefined;
      runtime.draftReview = undefined;
      throw error;
    }
    let clicked = false;
    await saveState({ ...current, status: "submitting", updatedAt: new Date().toISOString(), message: "正在提交。请勿重复点击。" });
    try {
      if (runtime.preparedPage !== page || !isCreatorEditor(page)) throw new Error("创作中心页面已切换，请重新准备发布。");
      if (input.approvalId && review.scheduledSession !== await creatorSession(page)) throw new Error("创作中心登录会话已变化，本次未发布。");
      assertXhsDraftMatches(review.snapshot, await readXhsDraft(page, review.title, review.editor));
      clicked = true;
      await publishButton.click({ timeout: 2000 });
      const success = await page.getByText(/发布成功|笔记已发布/).first().waitFor({ state: "visible", timeout: 15000 }).then(() => true).catch(() => false);
      if (!success) {
        await saveState({ ...current, status: "uncertain", updatedAt: new Date().toISOString(), message: "页面未能确认提交结果。请先去账号主页核实，系统不会自动重发。" });
        return getXhsPublishState();
      }
      await saveState({ ...current, status: "published", updatedAt: new Date().toISOString(), message: "小红书页面已显示发布成功。" });
      return getXhsPublishState();
    } catch (error) {
      const message = error instanceof Error ? error.message : "提交失败。";
      const status = xhsPublishFailureStatus(clicked);
      const outcome = { ...current, status, updatedAt: new Date().toISOString(), message: clicked ? "已点击发布，但页面没有明确结果。请先核实账号内容，不能直接重发。" : message };
      if (!clicked) { runtime.preparedPage = undefined; runtime.draftReview = undefined; }
      if (clicked) runtime.state = outcome;
      await saveState(outcome);
      if (clicked) return getXhsPublishState();
      throw error;
    }
  } finally { runtime.busy = false; }
}
