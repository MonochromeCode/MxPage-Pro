import type { Locator, Page } from "playwright-core";

const publishName = /^(发布|发布笔记|立即发布)$/;

export async function findXhsPublishButton(page: Page, timeout = 12000): Promise<Locator> {
  const deadline = Date.now() + timeout;
  const widgets = page.locator('xhs-publish-btn:not([is-publish="false"]):visible');
  const legacy = page.locator('.publish-page-publish-btn button.bg-red:visible').and(page.getByRole("button", { name: publishName }));
  const named = page.getByRole("button", { name: publishName }).and(page.locator(":visible"));
  let message = "没有找到发布按钮。请确认创作中心仍停在图文编辑页。";

  do {
    const widgetCount = await widgets.count();
    const candidates = widgetCount ? widgets : await legacy.count() ? legacy : named;
    const count = await candidates.count();
    if (count > 1) {
      throw new Error("创作中心显示了多个发布按钮。请关闭弹窗或多余的编辑面板后再试。");
    }
    if (count === 1) {
      const disabled = await candidates.getAttribute("submit-disabled", { timeout: 1000 }).catch(() => "true");
      if (disabled !== "true" && await candidates.isEnabled({ timeout: 1000 }).catch(() => false)) {
        const actionable = await candidates.click({ trial: true, timeout: 1000 }).then(() => true, () => false);
        if (actionable) return candidates;
      }
      message = "发布按钮暂不可点击。请在创作中心检查图片是否上传完成、必填项是否填好，以及是否有弹窗挡住按钮。";
    }
    if (Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 250));
  } while (Date.now() < deadline);
  throw new Error(message);
}
