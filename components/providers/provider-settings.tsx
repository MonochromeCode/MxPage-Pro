"use client";
import { imageCapabilities } from "@/lib/ai/image-capabilities";
import { withCloseAiImageCatalog } from "@/lib/ai/closeai-catalog";
import { normalizeOpenAiBaseUrl } from "@/lib/ai/text-protocol";
import * as Dialog from "@radix-ui/react-dialog";
import { ProviderList } from "./provider-list";
import { ImageCapabilitySummary } from "./image-capability-controls";

import { Select } from "@/components/ui/select";


import { useEffect, useMemo, useState, useRef } from "react";
import { toast } from "sonner";
import { AlertTriangle, ImagePlus, Loader2, LockKeyhole, ScanEye, TextCursorInput, Trash2, WandSparkles, type LucideIcon } from "lucide-react";

import {
  browserKeyForProvider, forgetProvider, readActiveCredential, readProviderKeys, readProviderRoutes, storeActiveCredential,
  storeProviderKey, storeProviderRoutes, type ModelType as ModelTypeKey, type ProviderRoutes,
} from "@/lib/ai/provider-routing";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type ProviderModelRecord = {
  modelId: string;
  label: string;
  capabilities: Record<string, unknown>;
  roles: Record<string, unknown>;
  quality?: string | null;
  latency?: string | null;
  cost?: string | null;
  isAvailable: boolean;
  endpointSupport?: {
    imageGeneration: string;
    imageEdit: string;
    note?: string | null;
  };
  isDefaultAnalysis: boolean;
  isDefaultPlanning: boolean;
  isDefaultHeroImage: boolean;
  isDefaultDetailImage: boolean;
  isDefaultImageEdit: boolean;
};

type ProviderRecord = {
  textProtocol?: string;
  structuredOutputMode?: string;
  id: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  maskedApiKey?: string;
  isActive: boolean;
  updatedAt: string | Date;
  models: ProviderModelRecord[];
};

type RuntimeConfig = {
  baseUrlLocked: boolean;
  lockedBaseUrl: string | null;
};

interface ProviderSettingsProps {
  initialProviders: ProviderRecord[];
  runtimeConfig?: RuntimeConfig;
}

type DefaultAssignments = {
  analysisModelId: string;
  planningModelId: string;
  heroImageModelId: string;
  detailImageModelId: string;
  imageEditModelId: string;
};

type GenericModelRecord = ProviderModelRecord | Record<string, any>;

const modelTypeFields: Array<{
  key: ModelTypeKey;
  label: string;
  description: string;
  icon: LucideIcon;
  panelClassName: string;
  labelClassName: string;
}> = [
  {
    key: "text", label: "文本生成模型", icon: TextCursorInput,
    description: "生成页面规划、标题和文案。不单独选择时，使用此服务的图像识别模型。",
    panelClassName: "border-blue-200 bg-blue-50/60 dark:border-blue-400/30 dark:bg-blue-400/5",
    labelClassName: "text-blue-800 dark:text-blue-200",
  },
  {
    key: "vision", label: "图像识别模型", icon: ScanEye,
    description: "从商品图片提取型号、规格等信息。",
    panelClassName: "border-violet-200 bg-violet-50/60 dark:border-violet-400/30 dark:bg-violet-400/5",
    labelClassName: "text-violet-800 dark:text-violet-200",
  },
  {
    key: "image_gen", label: "图像生成模型", icon: ImagePlus,
    description: "生成商品主图和详情图。",
    panelClassName: "border-amber-200 bg-amber-50/60 dark:border-amber-400/30 dark:bg-amber-400/5",
    labelClassName: "text-amber-800 dark:text-amber-200",
  },
  {
    key: "image_edit", label: "图像编辑模型", icon: WandSparkles,
    description: "根据已有图片改图或翻译图中文字。",
    panelClassName: "border-teal-200 bg-teal-50/60 dark:border-teal-400/30 dark:bg-teal-400/5",
    labelClassName: "text-teal-800 dark:text-teal-200",
  },
];

const preferredGptTextModelIds = [
  "gpt-6-luna",
  "gpt-5-mini",
  "gpt-5-nano",
  "gpt-4.1-mini",
  "gpt-4.1-nano",
  "gpt-4o-mini",
  "gpt-4o",
  "gpt-4.1",
];

function normalizeModelId(modelId: string) {
  return modelId.toLowerCase().replace(/[^a-z0-9.]+/g, "");
}

function getModelText(model: GenericModelRecord) {
  return `${model.modelId ?? ""} ${model.label ?? ""}`.toLowerCase();
}

function isUtilityModel(model: GenericModelRecord) {
  return /(embedding|embed|rerank|ranker|moderation|whisper|tts|speech|transcrib|audio|sora|video)/.test(getModelText(model));
}

