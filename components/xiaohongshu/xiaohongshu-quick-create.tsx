"use client";
import Link from "next/link";
import { XiaohongshuGallery, type XhsGallerySection } from "./xiaohongshu-gallery";
import { imageDisplayProgress } from "@/lib/tasks/image-progress";
import { v4ImageNeedsSingleRetry } from "@/lib/detail-runs/v4-image-recovery";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fileToBase64Payload } from "@/lib/utils/base64-upload";
import type { RunCheckpoint } from "@/lib/detail-runs/contracts";
import type { V4Checkpoint } from "@/lib/detail-runs/service-v4";
import { auditXhsClaimSources, auditXhsPost, xhsSourceNotesFromBrief } from "@/lib/detail-runs/xhs-copy-audit";
import { XhsPublishPanel } from "./xhs-publish-panel";
import { XhsSchedulePanel } from "./xhs-schedule-panel";
import { PageHeader } from "@/components/shared/page-header";
import type { TrendTopic } from "@/lib/services/xhs-online-topics";

type Project = { id: string; name: string; description: string; modelSnapshot?: { socialPost?: { title: string; caption: string; hashtags: string[]; claimChecks?: { text: string; evidence: string; kind: "fact" | "experience" | "metric" | "comparison" }[] } }; sections: XhsGallerySection[] };
type SimilarPost = { id: string; title: string; projectName: string; score: number; updatedAt?: string };
type ReusableSource = { projectId: string; projectName: string; identity: string; facts: { id: string; label: string; value: string; sourceId: string }[] };
type XiaohongshuCheckpoint = RunCheckpoint & Pick<V4Checkpoint, "requests" | "lastError" | "stage">;
type Run = { id: string; status: string; stage: string; error?: string | null; draining?: boolean; checkpoint: XiaohongshuCheckpoint };
const retryableTextStages = ["PLAN", "ART_DIRECTION", "INPUT_SUGGESTIONS"];

function needsRetryConsent(checkpoint: XiaohongshuCheckpoint) {
  const { requests, images } = checkpoint;
  const stage = checkpoint.lastError?.stage || checkpoint.stage;
  const legacyUncertainText = !requests && ((stage === "PLAN" && !checkpoint.plan) || (stage === "ART_DIRECTION" && !checkpoint.artDirection));
  const uncertainText = retryableTextStages.some(stage => {
    const state = requests?.[stage]?.state;
    return state === "uncertain" || state === "running";
  });
  const uncertainImage = images.some(image => {
    if (image.assetId || image.correctionCount >= 1 || !["generating", "uncertain"].includes(image.state)) return false;
    const request = requests?.[`GENERATE:${image.sectionId}`];
    return !request?.resultSource && (!request?.upstreamTask || request.upstreamTask.status === "failed");
  });
  return legacyUncertainText || uncertainText || uncertainImage;
}
async function data(response: Response) { const body = await response.json(); if (!body.success) throw new Error(body.error?.message || "请求失败"); return body.data; }
const post = (url: string, body: unknown = {}) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(data);


