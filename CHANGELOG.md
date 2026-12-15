# Changelog

## 0.3.2

- Type `trust` (`"trusted"` or `"untrusted"`) and `memoryTier` on `MemoryRecord`, as the Memory API returns them for each recalled memory.
- Deprecate `MemoryRecord.tier`. The API never sends it; read `memoryTier` instead.

## 0.3.1

- Support offsets for reading long History revisions. Ordered entries and window passages can include a continuation. Older incomplete revisions carry a truncation flag.
- Type the tombstone receipt returned by `delete()` and check agent-scoped requests.
- Add pull request checks for the built tarball and a manual retry path for a tagged release.
- Describe batch visibility at receipt time. Type the required batch text, optional source, History source filter and optional context flag.

## 0.3.0

Needs the Achiral Memory API with history (Achiral-AI/achiral.ai#332). History retrieval starts enabled. An owner can disable it per environment.

### Added

- `history.read({ cursor, limit })` reads the environment's history in order. Pass the returned `cursor` to the next call; on `reset`, start again from the new cursor.
- `history.retrieve({ cue, not, after, before, exclude, limit })` returns up to three passages that best match a cue. There is no next page: change the cue or `exclude` the refs you already have to see others.
- `history.window({ ref, before, after })` reads a passage and the events just before and after it from the same source.
- `events.ingestBatch(records)` sends many events at once. Give each record your own `id`. Each gets a receipt: `accepted`, `duplicate` (already stored, so a retry is safe) or `rejected` with `retryable`, plus an `inHistory` snapshot for stored records.
- Types for these responses: `HistoryPage`, `HistoryMatch`, `HistoryWindow`, `HistoryPassage`, `EventReceipt` and `EventBatchResponse`.

### Changed

- The README says that `delete` tombstones a memory so it leaves normal recall, rather than erasing it.
- The package description and keywords describe Achiral as multiplayer memory for teams.

## 0.2.0

### Added

- `retrieve` and `encode` as the main verbs. `recall` and `remember` stay as aliases.

## 0.1.0

First release: `recall`, `remember`, `reinforce`, `suppress`, `explain`, `delete`, `chat`, `streamChat` and `events.ingest`.
