import { inspectNaturalWriting } from "@/lib/ai/prompts/natural-writing";

export type XhsCopyAuditIssue = {
  kind: "experience" | "claim" | "metric" | "engagement" | "structure" | "source" | "style";
  severity: "warning";
  message: string;
  evidence: string;
};

export type XhsClaimCheck = { text: string; evidence: string; kind: "fact" | "experience" | "metric" | "comparison" };
type SocialPostLike = { title?: string | null; caption?: string | null; hashtags?: string[] | null; claimChecks?: XhsClaimCheck[] | null };

const experiencePattern = /(?:我(?:用|买|试|家里|家中)|亲测|实测|用了\s*[一二两三四五六七八九十\d]+\s*(?:天|周|个月|月)|朋友(?:都|也)|回购|复购)/i;
const claimPattern = /(?:绝对|百分百|100\s*%|第一|顶级|最好|最强|无敌|闭眼入|零风险|根治|立刻见效|稳赚|爆款|全网首发)/i;
const metricPattern = /(?:\d+(?:\.\d+)?\s*(?:%|％|天|周|小时|分钟|秒|kg|克|毫升|ml|cm|毫米|元|次|万)|(?:百分之|约)\s*\d+)/i;
const engagementPattern = /(?:点赞|收藏|关注|评论区|评论告诉我|私信|求链接|戳我|冲一波)/i;

function issue(kind: XhsCopyAuditIssue["kind"], message: string, evidence: string): XhsCopyAuditIssue {
  return { kind, severity: "warning", message, evidence };
}

/** Local editorial hints; these do not rewrite copy or perform platform moderation. */
export function auditXhsPost(post: SocialPostLike): XhsCopyAuditIssue[] {
  const title = String(post.title || "").trim();
  const caption = String(post.caption || "").trim();
  const hashtags = Array.isArray(post.hashtags) ? post.hashtags.map(tag => tag.trim()).filter(Boolean) : [];
  const text = title + "\n" + caption;
  const issues: XhsCopyAuditIssue[] = [];
  for (const hint of inspectNaturalWriting(text)) issues.push(issue("style", hint.message, hint.evidence));
  if (!title) issues.push(issue("structure", "标题为空，发布前请补充明确的选题。", "标题"));
  if (Array.from(title).length > 30) issues.push(issue("structure", "标题较长，建议在手机列表中确认是否仍能快速读懂。", title));
  if (!caption) issues.push(issue("structure", "正文为空，发布前请补充背景、适用条件或依据。", "正文"));
  const experience = text.match(experiencePattern);
  if (experience) issues.push(issue("experience", "文案包含疑似亲身体验或社会证明，请确认确实有对应经历或来源。", experience[0]));
  const claim = text.match(claimPattern);
  if (claim) issues.push(issue("claim", "文案包含绝对化、保证性或爆款表达，请改成可核实的具体描述。", claim[0]));
  const metric = text.match(metricPattern);
  if (metric) issues.push(issue("metric", "文案包含数字或指标，请核对单位、适用条件和资料来源。", metric[0]));
  const engagement = text.match(engagementPattern);
  if (engagement) issues.push(issue("engagement", "文案包含互动引导语，请确认它对内容确有帮助，避免模板化求赞求藏。", engagement[0]));
  const normalizedTags = hashtags.map(tag => tag.replace(/^#+/, "").toLowerCase()).filter(Boolean);
  if (new Set(normalizedTags).size !== normalizedTags.length) issues.push(issue("structure", "标签有重复项，建议合并后保留最相关的标签。", hashtags.join(" ")));
  if (hashtags.length > 8) issues.push(issue("structure", "标签超过当前规划上限，请删掉与主题关系较弱的标签。", String(hashtags.length) + " 个标签"));
  return issues;
}

function compactForMatch(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[\p{P}\p{S}\s]/gu, "");
}

/** Only an exact excerpt from user-entered material counts as a source match. */
export function auditXhsClaimSources(post: SocialPostLike, sourceNotes: string) {
  const copy = compactForMatch((post.title || "") + "\n" + (post.caption || ""));
  const notes = compactForMatch(sourceNotes);
  return (post.claimChecks || []).filter(check => check.text.trim()).map(check => {
    const claim = compactForMatch(check.text);
    const claimPresent = Boolean(claim && copy.includes(claim));
    const evidence = compactForMatch(check.evidence || "");
    const sourceMatched = Boolean(evidence && notes.includes(evidence));
    return {
      ...check,
      status: sourceMatched && claimPresent ? "matched" as const : "needs_review" as const,
      message: !claimPresent
        ? "这条核对项与当前文案不一致，请重新检查。"
        : sourceMatched
          ? "素材栏找到对应原文，请确认原文适用于这句话。"
          : "素材栏没有找到对应原文，请补充出处或核实后修改。",
    };
  });
}

export function xhsSourceNotesFromBrief(description: string | null | undefined) {
  const match = String(description || "").match(/(?:^|\n)已核实素材：([\s\S]*?)(?=\n创作要求：|$)/u);
  const value = match?.[1]?.trim() || "";
  return /^(?:未补充|未提供|无)(?:[；;，,、。:：\s].*)?$/u.test(value) ? "" : value;
}