export function XiaohongshuQuickCreate({ initialProjectId, localPublisherEnabled }: { initialProjectId?: string; localPublisherEnabled: boolean }) {
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [recentProjectId, setRecentProjectId] = useState<string>();
  const [contentGoal, setContentGoal] = useState("产品介绍");
  const [voice, setVoice] = useState("自然分享");
  const [sourceNotes, setSourceNotes] = useState("");
  const [reusableSources, setReusableSources] = useState<ReusableSource[]>([]);
  const [selectedSourceFacts, setSelectedSourceFacts] = useState<Record<string, boolean>>({});
  const [showReusableSources, setShowReusableSources] = useState(false);
  const [loadingReusableSources, setLoadingReusableSources] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [id, setId] = useState(initialProjectId);
  const [project, setProject] = useState<Project | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [similarPosts, setSimilarPosts] = useState<SimilarPost[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [answer, setAnswer] = useState("");
  const [retryApprovedRunId, setRetryApprovedRunId] = useState<string | null>(null);
  const locked = useRef(false);
  const uploaded = useRef(0);
  const chooser = useRef<HTMLInputElement>(null);
  const [suggestedTrend, setSuggestedTrend] = useState("");
  const topicRequest = useRef<AbortController>();
  const [topicLoading, setTopicLoading] = useState(false);
  const [topicError, setTopicError] = useState("");
  const [topicKeyword, setTopicKeyword] = useState("");
  const [topicOptions, setTopicOptions] = useState<TrendTopic[]>([]);
  const [unmatchedKeyword, setUnmatchedKeyword] = useState("");
  const fallbackKeyword = topicError && unmatchedKeyword === topicKeyword.trim() ? unmatchedKeyword : "";
  const draftBrief = fallbackKeyword && suggestedTrend ? "" : brief.trim();
  const writingBrief = draftBrief || (fallbackKeyword
    ? `围绕「${fallbackKeyword}」写一篇小红书图文。不引用未经核实的热点或数据。`
    : sourceNotes.trim() ? "根据我提供的素材写一篇小红书图文，聚焦其中最实用的信息。" : "");
  const waitingForCopy = run?.status === "WAITING_XHS_COPY";
  const active = run && ["PENDING", "RUNNING", "WAITING_INPUT", "WAITING_XHS_COPY"].includes(run.status);
  const generating = run?.status === "PENDING" || run?.status === "RUNNING";
  const singleRetry = run && ["PARTIAL", "FAILED", "INTERRUPTED"].includes(run.status)
    ? run.checkpoint.images.filter(image => v4ImageNeedsSingleRetry(image, run.checkpoint.requests?.[`GENERATE:${image.sectionId}`])) : [];
  const requiresRetryConsent = run && !active && run.status !== "COMPLETED" ? needsRetryConsent(run.checkpoint) : false;
  const onlySingleRetry = !!run && singleRetry.length > 0 && !requiresRetryConsent && singleRetry.length === run.checkpoint.images.filter(image => !image.assetId).length;
  const canResume = run && !active && run.status !== "COMPLETED" && !onlySingleRetry;
  const retryApproved = !!run && retryApprovedRunId === run.id;
  const selectTopic = useCallback((topic: TrendTopic) => {
    try {
      const key = "mxpage:recent-online-xhs-topics";
      const recent = (sessionStorage.getItem(key) ?? "").split(",").filter(id => id && id !== topic.id);
      sessionStorage.setItem(key, [topic.id, ...recent].slice(0, 20).join(","));
    } catch {}
    setBrief(topic.brief);
    setContentGoal("问题解答");
    setSuggestedTrend(topic.title);
  }, []);
  const suggestTopic = useCallback(async (keyword = "", autoFill = true) => {
    topicRequest.current?.abort();
    const controller = new AbortController();
    topicRequest.current = controller;
    setTopicLoading(true);
    setTopicError("");
    setUnmatchedKeyword("");
    setTopicOptions([]);
    let recent: string[] = [];
    try {
      recent = (sessionStorage.getItem("mxpage:recent-online-xhs-topics") ?? "").split(",").filter(Boolean).slice(0, 20);
    } catch {}
    try {
      const query = new URLSearchParams({ recent: recent.join(","), q: keyword.trim() });
      const { topics }: { topics: TrendTopic[] } = await fetch(`/api/xiaohongshu/topics?${query}`, { cache: "no-store", signal: controller.signal }).then(data);
      if (controller.signal.aborted) return;
      setTopicOptions(topics);
      if (!topics.length) {
        setUnmatchedKeyword(keyword.trim());
        setTopicError("当前热榜没有匹配的话题，可以直接按你填写的内容生成。");
        return keyword.trim();
      }
      else if (autoFill) selectTopic(topics[0]);
    } catch {
      if (!controller.signal.aborted) {
        setUnmatchedKeyword(keyword.trim());
        setTopicError("暂时没取到在线选题，可以直接按你填写的内容生成。");
        return keyword.trim();
      }
    } finally {
      if (!controller.signal.aborted) setTopicLoading(false);
    }
  }, [selectTopic]);
  useEffect(() => {
    if (initialProjectId) return;
    try { setRecentProjectId(localStorage.getItem("mxpage:last-xhs-project") || undefined); } catch {}
    void suggestTopic();
    return () => topicRequest.current?.abort();
  }, [initialProjectId, suggestTopic]);
  useEffect(() => { const urls = files.map(f=>URL.createObjectURL(f)); setPreviews(urls); return ()=>urls.forEach(URL.revokeObjectURL); }, [files]);
  useEffect(() => {
    if (!id) return;
    let stopped = false; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try { const [p,r] = await Promise.all([fetch(`/api/projects/${id}`).then(data), fetch(`/api/projects/${id}/detail-runs`).then(data)]); if (!stopped) { setProject(p); setRun(r); setError(""); } }
      catch(e) { if (!stopped) setError(e instanceof Error ? e.message : "读取进度失败"); }
      finally { if (!stopped) timer = setTimeout(poll, 2500); }
    }
    void poll(); return ()=>{stopped=true;clearTimeout(timer);};
  }, [id]);
  async function act(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current=true;setBusy(true);setActionError("");
    try { await work(); } catch(e) { const message=e instanceof Error ? e.message : "操作失败";setActionError(message);toast.error(message); }
    finally { locked.current=false;setBusy(false); }
  }
  async function searchFromKeyword() {
    if (locked.current || topicLoading) return;
    const keyword = await suggestTopic(topicKeyword, !brief.trim());
    if (keyword) await start(keyword);
  }
  async function start(keyword?: string) {
    await act(async () => {
      const requirements = keyword
        ? [`围绕「${keyword}」写一篇小红书图文。不引用未经核实的热点或数据。`, !suggestedTrend && brief.trim()].filter(Boolean).join("\n")
        : writingBrief;
      if (!id && !requirements) return;
      topicRequest.current?.abort();
      setTopicLoading(false);
      const structuredBrief = [
        `内容目的：${contentGoal}`,
        `账号口吻：${voice}`,
        sourceNotes.trim() ? `已核实素材：${sourceNotes.trim()}` : "已核实素材：未补充；不要虚构个人经历、指标或引用。",
        `创作要求：${requirements}`,
      ].join("\n");
      let projectId = id;
      if (!projectId) {
        const p = await post("/api/projects", { name: (keyword || draftBrief || fallbackKeyword || sourceNotes.trim()).slice(0,60).padEnd(2,"创作"), platform: "xiaohongshu", style: "generic_clean", description: structuredBrief });
        projectId = p.id; setId(p.id); setProject({ ...p, sections: [] });
        try { localStorage.setItem("mxpage:last-xhs-project",p.id); } catch {}
      }
      for (let i=uploaded.current;i<files.length;i++) { await post(`/api/projects/${projectId}/assets/upload`,{type:i===0?"MAIN":"REFERENCE",...await fileToBase64Payload(files[i])}); uploaded.current=i+1; }
      setRun(await post(`/api/projects/${projectId}/detail-runs`, { idempotencyKey: `xhs:${projectId}`, mode: "xhs", reviewXhsCopy: true }));
    });
  }
  async function loadReusableSources() {
    setLoadingReusableSources(true);
    try {
      const sources = await fetch("/api/xiaohongshu/confirmed-facts").then(data);
      setReusableSources(Array.isArray(sources) ? sources : []);
      setShowReusableSources(true);
    } catch (e) {
      const message = e instanceof Error ? e.message : "读取已确认资料失败";
      toast.error(message);
    } finally { setLoadingReusableSources(false); }
  }
  function applyReusableFacts() {
    const lines = reusableSources.flatMap(source => source.facts
      .filter(fact => selectedSourceFacts[`${source.projectId}:${fact.id}`])
      .map(fact => `- ${fact.label}：${fact.value}（来源作品：${source.projectName}；资料来源：${fact.sourceId}）`));
    if (!lines.length) { toast.error("先选择要带入的资料"); return; }
    const heading = "以下商品资料来自已确认的作品，仅用于本次创作；按需删改：";
    if (lines.length > 10) { toast.error("一次最多带入 10 条，请减少勾选"); return; }
    const next = [sourceNotes.trim(), heading, ...lines].filter(Boolean).join("\n");
    if (next.length > 2000) { toast.error("素材合计超过 2000 字，请减少已选资料或删减原素材"); return; }
    setSourceNotes(next);
    setSelectedSourceFacts({});
    setShowReusableSources(false);
    toast.success(`已带入 ${lines.length} 条资料，请核对后生成`);
  }
  async function control(action: string, body: unknown = {}) {
    if (!id || !run) return;
    await act(async ()=>{setRun(await post(`/api/projects/${id}/detail-runs/${run.id}/${action}`,body));});
  }
  async function resume() {
    if (!canResume || run.draining || (requiresRetryConsent && !retryApproved)) return;
    setRetryApprovedRunId(null);
    await control("resume", { retryUncertain: Boolean(requiresRetryConsent && retryApproved) });
  }
  async function copy(text: string) { try { await navigator.clipboard.writeText(text); toast.success("已复制"); } catch { toast.error("复制失败，请选择文字手动复制。"); } }
  function reset() {
    if (id) {
      setRecentProjectId(id);
      try { localStorage.setItem("mxpage:last-xhs-project", id); } catch {}
    }
    if (initialProjectId) {
      router.replace("/xiaohongshu");
      return;
    }
    setId(undefined);
    setProject(null);
    setRun(null);
    setFiles([]);
    setSelectedSourceFacts({});
    setBrief("");
    setSuggestedTrend("");
    setTopicKeyword("");
    void suggestTopic();
    setVoice("自然分享");
    setSourceNotes("");
    setError("");
    setActionError("");
    setRetryApprovedRunId(null);
    uploaded.current = 0;
  }
  const social = project?.modelSnapshot?.socialPost;
  const tags = social?.hashtags.map(t=>`#${t.replace(/^#+/,"")}`).join(" ") || "";
  const postCopy = social ? [social.title, social.caption, tags].filter(Boolean).join("\n\n") : "";
  const audit = social ? auditXhsPost(social) : [];
  const savedSourceNotes = xhsSourceNotesFromBrief(project?.description);
  const sourceChecks = social ? auditXhsClaimSources(social, savedSourceNotes) : [];
  useEffect(() => {
    if (!social) { setSimilarPosts([]); return; }
    let cancelled = false;
    fetch("/api/xiaohongshu/similarity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: id, title: social.title, caption: social.caption }) })
      .then(data)
      .then(result => { if (!cancelled) setSimilarPosts(Array.isArray(result) ? result : []); })
      .catch(() => { if (!cancelled) setSimilarPosts([]); });
    return () => { cancelled = true; };
  }, [id, social?.title, social?.caption]);
  return <section className="xhs-writing-desk mx-auto max-w-5xl space-y-5">
    <PageHeader title="小红书图文" description="选好主题后先生成文案，确认后再生成配图。"/>
    {localPublisherEnabled && <XhsSchedulePanel/>}
    {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
    {(!id || waitingForCopy) && <div className={id ? undefined : "xhs-compose"}>
      <div className="xhs-topic-pane space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="xhs-brief" className="text-lg font-semibold">你想发什么？</label>
          {id ? <Button type="button" variant="outline" size="sm" disabled={!postCopy} onClick={() => void copy(postCopy)}>复制全部</Button> : <div className="flex flex-wrap items-center gap-3">
            {recentProjectId && <Link className="text-sm underline" href={`/xiaohongshu?project=${encodeURIComponent(recentProjectId)}`}>打开上次作品</Link>}
            <Button type="button" variant="outline" size="sm" disabled={busy || topicLoading} onClick={() => void suggestTopic(topicKeyword, !brief.trim() || !!suggestedTrend)}>换个选题</Button>
          </div>}
        </div>
        <Textarea id="xhs-brief"
          aria-label={id ? "生成的发布文案" : "创作要求"}
          value={id ? postCopy : brief}
          readOnly={!!id}
          onChange={id ? undefined : event => { topicRequest.current?.abort(); setTopicLoading(false); setTopicError(""); setBrief(event.target.value); setSuggestedTrend(""); }}
          maxLength={id ? undefined : 4000}
          rows={6}
          placeholder={id ? "正在读取文案…" : "例如：租房做饭，你会为了省台面选小电饭煲吗？对比两种选择，配 4 张图。"}
        />
        {waitingForCopy && social && <div className="flex flex-wrap items-center gap-3">
          <Button disabled={busy || run.draining} onClick={() => void control("resume", { confirmXhsCopy: true })}>下一步</Button>
          <p className="text-sm text-muted-foreground">核对文案后，继续生成配图。</p>
        </div>}
        {!id && <>
        {topicLoading && <p role="status" className="text-xs text-muted-foreground">正在获取在线选题…</p>}
        {topicError && <p role="status" className="text-xs text-muted-foreground">{topicError}</p>}
        {suggestedTrend && !(fallbackKeyword && !draftBrief) && <p className="text-xs text-muted-foreground">选题来源：百度热搜 · {suggestedTrend}</p>}
        {fallbackKeyword && !draftBrief && <p className="text-xs text-muted-foreground">将按关键词「{fallbackKeyword}」生成。</p>}
        <form className="flex flex-wrap gap-2" aria-describedby="xhs-keyword-hint" onSubmit={event => { event.preventDefault(); void searchFromKeyword(); }}>
          <input aria-label="选题关键词" placeholder="按关键词搜热榜，例如：通勤" className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" value={topicKeyword} maxLength={40} onChange={event => { topicRequest.current?.abort(); setTopicLoading(false); setTopicError(""); setTopicKeyword(event.target.value); }} />
          <Button type="submit" variant="outline" size="sm" disabled={busy || topicLoading}>搜索选题</Button>
          <p id="xhs-keyword-hint" className="basis-full text-xs text-muted-foreground">没有找到热点时，会按关键词先生成文案。</p>
        </form>
        {topicOptions.length > 0 && <ul aria-label="在线选题候选" className="flex flex-wrap gap-2">
          {topicOptions.map(topic => <li key={topic.id} className="max-w-full"><Button type="button" variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal text-left" aria-pressed={suggestedTrend === topic.title} disabled={busy} onClick={() => selectTopic(topic)}>{topic.title}</Button></li>)}
        </ul>}
        </>}
      </div>
      {!id && <>
      <div className="xhs-material-pane min-w-0 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-2 text-sm font-medium">内容目的<select aria-label="内容目的" value={contentGoal} onChange={e=>setContentGoal(e.target.value)} className="mt-2 block h-11 w-full rounded-xl border bg-background px-3 font-normal"><option>产品介绍</option><option>使用记录</option><option>步骤教程</option><option>选购对比</option><option>问题解答</option><option>清单分享</option></select></label>
        <label className="space-y-2 text-sm font-medium">账号口吻<select aria-label="账号口吻" value={voice} onChange={e=>setVoice(e.target.value)} className="mt-2 block h-11 w-full rounded-xl border bg-background px-3 font-normal"><option>自然分享</option><option>品牌说明</option><option>中性科普</option></select></label>
      </div>
      <label className="block space-y-2 text-sm font-medium">已核实素材（可选）<Textarea aria-label="已核实素材" value={sourceNotes} onChange={e=>setSourceNotes(e.target.value)} maxLength={2000} rows={3} placeholder="例如：官方说明书写明额定功率 800W；我没有亲自使用过，不写成亲测。"/><span className="block text-xs font-normal text-muted-foreground">只填写你愿意作为事实依据的内容；留空时不会自动补出体验或指标。</span></label>
      <div className="space-y-3"><Button type="button" variant="outline" disabled={loadingReusableSources} onClick={loadReusableSources}>{loadingReusableSources ? "正在读取…" : "从已确认的商品作品选资料"}</Button>
        {showReusableSources && <div className="space-y-3 rounded-xl border p-4"><p className="text-sm font-medium">选择要带入的事实</p>{reusableSources.length === 0 ? <p className="text-sm text-muted-foreground">还没有可复用的已确认商品资料。</p> : reusableSources.map(source=><fieldset key={source.projectId} className="space-y-2 border-t pt-3"><legend className="text-sm font-medium">{source.identity} · {source.projectName}</legend>{source.facts.map(fact=>{const key=`${source.projectId}:${fact.id}`;return <label key={key} className="flex items-start gap-2 text-sm font-normal"><input type="checkbox" checked={!!selectedSourceFacts[key]} onChange={e=>setSelectedSourceFacts(current=>({...current,[key]:e.target.checked}))}/><span>{fact.label}：{fact.value}<span className="block text-xs text-muted-foreground">来源：{fact.sourceId}</span></span></label>})}</fieldset>)}<div className="flex gap-2"><Button type="button" size="sm" onClick={applyReusableFacts} disabled={!Object.values(selectedSourceFacts).some(Boolean)}>带入素材并核对</Button><Button type="button" size="sm" variant="ghost" onClick={()=>setShowReusableSources(false)}>关闭</Button></div></div>}</div>
      <div className="flex flex-wrap items-center gap-3"><Button disabled={busy} variant="outline" onClick={()=>chooser.current?.click()}><Paperclip className="mr-2 h-4 w-4"/>添加参考图（可选）</Button><span className="text-xs text-muted-foreground">默认 5 张竖版图，可在要求中指定 1–8 张或页。</span></div>
      <p className="text-xs leading-6 text-muted-foreground">可以指定配图风格，留空则按选题安排。生成多张时，支持参考图的模型会用封面的配色和字体作为内页参考。</p>
      <input ref={chooser} className="hidden" type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e=>{const next=[...files,...Array.from(e.target.files||[])];e.target.value="";if(next.length>4||next.some(f=>f.size>10*1024*1024||!["image/png","image/jpeg","image/webp"].includes(f.type))){toast.error("最多 4 张参考图，每张不超过 10MB，支持 PNG、JPEG、WebP。");return;}setFiles(next);}}/>
      {!!files.length && <div className="flex flex-wrap gap-3">{files.map((f,i)=><div key={i} className="relative"><img src={previews[i]} alt={f.name} className="h-20 w-20 rounded-xl border object-contain"/><button disabled={busy} aria-label={`移除参考图 ${i+1}`} className="absolute -right-1 -top-1 rounded-full border bg-card p-1" onClick={()=>setFiles(files.filter((_,j)=>j!==i))}><X size={12}/></button></div>)}</div>}
      </div>
      <div className="xhs-compose-actions"><Button className="h-11 w-full sm:w-auto" disabled={busy || topicLoading || !writingBrief} onClick={() => void start()}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}生成文案</Button></div>
      </>}
    </div>}
    {id && <>
      <div className="space-y-3 rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="status"><p className="font-medium">{busy ? "正在处理…" : run?.checkpoint.stage === "PLAN" && generating ? "正在生成文案…" : run?.stage || "准备创作"}</p>{!!run?.checkpoint.images.length && <p className="mt-1 text-sm text-muted-foreground">已生成 {run.checkpoint.images.filter(image => image.assetId).length} / {run.checkpoint.images.length} 张{run.status === "PARTIAL" ? " · 部分完成，请检查" : ""}</p>}</div>
          <div className="flex gap-2">{active ? <Button disabled={busy} variant="outline" onClick={() => control("cancel")}>停止</Button> : <>
            <Button disabled={busy} variant="outline" onClick={reset}>再创作一篇</Button>
            {!run && <Button disabled={busy} onClick={() => void start()}>生成文案</Button>}
            {canResume && <Button disabled={busy || run.draining || (requiresRetryConsent && !retryApproved)} onClick={resume}>
              {run.draining ? "等待请求收尾" : requiresRetryConsent ? "重试并继续" : "继续"}
            </Button>}
          </>}</div>
        </div>
        {run && requiresRetryConsent && <div className="space-y-2 text-sm">
          <Link className="underline" href={`/monitor/usage?projectId=${encodeURIComponent(id)}`}>查看本任务的 API 调用记录</Link>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={retryApproved} disabled={busy || run.draining} onChange={event => setRetryApprovedRunId(event.target.checked ? run.id : null)}/>
            重试结果未确认的请求，可能再次计费
          </label>
        </div>}
        {singleRetry.length > 0 && <div className="space-y-2 text-sm">
          <p>这些图片已用完整单重试机会，可以单张补生成，可能再次计费。</p>
          {singleRetry.map(image => <Link key={image.sectionId} className="block underline" href={`/projects/${id}/editor?edit=${encodeURIComponent(image.sectionId)}`}>去补图：{image.title}</Link>)}
        </div>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {run?.error && !onlySingleRetry && <p className="text-sm text-muted-foreground">{run.error}</p>}
      {run?.status === "WAITING_INPUT" && <div className="space-y-3 rounded-2xl border p-5"><p className="font-medium">还需要一点信息</p>{run.checkpoint.questions?.map((q,i)=><p key={i} className="text-sm">{q.text}</p>)}<Textarea aria-label="补充信息" value={answer} onChange={e=>setAnswer(e.target.value)}/><div className="flex gap-2"><Button disabled={busy||!answer.trim()} onClick={()=>control("answers",{answer})}>回答并继续</Button>{!run.checkpoint.questions?.some(q=>q.blocking)&&<Button disabled={busy} variant="outline" onClick={()=>control("answers",{skip:true})}>按现有信息继续</Button>}<Link className="text-sm underline" href={`/projects/${id}/editor`}>补充图片</Link></div></div>}
      {!!project?.sections.length && <XiaohongshuGallery projectId={id} sections={project.sections} progress={imageDisplayProgress(run?.checkpoint.images || [], generating)} runActive={generating}/>}
      {social && (!waitingForCopy || audit.length > 0) && <div className="space-y-5 rounded-2xl border bg-card p-5">
        {!waitingForCopy && <>
          <div className="flex items-center justify-between"><h2 className="font-semibold">发布文案</h2><Button size="sm" variant="outline" onClick={() => copy(postCopy)}>复制全部</Button></div>
          <div><p className="mb-2 text-xs text-muted-foreground">标题</p><p className="text-lg font-semibold">{social.title}</p></div>
          <div><p className="mb-2 text-xs text-muted-foreground">正文</p><p className="whitespace-pre-wrap leading-7">{social.caption}</p></div>
          <p className="text-sm text-muted-foreground">{tags}</p>
        </>}
        {audit.length > 0 && <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-4 text-sm text-amber-950"><p className="font-medium">发布前核对</p><p className="mt-1 text-xs text-amber-900/80">这是本地编辑提示，不代表平台审核结果。</p><ul className="mt-2 list-disc space-y-1 pl-5">{audit.map((item, index) => <li key={`${item.kind}-${index}`}>{item.message}<span className="ml-1 text-xs text-amber-900/70">（{item.evidence}）</span></li>)}</ul></div>}
      </div>}
      {social && localPublisherEnabled && <XhsPublishPanel key={id} projectId={id} post={social} ready={run?.status === "COMPLETED" && !!project?.sections.length && project.sections.every(section => !!section.imageUrl)}/>}
      {social && (sourceChecks.length > 0 || similarPosts.length > 0 || (social.claimChecks?.length ?? 0) === 0) && <div className="space-y-3 rounded-xl border border-amber-300/70 bg-amber-50/70 p-4 text-sm text-amber-950"><p className="font-medium">素材出处与重复内容提示</p><p className="text-xs text-amber-900/80">本地编辑提示，不代表平台审核或原创度判定。</p>
         {sourceChecks.length > 0 ? <div className="space-y-2">{sourceChecks.map((item,index)=><div key={item.text+index} className="rounded-lg bg-white/70 p-3"><p>文案：{item.text}</p><p className="mt-1 text-xs">素材原文：{item.evidence || "未提供"}</p><p className="mt-1 text-xs">{item.message}</p></div>)}</div> : (social.claimChecks?.length ?? 0) === 0 && <p className="text-xs">没有逐句出处记录。请对照已核实素材，检查文案中的事实、体验和数字。</p>}
         {similarPosts.length > 0 && <div className="space-y-1 border-t border-amber-300/60 pt-3"><p className="font-medium">与近期笔记相似</p>{similarPosts.map(item=><p key={item.id} className="text-xs">{item.projectName} · {item.title} · 文本相似提示 {item.score}%</p>)}<p className="text-xs text-amber-900/80">可以围绕另一个真实问题补充新信息；相似度仅作提醒。</p></div>}
       </div>}
      {social && !waitingForCopy && <p className="text-xs text-muted-foreground">文案与配图由 AI 生成，发布前请核对事实、文字和画面；发布配图时，请按小红书发布界面的要求标识 AI 生成内容。结果会保留在“我的作品”。</p>}
    </>}
  </section>;
}
