import { randomUUID } from "node:crypto";
import { selectModel } from "@/lib/ai/model-selection";
import { publishableImageCopy, visibleImageCopyRule } from "@/lib/ai/prompts/image-copy";
import path from "node:path";
import { xiaohongshuPlanSchema, type XiaohongshuPlan } from "@/lib/ai/schemas/xiaohongshu";
import type { ImageGenerationResult } from "@/lib/ai/provider-client";
import { getProviderAdapter, snapshotProvider } from "@/lib/services/provider-service";
import { buildVisualPromptWithAgent } from "@/lib/services/visual-prompt-agent";
import { prisma } from "@/lib/db/prisma";
import { createTask, completeTask, failTask, assertTaskNotCanceled } from "./task-service";
import { imageTaskLifecycle, prepareImageRecovery, trackedImageRequest } from "./image-task-recovery";
import { assetPublicUrl, readStorageFile, saveGeneratedImage } from "@/lib/storage/asset-manager";
import type { ImageTaskLifecycle } from "@/lib/ai/provider-client";

async function resolveStoredImage(image: string) {
  if (!image.startsWith("/api/files/")) return { dataUrl: image };
  const relative = image.slice("/api/files/".length);
  const asset = await prisma.productAsset.findFirst({ where: { filePath: { in: [relative, relative.split("/").join(path.sep)] } } });
  if (!asset || assetPublicUrl(asset) !== image || !asset.mimeType?.startsWith("image/")) throw new Error("找不到原图片文件，请重新选择图片。");
  return { dataUrl: `data:${asset.mimeType};base64,${(await readStorageFile(asset.filePath)).toString("base64")}`, asset };
}

async function storedXhsImage(provider: Awaited<ReturnType<typeof getProviderAdapter>>["provider"], model: string, prompt: string, title: string, pageNumber: number | undefined, execute: (lifecycle: ImageTaskLifecycle) => Promise<ImageGenerationResult>, xiaohongshuWorkId: string, parentTaskId?: string) {
  const project = await prisma.$transaction(async tx => await tx.project.findFirst({ where: { platform: "__mxpage_system_task__" } })
    ?? await tx.project.create({ data: { name: "MxPage 系统任务", platform: "__mxpage_system_task__", style: "system" } }));
  const task = await createTask({ projectId: project.id, taskType: "XHS_GENERATE", inputPayload: { workflow: "image-operation-v1", providerSnapshot: snapshotProvider(provider), modelId: model, parentTaskId, xiaohongshuWorkId } });
  await prepareImageRecovery(task.id, { model, prompt, title, pageNumber, copy: "", baseImageAssetId: null });
  try {
    const lifecycle = imageTaskLifecycle(task.id);
    const result = await trackedImageRequest(task.id, () => execute({ ...lifecycle, beforeSubmit: async () => { if (parentTaskId) await assertTaskNotCanceled(parentTaskId); await lifecycle.beforeSubmit?.(); } }));
    const asset = await saveGeneratedImage({ projectId: project.id, sectionId: null, xiaohongshuWorkId, prompt, source: result, metadata: { usedModel: model, recoveryTaskId: task.id, title, pageNumber } });
    await completeTask(task.id, { imageAssetId: asset.id, imageUrl: assetPublicUrl(asset), usedModel: model });
    return { ...result, url: assetPublicUrl(asset)!, b64Json: undefined };
  } catch (error) {
    await failTask(task.id, error instanceof Error ? error.message : "图片处理未完成");
    throw error;
  }
}

export type XiaohongshuImageAspectRatio = "1:1" | "3:4" | "9:16";

export type XiaohongshuPlanInput = {
  topic: string;
  images?: string[];
  imageCount?: number;
  imageAspectRatio?: XiaohongshuImageAspectRatio;
};

type GenerateXiaohongshuOptions = {
  imageAspectRatio?: XiaohongshuImageAspectRatio;
  pageNumber?: number;
  parentTaskId?: string;
};

type EditXiaohongshuOptions = {
  imageAspectRatio?: XiaohongshuImageAspectRatio;
};

const defaultImageAspectRatio: XiaohongshuImageAspectRatio = "3:4";

function normalizeImageCount(value: unknown) {
  const count = Number(value);
  return Number.isFinite(count) ? Math.min(8, Math.max(3, Math.round(count))) : 5;
}

