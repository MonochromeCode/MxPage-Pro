import React from "react";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { TaskHistory } from "../components/tasks/task-history";
import { ImageCallTimeline } from "../components/tasks/image-call-timeline";

test("task center renders status filters, search and task type control", () => {
  const html = renderToStaticMarkup(<TaskHistory/>);
  for (const text of ["任务中心", "等你处理", "正在执行", "已结束", "搜索任务或项目", "任务类型"]) assert.ok(html.includes(text), text);
  assert.match(html, /aria-pressed="true"/);
});
test("image history stays collapsed until opened and offers no generation action", () => {
  const html = renderToStaticMarkup(<ImageCallTimeline projectId="project" sectionId="section"/>);
  assert.ok(html.includes("查看图片调用记录"));
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /重新生成|正在读取/);
});
