import {
  Chiro,
  type FetchLike,
  type MemoryRecord,
  type TombstoneReceipt,
} from "./index.js";

type CapturedRequest = {
  url: string;
  init?: RequestInit;
};

function captureFetch(requests: CapturedRequest[]): FetchLike {
  return async (input, init) => {
    requests.push({ url: String(input), init });
    return new Response(JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json" },
      status: 200,
    });
  };
}

async function run() {
  const requests: CapturedRequest[] = [];
  const chiro = new Chiro({
    apiKey: "acm_test",
    baseURL: "https://example.achiral.ai/v1",
    agent: "api-sentinel",
    fetch: captureFetch(requests),
  });

  await chiro.retrieve({ query: "auth" });
  await chiro.recall({ query: "auth alias" });
  await chiro.encode({ content: "JWT keys rotate weekly." });
  await chiro.remember({ content: "JWT keys rotate weekly alias." });
  await chiro.reinforce("mem_123", { reason: "used" });
  await chiro.suppress("mem_123", { reason: "stale" });
  await chiro.explain("mem_123");
  await chiro.delete("mem_123");

  assertPath(requests[0], "/memory/agents/api-sentinel/retrieve");
  assertPath(requests[1], "/memory/agents/api-sentinel/retrieve");
  assertPath(requests[2], "/memory/agents/api-sentinel");
  assertPath(requests[3], "/memory/agents/api-sentinel");
  assertPath(requests[4], "/memory/agents/api-sentinel/mem_123/reinforce");
  assertPath(requests[5], "/memory/agents/api-sentinel/mem_123/suppress");
  assertPath(requests[6], "/memory/agents/api-sentinel/mem_123/provenance");
  assertPath(requests[7], "/memory/agents/api-sentinel/mem_123");
  assertRequest(requests[7], "DELETE", undefined);

  const orgRequests: CapturedRequest[] = [];
  const orgChiro = new Chiro({
    apiKey: "acm_test",
    baseURL: "https://example.achiral.ai/v1",
    fetch: captureFetch(orgRequests),
  });

  await orgChiro.reinforce("mem_456", { reason: "used" });
  await orgChiro.delete("mem_456");

  assertPath(orgRequests[0], "/memory/mem_456/reinforce");
  assertPath(orgRequests[1], "/memory/mem_456");
  assertRequest(orgRequests[1], "DELETE", undefined);

  const receipt: TombstoneReceipt = {
    object: "memory.deleted",
    id: "mem/1",
    collection: "ConversationMemory",
    deleted: true,
    tombstoned: true,
    deletedAt: "2026-12-13T10:00:00.000Z",
  };
  const scoped = new Chiro({
    apiKey: "test",
    agent: "default",
    fetch: async (url, init) => {
      assertEqual(
        new URL(String(url)).pathname,
        "/v1/memory/agents/api%20sentinel/mem%2F1",
      );
      assertEqual(init?.method, "DELETE");
      return Response.json(receipt);
    },
  });
  const result: TombstoneReceipt = await scoped.delete(receipt.id, {
    agent: "api sentinel",
  });
  assertEqual(result, receipt);

  // A recalled memory as the API's serializer returns it.
  const recalled: MemoryRecord = {
    id: "mem_789",
    content: "Deploys freeze on Fridays.",
    trust: "untrusted",
    memoryTier: "semantic",
  };
  const recallChiro = new Chiro({
    apiKey: "acm_test",
    fetch: async () =>
      Response.json({
        object: "memory.search_result",
        data: [recalled, { id: "mem_790", memoryTier: null }],
      }),
  });
  const [labelled, untiered] =
    (await recallChiro.retrieve({ query: "deploys" })).data ?? [];
  const trust: "trusted" | "untrusted" | undefined = labelled?.trust;
  const memoryTier: string | null | undefined = labelled?.memoryTier;
  assertEqual(trust, "untrusted");
  assertEqual(memoryTier, "semantic");
  assertEqual(untiered?.memoryTier, null);
  // @ts-expect-error trust is only "trusted" or "untrusted"
  const badTrust: MemoryRecord = { id: "mem_791", trust: "maybe" };
  void badTrust;

  // History is per environment, never per agent.
  const historyRequests: CapturedRequest[] = [];
  const historyChiro = new Chiro({
    apiKey: "acm_test",
    baseURL: "https://example.achiral.ai/v1",
    agent: "api-sentinel",
    fetch: captureFetch(historyRequests),
  });

  await historyChiro.history.read();
  await historyChiro.history.read({ cursor: "MS4w", limit: 50 });
  const pages = new Chiro({
    apiKey: "fixture",
    fetch: async (url, init) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/retrieve")) {
        return Response.json({
          matches: [
            { ref: "event:a:r1", offset: 15000, snippet: "EU excluded" },
          ],
        });
      }
      const body = JSON.parse(String(init?.body));
      assertEqual(path, "/v1/memory/history/window");
      assertEqual(body.ref, "event:a:r1");
      if (body.offset === 15000) {
        return Response.json({
          status: "available",
          complete: false,
          passage: { offset: 15000, nextOffset: 27000 },
        });
      }
      assertEqual(body.offset, 27000);
      return Response.json({ status: "unavailable" });
    },
  });
  const {
    matches: [match],
  } = await pages.history.retrieve({ cue: "EU excluded" });
  const page = await pages.history.window({
    ref: match.ref,
    offset: match.offset,
  });
  if (page.status !== "available") throw new Error("Expected a passage");
  assertEqual(page.complete, false);
  assertEqual(page.passage.offset, 15000);
  assertEqual(page.passage.nextOffset, 27000);
  assertEqual(
    (
      await pages.history.window({
        ref: match.ref,
        offset: page.passage.nextOffset,
      })
    ).status,
    "unavailable",
  );

  const exclude = Array.from({ length: 51 }, (_, i) => `event:a:h${i}`);
  await historyChiro.history.retrieve({
    cue: "Acme rollout",
    source: "event",
    exclude,
    limit: 2,
  });
  await historyChiro.history.window({ ref: "event:a:h1", before: 1 });
  await historyChiro.events.ingestBatch([
    {
      id: "deploy-1",
      type: "deployment.completed",
      source: "ci",
      text: "api deployed",
    },
  ]);

  await historyChiro.history.read({ cursor: "page+/=1" });
  await historyChiro.history.window({ ref: "event:a:h1", before: 0, after: 0 });
  assertEqual(
    new URL(historyRequests[5].url).searchParams.get("cursor"),
    "page+/=1",
  );
  assertRequest(historyRequests[6], "POST", {
    ref: "event:a:h1",
    before: 0,
    after: 0,
  });

  assertPath(historyRequests[0], "/memory/history");
  assertRequest(historyRequests[0], "GET", undefined);
  assertPath(historyRequests[1], "/memory/history");
  assertEqual(new URL(historyRequests[1].url).search, "?cursor=MS4w&limit=50");
  assertPath(historyRequests[2], "/memory/history/retrieve");
  assertRequest(historyRequests[2], "POST", {
    cue: "Acme rollout",
    source: "event",
    exclude,
    limit: 2,
  });
  assertPath(historyRequests[3], "/memory/history/window");
  assertRequest(historyRequests[3], "POST", { ref: "event:a:h1", before: 1 });
  assertPath(historyRequests[4], "/memory/events/batch");
  assertRequest(historyRequests[4], "POST", {
    records: [
      {
        id: "deploy-1",
        type: "deployment.completed",
        source: "ci",
        text: "api deployed",
      },
    ],
  });
}

function assertRequest(
  request: CapturedRequest,
  method: string,
  body: unknown,
) {
  assertEqual(request.init?.method, method);
  assertEqual(
    request.init?.body === undefined
      ? undefined
      : JSON.parse(String(request.init.body)),
    body,
  );
}

function assertEqual(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function assertPath(request: CapturedRequest | undefined, path: string) {
  if (!request) throw new Error(`Missing request for ${path}`);
  const actual = new URL(request.url).pathname;
  if (actual !== `/v1${path}`) {
    throw new Error(`Expected /v1${path}, got ${actual}`);
  }
}

await run();
