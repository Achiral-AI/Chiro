# @achiral/chiro

The TypeScript SDK for [Achiral](https://achiral.ai/memory-api), multiplayer memory for teams of people and agents. Your app sends events and gets back memory that respects who can see what, says which fact is current, and shows where each memory came from.

With it you can:

- retrieve memory for a prompt, and encode new memory
- send events one at a time or in batches, each with a receipt
- read back your environment's history, or find a passage in it by cue
- reinforce, suppress, explain or tombstone a memory
- chat with Chiro, streamed or not

## Install

These examples target [@achiral/chiro 0.3.0](https://github.com/Achiral-AI/Chiro/tree/v0.3.0). As of December 13, 2026, this version is a source preview and is not yet available on npm. Use the [HTTP API](https://achiral.ai/docs/memory/api/developer-memory-api) for batches and history, or build the exact tag in a new directory with Git, Node.js 20 or later and pnpm.

```bash
git clone --branch v0.3.0 --depth 1 https://github.com/Achiral-AI/Chiro.git chiro-0.3.0
(
  cd chiro-0.3.0 &&
  pnpm install --frozen-lockfile &&
  pnpm test &&
  npm pack --ignore-scripts
)
```

From your application, run `npm install /path/to/chiro-0.3.0/achiral-chiro-0.3.0.tgz` with the actual path to the package you built.

Once your registry lists the version, you can install it directly.

```bash
if [ "$(npm view @achiral/chiro@0.3.0 version)" = "0.3.0" ]; then
  npm install --save-exact @achiral/chiro@0.3.0
fi
```

With pnpm, run `pnpm add --save-exact @achiral/chiro@0.3.0` once your registry lists it.

## Quickstart

```ts
import { Chiro } from "@achiral/chiro";

const memory = new Chiro({
  apiKey: process.env.ACHIRAL_API_KEY,
  baseURL: "https://your-org.achiral.ai/v1",
});

const retrieval = await memory.retrieve({
  query: "What should this app remember?",
  includeContext: true,
});

await memory.encode({
  content: "User prefers release notes as bullet points.",
  source: "product-event",
});
```

## Agent-scoped memory

```ts
const agentMemory = new Chiro({
  apiKey: process.env.ACHIRAL_API_KEY,
  baseURL: "https://your-org.achiral.ai/v1",
  agent: "api-sentinel",
});

await agentMemory.encode({
  content: "The auth service rotates JWT signing keys every 7 days.",
  memoryKind: "architecture",
});
```

When `agent` is configured, `retrieve`, `encode`, `reinforce`, `suppress`, `explain`, and `delete` use agent-scoped Memory API paths by default. Without `agent`, they use the team's shared memory. `recall()` and `remember()` remain natural aliases for `retrieve()` and `encode()`.

## Search your app's history

Read permitted events in delivery order, or search by cue. An accepted event can take time to reach history. Developer keys cannot read team conversations, action records or events from owner-only personal sources.

```ts
const { matches } = await memory.history.retrieve({
  cue: "Acme rollout legal sign-off",
  after: "2026-11-01T00:00:00Z",
  limit: 3,
});

const match = matches[0];
if (match) {
  const result = await memory.history.window({ ref: match.ref });
  if (result.status === "available" && result.passage.text) {
    console.log(result.passage.text);
  }
}
```

History retrieval starts enabled. An owner can disable it for an environment. The audit log includes up to 1,000 characters of the cue. Keep secrets out of queries.

- Search covers the full approved text of newly indexed events. A long match can include `offset`. Send it with the same `ref` to open the matching passage. An ordered entry or window passage can include `nextOffset` for continuing within that revision. Treat `truncated: true` as incomplete historical evidence.
- A window reports `complete: false` if it omits any of the center revision, including text before the requested offset. To read from the beginning, use offset zero. These optional TypeScript fields are available on the current branch. For the tagged 0.3.0 preview use the [HTTP window route](https://achiral.ai/docs/memory/api/history#read-a-window) for offsets.
- Ordered reads default to 100 entries. The service clamps the page size to 1 through 1,000. Even an empty page can have later events. Resume with the returned cursor. During `recovering`, wait and retry with the previous cursor, omitting it if null. On `reset`, reconcile previous results and resume from the new cursor.
- Retrieval returns one match by default. The service clamps the count to 1 through 3, applies exclusive date bounds and uses only the first 50 exclusions. A window defaults to two events per side. The service clamps each side to 0 through 5. Check for `unavailable` before reading the passage.
- Retrieve and window calls each allow 3,000 estimated evidence tokens and 20 seconds to admit text. A passage can be shortened or null. Retrieval stops starting new access checks after 3 seconds.

## Check batch receipts

Send records with a stable `id`, `type` and `text`. Check each receipt even on HTTP 200. A missing ID produces a rejected receipt with `error.code` set to `id_required`. Retry a retryable error with the same ID and key. Correct other errors first.

```ts
const records = [
  { id: "deploy-abc123", type: "deployment.completed", source: "ci", text: "Deployed abc123." },
];
const batch = await memory.events.ingestBatch(records);
for (const receipt of batch.data) {
  if (receipt.status === "rejected") {
    console.log(receipt.index, receipt.error.code, receipt.retryable);
  } else {
    console.log(receipt.businessEventId, receipt.inHistory, receipt.reviewRequired);
  }
}
```

Both `accepted` and `duplicate` mean the event is stored. The optional `reviewRequired` flag concerns memory formation. To refresh the `inHistory` snapshot, resend the same record with the same key and ID. A duplicate receipt reports the current projection state. Reads still enforce access.

## Bring your own model

```ts
const retrieval = await memory.retrieve({
  query: "Draft a migration plan for auth.",
  namespace: "identity",
  intent: "plan auth migration",
  includeContext: true,
});

await openai.chat.completions.create({
  model: "gpt-5",
  messages: [
    { role: "system", content: retrieval.context?.systemBlock ?? "" },
    { role: "user", content: "What should we do next?" },
  ],
});
```

## API

- `memory.retrieve(input)`; natural alias: `memory.recall(input)`
- `memory.encode(input, options)`; natural alias: `memory.remember(input, options)`
- `memory.events.ingest(input, options)`
- `memory.events.ingestBatch(records, options)` sends many events at once. Give each record your own `id`; a receipt per record says `accepted`, `duplicate` (already stored, safe after a retry) or `rejected` with `retryable`, and a projection snapshot on stored receipts
- `memory.history.read({ cursor, limit })` reads the environment's history in order. Pass the returned `cursor` to the next call; on `reset`, start again from the new cursor
- `memory.history.retrieve({ cue, not, after, before, exclude, limit })` returns up to three passages that best match a cue, with no next page: change the cue or `exclude` refs you have for others
- `memory.history.window({ ref, before, after })` reads a passage and what came just before and after it
- `memory.reinforce(id, input)`
- `memory.suppress(id, input)`
- `memory.explain(id)`
- `memory.delete(id)` tombstones the memory. The response includes `tombstoned: true`. The record stays available for audit and leaves normal recall.
- `memory.chat(input)`
- `memory.streamChat(input)`

Use `namespace` to keep memory for different apps, services, teams, or environments separate. Use `intent` to say why the current retrieval or encoding is happening.

## Streaming chat

```ts
const stream = await memory.streamChat({
  model: "chiro",
  messages: [
    { role: "user", content: "What should I know before touching auth?" },
  ],
});

for await (const chunk of stream) {
  console.log(chunk);
}
```

## Environment

```bash
export ACHIRAL_API_KEY=acm_...
export ACHIRAL_BASE_URL=https://your-org.achiral.ai/v1
```

## Package status

This package is the canonical V1 SDK for the Achiral Memory API. Framework packages should be thin adapters around this SDK and are intentionally deferred until the core API is stable.

## Release

This package uses SemVer. Pull requests run read-only tests and an offline install of the packed SDK. Only the release workflow on `main` can publish.

Required repository secret:

- `NPM_TOKEN`: npm token with publish access to `@achiral/chiro`

Update the version in `package.json` as part of the release PR. After merge, the workflow runs tests, checks the npm tarball, tags the package version, publishes to npm with provenance, and creates a GitHub release.

If publication failed after tagging, fix the publishing credentials in the repository settings. Run **Release** manually from `main` with **dry_run** checked first. The workflow tests the existing tag for the current package version, then checks npm. Run again with **dry_run** unchecked to publish a missing version or finish a missing GitHub release. Never move the tag. A later push with the same tag only runs checks. A retry packages the exact commit behind that tag. Changes made after tagging need a new version.

Primary registry for V1 is npm. GitHub Packages and JSR are deferred until there is a clear developer need for those channels.

## Resources

- Product page: https://achiral.ai/memory-api
- API docs: https://achiral.ai/docs/memory/api
- SDK docs: https://achiral.ai/docs/memory/api/sdk
- History docs: https://achiral.ai/docs/memory/api/history
- Shelby Memory Agents: https://achiral.ai/ai-agent-memory
