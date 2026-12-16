import type { PageDirection } from "./contracts";
import { contentUnitText } from "./page-content";

type CopyBlock = NonNullable<PageDirection["copyBlocks"]>[number];

const copyStart = "\n以下文案实际绘入图片，语义层级用于组织视觉，不是要印出的字段名：\n";
const copyEnd = "\n按内容自主设计文字层级、留白和图文组合，";
const roles = /^(headline|body|label|specification|step|footnote)(?: \d+)?：/gm;
const blockPrefix = (block: CopyBlock) => `${block.role}${block.step ? ` ${block.step}` : ""}：`;

export function imagePromptDisplayText(prompt: string) {
  const sections = prompt.split(copyStart).slice(1);
  const copy = sections.flatMap(section => {
    const text = section.split(copyEnd, 1)[0];
    const entries = [...text.matchAll(roles)];
    return [text.slice(0, entries[0]?.index ?? text.length), ...entries.map((entry, index) =>
      text.slice(entry.index + entry[0].length, entries[index + 1]?.index))].map(value => value.trim()).filter(Boolean);
  });
  const explicit = [...prompt.matchAll(/^[\t ]*(?:主标题|副标题|标题|正文|标签|脚注|图上文案)[\t ]*[：:]([^\r\n]+)/gm)];
  return [...copy, ...explicit.map(line => line[1].trim()).filter(Boolean)];
}

export function imageCopyRelations(direction: PageDirection) {
  return `完整内容关系：${direction.contentUnits?.map(unit =>
    `${unit.buyerQuestion} → ${contentUnitText(direction, unit)}；对应画面：${unit.visual}`).join("\n")}。`;
}

export function imageCopySection(direction: PageDirection) {
  return `${copyStart}${direction.copyBlocks?.map(block => blockPrefix(block) + block.text).join("\n")}${copyEnd}`;
}

export function readImagePromptCopy(prompt: string, direction?: PageDirection) {
  if (!direction?.copyBlocks?.length) return;
  const start = prompt.indexOf(copyStart);
  if (start === -1 || start !== prompt.lastIndexOf(copyStart)) return;
  const end = prompt.indexOf(copyEnd, start + copyStart.length);
  if (end === -1) return;
  const section = prompt.slice(start + copyStart.length, end);
  const entries = [...section.matchAll(roles)];
  if (entries[0]?.index !== 0 || entries.length !== direction.copyBlocks.length) return;
  if (entries.some((entry, index) => entry[0] !== blockPrefix(direction.copyBlocks![index]))) return;
  return direction.copyBlocks.map((block, index) => {
    const entry = entries[index];
    const next = entries[index + 1];
    return { ...block, text: section.slice(entry.index + entry[0].length, next ? next.index - 1 : section.length) };
  });
}

export function readEditableImageDirection(prompt: string, direction?: PageDirection) {
  const copyBlocks = readImagePromptCopy(prompt, direction);
  if (!direction || !copyBlocks) return;
  const editable = { ...direction, copyBlocks };
  if (!prompt.includes(`\n${imageCopyRelations(editable)}${imageCopySection(editable)}`)) return;
  return editable;
}

export function replaceImagePromptCopy(prompt: string, direction: PageDirection, blockIndex: number, value: string) {
  const copyBlocks = direction.copyBlocks!.map((block, index) => index === blockIndex ? { ...block, text: value } : block);
  const edited = { ...direction, copyBlocks };
  const before = `\n${imageCopyRelations(direction)}${imageCopySection(direction)}`;
  const after = `\n${imageCopyRelations(edited)}${imageCopySection(edited)}`;
  const start = prompt.indexOf(before);
  if (start === -1) return;
  const updated = prompt.slice(0, start) + after + prompt.slice(start + before.length);
  if (readEditableImageDirection(updated, edited)) return updated;
}