function normalizeAspectRatio(value: unknown): XiaohongshuImageAspectRatio {
  return value === "1:1" || value === "3:4" || value === "9:16" ? value : defaultImageAspectRatio;
}

function buildXiaohongshuPrompt(input: XiaohongshuPlanInput) {
  const imageCount = normalizeImageCount(input.imageCount);
  const imageAspectRatio = normalizeAspectRatio(input.imageAspectRatio);

  return [
    `Return strict JSON only. Plan a ${imageCount}-page Xiaohongshu carousel in Simplified Chinese.`,
    "",
    "JSON shape:",
    "{ topic, audience, coreInsight, titleOptions, coverTitle, coverSubtitle, pages, caption, hashtags, exportNote }",
    `pages must contain exactly ${imageCount} items. Each page must include pageNumber, title, subtitle, body, visualDirection, layout, imagePrompt, negativePrompt.`,
    `The target image aspect ratio is ${imageAspectRatio}; every visualDirection, layout and imagePrompt must be designed for this ratio.`,
    "Each page must have a distinct visual role. Do not repeat the same imagePrompt across pages.",
    "imagePrompt should be detailed enough for later user editing: include subject, composition, scene, typography, colors, lighting and constraints in 220-450 Chinese characters.",
    "Mention concrete visual composition: subject, background, text position, color mood, props and safe margins.",
    "Add product/topic-specific physical constraints: correct airflow direction, cable routes, gravity, hinges, openings, liquid/light direction, support surfaces and contact shadows.",
    "Avoid medical/legal/financial guaranteed claims.",
    "Use the user's voice. Open the caption with the choice, problem or use case promised by the title. Add the reason, trade-off or condition the images do not explain. An optional discussion question belongs in the caption, where readers can answer from experience. Skip generic hooks and engagement requests. Do not invent personal experience, data or sources. Keep production instructions in planning fields.",
    visibleImageCopyRule,
    input.images?.length
      ? "Reference images are attached. Use them only to understand product/object/style and constraints."
      : "No reference image was uploaded.",
    "",
    `Topic: ${input.topic}`,
  ].join("\n");
}

function makeFallbackPage(index: number, topic: string, imageAspectRatio: XiaohongshuImageAspectRatio) {
  const templates = [
    {
      title: topic,
      visualDirection: "主视觉封面，主体居中偏上，标题大而清晰，背景干净有质感。",
      layout: "顶部短标题，中部主体视觉。",
    },
    {
      title: "使用场景",
      visualDirection: "左右或上下对比画面，展示错误做法与正确方向，信息分区清楚。",
      layout: "上方标题，中部对比模块，下方短要点。",
    },
    {
      title: "操作步骤",
      visualDirection: "步骤卡片式构图，使用数字标签和清晰图标感元素。",
      layout: "上标题，中部三步卡片，底部提醒。",
    },
    {
      title: "场景示范",
      visualDirection: "真实生活场景示范，主体明确，背景辅助氛围但不抢焦点。",
      layout: "大图场景加浮层要点，保留足够留白。",
    },
    {
      title: "检查清单",
      visualDirection: "清单页，留出足够的阅读空间。",
      layout: "标题在上，条目按阅读顺序排列。",
    },
    {
      title: "注意事项",
      visualDirection: "检查清单画面，重点错误项用轻量标记突出，不制造焦虑。",
      layout: "左侧视觉示意，右侧短句清单。",
    },
    {
      title: "适用范围",
      visualDirection: "人群/场景分栏图，表达适用边界，信息清晰不拥挤。",
      layout: "两栏判断卡片，底部一句建议。",
    },
    {
      title: "参考清单",
      visualDirection: "清单信息图，背景简洁。",
      layout: "中心清单，周围留白。",
    },
  ];
  const template = templates[index] ?? templates[templates.length - 1];

  return {
    pageNumber: index + 1,
    title: template.title,
    subtitle: "",
    body: "",
    visualDirection: `${imageAspectRatio} 小红书图文页。${template.visualDirection}`,
    layout: template.layout,
    imagePrompt: "",
    negativePrompt: "不要乱码，不要文字拥挤，不要主体变形，不要违反真实物理规律的画面。",
  };
}

