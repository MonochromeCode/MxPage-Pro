import type { Locator, Page } from "playwright-core";

// Keep this list specific to the editor's upload previews. If the creator UI
// changes and previews cannot be identified, automated submission must stop.
const uploadThumbnailSelector = ".img-container .format-img img.img.preview";
const legacyPreviewSelector = [
  ".img-preview img", ".image-preview img", ".img-preview-area img",
  ".upload-list img", ".image-list img", ".upload-content img",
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
  return editor.evaluate(node => {
    if (node instanceof HTMLTextAreaElement) return node.value;
    const element = node as HTMLElement;
    const paragraphs = Array.from(element.childNodes);
    if (paragraphs.length && paragraphs.every(child => child instanceof HTMLElement && child.tagName === "P")) {
      return paragraphs.map(paragraph => {
        if (paragraph.childNodes.length === 1 && paragraph.firstChild instanceof HTMLBRElement) return "";
        return (paragraph as HTMLElement).innerText;
      }).join("\n");
    }
    return element.innerText;
  }, undefined, { timeout: 2000 });
}

export async function fillXhsDraftBody(page: Page, editor: Locator, text: string) {
  const body = normalizeDraftText(text);
  const isTextarea = await editor.evaluate(node => node instanceof HTMLTextAreaElement, undefined, { timeout: 10000 });
  if (isTextarea) {
    await editor.fill(body, { timeout: 10000 });
  } else {
    await editor.fill("", { timeout: 10000 });
    const lines = body.split("\n");
    for (const [index, line] of lines.entries()) {
      if (index > 0) await editor.press("Enter", { timeout: 10000 });
      if (line) await page.keyboard.insertText(line);
    }
  }
  if (normalizeDraftText(await readXhsDraftBody(editor)) !== body) {
    throw new Error("创作中心未保留完整正文，请检查后重新准备发布。");
  }
}

export async function readXhsImagePreviews(page: Page) {
  return page.locator(`${uploadThumbnailSelector}, ${legacyPreviewSelector}`).evaluateAll((elements, thumbnailSelector) => {
    const thumbnails = elements.filter(element => element.matches(thumbnailSelector));
    const previews = thumbnails.length ? thumbnails : elements;
    return previews.flatMap(element => {
      if (!(element instanceof HTMLImageElement) || !element.complete || !element.naturalWidth || !element.naturalHeight) return [];
      const { width, height } = element.getBoundingClientRect();
      if (width < 32 || height < 32 || getComputedStyle(element).visibility !== "visible") return [];
      return [element.currentSrc || element.src].filter(Boolean);
    });
  }, uploadThumbnailSelector);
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
