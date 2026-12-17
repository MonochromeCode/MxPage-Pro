"use client";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { factSchema, type PageDirection, type ProductBrief, type V5FlowCheckpoint } from "@/lib/detail-runs/v5/contracts";
import type { ProductionStage } from "@/lib/detail-runs/v5/flow";
import { sourceViewSchema, viewNames } from "@/lib/detail-runs/v5/product-identity";
import { matchesConflictFact, sourceConflictKey, type SourceField, type SourceReading } from "@/lib/detail-runs/v5/source-review";
import { conflictQuestion, missingFieldLabel, recognitionPrompt } from "@/lib/detail-runs/v5/recognition-gaps";
import { SourceReadingDialog, type SourcePhoto } from "./source-reading-dialog";
import { productSearchTerms } from "@/lib/detail-runs/v5/product-web-search";
import type { ReactNode } from "react";

const factsDraftSchema = z.object({
  brief: z.object({ identity: z.string(), category: z.string(), facts: z.array(factSchema), sourceViews: z.array(sourceViewSchema).max(8).optional() }),
  answers: z.record(z.string(), z.string()),
  answerSources: z.record(z.string(), z.string().optional()),
  conflictChoices: z.record(z.string(), z.object({ value: z.string(), sourceId: z.string().optional() }).optional()),
});

function editableFacts(brief: ProductBrief) {
  const { identity, category, facts, sourceViews } = brief;
  return { identity, category, facts, sourceViews };
}

function clearFactsDraft(key: string) {
  try { localStorage.removeItem(key); } catch {}
}

function SupplementSuggestion({ label, value, current, source, evidence, disabled, onAdopt }: {
  label: string; value: string; current?: string; source: ReactNode; evidence?: string;
  disabled: boolean; onAdopt?: () => void;
}) {
  const matches = current?.trim() === value.trim();
  return <article className="space-y-2 border-t pt-3 text-sm">
    <h4 className="font-medium">{label}</h4>
    <dl className={current?.trim() ? "grid gap-2 sm:grid-cols-2" : ""}>
      {current?.trim() && <div className="min-w-0 rounded-md bg-muted p-2">
        <dt className="text-muted-foreground">表单当前值</dt><dd className="break-words">{current}</dd>
      </div>}
      <div className="min-w-0 rounded-md bg-muted p-2">
        <dt className="text-muted-foreground">AI 建议值</dt><dd className="break-words">{value}</dd>
      </div>
    </dl>
    {source && <p className="text-muted-foreground">来源 · {source}</p>}
    {evidence && <p className="break-words text-muted-foreground">{evidence}</p>}
    {matches ? <p className="text-muted-foreground">表单已有相同值</p> : onAdopt &&
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onAdopt}
        aria-label={`采用建议 · ${label}`}>{current?.trim() ? "替换为建议值" : "采用这条建议"}</Button>}
  </article>;
}

