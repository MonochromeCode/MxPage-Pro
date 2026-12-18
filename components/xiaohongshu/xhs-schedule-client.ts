"use client";

export async function xhsScheduleRequest(input?: Record<string, unknown>) {
  const response = await fetch("/api/xiaohongshu/schedules", input ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  } : { cache: "no-store" });
  const body = await response.json();
  if (!response.ok || !body.success) throw new Error(body.error?.message || "定时任务操作失败。");
  return body.data;
}

export function scheduleTimestamp(localValue: string) {
  const date = new Date(localValue);
  if (!localValue || !Number.isFinite(date.valueOf())) throw new Error("请选择执行时间。");
  return date.toISOString();
}
