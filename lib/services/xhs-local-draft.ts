export type XhsLocalDraft = { title: string; caption: string; tagText: string };

const key = (projectId: string) => `mxpage:xhs-copy:v1:${projectId}`;

export function readXhsLocalDraft(projectId: string, storage?: Pick<Storage, "getItem">): XhsLocalDraft | null {
  try {
    const raw = (storage ?? window.localStorage).getItem(key(projectId));
    if (!raw) return null;
    const { title, caption, tagText } = JSON.parse(raw);
    return typeof title === "string" && typeof caption === "string" && typeof tagText === "string"
      ? { title, caption, tagText } : null;
  } catch { return null; }
}

export function writeXhsLocalDraft(projectId: string, draft: XhsLocalDraft | null, storage?: Pick<Storage, "setItem" | "removeItem">) {
  try {
    const target = storage ?? window.localStorage;
    if (draft) target.setItem(key(projectId), JSON.stringify({ title: draft.title, caption: draft.caption, tagText: draft.tagText }));
    else target.removeItem(key(projectId));
    return true;
  } catch { return false; }
}
