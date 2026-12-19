import { createHash } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";

export const boardUrl = "https://top.baidu.com/board?tab=realtime";
export type TrendTopic = { id: string; title: string; brief: string };
const lifestyle = /穿搭|羽绒服|通勤|外卖|收纳|旅游|旅行|文旅|露营|公园|乐园|运动|健身|跑步|做饭|晚餐|早餐|咖啡|红薯|烘焙|手机|数码|家电|装修|手工|捏捏|摄影|宠物|吉祥物|放假|周末|消费|网购|购物|文具|乐高|阅读|书店|电影|点映/;
const unsuitable = /^曝|网传|谣言|不实|辟谣|暴乱|吃出|暗黑|举报|伤亡|身亡|去世|猝死|罹难|地震|骨裂|袭击|抢劫|丑闻|中毒|致癌|患癌|自杀|诈骗|监督员|诊断|治疗/;

export function parseTrendBoard(html: string): TrendTopic[] {
  const embedded = html.match(/<!--s-data:([\s\S]*?)-->/)?.[1];
  if (!embedded) return [];
  const board = JSON.parse(embedded);
  const cards = board?.data?.cards;
  const rows = Array.isArray(cards) ? cards.find(card => card?.component === "rankList")?.content : null;
  if (!Array.isArray(rows)) return [];
  const unique = new Map<string, TrendTopic>();
  for (const row of rows) {
    const title = typeof row?.word === "string" ? row.word.trim().replace(/\s+/g, " ") : "";
    if (!title || title.length > 80 || !lifestyle.test(title) || unsuitable.test(title)) continue;
    const id = createHash("sha256").update(title.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")).digest("hex").slice(0, 20);
    if (unique.has(id)) continue;
    unique.set(id, {
      id, title,
      brief: `从百度热搜话题「${title}」提炼一个小红书生活选题。热搜标题只是选题线索，不是已核实事实。封面用短语写清具体场景和取舍，正文解释两种合理做法分别适合谁，并留一个读者能用自己的经历回答的问题。用 5 张配图，不编造亲历、数据或平台评论，不用“你怎么看”之类的空泛问题收尾。`,
    });
  }
  return [...unique.values()];
}

export function pickTrendTopic(topics: TrendTopic[], recent: (string | null)[]) {
  const age = (id: string) => {
    const index = recent.indexOf(id);
    return index === -1 ? Infinity : index;
  };
  return topics.reduce<TrendTopic | undefined>((best, topic) => !best || age(topic.id) > age(best.id) ? topic : best, undefined);
}

export function searchTrendTopics(topics: TrendTopic[], keyword: string, recent: string[]): TrendTopic[] {
  const normalize = (value: string) => value.normalize("NFKC").toLowerCase();
  const terms = normalize(keyword).trim().split(/\s+/).filter(Boolean);
  const age = (id: string) => recent.includes(id) ? recent.indexOf(id) : Infinity;
  return topics.filter(topic => terms.every(term => normalize(topic.title).includes(term)))
    .sort((a, b) => age(a.id) === age(b.id) ? 0 : age(a.id) > age(b.id) ? -1 : 1)
    .slice(0, 5);
}

class TrendBoardHttpError extends Error {
  constructor(readonly status: number) {
    super(`热榜暂时无法读取（HTTP ${status}）。`);
  }
}

export async function fetchTrendTopics(fetcher: typeof fetch = fetch, signal?: AbortSignal) {
  const backoff = [400, 800];
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(6500);
    let html: string;
    try {
      const response = await fetcher(boardUrl, {
        cache: "no-store", redirect: "error", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { Accept: "text/html", "Cache-Control": "no-cache" },
      });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new TrendBoardHttpError(response.status);
      }
      html = await response.text();
    } catch (error) {
      signal?.throwIfAborted();
      const temporary = error instanceof TrendBoardHttpError
        ? error.status === 408 || (error.status >= 500 && error.status <= 599)
        : error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError");
      const delay = backoff[attempt];
      if (!temporary || delay === undefined) throw error;
      await pause(delay, undefined, { signal });
      continue;
    }
    const topics = parseTrendBoard(html);
    if (!topics.length) throw new Error("当前热榜没有合适的生活选题。");
    return topics;
  }
}