function isTextGenerationModel(model: GenericModelRecord) {
  return (
    !isUtilityModel(model) &&
    (Boolean(model.capabilities?.text) ||
      /(^|[-_])o[1345](?:[-_]|$)|gpt|chat|instruct|completion|responses|reasoner|qwen|glm|deepseek|kimi|claude|llama|mistral|moonshot/.test(
        getModelText(model),
      ))
  );
}

function isVisionModel(model: GenericModelRecord) {
  return Boolean(model.capabilities?.vision) || /(vision|vl|4o|omni|multimodal|gpt-4\.1|gpt-5|qwen-vl|qvq|pixtral|visual)/.test(getModelText(model));
}

function isImageGenerationModel(model: GenericModelRecord) {
  return Boolean(model.capabilities?.image_gen) || /(gpt[-_\s]?image|chatgpt-image|dall[-_ ]?e|image|imagen|flux|recraft|seedream|jimeng|midjourney|ideogram|cogview)/.test(getModelText(model));
}

function isImageEditModel(model: GenericModelRecord) {
  return Boolean(model.capabilities?.image_edit) || /(gpt[-_\s]?image|chatgpt-image|edit|inpaint|mask|retouch|erase|remove.?background)/.test(getModelText(model));
}

function isImageProductionModel(model: GenericModelRecord) {
  return isImageGenerationModel(model) || isImageEditModel(model);
}

