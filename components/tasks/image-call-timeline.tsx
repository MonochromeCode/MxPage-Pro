"use client";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import type { ImageHistory } from "@/lib/tasks/image-history";

const formatTime = (time: string) => new Date(time).toLocaleString("zh-CN", { hour12: false });
const states: Record<ImageHistory[number]["attempts"][number]["state"], string> = {
  saved: "任务记录已保存图片", local: "原图已保存，可在原任务继续处理",
  query: "有回执或结果，可在原任务查询恢复", receipt_only: "有回执或结果，当前记录未提供恢复入口",
  uncertain: "结果未确认，请先核对调用记录", prepared: "记录停在准备阶段",
  running: "请求处理中", failed: "任务记录为失败", unknown: "无法确认是否保存图片",
};

export function ImageCallTimeline({ projectId, sectionId }: { projectId: string; sectionId?: string }) {
  const [open, setOpen] = useState(false), [revision, setRevision] = useState(0);
  const [data, setData] = useState<ImageHistory | null>(null), [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let stopped = false;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setData(null); setError("");
    void (async () => {
      try {
        const query = sectionId ? `?sectionId=${encodeURIComponent(sectionId)}` : "";
        const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/image-history${query}`, { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok || !body.success || !Array.isArray(body.data?.images)) throw new Error();
        if (!stopped) setData(body.data.images);
      } catch { if (!stopped) setError("暂时无法读取记录，请刷新重试。"); }
      finally { clearTimeout(timeout); }
    })();
    return () => { stopped = true; clearTimeout(timeout); controller.abort(); };
  }, [open, projectId, sectionId, revision]);
  const images = data?.filter(image => !sectionId || image.sectionId === sectionId);
  return <div className="space-y-3 text-xs">
    <button type="button" className="underline underline-offset-4" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? "收起图片调用记录" : "查看图片调用记录"}</button>
    {open && <div className="space-y-3 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-3"><p>当前项目的图片调用时间线</p><button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>刷新记录</button></div>
      <p className="text-muted-foreground">仅检索最近 5000 条调用日志，可能不含早期记录。接口成功不代表图片已保存；失败或中断也可能计费。金额为美元，估算不是账单。</p>
      {error ? <p role="status">{error}</p> : !images ? <p role="status">正在读取…</p> : !images.length ? <p>暂无图片记录。</p> : images.map(image => <section key={image.sectionId} className="space-y-2 border-t pt-3">
        <p className="font-medium">{image.title} · {image.saved ? "当前图片已保存" : "当前尚无保存图片"}</p>
        {image.savedAt && <p className="text-muted-foreground">当前图片保存于 {formatTime(image.savedAt)}</p>}
        {!!image.attempts.length && <><p className="font-medium">任务恢复记录</p>
          <ol className="space-y-2">{image.attempts.map(attempt => <li key={attempt.id} className="border-l-2 pl-3">
            <p>{attempt.timestamp ? formatTime(attempt.timestamp) : "未记录开始时间"} · {attempt.source === "single" ? "单图处理" : attempt.source} · {states[attempt.state]}{attempt.current ? "（当前图片）" : ""}</p>
            <p className="text-muted-foreground">{attempt.hasReceipt ? "已记录回执或结果" : "记录中未找到回执或结果"}</p>
          </li>)}</ol></>}
        {!!image.calls.length && <p className="font-medium">接口调用日志</p>}
        {!image.calls.length && <p className="text-muted-foreground">日志窗口内没有关联调用，不能据此判断是否发起过请求。</p>}
        <ol className="space-y-2">{image.calls.map(call => <li key={call.id} className="border-l-2 pl-3">
          <p>{formatTime(call.timestamp)} · {call.success ? "接口返回成功" : "接口失败或响应中断"}{call.statusCode > 0 ? `（HTTP ${call.statusCode}）` : ""}</p>
          <p className="break-words text-muted-foreground">{call.model || "模型未记录"} · {(call.durationMs / 1000).toFixed(1)} 秒 · {call.costUsd == null ? "费用未知" : `${call.costSource === "provider" ? "接口金额" : "估算金额"} $${call.costUsd.toFixed(4)}`}</p>
        </li>)}</ol>
        <Link className="inline-block underline" href={image.href}>{image.saved ? "查看或修改这张图" : "进入工作区核对结果与恢复选项"}</Link>
      </section>)}
    </div>}
  </div>;
}
