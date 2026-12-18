"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type PublishStatus = "idle" | "login_required" | "draft_ready" | "submitting" | "published" | "uncertain" | "failed";
type PublishState = { status: PublishStatus; projectId?: string; contentHash?: string; browserAttached?: boolean; message?: string };
type SocialPost = { title: string; caption: string; hashtags: string[] };

async function readResponse(response: Response) {
  const payload = await response.json();
  if (!payload.success) throw new Error(payload.error?.message || "发布操作失败");
  return payload.data;
}

export function XhsPublishPanel({ projectId, post, ready }: { projectId: string; post: SocialPost; ready: boolean }) {
  const [title, setTitle] = useState(post.title);
  const [caption, setCaption] = useState(post.caption);
  const [tagText, setTagText] = useState(post.hashtags.join(" "));
  const [state, setState] = useState<PublishState>({ status: "idle" });
  const [preparedHash, setPreparedHash] = useState("");
  const [preparedSnapshot, setPreparedSnapshot] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [verifiedNotPublished, setVerifiedNotPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tags = useMemo(() => tagText.split(/[，,\s]+/).map(tag => tag.replace(/^#+/, "")).filter(Boolean), [tagText]);
  const snapshot = JSON.stringify([title.trim(), caption.trim(), tags]);

  useEffect(() => {
    setTitle(post.title);
    setCaption(post.caption);
    setTagText(post.hashtags.join(" "));
    setPreparedHash("");
    setPreparedSnapshot("");
    setConfirmed(false);
  }, [post.title, post.caption, post.hashtags.join(" ")]);
  useEffect(() => {
    if (busy) return;
    let active = true;
    const refresh = () => fetch("/api/xiaohongshu/publisher", { cache: "no-store" })
      .then(readResponse)
      .then(next => { if (active) setState(next); })
      .catch(() => {});
    void refresh();
    const interval = state.status === "submitting" ? window.setInterval(refresh, 2000) : undefined;
    return () => {
      active = false;
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [projectId, busy, state.status === "submitting"]);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/xiaohongshu/publisher", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return await readResponse(response) as PublishState;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "发布操作失败");
      throw cause;
    } finally { setBusy(false); }
  }
  async function prepare() {
    try {
      const next = await send({ action: "prepare", projectId, title, caption, hashtags: tags });
      setState(next);
      setPreparedHash(next.status === "draft_ready" ? next.contentHash || "" : "");
      setPreparedSnapshot(next.status === "draft_ready" ? snapshot : "");
      setConfirmed(false);
      setVerifiedNotPublished(false);
    } catch { /* Error is shown in the panel. */ }
  }
  async function publish() {
    if (!preparedHash || snapshot !== preparedSnapshot || !confirmed) return;
    try {
      const next = await send({ action: "submit", projectId, contentHash: preparedHash, confirmed, verifiedNotPublished });
      setState(next);
      setPreparedHash("");
      setPreparedSnapshot("");
      setConfirmed(false);
      setVerifiedNotPublished(false);
    } catch { /* Error is shown in the panel. */ }
  }
  async function releaseUncertainState() {
    try {
      const next = await send({ action: "submit", projectId, contentHash: state.contentHash || "", confirmed: false, verifiedNotPublished });
      setState(next);
      setVerifiedNotPublished(false);
    } catch { /* Error is shown in the panel. */ }
  }

  return <section className="space-y-4 rounded-2xl border bg-card p-5">
    <div><h2 className="font-semibold">发布到小红书</h2><p className="mt-2 text-sm text-muted-foreground">本机 Chrome 或 Edge 会打开创作中心并填入内容。首次使用时手动登录。检查浏览器里的标题、正文、标签和图片后，再回到这里确认发布。</p></div>
    <label className="block space-y-2 text-sm"><span className="text-xs text-muted-foreground">标题</span><Textarea aria-label="小红书发布标题" rows={2} value={title} onChange={event => { setTitle(event.target.value); setPreparedHash(""); setPreparedSnapshot(""); setConfirmed(false); }}/></label>
    <label className="block space-y-2 text-sm"><span className="text-xs text-muted-foreground">正文</span><Textarea aria-label="小红书发布正文" rows={7} value={caption} onChange={event => { setCaption(event.target.value); setPreparedHash(""); setPreparedSnapshot(""); setConfirmed(false); }}/></label>
    <label className="block space-y-2 text-sm"><span className="text-xs text-muted-foreground">话题标签（空格或逗号分隔）</span><Textarea aria-label="小红书话题标签" rows={2} value={tagText} onChange={event => { setTagText(event.target.value); setPreparedHash(""); setPreparedSnapshot(""); setConfirmed(false); }}/></label>
    {state.message && <p role="status" className="text-sm">{state.message}</p>}
    {state.status === "draft_ready" && !state.browserAttached && <p className="text-sm text-amber-800">应用重启后，原浏览器草稿不能直接提交。重新准备只会填入内容，不会发布。</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {ready && <Button disabled={busy || state.status === "submitting" || state.status === "uncertain"} onClick={prepare}>{state.status === "login_required" ? "已登录，准备发布" : "打开创作中心并填入内容"}</Button>}
    {!ready && <p className="text-xs text-muted-foreground">配图全部生成完成后才能准备发布。</p>}
    {state.status === "draft_ready" && preparedSnapshot === snapshot && <div className="space-y-3 rounded-xl bg-muted/40 p-4"><p className="text-sm">在浏览器中检查最终页面，包括图片顺序和平台要求的 AI 生成标识。</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>我已检查浏览器里的标题、正文、标签和配图，确认现在发布。</label><Button disabled={busy || !confirmed} onClick={publish}>确认发布</Button></div>}
    {state.status === "uncertain" && state.projectId === projectId && <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"><p>提交结果不明确。先在小红书账号主页检查是否已经发布，系统不会自动重发。</p><label className="flex items-start gap-2"><input type="checkbox" checked={verifiedNotPublished} onChange={event => setVerifiedNotPublished(event.target.checked)}/>我已确认账号中没有这篇笔记，并授权解除待核实状态。</label><Button variant="outline" disabled={busy || !verifiedNotPublished} onClick={releaseUncertainState}>解除待核实状态</Button></div>}
    {state.status === "uncertain" && state.projectId && state.projectId !== projectId && <a className="text-sm underline" href={`/xiaohongshu?project=${encodeURIComponent(state.projectId)}`}>打开待核实的作品</a>}
  </section>;
}
