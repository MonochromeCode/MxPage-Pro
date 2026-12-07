"use client";

import { useRef, useState, type PointerEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sourceRegionSchema, type SourceReading, type SourceRegion } from "@/lib/detail-runs/v5/source-review";

export type SourcePhoto = { id: string; url: string; label: string };

type Props = {
  photos: SourcePhoto[];
  initialAssetId?: string;
  label: string;
  reading?: SourceReading;
  canRead: boolean;
  pending: boolean;
  failed: boolean;
  onRead: (assetId: string, region: SourceRegion) => Promise<boolean>;
  onAdopt: (reading: SourceReading) => void;
  onClose: () => void;
};

const fullImage = { x: 0, y: 0, width: 1, height: 1 };
const coordinates = { x: "左边距", y: "上边距", width: "宽度", height: "高度" } as const;
const regionKeys = Object.keys(coordinates) as Array<keyof SourceRegion>;

export function SourceReadingDialog({ photos, initialAssetId, label, reading, canRead, pending, failed, onRead, onAdopt, onClose }: Props) {
  const [assetId, setAssetId] = useState(initialAssetId ?? photos[0]?.id);
  const [region, setRegion] = useState(reading?.assetId === assetId ? reading?.region : undefined);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [pan, setPan] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const anchor = useRef<{ x: number; y: number }>();
  const photo = photos.find(item => item.id === assetId);
  const previousReading = reading?.assetId === assetId ? reading : undefined;
  const matchesReading = Boolean(region && previousReading && regionKeys.every(
    key => Math.abs(region[key] - previousReading.region[key]) < 1e-9,
  ));
  const result = matchesReading ? previousReading?.result : undefined;
  const selection = sourceRegionSchema.safeParse(region);
  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const fraction = (value: number) => Math.max(0, Math.min(1, value));
    return { x: fraction((event.clientX - bounds.left) / bounds.width), y: fraction((event.clientY - bounds.top) / bounds.height) };
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!anchor.current) return;
    const from = anchor.current;
    const to = point(event);
    setRegion({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(from.x - to.x), height: Math.abs(from.y - to.y) });
  }
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60"/>
      <Dialog.Content className="fixed inset-2 z-50 flex min-h-0 flex-col gap-3 rounded-xl border bg-background p-3 shadow-xl sm:inset-8 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Dialog.Title className="font-semibold">核对原图 · {label}</Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground">框住包含字段和单位的小字。提交时只发送选区，可能产生识别费用。</Dialog.Description>
          </div>
          <Dialog.Close asChild><Button type="button" variant="ghost" size="sm">关闭原图</Button></Dialog.Close>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm">原图
            <select value={assetId} onChange={event => {
              const id = event.target.value;
              setAssetId(id);
              setWidth(0);
              setRegion(reading?.assetId === id ? reading.region : undefined);
              setSubmitFailed(false);
            }} className="ml-2 rounded border bg-background p-1">
              {photos.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <Button type="button" variant="outline" size="sm" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "适应窗口" : "放大原图"}</Button>
          {zoom && <Button type="button" variant="outline" size="sm" aria-pressed={pan} onClick={() => setPan(!pan)}>{pan ? "切换到框选" : "切换到滚动"}</Button>}
        </div>
        {photo && <div className="min-h-24 flex-1 overflow-auto rounded-md bg-muted p-2 text-center">
          <div aria-label="框选原图" className={`relative inline-block select-none align-top ${zoom && pan ? "" : "touch-none cursor-crosshair"}`}
            onPointerDown={event => {
              if ((zoom && pan) || event.button !== 0 || !event.isPrimary || !width) return;
              event.preventDefault();
              anchor.current = point(event);
              setRegion(undefined);
              setSubmitFailed(false);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => { if (event.isPrimary) drag(event); }}
            onPointerUp={event => { if (event.isPrimary) { drag(event); anchor.current = undefined; } }}
            onPointerCancel={event => { if (event.isPrimary) anchor.current = undefined; }}>
            <img key={photo.id} src={photo.url} alt={photo.label} draggable={false}
              onLoad={event => setWidth(event.currentTarget.naturalWidth)}
              className={zoom && width ? "block h-auto max-w-none" : "block h-auto max-h-[48vh] w-auto max-w-full object-contain"}
              style={zoom && width ? { width: Math.max(width, 1200) } : undefined}/>
            {region && <span aria-hidden="true" className="pointer-events-none absolute border-2 border-blue-500 bg-blue-500/15"
              style={{ left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.width * 100}%`, height: `${region.height * 100}%` }}/>}
          </div>
        </div>}
        <details className="text-sm">
          <summary>用数字调整选区</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {regionKeys.map(key => <label key={key} className="text-xs">
              {coordinates[key]} %
              <Input type="number" min={0} max={100} step={0.1} className="w-20"
                value={Number(((region ?? fullImage)[key] * 100).toFixed(1))}
                onChange={event => {
                  setRegion({ ...(region ?? fullImage), [key]: Number(event.target.value) / 100 });
                  setSubmitFailed(false);
                }}/>
            </label>)}
          </div>
        </details>
        {pending && <p role="status" className="text-sm">正在读取选区…</p>}
        {failed && <p role="alert" className="text-sm text-destructive">识别未完成。关闭原图后，可在核对页面确认是否重试。</p>}
        {submitFailed && <p role="alert" className="text-sm text-destructive">提交没有确认成功。关闭原图可查看详情。</p>}
        {previousReading?.result && !matchesReading && <div className="flex flex-wrap items-center gap-2 text-sm">
          {selection.success && <span role="status">当前选区待识别。</span>}
          <Button type="button" size="sm" variant="ghost" onClick={() => { setRegion(previousReading.region); setSubmitFailed(false); }}>返回上次识别选区</Button>
        </div>}
        {result && previousReading && <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="break-words"><strong>{result.value || "未读到可确认的值"}</strong>{result.evidence && <> · 原文 {result.evidence}</>}</span>
          {result.value && <Button type="button" size="sm" variant="outline" disabled={!canRead} onClick={() => onAdopt(previousReading)}>采用局部识别结果</Button>}
        </div>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" disabled={!canRead || !photo || !width || !selection.success}
            onClick={async () => {
              if (!photo || !selection.success) return;
              setSubmitFailed(false);
              setSubmitFailed(!await onRead(photo.id, selection.data));
            }}>识别框选区域</Button>
          {region && !selection.success && <span className="text-sm text-muted-foreground">请框住一块完整的文字区域。</span>}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
