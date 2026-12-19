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
});

test("Baidu topic fetch recovers from a timeout and 503 within two retries", async () => {
  let requests = 0;
  const signals = new Set<AbortSignal | null | undefined>();
  const topics = await fetchTrendTopics(async (_url, options) => {
    signals.add(options?.signal);
    switch (++requests) {
      case 1: throw new DOMException("timed out", "TimeoutError");
      case 2: return new Response("unavailable", { status: 503 });
      default: return new Response('<!--s-data:{"data":{"cards":[{"component":"rankList","content":[{"word":"通勤如何选外套"}]}]}}-->');
    }
  });
  assert.equal(requests, 3);
  assert.equal(signals.size, 3);
  assert.equal(topics[0]?.title, "通勤如何选外套");
});

test("Baidu topic fetch stops after two retries or immediately on a non-retryable response", async () => {
  for (const [status, expected] of [[503, 3], [403, 1], [200, 1]]) {
    let requests = 0;
    await assert.rejects(fetchTrendTopics(async () => {
      requests++;
      return new Response('<!--s-data:{"data":{"cards":[{"component":"rankList","content":[]}]}}-->', { status });
    }), status === 200 ? /没有合适/ : new RegExp(String(status)));
    assert.equal(requests, expected);
  }
});

test("cancelled topic requests do not retry", async () => {
  const controller = new AbortController();
  let requests = 0;
  const result = fetchTrendTopics(async () => {
    requests++;
    return new Response("unavailable", { status: 503 });
  }, controller.signal);
  controller.abort();
  await assert.rejects(result, { name: "AbortError" });
  assert.equal(requests, 1);
});