function buildFallbackXiaohongshuPlan(
  topic: string,
  imageCount = 5,
  imageAspectRatio: XiaohongshuImageAspectRatio = defaultImageAspectRatio,
): XiaohongshuPlan {
  const normalizedCount = normalizeImageCount(imageCount);
  return normalizeXiaohongshuPlan(
    {
      topic,
      audience: "",
      coreInsight: "",
      titleOptions: [],
      coverTitle: topic,
      coverSubtitle: "",
      pages: Array.from({ length: normalizedCount }, (_, index) =>
        makeFallbackPage(index, topic, imageAspectRatio),
      ),
      caption: "",
      hashtags: [],
      exportNote: "图片布局草稿。发布前请补写正文。",
    },
    topic,
    normalizedCount,
    imageAspectRatio,
  );
}

function shouldUseLocalFallback(error: unknown) {
  if (!(error instanceof Error)) return false;
  return /timed out|timeout|aborterror|network error|fetch failed|structured parse|invalid json/i.test(error.message);
}

function normalizeXiaohongshuPlan(
  plan: XiaohongshuPlan,
  topic: string,
  imageCount = 5,
  imageAspectRatio: XiaohongshuImageAspectRatio = defaultImageAspectRatio,
): XiaohongshuPlan {
  const targetCount = normalizeImageCount(imageCount);
  const normalizedTopic = plan.topic.trim() || topic;
  const sourcePages = Array.isArray(plan.pages) ? plan.pages.slice(0, targetCount) : [];

  while (sourcePages.length < targetCount) {
    sourcePages.push(makeFallbackPage(sourcePages.length, normalizedTopic, imageAspectRatio));
  }

  const pages = sourcePages.map((page, index) => {
    const fallback = makeFallbackPage(index, normalizedTopic, imageAspectRatio);
    const title = publishableImageCopy(page.title) || publishableImageCopy(fallback.title) || "主题要点";
    const body = publishableImageCopy(page.body);
    const subtitle = publishableImageCopy(page.subtitle);
    const visualDirection =
      page.visualDirection.trim() ||
      `${imageAspectRatio} 小红书图文页，主体清晰，中文标题居上，内容分区明确，留白充足。`;
    const layout = page.layout.trim() || fallback.layout;
    const negativePrompt =
      page.negativePrompt.trim() || "不要乱码、不要文字拥挤、不要不符合真实物理逻辑的画面。";

    return {
      ...page,
      pageNumber: index + 1,
      title,
      subtitle,
      body,
      visualDirection,
      layout,
      negativePrompt,
      imagePrompt:
        page.imagePrompt.trim() ||
        [
          `小红书 ${imageAspectRatio} 图文第 ${index + 1} 页。`,
          `主题：${normalizedTopic}`,
          `标题：${title}`,
          subtitle ? `副标题：${subtitle}` : "",
          body ? `正文要点：${body}` : "",
          `画面描述：${visualDirection}`,
          `版式：${layout}`,
          `避免：${negativePrompt}`,
        ]
          .filter(Boolean)
          .join("\n"),
    };
  });

  const titleOptions = plan.titleOptions.map(item => publishableImageCopy(item).trim()).filter(Boolean);
  const hashtags = plan.hashtags.map(item => item.trim()).filter(Boolean);

  return {
    ...plan,
    topic: normalizedTopic,
    audience: plan.audience.trim(),
    coreInsight: plan.coreInsight.trim(),
    coverTitle: publishableImageCopy(plan.coverTitle) || pages[0].title,
    coverSubtitle: publishableImageCopy(plan.coverSubtitle),
    titleOptions: [...new Set(titleOptions)].slice(0, 8),
    pages,
    caption: plan.caption.trim(),
    hashtags: [...new Set(hashtags)].slice(0, 12),
    exportNote: plan.exportNote.trim(),
  };
}

function imageResultToUrl(result: ImageGenerationResult) {
  if (result.b64Json) {
    return `data:image/png;base64,${result.b64Json}`;
  }

  if (result.url) {
    return result.url;
  }

  throw new Error("图像模型没有返回可用图片。");
}

function getImageGenerationModels(provider: Awaited<ReturnType<typeof getProviderAdapter>>["provider"]) { return [selectModel(provider.models, "hero")]; }
function getImageEditModels(provider: Awaited<ReturnType<typeof getProviderAdapter>>["provider"]) { return [selectModel(provider.models, "edit")]; }

