"use client";
import Link from "next/link";
import React, { Fragment, useEffect, useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { hydrateTaskRequests, taskRequests } from "@/lib/tasks/client-requests";
import { queueKindLabels, taskIsRunning, taskStatusLabels, taskCenterGroup, type TaskQueueItem } from "@/lib/tasks/queue";
import { ImageCallTimeline } from "./image-call-timeline";
import { projectTaskDuration } from "@/lib/tasks/timing";
import { TaskTimer } from "./task-timer";
import { ImageTaskAction } from "./image-task-action";

export function TaskHistory() {
  const [items, setItems] = useState<TaskQueueItem[]>([]);
  const [group, setGroup] = useState("attention"), [search, setSearch] = useState("");
  const [kind, setKind] = useState("all"), [page, setPage] = useState(1);
  const [error, setError] = useState(""), [loading, setLoading] = useState(true);
  const [historyCursors, setHistoryCursors] = useState<string[]>([]);
  const cursor = historyCursors.at(-1) ?? "";
  const historyQuery = new URLSearchParams({ group: "history", kind, search: search.trim(), cursor }).toString();
  const [history, setHistory] = useState<{ query: string; items: TaskQueueItem[]; nextCursor: string | null }>();
  const [historyError, setHistoryError] = useState("");
  const requests = useStore(taskRequests, state => state.entries);
  useEffect(() => {
    hydrateTaskRequests();
    let stopped = false, fetching = false, active = true, timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const refresh = async () => {
      if (stopped || fetching) return;
      clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      fetching = true;
      try {
        const response = await fetch("/api/tasks/queue", { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok || !body.success || !Array.isArray(body.data)) throw new Error();
        if (!stopped) { setItems(body.data); setError(""); active = body.data.some(taskIsRunning); }
      } catch { if (!stopped) setError("暂时无法同步记录，已显示的耗时记录会保留。"); }
      finally { fetching = false; if (!stopped) { setLoading(false); timer = setTimeout(refresh, active ? 5000 : 30000); } }
    };
    const visible = () => { if (document.visibilityState !== "hidden") void refresh(); };
    document.addEventListener("visibilitychange", visible); window.addEventListener("focus", visible); window.addEventListener("mxpage:queue-refresh", visible);
    void refresh();
    return () => { stopped = true; clearTimeout(timer); controller.abort(); document.removeEventListener("visibilitychange", visible); window.removeEventListener("focus", visible); window.removeEventListener("mxpage:queue-refresh", visible); };
  }, []);
  useEffect(() => {
    if (group !== "history") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        setHistoryError("");
        try {
          const response = await fetch(`/api/tasks/queue?${historyQuery}`, { cache: "no-store", signal: controller.signal });
          const body = await response.json();
          if (!response.ok || !body.success || !Array.isArray(body.data?.items)) throw new Error();
          if (!controller.signal.aborted) setHistory({ query: historyQuery, ...body.data });
        } catch { if (!controller.signal.aborted) setHistoryError("暂时无法读取已结束记录，请重试。"); }
      }, 250);
    };
    refresh();
    window.addEventListener("mxpage:queue-refresh", refresh);
    window.addEventListener("focus", refresh);
    return () => { clearTimeout(timer); controller.abort(); window.removeEventListener("mxpage:queue-refresh", refresh); window.removeEventListener("focus", refresh); };
  }, [group, historyQuery]);
  const all = [...items, ...requests.filter(item => taskCenterGroup(item) !== "history")];
  const historyPage = history?.query === historyQuery ? history : undefined;
  const filtered = group === "history" ? historyPage?.items ?? [] : (group === "local" ? requests : all)
    .filter(item => (kind === "all" || item.kind === kind) && (group === "local" || taskCenterGroup(item) === group) && item.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const pages = Math.max(1, Math.ceil(filtered.length / 20)), currentPage = Math.min(page, pages);
  const displayed = group === "history" ? filtered : filtered.slice((currentPage - 1) * 20, currentPage * 20);
  const displayError = group === "history" ? historyError : error;
  const resetPage = () => { setPage(1); setHistoryCursors([]); };
  return <section className="space-y-6">
    <header><Link href="/history" className="text-sm text-muted-foreground">← 我的作品</Link><h1 className="mt-3 text-2xl font-semibold">任务中心</h1><p className="mt-2 text-sm text-muted-foreground">待处理任务不受时间限制。已结束记录可翻页和搜索；本机识别记录仅保存在当前浏览器。</p></header>
    <div className="flex flex-wrap gap-2" role="group" aria-label="任务状态筛选">{[["attention", "等你处理"], ["running", "正在执行"], ["history", "已结束"], ["local", "本机识别"]].map(([value, label]) => <Button key={value} variant={group === value ? "default" : "outline"} size="sm" aria-pressed={group === value} onClick={() => { setGroup(value); resetPage(); }}>{label}{value === "history" ? "" : `（${value === "local" ? requests.length : all.filter(item => taskCenterGroup(item) === value).length}）`}</Button>)}</div>
    <input aria-label="搜索任务或项目" placeholder="搜索任务或项目名称" className="w-full rounded-xl border bg-background px-3 py-2 text-sm" maxLength={200} value={search} onChange={event => { setSearch(event.target.value); resetPage(); }}/>

    <div className="flex flex-wrap items-center gap-3"><label className="text-sm">任务类型 <select aria-label="任务类型" value={kind} onChange={event => { setKind(event.target.value); resetPage(); }} className="ml-2 rounded-xl border bg-background px-3 py-2"><option value="all">全部类型</option>{Object.entries(queueKindLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><span className="text-sm text-muted-foreground">{group === "history" ? "本页 " : ""}{filtered.length} 项记录</span></div>
    {displayError && <p role="status" className="text-sm text-muted-foreground">{displayError}</p>}
    <div className="overflow-x-auto rounded-2xl border"><table className="w-full min-w-[540px] table-fixed text-left text-sm"><thead className="bg-muted/40 text-muted-foreground"><tr>{["任务", "状态", "处理耗时", ""].map((label,i) => <th key={i} className={`whitespace-nowrap px-3 py-3 font-medium ${["w-[38%]", "w-[23%]", "w-[25%]", "w-[14%]"][i]}`}>{label}</th>)}</tr></thead>
      <tbody>{displayed.map(item => <Fragment key={item.id}><tr className="border-t"><td className="px-3 py-4"><p className="truncate" title={item.title}>{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{queueKindLabels[item.kind]} · {item.completed}/{item.total} {item.unit}</p><p className="mt-1 text-[11px] text-muted-foreground">{new Date(item.createdAt).toLocaleString("zh-CN", { hour12: false })}</p></td><td className="px-3 text-xs">{taskStatusLabels[item.status] || item.status}<p className="mt-2 text-muted-foreground">{item.message}</p>{!!item.uncertain && <p className="mt-2 text-amber-700">结果未确认，请先核对调用记录；重新生成可能再次计费。</p>}</td><td className="px-3"><TaskTimer timing={item.elapsedMs === undefined ? projectTaskDuration(item) : { elapsedMs: item.elapsedMs, timerStartedAt: item.status === "RUNNING" ? item.timerStartedAt : undefined, timingEstimated: item.timingEstimated }}/></td><td className="px-3 text-xs"><div className="space-y-2"><ImageTaskAction item={item}/>{item.singleRetry?.map(retry => <Link key={retry.href} href={retry.href} className="block underline">{retry.title}</Link>)}</div><Link className="underline underline-offset-4" href={item.href}>查看</Link></td></tr>{item.projectId && <tr><td colSpan={4} className="px-3 pb-4"><ImageCallTimeline projectId={item.projectId}/></td></tr>}</Fragment>)}</tbody></table>
      {!filtered.length && !displayError && <p className="p-10 text-center text-sm text-muted-foreground">{(group === "history" ? !historyPage : loading) ? "正在读取记录…" : "暂无任务记录"}</p>}
    </div>
    <div className="flex items-center justify-end gap-3"><Button variant="outline" size="sm" disabled={group === "history" ? !cursor : currentPage === 1} onClick={() => group === "history" ? setHistoryCursors(values => values.slice(0, -1)) : setPage(currentPage - 1)}>上一页</Button><span className="text-xs tabular-nums text-muted-foreground">{group === "history" ? historyCursors.length + 1 : `${currentPage} / ${pages}`}</span><Button variant="outline" size="sm" disabled={group === "history" ? !historyPage?.nextCursor : currentPage === pages} onClick={() => { if (group !== "history") setPage(currentPage + 1); else if (historyPage?.nextCursor) setHistoryCursors(values => [...values, historyPage.nextCursor!]); }}>下一页</Button></div>
    <p className="text-xs leading-5 text-muted-foreground">新任务累计处理时间，暂停后继续累计，不重复计算已完成的阶段。早期记录若缺少完整计时信息，会以“约”标示。</p>
  </section>;
}
