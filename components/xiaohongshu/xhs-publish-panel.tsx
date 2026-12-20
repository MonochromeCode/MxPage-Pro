"use client";

import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Loader2, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { scheduleTimestamp, xhsScheduleRequest } from "./xhs-schedule-client";
import { auditXhsPost } from "@/lib/detail-runs/xhs-copy-audit";
import { readXhsLocalDraft, writeXhsLocalDraft, type XhsLocalDraft } from "@/lib/services/xhs-local-draft";
import { XHS_CREATOR_URL } from "@/lib/services/xhs-creator-url";

type PublishStatus = "idle" | "login_required" | "draft_ready" | "submitting" | "published" | "uncertain" | "failed";
type PublishState = { status: PublishStatus; projectId?: string; contentHash?: string; browserAttached?: boolean; message?: string };
type SocialPost = { title: string; caption: string; hashtags: string[] };

async function readResponse(response: Response) {
  const payload = await response.json();
  if (!payload.success) throw new Error(payload.error?.message || "发布操作失败");
  return payload.data;
}

export function XhsPublishPanel({ projectId, post, ready }: { projectId: string; post: SocialPost; ready: boolean }) {
  return <ProjectPublishPanel key={projectId} projectId={projectId} post={post} ready={ready}/>;
}

function ProjectPublishPanel({ projectId, post, ready }: { projectId: string; post: SocialPost; ready: boolean }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<XhsLocalDraft | null>(null);
  const [draftStored, setDraftStored] = useState(false);
  const { title, caption, tagText } = draft ?? { title: post.title, caption: post.caption, tagText: post.hashtags.join(" ") };
  const [state, setState] = useState<PublishState>({ status: "idle" });
  const [preparedHash, setPreparedHash] = useState("");
  const [preparedSnapshot, setPreparedSnapshot] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [verifiedNotPublished, setVerifiedNotPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const [publishTime, setPublishTime] = useState("");
  const [scheduleMessage, setScheduleMessage] = useState("");
  const tags = useMemo(() => tagText.split(/[，,\s]+/).map(tag => tag.replace(/^#+/, "")).filter(Boolean), [tagText]);
  const audit = useMemo(() => auditXhsPost({ title, caption, hashtags: tags }), [title, caption, tags]);
  const snapshot = JSON.stringify([title.trim(), caption.trim(), tags]);
  const canConfirm = ready && state.status === "draft_ready" && state.projectId === projectId &&
    state.browserAttached && state.contentHash === preparedHash && preparedSnapshot === snapshot;

  function editDraft(next: XhsLocalDraft | null) {
    setDraft(next);
    setDraftStored(writeXhsLocalDraft(projectId, next));
    setPreparedHash("");
    setPreparedSnapshot("");
    setConfirmed(false);
  }
  async function schedulePublish() {
    if (!canConfirm || !confirmed || !preparedHash || busy) return;
    setBusy(true); setError(""); setScheduleMessage("");
    try {
      const job = await xhsScheduleRequest({ action: "publish", projectId, contentHash: preparedHash, confirmed: true, dueAt: scheduleTimestamp(publishTime) });
      setScheduleMessage(`已预约 ${new Date(job.dueAt).toLocaleString()} 自动发布。请保持应用和已核对的创作中心草稿打开，可在「定时任务」取消。`);
      setConfirmed(false);
      window.dispatchEvent(new Event("mxpage:xhs-schedules"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "预约发布失败。"); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!open || busy) return;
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
  }, [projectId, open, busy, state.status === "submitting"]);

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
    setPreparing(true);
    try {
      const next = await send({ action: "prepare", projectId, title, caption, hashtags: tags });
      setState(next);
      setPreparedHash(next.status === "draft_ready" ? next.contentHash || "" : "");
      setPreparedSnapshot(next.status === "draft_ready" ? snapshot : "");
      setConfirmed(false);
      setVerifiedNotPublished(false);
    } catch { /* Error is shown in the panel. */ }
    finally { setPreparing(false); }
  }
  async function publish() {
    if (!canConfirm || !confirmed) return;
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

  return <Dialog.Root open={open} onOpenChange={next => {
    if (busy) return;
    setOpen(next);
    if (next && !draft) {
      const restored = readXhsLocalDraft(projectId);
      if (restored) { setDraft(restored); setDraftStored(true); }
    }
    if (!next) {
      setConfirmed(false);
      setVerifiedNotPublished(false);
    }
  }}>
    <Dialog.Trigger asChild><Button type="button">发布到小红书</Button></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50"/>
      <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-background shadow-xl">
        <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
          <div>
            <Dialog.Title className="text-lg font-semibold">发布到小红书</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted-foreground">Windows 默认浏览器为 Chrome 时，自动填稿在已打开的 Chrome 中新建标签页，并沿用登录状态。首次连接需在 Chrome 中允许。核对草稿后，回到这里点「确认发布」。</Dialog.Description>
          </div>
          <Dialog.Close asChild><Button type="button" variant="ghost" size="sm" className="h-9 w-9 shrink-0 p-0" disabled={busy} aria-label="关闭发布窗口"><X className="h-4 w-4"/></Button></Dialog.Close>
        </header>
        <div className="overflow-y-auto px-5 py-4">
          <fieldset disabled={busy} className="space-y-4">
            <label className="block space-y-2 text-sm"><span className="text-xs text-muted-foreground">标题</span><Textarea aria-label="小红书发布标题" rows={2} value={title} onChange={event => editDraft({ title: event.target.value, caption, tagText })}/></label>
            <label className="block space-y-2 text-sm"><span className="text-xs text-muted-foreground">正文</span><Textarea aria-label="小红书发布正文" rows={7} value={caption} onChange={event => editDraft({ title, caption: event.target.value, tagText })}/></label>
            <label className="block space-y-2 text-sm"><span className="text-xs text-muted-foreground">话题标签（空格或逗号分隔）</span><Textarea aria-label="小红书话题标签" rows={2} value={tagText} onChange={event => editDraft({ title, caption, tagText: event.target.value })}/></label>
            {draft && <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground"><p>{draftStored ? "文案已保存在当前浏览器" : "浏览器无法保存草稿，请在关闭前复制文案。"}</p><Button type="button" size="sm" variant="outline" onClick={() => editDraft(null)}>恢复生成初稿</Button></div>}
            <div className="space-y-2 rounded-xl border p-3 text-sm">
              <p className="font-medium">最终稿核对</p>
              <p className="text-xs text-muted-foreground">按当前标题、正文和话题检查。本地提示供人工核对，不拦截发布。</p>
              {audit.length ? <ul className="list-disc space-y-1 pl-5">{audit.map((issue, i) => <li key={`${issue.kind}-${i}`}>{issue.message}<span className="break-words text-xs text-muted-foreground">（{issue.evidence}）</span></li>)}</ul> : <p className="text-xs text-muted-foreground">未发现常见问题，请再核对事实和配图。</p>}
            </div>
            {state.message && (state.status !== "draft_ready" || state.browserAttached) && <p role="status" className="text-sm">{state.message}</p>}
            {scheduleMessage && <p role="status" className="text-sm">{scheduleMessage}</p>}
            {state.status === "draft_ready" && !state.browserAttached && <p className="text-sm text-amber-800">填稿连接已断开。请再点「打开创作中心并填入内容」，看到 Chrome 的连接请求时点「允许」。</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {!ready && <p className="text-xs text-muted-foreground">配图全部生成完成后才能准备发布。</p>}
            {canConfirm && <div className="space-y-3 rounded-xl bg-muted/40 p-4"><p className="text-sm">请核对登录账号和图片顺序，并按创作中心的要求标识 AI 生成内容。</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>我已检查创作中心里的账号、标题、正文、标签和配图。</label>
              <div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-sm">定时发布时间<input type="datetime-local" className="rounded border bg-background p-2" value={publishTime} onChange={event => setPublishTime(event.target.value)}/></label><Button type="button" variant="outline" disabled={!confirmed || !publishTime || busy} onClick={schedulePublish}>预约自动发布</Button></div>
              <p className="text-xs text-muted-foreground">定时发布使用这份已核对的草稿。关闭应用、退出登录或切换创作中心草稿后，需要重新准备并预约。</p>
            </div>}
            {state.status === "uncertain" && state.projectId === projectId && <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"><p>提交结果不明确。先在小红书账号主页检查是否已经发布，系统不会自动重发。</p><label className="flex items-start gap-2"><input type="checkbox" checked={verifiedNotPublished} onChange={event => setVerifiedNotPublished(event.target.checked)}/>我已确认账号中没有这篇笔记，并授权解除待核实状态。</label><Button variant="outline" disabled={busy || !verifiedNotPublished} onClick={releaseUncertainState}>解除待核实状态</Button></div>}
            {state.status === "uncertain" && state.projectId && state.projectId !== projectId && <a className="text-sm underline" href={`/xiaohongshu?project=${encodeURIComponent(state.projectId)}`}>打开待核实的作品</a>}
          </fieldset>
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t px-5 py-4">
          {preparing && <p role="status" className="w-full text-sm text-muted-foreground">正在连接浏览器并准备草稿。若 Chrome 弹出连接请求，请点「允许」。</p>}
          <a className={buttonVariants({ variant: "outline" })} href={XHS_CREATOR_URL} target="_blank" rel="noopener noreferrer">用系统浏览器打开</a>
          <Dialog.Close asChild><Button type="button" variant="outline" disabled={busy}>关闭</Button></Dialog.Close>
          {ready && state.status !== "uncertain" && (
            <Button type="button" disabled={busy || state.status === "submitting" || (canConfirm ? !confirmed : !title.trim() || !caption.trim())} onClick={canConfirm ? publish : prepare}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
              {canConfirm ? "确认发布" : state.status === "login_required" ? "已登录，填入内容" : "打开创作中心并填入内容"}
            </Button>
          )}
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
