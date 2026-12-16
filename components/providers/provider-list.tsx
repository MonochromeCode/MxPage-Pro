"use client";

import { useRef, useState } from "react";
import { ChevronDown, Loader2, PlugZap, Plus, Trash2 } from "lucide-react";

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
  models: { modelId: string; label: string; capabilities: Record<string, unknown> }[];
};

type ProbeResult = { state: "pending" | "running" | "success" | "error" | "skipped"; message: string };

export function ProviderList({ providers, disabled, onSelect, onAdd, onDelete, modelTags }: {
  providers: SavedProvider[];
  onAdd: () => void;
  disabled: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  modelTags: (model: SavedProvider["models"][number]) => string[];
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
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={disabled || checking} onClick={onAdd}><Plus className="mr-2 h-4 w-4" />添加服务</Button>
          {providers.length > 1 && (
            <Button type="button" size="sm" variant="ghost" disabled={disabled || checking} onClick={() => probe(providers)}>
              {checking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlugZap className="mr-2 h-4 w-4" />}
              探测全部目录
            </Button>
          )}
        </div>
        {providers.length > 0 && <p className="text-xs text-muted-foreground">目录探测只读取模型列表。</p>}
      </div>
      <ul className="grid items-start gap-3 md:grid-cols-2">
        {providers.map(provider => {
          const result = results[provider.id];
          const label = `${provider.name} / ${provider.baseUrl}`;
          const hasKey = Boolean(browserKeyForProvider(provider));
          return (
            <li key={provider.id} className="min-w-0 space-y-2 rounded-2xl border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-all font-medium">{provider.name}</span>
                {provider.isActive && <Badge variant="outline">当前服务</Badge>}
                <Badge variant={hasKey ? "outline" : "warning"}>{hasKey ? "已保存密钥" : "缺少密钥"}</Badge>
              </div>
              <p className="break-all text-sm text-muted-foreground">{provider.baseUrl}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" aria-label={`编辑 ${label}`} aria-haspopup="dialog"
                  disabled={disabled || checking} onClick={() => onSelect(provider.id)}>{hasKey ? "编辑配置" : "配置密钥"}</Button>
                <Button type="button" variant="ghost" size="sm" disabled={disabled || checking || !hasKey} onClick={() => probe([provider])}>探测目录</Button>
                <Button type="button" variant="ghost" size="sm" className="gap-2 text-destructive hover:text-destructive"
                  aria-label={`删除 ${label}`} disabled={disabled || checking} onClick={() => onDelete(provider.id)}>
                  <Trash2 aria-hidden="true" className="h-4 w-4" />删除
                </Button>
              </div>
              {result && <p role="status" className={cn("break-words text-sm", result.state === "error" ? "text-destructive" : "text-muted-foreground")}>{result.message}</p>}
              {provider.models.length > 0 ? (
                <details className="group border-t pt-2">
                  <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 py-1 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                    <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
                    模型目录（{provider.models.length}）
                  </summary>
                  <ul className="mt-2 max-h-60 divide-y overflow-auto text-sm">
                    {provider.models.map(model => (
                      <li key={model.modelId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span className="min-w-0 break-all" title={model.modelId}>{model.label || model.modelId}</span>
                        <div className="flex flex-wrap gap-1">
                          {modelTags(model).map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : <p className="border-t pt-3 text-xs text-muted-foreground">暂无已保存的模型</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