function uniqueModels(models: GenericModelRecord[]) {
  const seen = new Set<string>();
  return models.filter((model) => {
    const key = String(model.modelId ?? model.label ?? "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isPreferredGptTextModel(model: GenericModelRecord) {
  const normalized = normalizeModelId(String(model.modelId ?? model.label ?? ""));
  return preferredGptTextModelIds.map(normalizeModelId).includes(normalized);
}

function isPreferredGptImage2(model: GenericModelRecord) {
  if (["gpt-image-2.5-sunburst", "gpt-image-2.5-flare"].includes(String(model.modelId))) return true;
  const modelId = String(model.modelId ?? model.label ?? "");
  const normalized = normalizeModelId(modelId);
  return normalized === "gptimage2" || /^gpt[-_\s]?image[-_\s]?2(?:[-_\s]|$)/i.test(modelId);
}

function canUseForModelType(model: GenericModelRecord, typeKey: ModelTypeKey) {
  if (typeKey === "text") return isTextGenerationModel(model) && !isImageProductionModel(model);
  if (typeKey === "vision") return isVisionModel(model) && !isImageProductionModel(model);
  if (typeKey === "image_gen") return isImageGenerationModel(model);
  return isImageEditModel(model);
}

function scoreModelForType(model: GenericModelRecord, typeKey: ModelTypeKey) {
  let score = 0;
  const text = getModelText(model);
  if ((typeKey === "text" || typeKey === "vision") && model.modelId === "gpt-6-luna") score += 1000;
  if ((typeKey === "image_gen" || typeKey === "image_edit") && model.modelId === "gpt-image-2.5-flare") score += 1000;
  if ((typeKey === "image_gen" || typeKey === "image_edit") && model.modelId === "gpt-image-2.5-sunburst") score += 900;
  if ((typeKey === "text" || typeKey === "vision") && isPreferredGptTextModel(model)) score += 100;
  if ((typeKey === "image_gen" || typeKey === "image_edit") && isPreferredGptImage2(model)) score += 100;
  if (/gpt/i.test(text)) score += 20;
  if (/(mini|nano|lite|turbo|flash)/i.test(text)) score += 8;
  if (/(preview|experimental|beta|test|deprecated|legacy)/i.test(text)) score -= 10;
  if (/gpt[-_\s]?5\.5|pro|max|ultra/i.test(text) && (typeKey === "text" || typeKey === "vision")) score -= 20;
  return score;
}

function getModelsForType(models: GenericModelRecord[], typeKey: ModelTypeKey) {
  return uniqueModels(models.filter((model) => canUseForModelType(model, typeKey))).sort((left, right) => {
    const diff = scoreModelForType(right, typeKey) - scoreModelForType(left, typeKey);
    if (diff !== 0) return diff;
    return String(left.modelId ?? left.label).localeCompare(String(right.modelId ?? right.label));
  });
}

function buildDefaults(provider: ProviderRecord | null): DefaultAssignments {
  return {
    analysisModelId: provider?.models.find((item) => item.isDefaultAnalysis)?.modelId ?? "",
    planningModelId: provider?.models.find((item) => item.isDefaultPlanning)?.modelId ?? "",
    heroImageModelId: provider?.models.find((item) => item.isDefaultHeroImage)?.modelId ?? "",
    detailImageModelId: provider?.models.find((item) => item.isDefaultDetailImage)?.modelId ?? "",
    imageEditModelId: provider?.models.find((item) => item.isDefaultImageEdit)?.modelId ?? "",
  };
}

function getTypeDefaultValue(defaults: DefaultAssignments, typeKey: ModelTypeKey) {
  if (typeKey === "text") return defaults.planningModelId;
  if (typeKey === "vision") return defaults.analysisModelId;
  if (typeKey === "image_gen") return defaults.heroImageModelId || defaults.detailImageModelId;
  return defaults.imageEditModelId;
}

function pickModel(models: GenericModelRecord[], predicates: Array<(model: GenericModelRecord) => boolean>) {
  for (const predicate of predicates) {
    const matched = models.find(predicate);
    if (matched?.modelId) return String(matched.modelId);
  }
  return "";
}

function buildRecommendedDefaults(models: GenericModelRecord[]): DefaultAssignments {
  models = models.filter(model => !model.capabilities?.__closeAiCatalogOnly);
  const visionModels = getModelsForType(models, "vision");
  const textModels = getModelsForType(models, "text");
  const imageGenerationModels = getModelsForType(models, "image_gen");
  const imageEditModels = getModelsForType(models, "image_edit");
  const visionDefault = pickModel(visionModels, [isPreferredGptTextModel, (model) => /gpt/i.test(getModelText(model)), () => true]);
  const textDefault = textModels.some(model => model.modelId === visionDefault) ? visionDefault : pickModel(textModels, [isPreferredGptTextModel, (model) => /gpt/i.test(getModelText(model)), () => true]);
  const imageDefault = pickModel(imageGenerationModels, [isPreferredGptImage2, (model) => /gpt[-_\s]?image/i.test(getModelText(model)), () => true]);
  const editDefault = pickModel(imageEditModels, [isPreferredGptImage2, (model) => /gpt[-_\s]?image/i.test(getModelText(model)), () => true]);
  return {
    analysisModelId: visionDefault,
    planningModelId: textDefault,
    heroImageModelId: imageDefault,
    detailImageModelId: imageDefault,
    imageEditModelId: editDefault,
  };
}

function providerModels(provider: ProviderRecord | null) {
  return provider ? withCloseAiImageCatalog(provider.baseUrl, provider.models) : [];
}

export function ProviderSettings({ initialProviders, runtimeConfig }: ProviderSettingsProps) {
  const lockedBaseUrl = runtimeConfig?.lockedBaseUrl ?? "";
  const baseUrlLocked = Boolean(runtimeConfig?.baseUrlLocked && lockedBaseUrl);
  const [providers, setProviders] = useState(initialProviders);
  const activeProvider = useMemo(() => providers.find((item) => item.isActive) ?? providers[0] ?? null, [providers]);
  const [linkedProviderId] = useState(() => {
    const requested = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("provider");
    return initialProviders.find(item => item.id === requested)?.id;
  });
  const [selectedProviderId, setSelectedProviderId] = useState(linkedProviderId ?? activeProvider?.id ?? "");
  const [editor, setEditor] = useState<"add" | "edit" | null>(linkedProviderId ? "edit" : null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const selectedProvider = useMemo(
    () => providers.find((item) => item.id === selectedProviderId) ?? activeProvider,
    [providers, selectedProviderId, activeProvider],
  );
  const [loading, setLoading] = useState<null | "configure" | "refreshModels" | "saveAsNew" | "activate" | "delete">(null);
  const [probe, setProbe] = useState<{ status: "running" | "success" | "error"; message: string; endpoint?: string } | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState("");
  const [routes, setRoutes] = useState<ProviderRoutes>(readProviderRoutes);
  const [drafts, setDrafts] = useState<Record<string, DefaultAssignments>>({});
  const defaults = buildDefaults(selectedProvider);
  function ownerFor(type: ModelTypeKey) {
    return routes[type] ? providers.find(item => item.id === routes[type]) ?? null : activeProvider;
  }
  function changeOwner(type: ModelTypeKey, id: string) {
    const next = { ...readProviderRoutes() };
    if (id) next[type] = id;
    else delete next[type];
    storeProviderRoutes(next);
    setRoutes(next);
    setSaveStatus("已保存；新任务生效");
    window.dispatchEvent(new Event("mxpage:provider-updated"));
  }
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const pendingSaves = useRef<Record<string, number>>({});
  const savedProviders = useRef<Record<string, ProviderRecord>>({});
  const [saveStatus, setSaveStatus] = useState("");
  const savingDefaults = Object.values(pendingSaves.current).some(Boolean);
  function providerForm(provider: ProviderRecord | null) {
    return {
      id: provider?.id ?? "",
      name: provider?.name ?? "",
      baseUrl: lockedBaseUrl || provider?.baseUrl || "",
      apiKey: provider ? browserKeyForProvider(provider) || "" : "",
    };
  }
  const [form, setForm] = useState(() => providerForm(linkedProviderId ? selectedProvider : null));

  function openEditor(provider: ProviderRecord | null) {
    editorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (provider) setSelectedProviderId(provider.id);
    setProbe(null);
    setForm(providerForm(provider));
    setEditor(provider ? "edit" : "add");
  }

  useEffect(() => {
    if (selectedProvider && !pendingSaves.current[selectedProvider.id]) savedProviders.current[selectedProvider.id] = selectedProvider;
  }, [selectedProvider]);

  useEffect(() => {
    if (!activeProvider || readProviderKeys()[activeProvider.id]?.apiKey) return;
    const legacy = readActiveCredential();
    const apiKey = browserKeyForProvider(activeProvider);
    if (apiKey) storeProviderKey(activeProvider.id, { baseUrl: legacy.baseUrl, apiKey });
  }, [activeProvider]);

  function saveBrowserKey() {
    if (!selectedProvider || !form.apiKey.trim() || form.baseUrl.trim() !== selectedProvider.baseUrl) return;
    const credential = { baseUrl: selectedProvider.baseUrl, apiKey: form.apiKey.trim() };
    storeProviderKey(selectedProvider.id, credential);
    if (selectedProvider.isActive) storeActiveCredential(credential);
    setProbe({ status: "success", message: "已将此服务的密钥保存到当前浏览器。" });
    window.dispatchEvent(new Event("mxpage:provider-updated"));
  }

  type ProviderSubmitValues = ReturnType<typeof currentSubmitValues>;

  function saveSettings(provider: ProviderRecord, patch: Partial<DefaultAssignments>) {
    setProbe(null);
    const id = provider.id;
    savedProviders.current[id] ??= provider;
    pendingSaves.current[id] = (pendingSaves.current[id] || 0) + 1;
    setDrafts(current => ({ ...current, [id]: { ...(current[id] ?? buildDefaults(provider)), ...patch } }));
    setSaveStatus("保存中…");
    saveQueue.current = saveQueue.current.then(async () => {
      let failed = false;
      try {
        const response = await fetch(`/api/providers/${encodeURIComponent(id)}/defaults`, {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
        });
        const payload = await response.json();
        if (!response.ok || !payload.success) throw new Error(payload.error?.message || "模型设置保存失败");
        savedProviders.current[id] = payload.data;
        window.dispatchEvent(new Event("mxpage:provider-updated"));
      } catch (error) {
        failed = true;
        toast.error(error instanceof Error ? error.message : "模型设置保存失败");
      } finally {
        pendingSaves.current[id]--;
        if (!pendingSaves.current[id]) {
          // Publish only the final response, so older saves cannot overwrite a newer selection.
          setProviders(current => current.map(item => item.id === id ? { ...savedProviders.current[id] } : item));
          setDrafts(current => { const next = { ...current }; delete next[id]; return next; });
          setSaveStatus(failed ? "保存失败，已恢复上次保存值" : "已保存；新任务生效");
        }
      }
    });
  }
  function changeDefault(type: ModelTypeKey, value: string) {
    const patch = type === "text" ? { planningModelId: value } : type === "vision" ? { analysisModelId: value } : type === "image_gen" ? { heroImageModelId: value, detailImageModelId: value } : { imageEditModelId: value };
    const owner = ownerFor(type);
    if (owner) saveSettings(owner, patch);
  }
  function updateForm(patch: Partial<typeof form>) {
    setProbe(null);
    setForm((current) => ({ ...current, ...patch,
      ...(patch.baseUrl !== undefined && normalizeOpenAiBaseUrl(patch.baseUrl) !== normalizeOpenAiBaseUrl(current.baseUrl) ? { apiKey: "" } : {}),
    }));
  }

  function currentSubmitValues() {
    return {
      id: form.id || undefined,
      name: form.name.trim() || "默认 GPT 模型服务",
      baseUrl: baseUrlLocked ? lockedBaseUrl : form.baseUrl.trim(),
      apiKey: form.apiKey.trim(),
      isActive: true,
    };
  }

  function hydrateFromProviderPayload(data: any, nextSelectedId?: string | null) {
    window.dispatchEvent(new Event("mxpage:provider-updated"));
    const nextProviders: ProviderRecord[] = Array.isArray(data) ? data : data?.providers ?? [];
    setProviders(nextProviders);
    const fallbackId = nextSelectedId ?? nextProviders.find((item) => item.isActive)?.id ?? nextProviders[0]?.id ?? "";
    setSelectedProviderId(fallbackId);
  }

  async function handleActivateProvider(providerId: string) {
    setLoading("activate");
    try {
      const response = await fetch("/api/providers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId }),
      });
      const payload = await response.json();
      if (!payload.success) throw new Error(payload.error?.message ?? "切换历史服务失败");
      const nextProvider = providers.find(provider => provider.id === providerId);
      const baseUrl = lockedBaseUrl || nextProvider?.baseUrl || "";
      const saved = readProviderKeys()[providerId];
      storeActiveCredential({ baseUrl, apiKey: saved?.baseUrl === baseUrl ? saved.apiKey : "" });
      hydrateFromProviderPayload(payload.data, providerId);
      toast.success("已切换为当前服务");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "切换历史服务失败");
    } finally {
      setLoading(null);
    }
  }

  async function handleDeleteProvider() {
    if (!deleteTargetId || loading) return;

    setLoading("delete");
    try {
      await saveQueue.current;
      const response = await fetch(`/api/providers?id=${encodeURIComponent(deleteTargetId)}`, {
        method: "DELETE",
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? "删除模型提供商失败");
      forgetProvider(deleteTargetId);
      setRoutes(readProviderRoutes());
      const active = payload.data.providers.find((item: ProviderRecord) => item.isActive);
      storeActiveCredential(active ? readProviderKeys()[active.id] ?? { baseUrl: active.baseUrl, apiKey: "" } : { baseUrl: "", apiKey: "" });
      hydrateFromProviderPayload(payload.data);
      setDeleteTargetId("");
      setEditor(null);
      toast.success("已删除模型提供商");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除模型提供商失败");
    } finally {
      setLoading(null);
    }
  }

  async function discoverProviderModels(values: ProviderSubmitValues) {
    const response = await fetch("/api/providers/discover-models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? "模型发现失败");

    const discoveredModels = payload.data.models ?? [];
    const recommendedDefaults = payload.data.recommendations ?? buildRecommendedDefaults(discoveredModels);
    return { discoveredModels, recommendedDefaults };
  }

  async function persistProviderConfig(values: ProviderSubmitValues, overwriteExisting: boolean, discoveredModels: GenericModelRecord[], recommendedDefaults: DefaultAssignments) {
    const response = await fetch("/api/providers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        id: overwriteExisting ? values.id : undefined,
        defaultAssignments: recommendedDefaults,
        discoveredModels,
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? "配置保存失败");

    const savedProviderId = payload.data?.savedProviderId ?? values.id ?? "";
    // Failed discovery/saves must not replace the credentials used by other tasks.
    const credential = { apiKey: values.apiKey, baseUrl: values.baseUrl };
    storeProviderKey(savedProviderId, credential);
    if (values.isActive) storeActiveCredential(credential);
    hydrateFromProviderPayload(payload.data, savedProviderId);
  }

  async function handleOneClickConfigure(verifyConnection = true) {
    setLoading(verifyConnection ? "configure" : "refreshModels");
    await saveQueue.current;
    setProbe({ status: "running", message: "正在连接服务并探测模型…" });
    let saved = false;
    let endpoint: string | undefined;
    try {
      const values = !verifyConnection && selectedProvider && !selectedProvider.isActive
        ? { ...currentSubmitValues(), isActive: false }
        : currentSubmitValues();
      const { discoveredModels, recommendedDefaults } = await discoverProviderModels(values);
      // Refresh the catalogue without replacing the user's explicit choices.
      const sameService = selectedProvider && normalizeOpenAiBaseUrl(values.baseUrl) === normalizeOpenAiBaseUrl(selectedProvider.baseUrl);
      const nextDefaults = { ...recommendedDefaults };
      if (sameService) for (const key of Object.keys(defaults) as Array<keyof DefaultAssignments>) {
        if (defaults[key] && discoveredModels.some((model: GenericModelRecord) => model.modelId === defaults[key])) nextDefaults[key] = defaults[key];
      }
      setProbe({ status: "running", message: `已发现 ${discoveredModels.length} 个模型，正在保存配置…` });
      await persistProviderConfig(values, true, discoveredModels, nextDefaults);
      saved = true;
      if (!verifyConnection) {
        const imageCount = getModelsForType(discoveredModels, "image_gen").length;
        setProbe({ status: "success", message: `模型列表已刷新并保存：共 ${discoveredModels.length} 个，图像生成 ${imageCount} 个。未发送文本、识图或生图请求。` });
        toast.success("模型列表已刷新，未调用模型");
        return;
      }
      setProbe({ status: "running", message: "配置已保存，正在自动检查文本与识图模型的兼容性…" });
      const response = await fetch("/api/providers/text-compatibility", { method: "POST" });
      const payload = await response.json().catch(() => { throw new Error(`本地检测接口返回异常响应（HTTP ${response.status}），请刷新页面后重试。`); });
      endpoint = payload.data?.endpoint || payload.error?.details?.endpoint;
      if (!response.ok || !payload.success) throw new Error(payload.error?.message || "模型连接检测失败");
      setProbe({ status: "success", message: `探测通过：已发现 ${discoveredModels.length} 个模型并保存配置；已自动完成兼容检查。`, endpoint });
      window.dispatchEvent(new Event("mxpage:provider-updated"));
      toast.success("探测通过，配置已保存");
    } catch (error) {
      const message = `${saved ? "配置已保存，但模型连接检测未通过：" : verifyConnection ? "探测或保存失败：" : "模型列表刷新或保存失败："}${error instanceof Error ? error.message : "请稍后重试"}`;
      setProbe({ status: "error", message, endpoint });
      toast.error(message);
    } finally {
      setLoading(null);
    }
  }

  async function addProvider() {
    setLoading("saveAsNew");
    setProbe(null);
    try {
      await saveQueue.current;
      const values = { ...currentSubmitValues(), isActive: !activeProvider };
      const { discoveredModels, recommendedDefaults } = await discoverProviderModels(values);
      await persistProviderConfig(values, false, discoveredModels, recommendedDefaults);
      setEditor(null);
      toast.success("已添加模型提供商");
    } catch (error) {
      setProbe({ status: "error", message: error instanceof Error ? error.message : "添加提供商失败" });
    } finally {
      setLoading(null);
    }
  }
  function applyRecommendedDefaults() {
    const changes = new Map<ProviderRecord, Partial<DefaultAssignments>>();
    for (const { key } of modelTypeFields) {
      const owner = ownerFor(key);
      if (!owner) continue;
      const choices = buildRecommendedDefaults(providerModels(owner));
      const current = buildDefaults(owner);
      const patch = changes.get(owner) ?? {};
      if (!getTypeDefaultValue(choices, key)) continue;
      if (key === "image_gen") {
        if (choices.heroImageModelId !== current.heroImageModelId) patch.heroImageModelId = choices.heroImageModelId;
        if (choices.detailImageModelId !== current.detailImageModelId) patch.detailImageModelId = choices.detailImageModelId;
      } else if (key === "image_edit" && choices.imageEditModelId !== current.imageEditModelId) patch.imageEditModelId = choices.imageEditModelId;
      else if (key === "text" && choices.planningModelId !== current.planningModelId) patch.planningModelId = choices.planningModelId;
      else if (key === "vision" && choices.analysisModelId !== current.analysisModelId) patch.analysisModelId = choices.analysisModelId;
      if (Object.keys(patch).length) changes.set(owner, patch);
    }
    if (!changes.size) setSaveStatus("没有需要更改的推荐模型");
    for (const [owner, patch] of changes) saveSettings(owner, patch);
  }

  const deleteTargetProvider = providers.find((provider) => provider.id === deleteTargetId) ?? null;

  return (
    <>
    <div className="grid grid-cols-1 gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>当前生效配置</CardTitle>
              <CardDescription>新任务使用这里已保存的默认模型。</CardDescription>
            </div>
            {activeProvider ? <Badge variant="success">当前服务：{activeProvider.name}</Badge> : null}
          </div>
        </CardHeader>
        <CardContent>
          {providers.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">先添加一个模型服务，再选择各项任务使用的模型。</div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {modelTypeFields.map(field => {
                const owner = ownerFor(field.key);
                const saved = buildDefaults(owner);
                const modelId = getTypeDefaultValue(saved, field.key) || (field.key === "text" ? saved.analysisModelId : "");
                const model = owner?.models.find(item => item.modelId === modelId);
                const split = field.key === "image_gen" && saved.heroImageModelId !== saved.detailImageModelId;
                const missingKey = owner && !browserKeyForProvider(owner);
                const configured = Boolean(modelId && !missingKey);
                const Icon = field.icon;
                return (
                  <a key={field.key} href={`#assignment-${field.key}`} className="block min-w-0 rounded-2xl border bg-muted/30 p-4 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <div className={cn("flex items-center gap-2 text-sm font-medium", field.labelClassName)}>
                      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {field.label.replace("模型", "")}
                    </div>
                    <p className="mt-3 break-all text-sm font-medium">
                      {split ? `主图 ${saved.heroImageModelId || "未选择"} · 详情图 ${saved.detailImageModelId || "未选择"}` : model?.label || modelId || "未选择"}
                    </p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">{owner?.name || "未分配服务"}</p>
                    <Badge className="mt-3" variant={configured ? "outline" : "warning"}>{missingKey ? "缺少密钥" : configured ? "已配置" : "待配置"}</Badge>
                  </a>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>模型服务连接</CardTitle>
          <CardDescription>API Key 只保存在当前浏览器。本地保存后，请求时临时传给后端，不写入服务器配置。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {baseUrlLocked ? (
            <div className="flex items-start gap-3 rounded-3xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <LockKeyhole className="mt-0.5 h-4 w-4" />
              <div>
                <p className="font-medium">当前平台已锁定专属 API 服务通道</p>
                <p className="mt-1 text-xs opacity-80">前端填写的 baseURL 会被后端忽略，所有模型请求统一走部署方配置的 LOCK_BASE_URL。</p>
              </div>
            </div>
          ) : null}

          <ProviderList providers={providers} disabled={loading !== null}
            onSelect={id => { const provider = providers.find(item => item.id === id); if (provider) openEditor(provider); }}
            onAdd={() => openEditor(null)} onDelete={setDeleteTargetId}
            modelTags={model => modelTypeFields.filter(field => canUseForModelType(model, field.key)).map(field => field.label.replace("模型", ""))} />
        </CardContent>
      </Card>

      {providers.length > 0 && (
        <Card>
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>默认任务分配</CardTitle>
              <CardDescription>先选服务，再选模型。每次选择都会自动保存。</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span role="status" className="text-xs text-muted-foreground">{saveStatus}</span>
              <Button type="button" variant="outline" size="sm" disabled={loading !== null || savingDefaults} onClick={applyRecommendedDefaults}>应用 GPT 优先推荐</Button>
            </div>
          </CardHeader>
          <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                {modelTypeFields.map((field) => {
                  const owner = ownerFor(field.key);
                  const defaults = (owner && drafts[owner.id]) ?? buildDefaults(owner);
                  const options = getModelsForType(providerModels(owner), field.key);
                  const selectedValue = getTypeDefaultValue(defaults, field.key);
                  const missingKey = owner && !browserKeyForProvider(owner);
                  const Icon = field.icon;
                  return (
                    <div id={`assignment-${field.key}`} key={field.key} className={cn("min-w-0 scroll-mt-4 space-y-3 rounded-2xl border p-4", field.panelClassName)}>
                      <h4 className={cn("flex items-center gap-2 text-sm font-medium", field.labelClassName)}>
                        <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                        {field.label}
                      </h4>
                      <p className="text-xs leading-5 text-muted-foreground">{field.description}</p>
                      <div className="grid gap-3 xl:grid-cols-2">
                      <div className="min-w-0 space-y-1.5">
                      <Label htmlFor={`default-provider-${field.key}`} className="text-xs text-muted-foreground">服务</Label>
                      <Select id={`default-provider-${field.key}`} aria-label={`${field.label}提供商`}
                        value={routes[field.key] || ""} disabled={loading !== null}
                        onValueChange={id => changeOwner(field.key, id)}>
                        <option value="">跟随当前服务（{activeProvider?.name || "未设置"}）</option>
                        {!owner && routes[field.key] && <option value={routes[field.key]}>提供商已删除，请重新选择</option>}
                        {providers.map(item => <option key={item.id} value={item.id}>
                          {providers.some(other => other.id !== item.id && other.name === item.name) ? `${item.name} / ${item.baseUrl}` : item.name}
                        </option>)}
                      </Select>
                      </div>
                      <div className="min-w-0 space-y-1.5">
                      <Label htmlFor={`default-model-${field.key}`} className="text-xs text-muted-foreground">模型</Label>
                      <Select id={`default-model-${field.key}`} aria-label={field.label} value={selectedValue} disabled={loading !== null || (options.length === 0 && !selectedValue)} onValueChange={(value) => { changeDefault(field.key, value); }}>
                        <option value="">{field.key === "text" ? "与图像识别共用" : options.length === 0 ? "暂无此类型模型" : "未选择"}</option>
                        {selectedValue && !options.some(model => model.modelId === selectedValue) && <option value={selectedValue} disabled>{selectedValue} · 已保存</option>}
                        {options.map((model) => (
                          <option key={`${field.key}-${model.modelId}`} value={model.modelId}>{model.label}{model.capabilities?.__closeAiCatalogOnly ? " · CloseAI 广场（密钥未列出）" : ""}</option>
                        ))}
                      </Select>
                      </div>
                      </div>
                      {missingKey && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
                          <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                          <span>当前浏览器缺少此服务的密钥</span>
                          <button type="button" aria-haspopup="dialog" className="font-medium underline underline-offset-2" disabled={loading !== null} onClick={() => openEditor(owner)}>配置密钥</button>
                        </div>
                      )}
                      {field.key === "image_gen" && defaults.heroImageModelId !== defaults.detailImageModelId && (
                        <div className="space-y-2 text-xs leading-5">
                          <p>当前主图模型：{defaults.heroImageModelId || "未选择"}；详情图模型：{defaults.detailImageModelId || "未选择"}。此服务保留了不同的默认值。</p>
                          <Button type="button" size="sm" variant="outline" disabled={loading !== null || !selectedValue} onClick={() => changeDefault("image_gen", selectedValue)}>主图和详情图统一使用所选模型</Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
          </CardContent>
        </Card>
      )}
    </div>
    <Dialog.Root open={editor !== null} onOpenChange={open => { if (!open && !loading) setEditor(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content aria-describedby={undefined}
          onCloseAutoFocus={event => { if (editorTrigger.current?.isConnected) { event.preventDefault(); editorTrigger.current.focus(); } }}
          className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-background p-6 shadow-xl">
          <Dialog.Title className="mb-5 text-lg font-semibold">{editor === "add" ? "添加模型提供商" : "编辑模型提供商"}</Dialog.Title>
          <form autoComplete="off" className="space-y-4" onSubmit={event => {
            event.preventDefault();
            if (!loading) void (editor === "add" ? addProvider() : handleOneClickConfigure());
          }}>
            <div className="space-y-2">
              <Label htmlFor="provider-name">服务名称</Label>
              <Input id="provider-name" required minLength={2} disabled={!!loading} value={form.name} onChange={event => updateForm({ name: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="provider-base-url">服务地址（baseURL）</Label>
              <Input id="provider-base-url" type="url" required disabled={!!loading || baseUrlLocked} value={form.baseUrl} placeholder="https://example.com/v1" onChange={event => updateForm({ baseUrl: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="provider-api-key">API Key</Label>
              <Input id="provider-api-key" required type="password" autoComplete="new-password" disabled={!!loading} value={form.apiKey} onChange={event => updateForm({ apiKey: event.target.value })} />
              <p className="text-xs text-muted-foreground">密钥保存在当前浏览器。{editor === "add" ? "添加时会读取模型目录。" : "探测并保存会检查文本和识图模型，可能消耗少量 token。"}</p>
            </div>
            {editor === "edit" && selectedProvider && <>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={saveBrowserKey}
                  disabled={!!loading || !form.apiKey.trim() || form.baseUrl.trim() !== selectedProvider.baseUrl}>仅保存此服务密钥</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => handleOneClickConfigure(false)}
                  disabled={!!loading || !form.apiKey.trim()}>仅刷新模型列表</Button>
              </div>
              <ImageCapabilitySummary models={selectedProvider.models.filter(model => [defaults.heroImageModelId, defaults.detailImageModelId, defaults.imageEditModelId].includes(model.modelId)).map(model => imageCapabilities(selectedProvider.baseUrl, model))} />
              <div className="flex items-center justify-between border-t pt-3">
                <Button type="button" variant="outline" size="sm" disabled={!!loading || selectedProvider.isActive}
                  onClick={() => handleActivateProvider(selectedProvider.id)}>{selectedProvider.isActive ? "当前使用中" : "切换为当前服务"}</Button>
                <Button type="button" variant="ghost" size="sm" disabled={!!loading} className="text-destructive"
                  onClick={() => { setEditor(null); setDeleteTargetId(selectedProvider.id); }}><Trash2 className="mr-2 h-4 w-4" />删除</Button>
              </div>
            </>}
            {probe && <p role="status" className={cn("break-words text-sm", probe.status === "error" && "text-destructive")}>
              {probe.message} {probe.endpoint}
            </p>}
            <div className="flex justify-end gap-2 border-t pt-4">
              <Dialog.Close asChild><Button type="button" variant="outline" disabled={!!loading}>关闭</Button></Dialog.Close>
              <Button type="submit" disabled={!!loading || form.name.trim().length < 2 || !form.baseUrl.trim() || !form.apiKey.trim()}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editor === "add" ? "添加提供商" : "探测并保存"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <ConfirmDialog
      open={Boolean(deleteTargetProvider)}
      title="删除模型提供商？"
      description={
        deleteTargetProvider
          ? `将删除「${deleteTargetProvider.name}」及其模型配置和当前浏览器中的密钥。${deleteTargetProvider.isActive && providers.length > 1 ? "系统会自动切换到剩余最近更新的服务。" : ""}使用该服务的未完成任务可能无法继续。`
          : undefined
      }
      confirmText="确认删除"
      destructive
      loading={loading === "delete"}
      icon={<AlertTriangle className="h-5 w-5" />}
      onCancel={() => {
        if (loading !== "delete") setDeleteTargetId("");
      }}
      onConfirm={handleDeleteProvider}
    />
    </>
  );
}
