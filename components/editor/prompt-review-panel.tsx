"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import type { V5FlowCheckpoint } from "@/lib/detail-runs/v5/contracts";
import type { PromptReview } from "@/lib/detail-runs/prompt-review";
import { imagePromptDisplayText, readEditableImageDirection, replaceImagePromptCopy } from "@/lib/detail-runs/v5/image-prompt-copy";
import { inspectNaturalWriting } from "@/lib/ai/prompts/natural-writing";

const copyLabels = { headline: "标题", body: "正文", label: "标注", specification: "参数", step: "步骤", footnote: "限定说明" };

export function PromptReviewPanel({ review, busy, onSubmit, localText = false, stylePreview=false, checkpoint }: {
  review: PromptReview;
  busy: boolean;
  localText?: boolean;
  checkpoint?: Pick<V5FlowCheckpoint, "images" | "samples" | "directions" | "strategy">;
  stylePreview?:boolean;
  onSubmit: (action: "save-prompts" | "confirm-prompts", data: unknown) => Promise<boolean>;
}) {
  const [pages, setPages] = useState(review.pages);
  const [selectedPage, setSelectedPage] = useState(0);
  const [sampleChoice, setSampleChoice] = useState(review.sampleSectionId);
  const recommended = checkpoint?.images.find(image => image.index === checkpoint.samples.indexes[0])?.sectionId;
  const sampleKind = pages.some(page => page.kind === "DETAIL") ? "DETAIL" : "HERO";
  const candidates = pages.filter(page => page.kind === sampleKind);
  const [base, setBase] = useState(review);
  const [saved, setSaved] = useState(false);
  const confirmation = useRef<string>();
  const submitted = useRef<{pages: typeof pages; sampleSectionId?: string}>();
  const dirty = sampleChoice !== base.sampleSectionId || pages.some((page, index) => page.prompt !== base.pages[index]?.prompt);
  const conflict = review.revision !== base.revision;
  const editableDirections = stylePreview ? pages.map(page => {
    const image = checkpoint?.images.find(image => image.sectionId === page.sectionId);
    return image && readEditableImageDirection(page.prompt, checkpoint?.directions[image.index]);
  }) : [];
  const validCopy = editableDirections.every(direction => !direction?.copyBlocks?.some(block => !block.text.trim() || block.text.length > 600));
  const valid = validCopy && pages.length > 0 && pages.every(page => page.prompt.trim() && page.prompt.length <= 30000);
  // Polls and edits in another tab must not replace an unsaved local draft.
  useEffect(() => {
    if (review.revision === base.revision) return;
    const matchesSubmission = submitted.current?.sampleSectionId === review.sampleSectionId && submitted.current?.pages.every((page, index) => page.sectionId === review.pages[index]?.sectionId && page.prompt === review.pages[index]?.prompt);
    if (!dirty || matchesSubmission) { setBase(review); setPages(review.pages); setSampleChoice(review.sampleSectionId); setSelectedPage(index=>Math.min(index, Math.max(0, review.pages.length-1))); submitted.current = undefined; }
  }, [review, base.revision, dirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function submit(confirm: boolean) {
    if (confirm) confirmation.current ??= crypto.randomUUID();
    submitted.current = { pages, sampleSectionId: sampleChoice };
    const success = await onSubmit(confirm ? "confirm-prompts" : "save-prompts", {
      revision: base.revision,
      ...(stylePreview && sampleChoice ? { sampleSectionId: sampleChoice } : {}),
      pages: pages.map(({ sectionId, prompt }) => ({ sectionId, prompt })),
      ...(confirm ? { confirmationId: confirmation.current } : {}),
    });
    if (success && !confirm) setSaved(true);
  }
  function updatePrompt(sectionId: string, prompt: string) {
    setPages(current => current.map(page => page.sectionId === sectionId ? { ...page, prompt } : page));
    setSaved(false);
    confirmation.current = undefined;
  }
  if (!pages.length) return null;
  return <section aria-label="生成前提示词确认" className="space-y-5 rounded-2xl border bg-card p-5 sm:p-6">
    <div><h2 className="text-lg font-semibold">{stylePreview ? "逐页编辑" : "生成前，统一确认提示词"}</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{stylePreview ? "选一页就能修改图上的标题、正文和参数。构图、背景等画面要求可在高级提示词里编辑。" : localText ? "在这里修改各页画面构图和背景；上方“逐页文字与排版”管理最终文字。确认后先生成样图，满意后再继续其余页面。" : "所有图片的完整提示词都在本页，可直接修改构图、背景和画面文字。统一确认后才会开始生成。"}</p></div>
    {stylePreview && candidates.length > 1 && <label className="block space-y-1 text-sm"><span>风格样图页</span>
      <Select aria-label="风格样图页" value={sampleChoice ?? recommended} disabled={busy} onValueChange={id => { setSampleChoice(id); setSaved(false); confirmation.current = undefined; }}>
        {candidates.map(page => <option key={page.sectionId} value={page.sectionId}>第 {pages.indexOf(page) + 1} 页 · {page.title}</option>)}
      </Select>
    </label>}
    <div className="space-y-4">
      {stylePreview && <nav aria-label="逐页目录" className="space-y-2">
        <h3 className="font-medium">策划分镜总览</h3>
        <div className="grid gap-2 md:grid-cols-2">{pages.map((page,index) => {
          const plan = checkpoint?.strategy?.pages[index];
          const direction = checkpoint?.directions[index];
          const previous = checkpoint?.strategy?.pages[index - 1];
          const similar = plan && previous && plan.kind === previous.kind && plan.visualType === previous.visualType &&
            (plan.layout === previous.layout || (direction?.camera && direction.camera === checkpoint?.directions[index - 1]?.camera));
          return <button key={page.sectionId} type="button" aria-current={selectedPage === index ? "page" : undefined} onClick={() => setSelectedPage(index)}
            className={`min-w-0 space-y-1 rounded-lg border p-3 text-left text-sm ${selectedPage === index ? "border-primary bg-secondary" : "hover:bg-accent"}`}>
            <span className="block font-medium">第 {index + 1} 页 · {page.title}</span>
            {plan && <><span className="block">买家问题 · {plan.buyerQuestion}</span><span className="block">主画面 · {plan.mainVisual}</span></>}
            {direction && <span className="block text-muted-foreground">构图 · {direction.camera}，{direction.composition}</span>}
            {similar && <span className="block font-medium text-amber-700 dark:text-amber-300">与第 {index} 页取景或布局相近</span>}
          </button>;
        })}</div>
      </nav>}
      {pages.map((page, index) => {
        const direction = editableDirections[index];
        // Inspect explicit visible copy only, never the examples in model instructions.
        const exactCopy = page.prompt.lastIndexOf("\nExact copy:\n");
        const copy = direction?.copyBlocks?.map(block => block.text) ?? (exactCopy >= 0 ? [page.prompt.slice(exactCopy + "\nExact copy:\n".length)] : imagePromptDisplayText(page.prompt));
        const writingIssues = inspectNaturalWriting(copy.join("\n"));
        const advancedField = <label className="block space-y-2 text-sm">
          <span>第 {index + 1} 页完整提示词</span>
          <Textarea value={page.prompt} rows={8} maxLength={30000} disabled={busy} onChange={event => updatePrompt(page.sectionId, event.target.value)} className="min-h-48 leading-6"/>
        </label>;
        return <div hidden={stylePreview && selectedPage !== index} key={page.sectionId} className="min-w-0 space-y-3 rounded-xl border p-4">
          <div><p className="text-xs text-muted-foreground">第 {index + 1} 张 · {page.kind === "HERO" ? "主图" : "详情图"}</p><h3 className="mt-1 font-medium">{page.title}</h3></div>
          {direction?.copyBlocks && <fieldset className="space-y-3">
            <legend className="text-sm font-medium">图上文案</legend>
            {direction.copyBlocks.map((block, blockIndex) => <label key={block.id} className="block space-y-1 text-sm">
              <span>{copyLabels[block.role]}{block.step ? ` ${block.step}` : ""}</span>
              <Textarea aria-label={`${copyLabels[block.role]}${block.step ? ` ${block.step}` : ""}`} value={block.text} rows={block.role === "body" ? 3 : 2} maxLength={600} disabled={busy} onChange={event => {
                const prompt = replaceImagePromptCopy(page.prompt, direction, blockIndex, event.target.value);
                if (prompt !== undefined) updatePrompt(page.sectionId, prompt);
              }}/>
            </label>)}
          </fieldset>}
          {!!writingIssues.length && <div role="status" className="space-y-1 text-xs text-amber-700 dark:text-amber-300"><p>文案表达建议（不会自动修改，也不影响确认）：</p>{writingIssues.map(hint => <p key={hint.kind}>“{hint.evidence}”：{hint.message}</p>)}</div>}
          {stylePreview ? <details open={direction ? undefined : true}>
            <summary className="cursor-pointer text-sm">高级 · 完整提示词</summary>
            <div className="mt-3">{advancedField}</div>
          </details> : advancedField}
        </div>;
      })}
    </div>
    <p className="text-xs leading-5 text-muted-foreground">{localText ? "图片上的新增文字以“逐页文字与排版”为准；不要在画面提示词中另外要求绘字。单独改字可复用已生成底图。" : stylePreview?"图像模型会统一生成画面与文字。确认后只生成一张详情页风格图，满意后才生成其余页；没有详情图时使用一张头图作为风格参考。":"如需修改图片上的文字，请同步更新提示词中的完整文案，避免出现互相冲突的要求。"}</p>
    {!valid && <p role="alert" className="text-sm text-amber-700">{validCopy ? "每页提示词均需填写，最多 30,000 字符。" : "每条图上文案须填写 1–600 字。"}</p>}
    {conflict && <div role="alert" className="space-y-2 text-sm text-amber-700"><p>已保存的提示词有新版本，当前修改仍保留在此。请载入最新版本后再编辑和确认。</p><Button variant="outline" disabled={busy} onClick={() => { setBase(review); setPages(review.pages); setSampleChoice(review.sampleSectionId); submitted.current = undefined; confirmation.current = undefined; }}>放弃当前修改，载入最新版本</Button></div>}
    <div className="flex flex-wrap items-center gap-3 border-t pt-4"><Button variant="outline" disabled={busy || !valid || conflict} onClick={() => submit(false)}>保存修改</Button><Button disabled={busy || !valid || conflict} onClick={() => submit(true)}>{busy ? "正在提交…" : stylePreview?"确认提示词，生成一张风格图":`确认全部 ${pages.length} 页并生成`}</Button><span role="status" className="text-sm text-muted-foreground">{dirty ? "有未保存的修改；确认时会一并保存" : saved ? "已保存，尚未开始生图" : "提示词已保存，等待确认"}</span></div>
  </section>;
}