export function V5WorkflowPanel({ checkpoint: cp, status, busy, sections, photos = [], onSubmit, step, runId, hideSamples=false, collapsed=false }: { checkpoint: V5FlowCheckpoint; status: string; busy: boolean; sections: Array<{ id: string; imageUrl?: string | null }>; photos?: SourcePhoto[]; onSubmit: (action: string, body: unknown, headers?: Record<string, string>) => Promise<boolean>; step?:ProductionStage; runId?:string; hideSamples?:boolean;collapsed?:boolean }) {
  const [brief, setBrief] = useState(cp.brief);
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [answerSources, setAnswerSources] = useState<Record<string, string | undefined>>({});
  const [conflictChoices, setConflictChoices] = useState<Record<string, { value: string; sourceId?: string } | undefined>>({});
  const [draftState, setDraftState] = useState<"loading" | "ready" | "saved" | "unavailable">("loading");
  const [sourceTarget, setSourceTarget] = useState<{ field: SourceField; assetId?: string }>();
  const [selected, setSelected] = useState(0);
  const [direction, setDirection] = useState<PageDirection | undefined>(cp.directions[0]);
  const [samplePrompt, setSamplePrompt] = useState("");
  const [paid, setPaid] = useState(false);
  const [plan, setPlan] = useState(cp.strategy);
  const [replanDirection,setReplanDirection]=useState("");
  const [searchProduct, setSearchProduct] = useState(cp.productSearch?.product ?? "");
  const [searchModel, setSearchModel] = useState(cp.productSearch?.model ?? "");
  const [searchKey, setSearchKey] = useState("");
  const searchTerms = productSearchTerms.safeParse({ product: searchProduct, model: searchModel });
  const draftKey = runId && (!step || step === "facts") && cp.brief ? `mxpage:detail-facts:v1:${runId}` : undefined;
  const storedDraft = draftKey && brief && !cp.inputConfirmed ? JSON.stringify({
    brief: editableFacts(brief), answers, answerSources, conflictChoices,
  }) : undefined;
  const factsChanged = !!(brief && cp.brief && JSON.stringify(editableFacts(brief)) !== JSON.stringify(editableFacts(cp.brief))) ||
    Object.values(answers).some(Boolean) || Object.values(conflictChoices).some(Boolean);
  const draftLoaded = draftState !== "loading";
  useEffect(() => {
    if (!draftKey) return;
    if (cp.inputConfirmed) {
      clearFactsDraft(draftKey);
      return;
    }
    try {
      const raw = localStorage.getItem(draftKey);
      const saved = raw && factsDraftSchema.safeParse(JSON.parse(raw));
      if (saved && saved.success) {
        setBrief(current => current && { ...current, ...saved.data.brief });
        setAnswers(saved.data.answers);
        setAnswerSources(saved.data.answerSources);
        setConflictChoices(saved.data.conflictChoices);
      }
      setDraftState("ready");
    } catch {
      setDraftState("unavailable");
    }
  }, [draftKey, cp.inputConfirmed]);
  useEffect(() => {
    if (!draftKey || !storedDraft || !draftLoaded) return;
    try {
      if (factsChanged) localStorage.setItem(draftKey, storedDraft);
      else localStorage.removeItem(draftKey);
      setDraftState(factsChanged ? "saved" : "ready");
    } catch {
      setDraftState("unavailable");
    }
  }, [draftKey, storedDraft, draftLoaded, factsChanged]);
  const simple=cp.interactionMode==="simple";
  const sourceLabel = (id: string) => {
    const index = (cp.supplemental?.assetIds ?? cp.sourceAssets?.product)?.indexOf(id) ?? -1;
    return id === "description" ? "商品说明" : photos.find(photo => photo.id === id)?.label ??
      (index >= 0 ? `资料图 ${index + 1}` : "已上传资料");
  };
  const mutate = () => ({ revision: cp.revision, confirmationId: crypto.randomUUID() });
  const editable = !busy && !["PENDING", "RUNNING"].includes(status);
  const conflicts = cp.sourceConflicts ?? [];
  const reading = cp.sourceReading;
  const matchingReading = reading?.field.id === sourceTarget?.field.id && reading?.field.kind === sourceTarget?.field.kind ? reading : undefined;
  const canReview = editable && status === "WAITING_INPUT" && (!draftKey || draftLoaded);
  const webSources = [cp.productSearch, ...(cp.pastProductSearches ?? [])].flatMap(search => search?.results ?? []);
  const source = (id: string, field: SourceField) => {
    const web = webSources.find(result => result.id === id);
    if (web) return <a href={web.url} target="_blank" rel="noreferrer" className="break-words underline underline-offset-4">{web.title}</a>;
    return photos.some(photo => photo.id === id)
    ? <button type="button" className="underline underline-offset-4" aria-label={`查看${sourceLabel(id)} · ${field.label}`}
        onClick={() => setSourceTarget({ field, assetId: id })}>{sourceLabel(id)}</button>
    : sourceLabel(id);
  };
  const reviseAnswer = (id: string, value: string, sourceId?: string) => {
    setAnswers(previous => ({ ...previous, [id]: value }));
    setAnswerSources(previous => ({ ...previous, [id]: sourceId }));
  };
  const chooseConflict = (key: string, value: string, sourceId?: string) =>
    setConflictChoices(previous => ({ ...previous, [key]: { value, sourceId } }));
  const answerField = (field: ProductBrief["missingFields"][number]): SourceField =>
    ({ kind: "answer", id: field.id, label: missingFieldLabel(field), use: "specification" });
  const adoptReading = (item: SourceReading) => {
    if (!item.result?.value) return;
    const value = item.result.value;
    const { field, assetId } = item;
    const conflict = conflicts.find(candidate => sourceConflictKey(candidate) === field.id ||
      (field.kind === "fact" ? matchesConflictFact(candidate, field) : candidate.fieldId === field.id));
    if (conflict) chooseConflict(sourceConflictKey(conflict), value, assetId);
    else if (field.kind === "answer") reviseAnswer(field.id, value, assetId);
    else setBrief(previous => {
      if (!previous) return previous;
      const fact = { id: field.id, label: field.label, value, use: field.use, sourceId: assetId };
      return { ...previous, facts: previous.facts.some(entry => entry.id === field.id)
        ? previous.facts.map(entry => entry.id === field.id ? fact : entry) : [...previous.facts, fact] };
    });
    setSourceTarget(undefined);
  };
  const show=(...steps:ProductionStage[])=>!step || steps.includes(step);
  const designDirty=status==="WAITING_DESIGN" && JSON.stringify(direction)!==JSON.stringify(cp.directions[selected]);
  useEffect(()=>{if(!designDirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[designDirty]);
  const choose = (index: number) => { if(designDirty && !window.confirm("本页设计尚未保存，放弃修改并切换页面？"))return;setSelected(index); setDirection(cp.directions[index]); setSamplePrompt(cp.promptReview?.pages[index]?.prompt || ""); setPaid(false); };
  return <section aria-label="整套策划与样图" className="space-y-5 rounded-2xl border bg-card p-5">
    {!step && <><h2 className="font-semibold">整套策划与样图确认</h2><p className="text-sm text-muted-foreground">确认商品资料 → 策划与提示词 → 样图确认 → 完成其余页面。文字可单独修改，不需要重新生成底图。</p></>}
    {show("facts") && brief && !cp.inputConfirmed && <div className="space-y-4">
      {sourceTarget && <SourceReadingDialog photos={photos} initialAssetId={sourceTarget.assetId}
        label={sourceTarget.field.label} reading={matchingReading} canRead={canReview}
        pending={Boolean(matchingReading && !matchingReading.result && ["PENDING", "RUNNING"].includes(status))}
        failed={Boolean(matchingReading && !matchingReading.result && ["FAILED", "PARTIAL", "INTERRUPTED", "CANCELED"].includes(status))}
        onClose={() => setSourceTarget(undefined)} onAdopt={adoptReading}
        onRead={(assetId, region) => onSubmit("read-source", { ...mutate(), assetId, region, field: sourceTarget.field, authorizePlanning: true })}/>}
      {reading?.result && <section className="space-y-2 rounded-lg border p-4 text-sm" aria-label="最近一次局部识别">
        <h3 className="font-medium">局部识别 · {reading.field.label}</h3>
        <p>{reading.result.value || "未读到可确认的值"}</p>
        {reading.result.evidence && <p className="break-words text-muted-foreground">原文 · {reading.result.evidence}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {source(reading.assetId, reading.field)}
          {reading.result.value && <Button type="button" size="sm" variant="outline" disabled={!canReview}
            onClick={() => adoptReading(reading)}>采用局部识别结果</Button>}
        </div>
      </section>}
      {conflicts.length > 0 && <section className="space-y-4 rounded-lg border p-4" aria-label="资料冲突">
        <h3 className="font-medium">资料里有不同的值</h3>
        {conflicts.map(conflict => {
          const key = sourceConflictKey(conflict);
          const choice = conflictChoices[key];
          const field = { kind: "fact", id: key, label: conflict.label, use: conflict.use } as const;
          const editedFact = brief.facts.find(fact => fact.sourceId === "manual" && matchesConflictFact(conflict, fact));
          const current = (conflict.fieldId ? answers[conflict.fieldId] : undefined) ?? editedFact?.value;
          return <article key={key} className="space-y-3 border-t pt-3">
            <h4 className="break-words text-sm font-medium">{conflictQuestion(conflict)}</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              {conflict.options.map(option => <div key={JSON.stringify([option.sourceId, option.value])} className="space-y-2 rounded-md bg-muted p-3 text-sm">
                <p className="break-words font-medium">{option.value}</p>
                <p className="break-words text-muted-foreground">{source(option.sourceId, field)} · {option.evidence}</p>
                <Button type="button" size="sm" variant="outline" disabled={!canReview}
                  aria-pressed={choice?.value === option.value && choice?.sourceId === option.sourceId}
                  onClick={() => chooseConflict(key, option.value, option.sourceId)}>采用 {option.value}</Button>
              </div>)}
            </div>
            <label className="block text-sm">确认值
              <Input maxLength={600} disabled={!canReview} value={choice?.value ?? current ?? ""}
                onChange={event => {
                  const value = event.target.value;
                  setConflictChoices(previous => ({ ...previous, [key]: value.trim() ? { value } : undefined }));
                }} placeholder="选择上方资料，或手动填写"/>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {current && !choice && <Button type="button" size="sm" variant="outline" disabled={!canReview} onClick={() => chooseConflict(key, current, conflict.fieldId ? answerSources[conflict.fieldId] : undefined)}>采用已填写值</Button>}
              <Button type="button" size="sm" variant="ghost" disabled={!canReview} aria-pressed={choice?.value === ""}
                onClick={() => chooseConflict(key, "")}>{choice?.value === "" ? "已跳过" : "跳过此项"}</Button>
              {!choice && <span className="text-sm text-muted-foreground">待确认</span>}
            </div>
          </article>;
        })}
      </section>}
      <details className="space-y-3 rounded-lg border p-4" open={cp.productSearch ? true : undefined}>
        <summary className="cursor-pointer font-medium">联网查询商品</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">品牌或商品名<Input value={searchProduct} onChange={event => setSearchProduct(event.target.value)} maxLength={120} disabled={!canReview}/></label>
          <label className="space-y-1 text-sm">完整型号（选填）<Input value={searchModel} onChange={event => setSearchModel(event.target.value)} maxLength={64} disabled={!canReview}/></label>
          <label className="space-y-1 text-sm">Brave Search API 密钥<Input type="password" autoComplete="off" value={searchKey} onChange={event => setSearchKey(event.target.value)} disabled={!canReview}/></label>
        </div>
        <p className="text-xs text-muted-foreground">搜索只发送这里填写的关键词。填入完整型号后，AI 可从匹配的网页摘要里找待确认参数。</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={!canReview || !searchTerms.success || !/^[!-~]+$/.test(searchKey.trim())}
            onClick={() => searchTerms.success && onSubmit("search-product", { ...mutate(), ...searchTerms.data },
              { "x-mxpage-product-search-key": searchKey.trim() })}>查询商品资料</Button>
          {searchTerms.success && <a target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4"
            href={`https://search.brave.com/search?${new URLSearchParams({ q: [searchTerms.data.product, searchTerms.data.model].filter(Boolean).map(term => `"${term}"`).join(" ") })}`}>在浏览器中搜索</a>}
        </div>
        {cp.productSearch?.warning && <p role="status" className="text-sm text-muted-foreground">{cp.productSearch.warning}</p>}
        {cp.productSearch?.results && (cp.productSearch.results.length ? <ul className="space-y-2 text-sm">
          {cp.productSearch.results.map(result => <li key={result.id} className="space-y-1">
            <a className="break-words underline underline-offset-4" href={result.url} target="_blank" rel="noreferrer">{result.title}</a>
            {cp.productSearch?.model && !result.modelMatch && <span className="ml-2 text-xs text-muted-foreground">摘要未找到完整型号</span>}
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">未找到网页，试试调整商品名或型号。</p>)}
        {cp.productSearch?.suggestions?.map(suggestion => {
          const field = brief.missingFields.find(item => item.id === suggestion.fieldId);
          if (!field || conflicts.some(conflict => conflict.fieldId === field.id)) return null;
          return <SupplementSuggestion key={JSON.stringify([suggestion.fieldId, suggestion.sourceId, suggestion.value])}
            label={missingFieldLabel(field)} value={suggestion.value} current={answers[field.id]}
            source={source(suggestion.sourceId, answerField(field))} evidence={suggestion.evidence} disabled={!canReview}
            onAdopt={() => reviseAnswer(field.id, suggestion.value, suggestion.sourceId)}/>;
        })}
      </details>
      {cp.supplemental?.result && <section className="space-y-3 rounded-lg border p-4">
        <h3 className="font-medium">AI 补充建议</h3>
        {cp.supplemental.result.facts.map(fact => {
          if (conflicts.some(conflict => matchesConflictFact(conflict, fact))) return null;
          const existing = brief.facts.find(current => current.id === fact.id) ??
            brief.facts.find(current => current.label === fact.label);
          return <SupplementSuggestion key={fact.id} label={fact.label} value={fact.value}
            current={existing?.value} source={source(fact.sourceId, { ...fact, kind: "fact", id: existing?.id ?? fact.id })} disabled={!canReview}
            onAdopt={() => setBrief({ ...brief, facts: existing
              ? brief.facts.map(current => current === existing ? { ...fact, id: existing.id } : current)
              : [...brief.facts, fact] })}/>;
        })}
        {cp.supplemental.result.answers.map(suggestion => {
          const field = brief.missingFields.find(item => item.id === suggestion.id);
          if (!field || conflicts.some(conflict => conflict.fieldId === field.id)) return null;
          const hasSource = suggestion.sourceIds.length > 0;
          return <SupplementSuggestion key={suggestion.id} label={recognitionPrompt(field)} value={suggestion.answer}
            current={answers[suggestion.id]} source={suggestion.sourceIds.map(id => <span key={id} className="mr-2">{source(id, answerField(field))}</span>)}
            evidence={suggestion.evidence} disabled={!canReview}
            onAdopt={hasSource ? () => reviseAnswer(suggestion.id, suggestion.answer, suggestion.sourceIds[0]) : undefined}/>;
        })}
        {!cp.supplemental.result.facts.length && !cp.supplemental.result.answers.length &&
          <p className="text-sm text-muted-foreground">现有资料没有可补充的内容。</p>}
      </section>}
      <label className="block text-sm">商品名称<Input value={brief.identity} onChange={e=>setBrief({ ...brief, identity: e.target.value })}/></label>
      <label className="block text-sm">品类<Input value={brief.category} onChange={e=>setBrief({ ...brief, category: e.target.value })}/></label>
      <p className="text-sm">确认下列可用事实；不确定的内容请删除，留给场景或可见细节表达。</p>
      {brief.facts.filter(fact => !conflicts.some(conflict => matchesConflictFact(conflict, fact))).map(fact =>
        <div key={fact.id} className="flex items-start gap-2"><div className="min-w-0 grow">
          <label className="block text-sm">{fact.label}<Input value={fact.value}
            onChange={event => setBrief({ ...brief, facts: brief.facts.map(item => item.id === fact.id ? { ...item, value: event.target.value, sourceId: "manual" } : item) })}/></label>
          {fact.sourceId !== "manual" && <p className="mt-1 text-xs text-muted-foreground">来源 · {source(fact.sourceId, { ...fact, kind: "fact" })}</p>}
        </div><Button variant="ghost" onClick={() => setBrief({ ...brief, facts: brief.facts.filter(item => item.id !== fact.id) })}>删除</Button></div>)}
      {brief.missingFields.filter(field => !conflicts.some(conflict => conflict.fieldId === field.id)).map(field => <div key={field.id}>
        <label className="block text-sm">{recognitionPrompt(field)}
            <Textarea aria-label={recognitionPrompt(field)} value={answers[field.id] || ""}
            onChange={event => reviseAnswer(field.id, event.target.value)}
            placeholder={simple ? "选填，留空时按现有资料设计" : "可填写资料，或写：未知，按现有资料设计"} rows={2}/>
        </label>
        {photos.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => {
          const assetId = field.sourceId ?? answerSources[field.id];
          setSourceTarget({ field: answerField(field), assetId: assetId === "description" ? undefined : assetId });
        }}>{field.sourceId ? "查看原图" : "选图复读"}</Button>}
      </div>)}
      {cp.productIdentity && <fieldset className="space-y-3 rounded-lg border p-4"><legend>核对原图的实际视角</legend><p className="text-sm text-muted-foreground">同角度多张照片仍算单视图；局部特写不算新的整机视角。单视图先生成三视图角色卡。</p>{(cp.sourceAssets?.product || []).map((assetId,i)=><div key={assetId} className="flex flex-wrap gap-3 text-sm"><span>原图 {i+1}</span>{Object.entries(viewNames).map(([value,label])=><label key={value} className="flex items-center gap-1"><input type="checkbox" checked={brief.sourceViews?.find(v=>v.assetId===assetId)?.views.includes(value as keyof typeof viewNames) || false} onChange={e=>{const current=brief.sourceViews?.find(v=>v.assetId===assetId)?.views || [];const views=e.target.checked?[...current,value as keyof typeof viewNames]:current.filter(v=>v!==value);setBrief({...brief,sourceViews:[...(brief.sourceViews || []).filter(v=>v.assetId!==assetId),{assetId,views:views.length?views:["unknown"]}]});}}/>{label}</label>)}</div>)}</fieldset>}
      {simple && <p className="text-sm text-muted-foreground">确认后制作多视图与整套提示词；单视图会先调用图像模型制作角色卡。详情页风格图和整套图片分别等待后续确认。</p>}
      {factsChanged && draftKey && <p role="status" className="text-sm text-muted-foreground">
        {draftState === "saved" ? "资料草稿已保存在此浏览器，确认后才用于策划。" :
          draftState === "unavailable" ? "此浏览器暂时无法保存草稿。请在离开页面前确认资料。" : "正在保存资料草稿…"}
      </p>}
      <Button disabled={!canReview || conflicts.some(conflict => !conflictChoices[sourceConflictKey(conflict)]) ||
        (!simple && brief.missingFields.some(field => !answers[field.id]?.trim() && !conflicts.some(conflict => conflict.fieldId === field.id)))}
        onClick={async () => {
          const saved = await onSubmit("answers", { ...mutate(), brief, authorizeProduction: simple, conflictChoices,
            answers: brief.missingFields.map(field => ({ id: field.id, answer: answers[field.id]?.trim() || "", sourceId: answerSources[field.id] })) });
          if (saved && draftKey) clearFactsDraft(draftKey);
        }}>
        {simple ? "确认资料，准备多视图与提示词" : cp.productIdentity ? "确认资料，进入产品角色卡" : "确认资料，开始整套策划"}
      </Button>
    </div>}
    {step==="facts" && cp.inputConfirmed && cp.brief && <div className="space-y-3"><h2 className="font-semibold">已确认资料：{cp.brief.identity}</h2>{cp.brief.facts.map(f=><p key={f.id} className="text-sm">{f.label}：{f.value}</p>)}<p className="text-sm text-muted-foreground">已冻结的事实用于本套所有页面；更换商品请新建作品。</p></div>}
    {show("strategy") && cp.strategy && <details open={step==="strategy"}><summary className="cursor-pointer text-sm">购买主线、页面矩阵与研究依据</summary><div className="mt-3 space-y-3 text-sm">
      <p>{cp.strategy.narrative}</p><p>产品设定：{cp.strategy.visualSystem.identity}</p><p>色板：{cp.strategy.visualSystem.palette.join(" / ")}；光线：{cp.strategy.visualSystem.lighting}</p>
      <p>规则 {cp.research?.version} · 模板 {cp.research?.templateVersion} · 叙事参考 {cp.research?.narrativeCase?.name || "通用设计规范"}</p>
      {cp.research?.experience && <div className="rounded-lg bg-muted p-3"><strong>{cp.research.experience.style.name}</strong><p>{cp.research.experience.style.language}</p><p>节奏：{cp.research.experience.style.rhythm}</p><details><summary>86套经验的采用规则</summary><p className="whitespace-pre-wrap">{cp.research.experience.rules}</p><p>{cp.research.experience.scope}</p></details></div>}
      {cp.strategy.pages.map(p=><div key={p.index} className="rounded-lg border p-3"><strong>{p.index+1}. {p.role} · {p.conclusion}</strong><p>{p.buyerQuestion}</p><p>{p.visualType} / {p.layout} · {p.mainVisual}</p>{p.substitutionReason && <p>资料不足时的处理：{p.substitutionReason}</p>}<p>{cp.research?.pages[p.index]?.reason}</p>{cp.research?.pages[p.index]?.modules.map(m=><p key={m.id}>采用模块 {m.id} · 来源页 {m.sourcePages.join("、")} · {m.composition}</p>)}</div>)}
    </div></details>}
    {show("design") && cp.pageContentRequirements && <details open={step==="design"}><summary className="cursor-pointer text-sm">每页内容与图文对应</summary><div className="mt-3 space-y-3 text-sm">
      <p>信息页保留解释和对应画面。以下文字会进入最终图片，装饰与留白不计作信息。</p>
      {cp.strategy?.pages.map(page=><div key={page.index} className="rounded-lg border p-3"><strong>{page.index+1}. {page.role}</strong><p>{cp.pageContentRequirements?.[page.index]?.readingPath}</p>{cp.directions[page.index]?.contentUnits?.map(unit=><div key={unit.id} className="mt-2"><p>{unit.buyerQuestion} → {unit.answer}</p><p className="text-muted-foreground">对应画面：{unit.visual}</p></div>)}</div>)}
    </div></details>}
    {!hideSamples && show("samples") && status === "WAITING_SAMPLE_APPROVAL" && <div className="space-y-4">
      <p className="text-sm">请检查商品外观、内容准确性、手机阅读和整套风格。确认后再生成其余页面，样图已计入总数。</p>
      <div className="grid gap-4 md:grid-cols-2">{cp.samples.indexes.map(i=>{ const image=cp.images.find(p=>p.index===i)!; return <figure key={i} className="space-y-2"><img className="max-h-[650px] w-full rounded-lg border object-contain" src={sections.find(s=>s.id===image.sectionId)?.imageUrl || undefined} alt={`样图 ${i+1}：${image.title}`}/><figcaption className="text-sm">{i+1}. {image.title}</figcaption><Button variant="outline" disabled={!editable} onClick={()=>choose(i)}>调整这张样图</Button></figure>; })}</div>
      <Button disabled={!editable} onClick={()=>onSubmit("approve-samples", { revision:cp.samples.revision, confirmationId:crypto.randomUUID(), assetIds:cp.samples.indexes.map(i=>cp.images.find(p=>p.index===i)!.assetId) })}>样图满意，生成其余页面</Button>
    </div>}
    {show("design","samples") && Object.keys(cp.directions).length > 0 && <details open={!collapsed && (step==="design" || status === "WAITING_PROMPTS" || status === "WAITING_SAMPLE_APPROVAL")}><summary className="cursor-pointer text-sm">逐页画面、文字与排版</summary><div className="mt-4 space-y-4">
      <label className="block text-sm">选择页面<select className="ml-3 rounded border bg-background p-2" value={selected} onChange={e=>choose(Number(e.target.value))}>{Object.values(cp.directions).map(p=><option key={p.index} value={p.index}>{p.index+1}. {cp.strategy?.pages[p.index]?.role}</option>)}</select></label>
      {status==="WAITING_DESIGN" && direction && <div className="space-y-3">{(["subject","camera","productScale","composition","scene","lighting","materials","readingOrder"] as const).map(key=><label className="block text-sm" key={key}>{({subject:"主体与身份锚点",camera:"镜头与景别",productScale:"产品占比",composition:"构图与文字空间",scene:"场景",lighting:"光线",materials:"材质",readingOrder:"阅读顺序"})[key]}<Textarea rows={2} value={direction[key]} onChange={e=>setDirection({...direction,[key]:e.target.value})}/></label>)}<label className="block text-sm">辅助画面（每行一个，最多六个）<Textarea rows={5} value={direction.supportingModules.join("\n")} onChange={e=>setDirection({...direction,supportingModules:e.target.value.split("\n").filter(Boolean)})}/></label></div>}
      {direction?.textBlocks.map((block,i)=>{
        const update=(patch:Partial<typeof block>)=>setDirection({...direction,textBlocks:direction.textBlocks.map((b,j)=>i===j?{...b,...patch}:b)});
        return <div key={block.id} className="space-y-2 rounded-lg border p-3">
          <label className="block text-sm">{block.role}{block.step ? ` · 步骤 ${block.step}` : ""}<Textarea value={block.text} onChange={e=>update({text:e.target.value})} rows={2}/></label>
          <div className="flex flex-wrap gap-3">{(["x","y","width","height","fontSize","padding","radius"] as const).map(key=><label className="text-xs" key={key}>{({x:"左边距%",y:"上边距%",width:"宽度%",height:"高度%",fontSize:"字号",padding:"内边距",radius:"底色圆角"})[key]}<input className="ml-1 w-16 rounded border bg-background p-1" type="number" value={block[key] ?? (key==="padding" && block.background ? 8 : 0)} onChange={e=>update({[key]:Number(e.target.value)})}/></label>)}</div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label>字重<select className="ml-1 rounded border bg-background p-1" value={block.fontWeight || (block.role==="headline"?"bold":"normal")} onChange={e=>update({fontWeight:e.target.value as typeof block.fontWeight})}><option value="normal">常规</option><option value="medium">中等</option><option value="bold">加粗</option></select></label>
            <label>垂直对齐<select className="ml-1 rounded border bg-background p-1" value={block.verticalAlign || "top"} onChange={e=>update({verticalAlign:e.target.value as typeof block.verticalAlign})}><option value="top">顶部</option><option value="middle">居中</option><option value="bottom">底部</option></select></label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={Boolean(block.background)} onChange={e=>update({background:e.target.checked?"#F2EBDD":null})}/>文字底色</label>
            {block.background && <input type="color" aria-label={`${block.id} 文字底色`} value={block.background} onChange={e=>update({background:e.target.value})}/>}
          </div>
        </div>;
      })}
      {direction?.imageLayout && <details><summary className="cursor-pointer text-sm">图片区域裁切与摆放（本地）</summary><div className="mt-3 space-y-3">{direction.imageLayout.panels.map((panel,i)=><div key={panel.id} className="rounded border p-3 text-xs"><strong>{panel.id}</strong>{(["source","target"] as const).map(area=><div key={area} className="mt-2 flex flex-wrap gap-2"><span>{area==="source"?"底图裁切%":"画布位置%"}</span>{(["x","y","width","height"] as const).map(key=><label key={key}>{key}<input className="ml-1 w-16 rounded border bg-background p-1" type="number" value={panel[area][key]} onChange={e=>setDirection({...direction,imageLayout:{...direction.imageLayout!,panels:direction.imageLayout!.panels.map((p,j)=>i===j?{...p,[area]:{...p[area],[key]:Number(e.target.value)}}:p)}})}/></label>)}</div>)}</div>)}</div></details>}
      <Button variant="outline" disabled={!editable || !direction} onClick={()=>onSubmit(status==="WAITING_DESIGN"?"save-direction":"save-layout", { ...mutate(), direction })}>{status==="WAITING_DESIGN"?"保存本页设计":"保存文字与排版（不重新生图）"}</Button>
      {status === "WAITING_SAMPLE_APPROVAL" && cp.samples.indexes.includes(selected) && <div className="space-y-3 border-t pt-4"><label className="block text-sm">样图画面提示词<Textarea rows={8} value={samplePrompt || cp.promptReview?.pages[selected]?.prompt || ""} onChange={e=>setSamplePrompt(e.target.value)}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={paid} onChange={e=>setPaid(e.target.checked)}/>重新生成这张样图，可能产生额外费用；历史版本保留</label><Button disabled={!editable || !paid || !direction} onClick={()=>onSubmit("revise-samples", { revision:cp.samples.revision,confirmationId:crypto.randomUUID(),authorizePaid:true,pages:[{ index:selected,prompt:samplePrompt || cp.promptReview!.pages[selected].prompt,direction }] })}>按修订重新生成指定样图</Button></div>}
    </div></details>}
    {step==="design" && status==="WAITING_DESIGN" && <div className="space-y-2">{designDirty && <p className="text-sm text-amber-700">本页有未保存的修改，请先保存本页设计。</p>}<Button disabled={!editable || designDirty} onClick={()=>onSubmit("approve-design",mutate())}>确认已保存的全部设计，进入提示词</Button></div>}
    {show("strategy") && plan && editable && <details open={status==="WAITING_STRATEGY"}><summary className="cursor-pointer text-sm">调整整套方向</summary><div className="mt-4 space-y-3"><label className="block text-sm">视觉方向<Textarea value={plan.visualSystem.signature} onChange={e=>setPlan({ ...plan, visualSystem:{ ...plan.visualSystem, signature:e.target.value } })}/></label><label className="block text-sm">色板<Input value={plan.visualSystem.palette.join(",")} onChange={e=>setPlan({ ...plan,visualSystem:{ ...plan.visualSystem,palette:e.target.value.split(",").map(s=>s.trim()) } })}/></label><p className="text-xs text-muted-foreground">确认后调用模型逐页设计；已有图片保留，未生成页面需要再次确认提示词。</p><Button variant="outline" disabled={busy} onClick={()=>onSubmit(status==="WAITING_STRATEGY"?"approve-strategy":"revise-plan", { ...mutate(), strategy:plan,authorizePlanning:true })}>{status==="WAITING_STRATEGY"?"确认整套策划，开始逐页设计":"更新方向并重新设计未生成页面"}</Button>
      {!cp.images.some(i=>i.rawAssetId || i.assetId) && <div className="space-y-3 border-t pt-3"><label className="block text-sm">重新策划要求<Textarea value={replanDirection} onChange={e=>setReplanDirection(e.target.value)} placeholder="说明需要改变的内容安排或视觉方向"/></label><p className="text-xs text-muted-foreground">重新调用整套策划和美术设计，可能产生费用；资料与原方案历史保留，再次确认提示词后才出图。</p><Button variant="outline" disabled={busy || !replanDirection.trim()} onClick={()=>onSubmit("revise-plan",{...mutate(),replan:true,direction:replanDirection,authorizePlanning:true})}>按新要求重新策划（可能收费）</Button></div>}
    </div></details>}
  </section>;
}
