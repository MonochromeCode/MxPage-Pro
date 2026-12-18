import type { Locator, Page } from "playwright-core";

function topicNames(editor: Locator) {
  return editor.locator("a[data-topic]").evaluateAll(nodes => nodes.map(node => {
    try {
      const name: unknown = JSON.parse(node.getAttribute("data-topic") ?? "").name;
      return typeof name === "string" ? name.trim().toLowerCase() : "";
    } catch {
      return "";
    }
  }));
}

export async function assertXhsTopicsPresent(editor: Locator, topics: string[]) {
  if (!topics.length) return;
  const names = await topicNames(editor);
  const missing = topics.filter(topic => !names.includes(topic.toLowerCase()));
  if (missing.length) throw new Error(`创作中心未识别这些话题：${missing.map(topic => "#" + topic).join("、")}。请重新准备发布，或在创作中心手动选择话题并检查后发布。`);
}

export async function fillXhsTopics(page: Page, editor: Locator, topics: string[]) {
  if (!topics.length) return;
  const moveToEnd = () => editor.evaluate(element => {
    (element as HTMLElement).focus();
    document.getSelection()?.selectAllChildren(element);
    document.getSelection()?.collapseToEnd();
  });
  await moveToEnd();
  await editor.press("Enter");
  const deadline = Date.now() + 25000;
  for (const topic of topics) {
    const before = (await topicNames(editor)).length;
    await editor.press("#");
    await page.keyboard.insertText(topic);
    const exactName = new RegExp(`^\\s*#?\\s*${topic.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i");
    const name = page.locator(".name").filter({ hasText: exactName });
    const candidates = page.locator("#creator-editor-topic-container .item:visible").filter({ has: name });
    const timeout = Math.max(1, Math.min(3500, deadline - Date.now()));
    try {
      await candidates.click({ timeout });
      await editor.locator("a[data-topic]").nth(before).waitFor({ state: "attached", timeout: 1000 });
      const inserted = await topicNames(editor);
      if (inserted.length !== before + 1 || inserted[before] !== topic.toLowerCase()) throw new Error("Unexpected topic");
    } catch {
      throw new Error(`创作中心未能添加话题「#${topic}」。请修改话题后重试，或在创作中心手动选择话题并检查后发布。`);
    }
    await moveToEnd();
    await editor.press("Space");
  }
}
