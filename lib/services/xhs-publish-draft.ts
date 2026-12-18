import type { Locator, Page } from "playwright-core";

// Keep this list specific to the editor's upload previews. If the creator UI
// changes and previews cannot be identified, automated submission must stop.
const previewSelector = [
  ".img-preview img", ".image-preview img", ".img-preview-area img",
  ".upload-list img", ".image-list img", ".upload-content img",
  'img[src^="blob:"]', 'img[src^="data:image/"]',
].join(", ");

export type XhsDraftSnapshot = { title: string; body: string; topicTokens: string[]; images: string[] };
export const normalizeDraftText = (text: string) => text.replace(/\r\n/g, "\n").replaceAll("\u00a0", " ").trim();

export function assertXhsDraftMatches(expected: XhsDraftSnapshot, current: XhsDraftSnapshot) {
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((value, index) => value === b[index]);
  if (expected.title !== current.title || expected.body !== current.body
    || !same(expected.topicTokens, current.topicTokens) || !same(expected.images, current.images)) {
    throw Object.assign(new Error("创作中心的标题、正文、话题或配图发生变化，本次未发布。请重新准备并核对草稿，或在创作中心手动发布。"), { code: "XHS_DRAFT_CHANGED" });
  }
}

export function readXhsDraftBody(editor: Locator) {
  return editor.evaluate(node => node instanceof HTMLTextAreaElement ? node.value : (node as HTMLElement).innerText, undefined, { timeout: 2000 });
}

export async function readXhsImagePreviews(page: Page) {
  return page.locator(previewSelector).evaluateAll(elements => elements.flatMap(element => {
    if (!(element instanceof HTMLImageElement) || !element.complete || !element.naturalWidth || !element.naturalHeight) return [];
    const { width, height } = element.getBoundingClientRect();
    if (width < 32 || height < 32 || getComputedStyle(element).visibility !== "visible") return [];
    return [element.currentSrc || element.src].filter(Boolean);
  }));
}

export async function waitForXhsDraftImages(page: Page, count: number) {
  const deadline = Date.now() + 12000;
  let previous = "";
  do {
    const images = await readXhsImagePreviews(page);
    const signature = images.length === count ? JSON.stringify(images) : "";
    if (signature && signature === previous) return;
    previous = signature;
    await new Promise(resolve => setTimeout(resolve, 250));
  } while (Date.now() < deadline);
  throw new Error("无法可靠核对创作中心的全部配图。请检查图片上传情况，或在创作中心手动核对并发布。");
}

export async function readXhsDraft(page: Page, title: Locator, editor: Locator): Promise<XhsDraftSnapshot> {
  const [titleText, body, topicTokens, images] = await Promise.all([
    title.inputValue({ timeout: 2000 }), readXhsDraftBody(editor),
    editor.locator("a[data-topic]").evaluateAll(nodes => nodes.map(node => node.getAttribute("data-topic") ?? "")),
    readXhsImagePreviews(page),
  ]);
  return { title: normalizeDraftText(titleText), body, topicTokens, images };
}
