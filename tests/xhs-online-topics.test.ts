import assert from "node:assert/strict";
import test from "node:test";
import { boardUrl, fetchTrendTopics, pickTrendTopic } from "@/lib/services/xhs-online-topics";

test("online topic refresh fetches the live board without caching and avoids recent or unsuitable topics", async () => {
  let requests = 0;
  const fetcher: typeof fetch = async (url, options) => {
    assert.equal(url, boardUrl);
    assert.equal(options?.cache, "no-store");
    const titles = requests++ ? ["通勤如何选外套", "旅行只带一个包够吗"] : ["地震时在旅游", "通勤如何选外套", "通勤如何选外套？"];
    return new Response(`<!--s-data:${JSON.stringify({ data: { cards: [{ component: "rankList", content: titles.map(word => ({ word })) }] } })}-->`);
  };
  const first = await fetchTrendTopics(fetcher);
  assert.equal(first.length, 1);
  const refreshed = pickTrendTopic(await fetchTrendTopics(fetcher), [first[0].id]);
  assert.equal(refreshed?.title, "旅行只带一个包够吗");
  assert.match(refreshed?.brief ?? "", /两种合理做法/);
  await assert.rejects(fetchTrendTopics(async () => new Response("unavailable", { status: 503 })));
});
