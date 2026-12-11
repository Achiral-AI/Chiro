# Changelog

## 0.3.0

Needs the Achiral Memory API with history (Achiral-AI/achiral.ai#332). The history methods answer only for environments whose owner has turned history retrieval on.

### Added

- `history.read({ cursor, limit })` reads the environment's history in order. Pass the returned `cursor` to the next call; on `reset`, start again from the new cursor.
- `history.retrieve({ cue, not, after, before, exclude, limit })` returns up to three passages that best match a cue. There is no next page: change the cue or `exclude` the refs you already have to see others.
- `history.window({ ref, before, after })` reads a passage and the events just before and after it from the same source.
- `events.ingestBatch(records)` sends many events at once. Give each record your own `id`. Each gets a receipt: `accepted`, `duplicate` (already stored, so a retry is safe) or `rejected` with `retryable`, plus `inHistory` once it can be found in history.
- Types for these responses: `HistoryPage`, `HistoryMatch`, `HistoryWindow`, `HistoryPassage`, `EventReceipt` and `EventBatchResponse`.

### Changed

- The README says that `delete` tombstones a memory so it leaves normal recall, rather than erasing it.
- The package description and keywords describe Achiral as multiplayer memory for teams.

## 0.2.0

### Added

- `retrieve` and `encode` as the main verbs. `recall` and `remember` stay as aliases.

## 0.1.0

First release: `recall`, `remember`, `reinforce`, `suppress`, `explain`, `delete`, `chat`, `streamChat` and `events.ingest`.
