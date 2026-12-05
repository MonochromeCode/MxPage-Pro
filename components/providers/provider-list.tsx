"use client";

import { useRef, useState } from "react";
import { Loader2, PlugZap, Plus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { browserKeyForProvider } from "@/lib/ai/provider-routing";
import { readApiResponse } from "@/lib/utils/request-error";
import { cn } from "@/lib/utils";

type SavedProvider = {
  id: string;
  name: string;
  baseUrl: string;
  isActive: boolean;
  updatedAt: string | Date;
  models: { modelId: string }[];
};

type ProbeResult = { state: "pending" | "running" | "success" | "error" | "skipped"; message: string };

export function ProviderList({ providers, disabled, onSelect, onAdd, onDelete }: {
  providers: SavedProvider[];
  onAdd: () => void;
  disabled: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [results, setResults] = useState<Record<string, ProbeResult>>({});
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);

  async function probe(targets: SavedProvider[]) {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    setResults(previous => ({
      ...previous, ...Object.fromEntries(targets.map(({ id }) => [id, { state: "pending", message: "等待探测" }])),
    }));
    try {
      for (const provider of targets) {
        const update = (state: ProbeResult["state"], message: string) =>
          setResults(previous => ({ ...previous, [provider.id]: { state, message } }));
        const apiKey = browserKeyForProvider(provider);
        if (!apiKey) {
          update("skipped", "已跳过，请先保存此服务的密钥");
          continue;
        }
        update("running", "正在读取模型目录…");
        try {
          const response = await fetch("/api/providers/test", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: provider.name, baseUrl: provider.baseUrl, apiKey }),
          });
          const result = await readApiResponse<{ modelCount: number }>(response);
          update("success", `目录连接成功，返回 ${result.modelCount} 个模型`);
        } catch (error) {
          update("error", error instanceof Error ? error.message : "探测失败，请重新探测");
        }
      }
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }

  return (
    <section aria-label="已保存的模型提供商" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">模型提供商 <span className="text-sm text-muted-foreground">（{providers.length}）</span></h3>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={disabled || checking} onClick={onAdd}><Plus className="mr-2 h-4 w-4" />添加</Button>
          <Button type="button" size="sm" variant="outline" disabled={disabled || checking || !providers.length} onClick={() => probe(providers)}>
          {checking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlugZap className="mr-2 h-4 w-4" />}
          一键探测全部
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">探测会用各服务已保存的密钥读取模型目录。</p>
      {providers.length === 0 && <p className="text-sm text-muted-foreground">尚未保存提供商，点击“添加”填写服务地址和密钥。</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {providers.map(provider => {
          const result = results[provider.id];
          const label = `${provider.name} / ${provider.baseUrl}`;
          return (
            <li key={provider.id} className="min-w-0 space-y-2 rounded-2xl border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-all font-medium">{provider.name}</span>
                {provider.isActive && <Badge variant="success">当前服务</Badge>}
              </div>
              <p className="break-all text-sm text-muted-foreground">{provider.baseUrl}</p>
              <p className="text-xs text-muted-foreground">{browserKeyForProvider(provider) ? "已保存密钥" : "缺少密钥"} · 更新于 {new Date(provider.updatedAt).toLocaleString("zh-CN")}</p>
              <details className="text-sm">
                <summary className="w-fit cursor-pointer">已保存 {provider.models.length} 个模型</summary>
                <ul className="mt-2 max-h-40 overflow-auto text-xs text-muted-foreground">
                  {provider.models.map(model => <li key={model.modelId} className="break-all py-0.5">{model.modelId}</li>)}
                </ul>
              </details>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={disabled || checking} onClick={() => probe([provider])}>探测</Button>
                <Button type="button" variant="ghost" size="sm" aria-label={`编辑 ${label}`} aria-haspopup="dialog"
                  disabled={disabled} onClick={() => onSelect(provider.id)}>编辑配置</Button>
                <Button type="button" variant="ghost" size="sm" className="gap-2 text-destructive hover:text-destructive"
                  aria-label={`删除 ${label}`} disabled={disabled || checking} onClick={() => onDelete(provider.id)}>
                  <Trash2 aria-hidden="true" className="h-4 w-4" />删除
                </Button>
              </div>
              {result && <p role="status" className={cn("break-words text-sm", result.state === "error" ? "text-destructive" : "text-muted-foreground")}>{result.message}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
