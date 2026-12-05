# CHRISTMAS BLOXD 3.0 — Repair, Optimization & Audit Report

**Target:** `src.js` (single-file Bloxd World Code, 1,656 lines)
**Branch:** `arena/e0f9bc66-hallo`
**Date:** 2026-12-05

## Scope of verification (be precise about what ran)

| Layer | What it is | Status |
|---|---|---|
| Syntax | `node --check src.js` after every edit batch | ✅ passes |
| API verification | Cross-checked every `api.*` call and callback signature against the Bloxd docs mirror (`github.com/Bloxdy/code-api`), the Bloxd Api Field Guide gist, and the Bloxd Shop API docs | ✅ done — see "APIs needing in-game verification" for the residue |
| Static audit | Every block name / item name literal in `F()`, `give()`, `blockName()` validated against `BLOCK_NAMES.txt` / `ITEM_NAMES.txt`; undefined-symbol and state-transition review | ✅ passes |
| Dynamic tests | **110 tests** run against a mock Bloxd runtime (`test/mock-api.js` + `test/run-tests.js`) that emulates blocks, currency semantics (including the reset-on-`setCurrency` and null-after-rejoin behaviors), player/lobby DBs, mesh limits, and the shop callback. Run with `node test/run-tests.js` | ✅ 110/110 pass |
| **Live Bloxd lobby** | Real game client, real physics, real engine callbacks | ❌ **not performed** — see the in-lobby checklist |

The mock harness is an emulation of documented behavior, not the real engine: no physics, instant block writes, no chunk lag. Passing it proves logic, state transitions, and error handling — it does not prove in-game behavior.

---

## 1. Fixed bugs

