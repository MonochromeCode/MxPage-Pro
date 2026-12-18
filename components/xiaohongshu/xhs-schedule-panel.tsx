"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { scheduleTimestamp, xhsScheduleRequest } from "./xhs-schedule-client";

type Job = { id: string; kind: string; status: string; label: string; dueAt: string; projectId?: string; message?: string };
const statuses: Record<string, string> = { queued: "等待执行", running: "正在执行", started: "已启动生成", published: "发布成功", uncertain: "结果待核实", failed: "未完成", missed: "已错过", canceled: "已取消" };

export function XhsSchedulePanel() {
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = () => xhsScheduleRequest().then(rows => { if (active) { setJobs(rows); setReadError(""); } })
      .catch(() => { if (active) setReadError("暂时无法读取定时任务，正在等待下一次刷新。"); });
    void load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener("mxpage:xhs-schedules", load);
    return () => { active = false; clearInterval(timer); window.removeEventListener("mxpage:xhs-schedules", load); };
  }, [open]);
  async function save(action: () => Promise<unknown>) {
    setBusy(true); setError("");
    try { await action(); window.dispatchEvent(new Event("mxpage:xhs-schedules")); }
    catch (e) { setError(e instanceof Error ? e.message : "操作失败。"); }
    finally { setBusy(false); }
  }
  return <section className={open ? "space-y-3 rounded-xl border bg-card p-4" : "flex justify-end"}>
    <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen(value => !value)}>定时任务</Button>
    {open && <>
      <p className="text-sm text-muted-foreground">请选择本机时间。届时需保持桌面应用或一个本机应用标签页运行、电脑未休眠；错过 5 分钟不会补跑。发布预约在作品的发布窗口设置。</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void save(() => xhsScheduleRequest({ action: "generate", dueAt: scheduleTimestamp(time) })); }}>
        <label className="grid gap-1 text-sm">生成时间<input id="xhs-generation-time" required type="datetime-local" className="rounded border bg-background p-2" value={time} onChange={e => setTime(e.target.value)}/></label>
        <Button disabled={busy} type="submit">预约生成</Button>
      </form>
      <p className="text-xs text-muted-foreground">到点从百度热搜选题，尽量避开近期用过的话题。取不到热搜时不生成。生成使用当前配置的模型，可能产生费用。</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {readError && <p role="status" className="text-sm text-muted-foreground">{readError}</p>}
      <ul className="space-y-2 text-sm">{jobs.map(job => <li className="rounded border p-3" key={job.id}>
        <p className="font-medium">{job.kind === "generate" ? "生成" : "发布"} · {job.label} · {statuses[job.status] || job.status}</p>
        <p>{new Date(job.dueAt).toLocaleString()}{job.message ? ` · ${job.message}` : ""}</p>
        <div className="mt-1 flex gap-3">{job.projectId && <Link className="underline" href={`/xiaohongshu?project=${encodeURIComponent(job.projectId)}`}>查看作品</Link>}
        {job.kind === "generate" && job.status === "missed" && !job.projectId && <Button type="button" size="sm" variant="outline" onClick={() => {
          document.getElementById("xhs-generation-time")?.focus();
        }}>重新选择时间</Button>}
        {job.status === "queued" && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => save(() => xhsScheduleRequest({ action: "cancel", id: job.id }))}>取消预约</Button>}</div>
      </li>)}</ul>
    </>}
  </section>;
}