function buildPageImagePrompt(
  plan: XiaohongshuPlan,
  page: XiaohongshuPlan["pages"][number],
  imageAspectRatio: XiaohongshuImageAspectRatio,
) {
  const basePrompt =
    page.imagePrompt.trim() ||
    [
      `小红书 ${imageAspectRatio} 图文第 ${page.pageNumber} 页。`,
      `页面标题：${page.title}`,
      page.subtitle ? `副标题：${page.subtitle}` : "",
      `正文要点：${page.body}`,
      `画面描述：${page.visualDirection}`,
      `版式：${page.layout}`,
      page.negativePrompt ? `禁止：${page.negativePrompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");

  return [
    basePrompt,
    "",
    `生成一张适合小红书图文轮播的 ${imageAspectRatio} 图片。`,
    "用本页已有标题和正文安排文字层级。正文为空时只呈现标题与画面，不补写卖点、步骤或收藏提示。",
    "整体要像真实可发布的小红书图文页，而不是网页截图或空白海报。",
    `整组内容主题：${plan.topic}`,
    `目标人群：${plan.audience}`,
    `核心洞察：${plan.coreInsight}`,
  ].join("\n");
}

async function runImageModel<T>(
  models: string[],
  runner: (model: string) => Promise<T>,
  emptyMessage: string,
) {
  const errors: string[] = [];

  for (const model of models) {
    try {
      return { model, result: await runner(model) };
    } catch (error) {
      errors.push(`${model}: ${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  throw new Error(models.length === 0 ? emptyMessage : errors.join(" | "));
}

export async function planXiaohongshuPost(input: XiaohongshuPlanInput) {
  const topic = input.topic.trim();
  if (!topic) {
    throw new Error("请输入小红书图文选题。");
  }

  const imageCount = normalizeImageCount(input.imageCount);
  const imageAspectRatio = normalizeAspectRatio(input.imageAspectRatio);
  const { provider, adapter } = await getProviderAdapter(undefined, undefined, { type: "text" });
  const model = selectModel(provider.models, "planning");

  if (!model) {
    throw new Error("当前没有可用的小红书图文规划模型。");
  }

  try {
    const result = await adapter.generateStructured({
      model,
      systemPrompt: "Return strict JSON only.",
      userPrompt: buildXiaohongshuPrompt({ ...input, topic, imageCount, imageAspectRatio }),
      images: input.images?.slice(0, 2),
      schema: xiaohongshuPlanSchema,
      timeoutMs: 45000,
      monitor: {
        operation: "xiaohongshu_planning",
      },
    });

    return normalizeXiaohongshuPlan(result.parsed, topic, imageCount, imageAspectRatio);
  } catch (error) {
    if (shouldUseLocalFallback(error)) {
      return buildFallbackXiaohongshuPlan(topic, imageCount, imageAspectRatio);
    }
    throw error;
  }
}

export async function generateXiaohongshuImages(
  plan: XiaohongshuPlan,
  referenceImages: string[] = [],
  options: GenerateXiaohongshuOptions = {},
) {
  referenceImages = await Promise.all(referenceImages.map(async image => (await resolveStoredImage(image)).dataUrl));
  const xiaohongshuWorkId = options.parentTaskId ?? randomUUID();
  const imageAspectRatio = normalizeAspectRatio(options.imageAspectRatio);
  const { provider, adapter } = await getProviderAdapter(undefined, undefined, { type: "image_gen" });
  const models = getImageGenerationModels(provider);
  const pages =
    typeof options.pageNumber === "number"
      ? plan.pages.filter((page) => page.pageNumber === options.pageNumber)
      : plan.pages;

  if (pages.length === 0) {
    throw new Error("没有找到要生成的小红书页面。");
  }

  const images = [];
  for (const page of pages) {
    const basePrompt = buildPageImagePrompt(plan, page, imageAspectRatio);
    const prompt = await buildVisualPromptWithAgent({
      mode: "xiaohongshu_page",
      title: page.title,
      goal: `为小红书选题“${plan.topic}”生成第 ${page.pageNumber} 页图文。`,
      copy: [page.subtitle, page.body].filter(Boolean).join("\n"),
      basePrompt,
      aspectRatio: imageAspectRatio,
      contentLanguage: "zh-CN",
      referenceImages,
      productContext: {
        topic: plan.topic,
        audience: plan.audience,
        coreInsight: plan.coreInsight,
        coverTitle: plan.coverTitle,
        caption: plan.caption,
        hashtags: plan.hashtags,
        currentPage: page,
        imageAspectRatio,
      },
      operation: "xiaohongshu_visual_prompt_agent_generate",
    });
    const generated = await runImageModel(
      models,
      (model) =>
        storedXhsImage(provider, model, prompt, page.title, page.pageNumber, lifecycle => adapter.generateImageOnce({
          ...lifecycle,
          model,
          prompt,
          aspectRatio: imageAspectRatio,
          referenceImages,
          timeoutMs: 120000,
          monitor: {
            operation: "xiaohongshu_image_generate",
          },
        }), xiaohongshuWorkId, options.parentTaskId),
      "当前没有可用的小红书图像生成模型。",
    );

    images.push({
      pageNumber: page.pageNumber,
      title: page.title,
      prompt,
      model: generated.model,
      imageUrl: imageResultToUrl(generated.result),
      revisedPrompt: generated.result.revisedPrompt ?? "",
      updatedAt: new Date().toISOString(),
    });
  }

  return images;
}

export async function editXiaohongshuImage(input: {
  imageUrl: string;
  prompt: string;
  page?: XiaohongshuPlan["pages"][number] | null;
} & EditXiaohongshuOptions) {
  const { dataUrl: sourceImage, asset: sourceAsset } = await resolveStoredImage(input.imageUrl);
  const metadata = sourceAsset?.metadata as { xiaohongshuWorkId?: string; recoveryTaskId?: string } | null;
  let xiaohongshuWorkId = metadata?.xiaohongshuWorkId;
  if (!xiaohongshuWorkId && metadata?.recoveryTaskId) {
    const sourceTask = await prisma.generationTask.findUnique({ where: { id: metadata.recoveryTaskId } });
    if (sourceTask?.taskType === "XHS_GENERATE") {
      xiaohongshuWorkId = (sourceTask.inputPayload as { parentTaskId?: string } | null)?.parentTaskId;
    }
  }
  xiaohongshuWorkId ??= sourceAsset?.id ?? randomUUID();
  const imageAspectRatio = normalizeAspectRatio(input.imageAspectRatio);
  const { provider, adapter } = await getProviderAdapter(undefined, undefined, { type: "image_edit" });
  const models = getImageEditModels(provider);
  const basePrompt = [
    input.prompt,
    "",
    input.page ? `当前页标题：${input.page.title}` : "",
    input.page ? `当前页正文：${input.page.body}` : "",
    `保留原图的小红书 ${imageAspectRatio} 图文风格和主体结构，只修改用户指出的问题。`,
    "中文文字必须清晰，不要产生乱码，不要把文字压到边缘。",
  ]
    .filter(Boolean)
    .join("\n");
  const prompt = await buildVisualPromptWithAgent({
    mode: "image_edit",
    title: input.page?.title ?? "小红书图文单页修改",
    goal: "按用户修改意见精修当前小红书图文页，保留原图主体和整体风格。",
    copy: input.page?.body ?? "",
    basePrompt,
    aspectRatio: imageAspectRatio,
    contentLanguage: "zh-CN",
    referenceImages: [sourceImage],
    productContext: {
      page: input.page ?? null,
      userEditInstruction: input.prompt,
      imageAspectRatio,
    },
    operation: "xiaohongshu_visual_prompt_agent_edit",
  });

  const edited = await runImageModel(
    models,
    (model) =>
      storedXhsImage(provider, model, prompt, input.page?.title || "小红书单页修改", input.page?.pageNumber, lifecycle => adapter.editImage({
        ...lifecycle,
        model,
        image: sourceImage,
        prompt,
        aspectRatio: imageAspectRatio,
        timeoutMs: 120000,
        monitor: {
          operation: "xiaohongshu_image_edit",
        },
      }), xiaohongshuWorkId),
    "当前没有可用的小红书图像编辑模型。",
  );

  return {
    imageUrl: imageResultToUrl(edited.result),
    model: edited.model,
    revisedPrompt: edited.result.revisedPrompt ?? "",
    updatedAt: new Date().toISOString(),
  };
}