### Economy / currency (highest risk area)
1. **`setCurrency` resets the balance on every call** (verified semantics). The script now calls it only to *define* a currency (first sight per session), and uses `setCurrencyAmount` / `giveCurrencyAmount` for all updates.
2. **No balance verification** — every write is now read-after-write verified (`setSF`, `creditSF`). Unverified writes fall back to `give → setCurrencyAmount → PEND` in that order.
3. **API failures silently swallowed rewards** — failures are queued in `PEND`, retried every tick via `flushPend`, included in the displayed balance, reported through `errRec` (traceable with `!err`), folded into the save as `owed` on leave, and credited on rejoin. Tests: T4, T14.
4. **`getCurrencyAmount` returns null after rejoin** (contradicts `persistent:true` docs) — join now re-defines the currency from the DB mirror only when the read returns null, and trusts the *live* balance when present, so a stale save can never roll back real currency. Test: T3.
5. **Successful absolute operations absorb `PEND`** (`setSF`, define-on-null) so a pending amount is never paid twice. Test: T4.
6. **`!pay` had no validation** — now: amount bounds (1–1000, integer), balance+fee check, self-pay refusal, target lookup by name, cooldown. Debit happens first through verified `setSF`; if the debit fails the transfer is *refused atomically* (no partial transfer); if the recipient credit then fails, the amount is queued in `PEND` — never lost. Test: T6.
7. **`!give` / `!take` / `!setbalance` used `return m()` inside `cmd()`** — that returned `m()`'s `undefined` from the whole command function, breaking the handled/unhandled contract; now `break` + message. `!give` credits through `creditSF`. **`!setbalance` was subtracting the amount instead of setting it** (found by the test harness) — fixed to absolute set. Test: T15.
8. **Shop purchases:** per-item `try/catch` (a throw can't wipe the whole shop callback), same-tick duplicate-callback guard, full refund via `creditSF` when delivery throws, owned-duplicate refunds, purchase counter `sp` counted exactly once. Lucky-present cooldown refunds through `creditSF`. Tests: T7.
9. **Daily / quest / achievement payouts** all flow through `creditSF` — queue-and-retry on failure instead of dropping. Daily anti-duplication unchanged and tested (T5).

### Player data validation & migration
10. `loadD` now whitelists every field: numbers clamped, `gw/pc/own/ach/pres/q` rebuilt from scratch (type-checked, per-entry validated, capped), `eq.head/eq.arm` validated against `HEADS/ARMS`, `title` must be a string, negative/corrupt `sf` resets to the start amount. Arbitrary saved JSON can no longer poison internal structures. Test: T2.
11. `flagObj` accepts only exact `1`/`true` — a corrupt `"yes"` can no longer grant an achievement.
12. `saveD` normalizes `sf`/`owed` before writing; leaderboard loads validate field types.

### Build Battle
13. **Four-plot limit → nine fixed plots**: a 3×3 grid (`bbPlots`), guaranteed non-overlapping; walls/floors unchanged. Tests: T8.
14. Unique slot per player with stale-slot purge (`bbFreeSlot`); round reset on expiry / done / empty lobby; join bounce while voting is open or plots are full.
15. **Vote handling:** window 2400–2900 ticks after round start, own-slot required, target must be in the same zone, ready, not going home, and have a plot; one active vote per player (changeable); self-vote refused; tally runs once (`z.done`); the vote winner is rewarded exactly once. Test: T8.
16. Plot build permission: inside your own plot allowed, outside prevented, with `rd`/`bk`/`rt0` guards; NaN-guard when `rt0` is missing. Test: T8.
17. **Leave cleanup now scans every zone** (a leaver may still be referenced by a round in a zone they already left — found by tests): slot, votes (both directions), spleef membership, H&S state. Test: T8, T14.

### Hide & Seek
18. Round lifecycle moved into a tick manager (`hsManage`): never starts solo (≥2 players), seeker-disconnect promotion, hiders awarded if no promotion is possible, empty-round cleanup, 2,400-tick timeout, late joiners after 400 ticks are excluded instead of being added to the pool. Tests: T9, T9b.
19. Found-all and timeout award each exactly once; round state cleans up after the go-home window.
20. **C-v2 zones now skip the present-pick branch entirely** — fixes two original bugs: the pick branch wiped `z.hs` (destroying the H&S round), and a solo player could farm the win pad. Test: T9.

### Spleef
21. Round state `z.spl` created at ready; **void falls (below Y−60) now eliminate** (original code had a dead line that never ran); eliminated players are sent to the hub and bounced if they try to re-enter the live round; **last-standing early win** requires ≥2 starters *and* ≥1 elimination; 800-tick zone timer awards survivors; empty rounds clean up; 1,000-tick safety timeout. Tests: T10.

### Snowball combat
22. Hit validation: both players must be ready, in the snowball zone, not going home; self-hit prevented (engine quirk where damager == damaged); **10-tick attacker cooldown** collapses rapid duplicate hits; 8 hits wins exactly once; hits after the round is over are prevented. The callback returns only `"preventDamage"` or `undefined` (never a number, which the engine treats as damage). Test: T11.

### Speed boost
23. `spdOn` is set at purchase and at `ready()` (restored from saved `spd`); the tick loop expires it, restores `speedMultiplier` to the zone default, and messages the player; an active `!speed` admin boost clears `spdOn` so expiry can't clobber it. Test: T12.

### Block validation (world safety)
24. **Rewritten (`validateBlocks` + `airSpot`)**: the write-test only runs in cells *confirmed* to be Air (never in an occupied or "Unloaded" cell), restores the exact original value, and never touches existing world blocks. If no air spot is available it defers. Unsupported names are recorded (`BADB`) and mapped to fallbacks (`BM`) which `F()` applies; a `setBlock` throw during pumping falls back instead of stalling the world. Tests: T13, T13b.
25. Static audit: all block/item literals in the source are valid names (invalid originals — Red/Green/Blue/Yellow Present, Oak/Pine Planks, Oak Log, Leaves, Oak Leaves, Gold Block, Gold — were replaced earlier; the remaining literal set is clean).

### Santa / mesh entities / world events
26. `spawnNPCs`: `setPosition` guarded, `npcMade` set only after a complete pass (a partial failure retries next tick).
27. Santa sleigh: per-component failure budget — ≥12 mesh failures deletes partial parts and retries at T+600, up to 3 tries, then `SA.dead` + `errRec` (the tick stops attempting; `!santarebuild` resets the budget). A dead empty `if` block was removed.
28. Particle emitter texture `"snowflake"` → `"square_particle"` (the old name is not a valid particle texture — it failed every spawn).
29. `sendFlyingMiddleMessage` now passes an explicit `lifetimeMs: 3000`.

### Leave cleanup
30. `onPlayerLeave`: pets off, pending currency flushed (or stored as `owed`), save, **all-zone** round-state cleanup, and deletion of `P/D/LUCKY_CD/PEND/dirty/sbd` — no dangling references, no state leaking into a later session. Test: T14.

### Errors / commands / callbacks
31. `errRec` ring buffer (last 8, capped strings), `api.log` rate-capped to 10 per session (it prints as chat in-game), `guard()` routes callback throws into `!err`; `!err` shows error count, log count, and the last 3 entries.
32. `give()`, `F()`, and the block pump are try/caught; queue capped at 120k with a one-time warning.
33. `playerCommand` returns `true` **only** when our command was handled (so the game keeps its own commands); `onPlayerChat` blocks only `!`-prefixed input it handled; unknown `!commands` print a hint; anti-spam throttle. `cmd()` follows a strict handled=1 / unhandled=0 contract. Test: T15.
34. Admin gates (`need()`) and argument validation (`amt`/`num`/`findP`/bounds) on every currency command; NPC shop interactions use `openShop(id, false, …)` (interaction must not toggle the shop shut).

### Tick loop
35. All per-tick guard closures hoisted; `z.ps` rebuilt by array reuse (`length = 0`); player ids type-guarded; shop registration retries every 40 ticks until it succeeds instead of once at join; per-player flush/save/sidebar staggered; lobby-DB leaderboard writes batched (`lbFlush` at `SAVE_TICKS`, dirty-flagged) instead of rewriting every 200 ticks for every player; adaptive blocks-per-tick (100–600 based on frame time); tree-win guarded on `P[id]`; `!diag` reports pending-currency totals.

---

## 2. APIs needing in-game verification

Everything below was checked against documentation but **cannot be proven without the live engine**:

1. **Shop image keys** — `createShopItem(..., "gift")` / `"star"` / `"heart"`: docs list image keys but the exact accepted set is unverified; wrong keys likely render a blank image (harmless).
2. **`sendTopRightHelper(id, "star", …)`** — docs show full icon strings like `"fa-solid fa-star"`; the bare `"star"` form is what the original script used and is unverified. If it fails, the sidebar helper text just doesn't render.
3. **`setCurrency` icon names** (`"snowflake"` tried first, then `"gift"`, `"star"`) — fallback chain means at worst the first attempt throws and the next works; confirm which icon actually displays.
4. **`persistent: true` vs observed null-after-rejoin** — the code handles both (re-define on null read). Confirm live that balances survive a rejoin as expected.
5. **`giveItem` failure detection** — return value is not documented; invalid names were statically ruled out, but a full-inventory failure would be silent (items are cosmetic/blocks, low impact).
6. **`attemptCreateMeshEntity` limits** (≈400 without physics, 100-of-a-kind visibility) — our worst case is under budget (sleigh ≈55 + labels ≈41 + 12 NPCs + pets ≤75 + gifts ≤20), but Box-kind pets+sleigh parts can exceed 100 of one kind, which may hide distant entities. Verify visually.
7. **`onPlayerBoughtShopItem` engine deduction** — docs say the engine deducts before the callback; the refund logic assumes that ordering. Verify one purchase and one duplicate refund live.
8. **Callback return contracts** — `"preventDamage"` (damage), `"preventChange"` (changeBlock), `false` (chat), `true` (command) are docs-verified; confirm live with one test of each.
9. **`setBlock`/`getBlock` at the validation spot** — confirm the three probe coordinates are loaded air in a real lobby (the code falls back gracefully, but the first validation would defer).
10. **`openShop` with `forceCat`** — confirm the category exists on first open (shop registration retries every 40 ticks, so worst case is a brief window where `!shop` shows nothing).

---

## 3. Remaining limitations

- **No live Bloxd testing was performed.** All dynamic testing ran against a mock; physics, chunk loading, real engine timing, and rendering are unproven.
- **In-progress minigame rounds are memory-only** — a lobby restart drops active rounds (player *progress* persists via DB).
- **Same-tick duplicate purchase of the same item** is dropped by the dedup guard (protects against engine double-fire; a human cannot legitimately buy twice in one tick).
- **Leaderboard/sidebar data can be up to `SAVE_TICKS` (200 ticks = 10 s) stale** — deliberate trade-off to stop per-tick DB writes.
- **`PEND` can only be saved as `owed` if `saveD` itself succeeds** on leave; a read-failure at that exact moment would drop the queued amount (it is also retried every tick while online, so the window is tiny).
- **If both currency read APIs are missing** (ancient API build), the internal mirror becomes the authority; credits still work, but live balance can't be cross-checked.
- **Mesh per-kind visibility** — more than ~100 entities of one kind may hide distant ones (pets + sleigh parts).
- **H&S freeze/find timing depends on engine physics** (positions come from `getPosition`); extreme lag could make finds register a tick late.
- **The mock harness approximates the API** — it encodes documented behavior, including quirks (reset-on-define, null-after-rejoin); if the real engine differs, tests would pass while the game misbehaves. That is exactly what the in-lobby checklist is for.

---

## 4. Performance & reliability summary

**Performance**
- Tick loop allocates no closures per tick (guards hoisted); zone player lists reuse arrays; lobby-DB writes are batched to one flush per 10 s per dirty key instead of per-200-ticks × per-player.
- Block building is adaptive (100–600 blocks/tick based on frame time), queue-capped at 120k, and resilient: a throwing `setBlock` falls back to a known-good name instead of stalling the queue.
- Validation runs once per session (three probe cells), not per zone.
- Indicative (not in-game): 500 ticks with 4 players complete in well under 5 s in the Node mock.

**Reliability**
- Every registered callback is wrapped (`guard`) — a single bad entity/position/name can no longer kill the loop or a whole callback; errors land in `!err` instead of vanishing.
- All currency writes are verified-after-write with an ordered fallback chain and a durable queue — no silent loss, no double payment (pending absorbed on absolute ops; wins/daily/shop refunds each tested for exactly-once).
- Round lifecycle: no stuck H&S rounds on disconnect (promotion or award), Spleef safety timeout, Build Battle reset on empty/expired, leave cleanup across all zones.
- Entity systems fail soft: NPC spawn resumes after partial failure, Santa sleigh has a bounded retry budget then goes quiet with a traceable error, mesh-limit `null` returns are handled everywhere.
- Data: corrupted saves are sanitized field-by-field on load; invalid literals were audited out of the source.

---

## 5. In-lobby test checklist

Do these in a real Bloxd lobby, in order. `!err` after each section must stay at 0 (or explainable).

**A. Join / economy**
- [ ] Join with a fresh account → sidebar shows, currency icon/balance visible, `!daily` pays once; second `!daily` same day refused.
- [ ] Rejoin → balance unchanged (no reset), level/wins/quests intact.
- [ ] `!pay <friend> 50` → both balances move by 50 + fee; achievement toast once; `!pay` again within 60 s refused (cooldown); `!pay yourself` refused.
- [ ] Buy a shop item → items/currency arrive exactly once; buy an owned one-time item again → refunded; buy during a purchase-cooldown item twice quickly → second refunded.
- [ ] Disconnect mid-reward (if reproducible) → rejoin shows the amount as pending/owed, not lost.

**B. Commands / admin**
- [ ] Non-admin `!give`, `!setlevel`, `!admin` → refused; admin versions work with correct amounts.
- [ ] `!setbalance <p> 123` → balance becomes 123 (not balance−123).
- [ ] Unknown `!foo` → hint in chat, hidden from other players; a normal word in chat still appears.
- [ ] `!shop` opens; NPC interaction opens (and stays open); `!stats`, `!help`, `!diag` respond.

**C. Build Battle (6 players)**
- [ ] Six players get six *different* white plots (3×3 grid, no overlap).
- [ ] Build only inside your plot; outside edits rejected.
- [ ] Voting opens after the build timer; `!vote <name>` works, self-vote refused, vote can be changed; leaving players free their slot and votes.
- [ ] Round ends once; everyone returns home; the top-voted builder gets the bonus exactly once; a new round starts for the next group.

**D. Hide & Seek (2+ players)**
- [ ] Round starts only with ≥2; one player entering alone never starts a round or wins.
- [ ] Seeker frozen ~15 s, then finds; found hiders get messages; round ends and awards when all are found or time runs out — exactly once each.
- [ ] Seeker disconnects mid-round → a hider is promoted (or hiders win if none can be); no permanently stuck round.
- [ ] Late joiner after the start does not join the pool and does not win.

**E. Spleef (2+ players)**
- [ ] Round starts with the snow floor; falling into the void eliminates and returns you to the hub.
- [ ] Eliminated player walking back into the portal during the round is bounced.
- [ ] Last player standing wins exactly once; if everyone leaves, round resets; rejoining after cleanup starts a fresh round.

**F. Snowball fight**
- [ ] Hits register 1/8 → 8/8 win; rapid clicking does not multi-count; hitting a player outside the zone or after the round does nothing; hitting yourself does nothing.

**G. Speed boost**
- [ ] Buy a speed item → faster; after expiry speed returns to normal automatically.
- [ ] `!speed` (admin) works and isn't cancelled by the expiry timer.

**H. World / entities**
- [ ] First session: three validation probe spots stay air, no existing blocks change (compare before/after with `!diag` — `BADB` should be empty).
- [ ] All portals, labels, NPCs (6 + 6 shops) spawn; presents/pets/grinch/event effects appear; no console spam about unknown block/particle names.
- [ ] Santa sleigh spawns (or retries then goes quiet — check `!santastatus`, `!err`); `!santarebuild` recovers it.
- [ ] Walk every portal: each of the 30 games loads its world and returns you home on win/leave.

**I. Leave / stability**
- [ ] Leave while in a minigame round → slot/votes/round membership freed; rejoin gets a clean state.
- [ ] Overnight idle + rejoins → no error growth in `!err`, no currency drift (`!diag` pending total = 0).
- [ ] `!err` at end of session: 0 unexpected entries; `api.log` messages not spammed.

---

## Files

| File | Purpose |
|---|---|
| `src.js` | The repaired World Code (paste into the Bloxd lobby code box) |
| `test/mock-api.js` | Mock Bloxd runtime (blocks, currency semantics, DBs, mesh caps, callbacks) |
| `test/run-tests.js` | 110 dynamic tests — `node test/run-tests.js` |
| `test/block-names.txt` | Block-name allowlist used by the mock (from the official docs repo) |
