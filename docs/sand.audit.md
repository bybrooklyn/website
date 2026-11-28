# Sand audit (28 November 2026)

Audit of the sand mini across its Rust/WebAssembly engine (`sand/src/`), worker and serialization bridge (`src/minis/sand-core.ts`, `src/minis/grains.ts`, `src/minis/worlds.ts`, `src/minis/flags.ts`, `src/minis/sand-worker.ts`), page scene and styles (`src/minis/sand.ts`, `src/styles/minis.css`), and Mote's WebGL 2 cell renderer (`src/mote/cells.ts`).

## Baseline

- **Tests and checks**: All 89 Rust tests (`cargo test` in `sand/`), `cargo clippy --all-targets` (0 warnings), 20 sand-related Bun tests (`grains.test.ts`, `sand-core.test.ts`, `worlds.test.ts`, `flags.test.ts`), `bun run lint`, and `astro check` (0 errors, 0 warnings) pass. The 4 Chromium WebGL tests in `src/mote/cells.test.ts` were not run inside the sandbox.
- **Engine sizes**: `public/wasm/sand.wasm` is 129,544 bytes (126.5 KiB, limit 128 KiB) and `public/wasm/sand-scalar.wasm` is 131,098 bytes (128.0 KiB, temporary limit 130 KiB while `?flow=1` coexists with the levelling pass).
- **Working tree at audit time**: 5 uncommitted modified files for the oil sheen work (`sand/src/materials.rs`, `src/minis/sand-core.ts`, `src/mote/cells.ts`, `public/wasm/sand.wasm`, `public/wasm/sand-scalar.wasm`).

## High severity

### 1. Slow motion (`parts = 4`) breaks `awake()` and can freeze the world mid-step

- **Files**: `sand/src/world.rs` (lines 427-429, 562-580, 670-677, 1166-1173), `src/minis/sand.ts` (lines 787, 1080)
- **Cause**: On `part == 0` of a slowed step, `World::step()` moves `chunk.next` and `chunk.warm_next` into `chunk.now` and `chunk.warm_now`, then clears `chunk.next` and `chunk.warm_next` to `Rect::EMPTY`. In `visit()`, parts `0..parts - 1` only run `drop()` for `Powder` or `Liquid` cells with `speed != 0` and empty air directly below. Everything else returns early without writing to `chunk.next` or `chunk.warm_next`: fire, gases, lightning, heat conduction, reactions, `flag()` blocks (which start with `speed == 0`), resting liquids, and falling grains with `speed < 3` (whose `reach` on `part == 0` rounds down to `0`). `World::awake()` checks only `next`, `warm_next`, and `due`, ignoring `now` and `warm_now` while `self.part != 0`.
- **Impact**: `engine.awake()` returns `0` after the first quarter-step. In `src/minis/sand.ts`, `resting()` sees `stats.awake === 0` and stops Mote's animation loop, freezing fire, gases, heat, flags, and slow-starting falls in slow motion until the user interacts again. (`sand/tests/slow.rs` missed this because it steps in a loop without checking `world.awake()` and only drops `paint()` grains that start at `speed >= 3`.)
- **Fix**: In `World::awake()`, when `self.part != 0`, also treat chunks with `!chunk.now.is_empty() || !chunk.warm_now.is_empty()` as awake. Add a test in `sand/tests/slow.rs` verifying `world.awake() > 0` across all parts for fire, flags, and low-speed grains.

### 2. Lightning (`strike`) can leave permanent frozen `FLASH` blocks in the air

- **Files**: `sand/src/world.rs` (lines 1085-1152)
- **Cause**: `World::strike()` zigzags up to 24 rows down, writing 3-cell-wide `FLASH` (`Kind::Solid`, `warms: -50`, vanishes when temperature reaches 60 or below). At the end of `strike()` (lines 1097-1098, 1143-1144, 1151-1152), `touch()` and `warmed()` use `x.min(cx) - 2 .. x.max(cx) + 2`: only the start column `x` and end column `cx`, rather than the minimum and maximum columns visited along the bolt. In the powder-penetration loop (lines 1134-1141), `into` can also drift up to 6 more columns aside without updating `cx`.
- **Impact**: When a bolt zigs 4 or more cells one way and zags back toward `x`, intermediate `FLASH` cells fall outside `warmed()`. Because `FLASH` disappears only once `heat()` cools it below 60, unwoken `FLASH` cells never cool, stay permanently frozen as solid yellow blocks, and may not be marked changed for GPU upload.
- **Fix**: Track `min_x` and `max_x` at every step of both the bolt path and the powder-penetration loop, and pass `(min_x - 1, y, max_x + 1, ...)` to `touch()` and `warmed()`.

## Medium severity

### 3. Uncommitted oil sheen (`grid.living`) freezes once oil settles, and scans 2.88M cells twice a second

- **Files**: `src/minis/sand-core.ts` (lines 215-219, 374), `src/minis/sand.ts` (lines 787, 1080), `src/mote/cells.ts` (lines 375-376, 640-696)
- **Cause and impact**:
  - `grid.living` is maintained inside `sand-core.ts` but never reported in `Stats`. Once oil settles (`stats.awake === 0`), `sand.ts` puts Mote to sleep (`resting() === true`) and stops requesting frames, so the oil sheen stops moving on still pools.
  - `of.count(oil)` scans all `width * height` cells (2,880,000 on desktop) every 30 frames (twice a second) without short-circuiting on the first oil cell.
  - In `src/mote/cells.ts`, when `this.living` is true and `!stale`, `draw()` still re-runs all 5 offscreen gather, blur, and halo passes every frame even though only the final `drawn` pass reads `time`.
  - In the `sheen` shader (`src/mote/cells.ts`, lines 375-376), clamping `at - ivec2(0, 1)` to `[0, last]` causes oil on row `0` to read itself as `above`, suppressing its top sheen edge.
- **Fix**: Report `living` in `Stats` (and keep Mote awake in `sand.ts` while `stats.living && !paused && !calm()`). Add an early-exit existence check (or track oil count incrementally) instead of full-grid `count(oil)`. In `cells.ts`, skip the offscreen `effects` passes when `!stale` and only re-run the final composite pass for `time`.

### 4. Failed `flood` fill wipes Redo history and can drop an Undo entry

- **Files**: `src/minis/sand-core.ts` (lines 152-156, 329-336)
- **Cause**: `case "flood"` calls `keep(of)` before `of.flood(...)`, then calls `if (!filled) past.pop()`. `keep(of)` unconditionally clears `future.length = 0` and shifts off the oldest `past` entry when `past.length > KEPT`.
- **Impact**: Clicking with the fill tool on an unclosed space or empty air silently erases the entire Redo stack and shrinks a full Undo stack from 20 entries to 19.
- **Fix**: Snapshot `const before = kept(of)` before calling `of.flood(...)`, and only push `before` to `past` (with `KEPT` cap) and clear `future` when `filled > 0`.

### 5. `world.flood()` ignores `made_shade()` and `glow`

- **Files**: `sand/src/world.rs` (lines 2119-2141), `sand/src/materials.rs` (lines 187-189), `src/minis/flags.ts` (lines 18-25)
- **Cause**: `flood()` writes raw `((roll >> 8) & 0xff)` to the shade byte instead of using `made_shade()` or handling striped and glowing materials.
- **Impact**:
  - **Pride sand** (`glow == 3`): assigns random stripe indices across `0..63`, while `flags.ts` defines only 28 stripe colors; roughly 56% of flooded pride sand renders solid black.
  - **Smoke** (`glow == 4`): assigns random opacity `0..255` instead of `224..255`, so half of it is already faint or vanishes on the first step.
  - **Lava, fire, lightning** (`glow == 1`): renders at random brightness until stepped (visible when filling while paused).
  - Additionally, lines 2119-2127 push all 4 neighbors onto `stack` unconditionally (up to `4 * most` entries in the Wasm bump allocator) and drain the remaining stack after `was.len() > most` instead of `break`ing.
- **Fix**: Use `made_shade(of, roll >> 8)` (and handle `glow == 1 | 2` initial temperature shade and `glow == 3` flag stripes, or pass stripe parameters for pride sand). Check `material(next) == target` before pushing to `stack`, and `break` as soon as `was.len() > most`.

### 6. Crafted `#world=` links with a side over 4096 pass `decode()` and leave a blank stage

- **Files**: `src/minis/worlds.ts` (line 95), `sand/src/api.rs` (line 23), `src/minis/sand.ts` (lines 754-760), `src/minis/sand-core.ts` (lines 266-271)
- **Cause**: `decode()` checks `width * height <= MOST_CELLS` (`2_880_000`) but does not check `width <= 4096 && height <= 4096`. `api::create()` rejects any side above 4096 and returns `0`.
- **Impact**: A link such as `width = 5000, height = 1` passes `unpack()`, so `sand.ts` calls `open(asked)` instead of `begin(...)`. `begin()` in `sand-core.ts` fails and returns `false` without emitting `made`, leaving the mini with no world.
- **Fix**: Reject `width > 4096 || height > 4096` in `decode()` (`src/minis/worlds.ts`), and add a case to `src/minis/worlds.test.ts`.

### 7. Teardown leaks and async races

- **Async `start` vs `end` race** (`src/minis/sand-core.ts`, lines 234-255): If `{ t: "end" }` arrives while `fetch(engineAddress())` is still in flight, the resolved promise still instantiates Wasm, posts `ready`, and replays queued `waiting` messages on a disposed core. `fetch()` also omits an `answer.ok` check.
- **Leaked observers and listeners** (`src/minis/sand.ts`, lines 580-585, 627, 661-714, 1082-1088): `new ResizeObserver(below).observe(box)` is never disconnected, and `host` listeners (`dragover`, `drop`, `keydown`, `keyup`, `focusout`) are not removed in `destroy()`. `src/mote/sound.ts` (line 284) also attaches 3 `document` capture listeners (`pointerup`, `keydown`, `touchend`) with no teardown.
- **Unsettled `ask()` promises** (`src/minis/sand.ts`, lines 806-811, 820): If `worker.onerror` fires or `destroy()` runs while a `flood` or `tokens` request is pending, its promise stays unsettled.

## Low severity and edge cases

### 8. Slow-motion `part` is not reset on `clear()` or `rewritten()`

- **Files**: `sand/src/world.rs` (lines 2152, 2184)
- **Impact**: Clearing, undoing, or opening a world mid-slow-step leaves `self.part` in `1..3`, shifting the next whole step and held-brush pour cadence (`of.part() === 0`).
- **Fix**: Reset `self.part = 0` in both `clear()` and `rewritten()`.

### 9. Arrow keys hijack radio-group navigation

- **Files**: `src/minis/sand.ts` (lines 664, 673)
- **Impact**: `type="radio"` inputs (`free`, `line`, `box`, `fill`) are classified as `"button"` in the `keydown` handler, so Arrow keys pan the canvas instead of moving between radio options.
- **Fix**: Classify radio inputs separately (or skip the `ARROWS` branch when `target instanceof HTMLInputElement && target.type === "radio"`).

### 10. Minor engine and UI quirks

- **`World::light()` clock stamp** (`sand/src/react.rs`, line 44): `light()` is called from `pour()` outside `step()`, yet writes `self.clock` instead of `0`. On a sleeping chunk right before a clock wrap (`self.clock == 15`), a cell converted by `light()` (such as `SNOW` to `WATER`) is not cleared by the `stirred` sweep and could be skipped once 15 steps later. Passing `0` for the clock in `light()` avoids this.
- **`pour()` with `FIRE` ignores `replace = true`** (`sand/src/world.rs`, line 1864): Non-empty non-burnable cells `continue` even when `replace` is true (only affects direct API callers; the page passes `replace = 0`).
- **`flows()` double-counts `self.levelled`** (`sand/src/world.rs`, lines 1298-1300): In `?flow=1`, `self.levelled += 1` runs once per moved cell inside the loop and once unconditionally after it, even when 0 cells moved.
- **`turn()` wind resampling on phone worlds** (`sand/src/world.rs`, lines 2034-2039): Desktop worlds (`2400 x 1200`) are exact multiples of `GUST` (`16`), but narrow worlds (`1200 x 900`, `900 % 16 == 4`) are not, so 4 quarter-turns slightly shift the wind field.
- **Overlapping `say()` timers** (`src/minis/sand.ts`, lines 536-540): Rapid clicks on "copy link to this world" or "open a world" do not cancel an earlier `setTimeout`, resetting the label early.
- **Silent no-op in `fill` + `wind: on`** (`src/minis/sand.ts`, line 1009): Pressing the canvas in `fill` mode while wind mode is active returns silently with no note.

### 11. Stale documentation and comments

- **`sand/README.md`** (lines 32-71): States the Wasm modules are "about 79 KiB" (now 126.5 and 128.0 KiB); describes cell byte 3 as 6 bits clock and 2 bits speed (now 4 bits clock and 4 bits speed); and omits `set_slow`, `part`, `set_flow`, `band_from`, `band_to`, `kind` 7 (`bolt`), and `palette()` flag 64 (`DRAW_SHEEN`).
- **`sand/src/api.rs`** (lines 3-4): Header comment states "Memory grows only in `create`", though `flood()` and `turn()` can also grow Wasm memory.
- **`sand/src/world.rs`** (lines 152-153, 425): Comments still state `level.rs` runs "one step in eight" (`EVERY` is now `1`).
- **`sand/src/materials.rs`** (line 114): Comment states sand "piles at 45 degrees" (with `roll = 220` and `ROLL_ALONG = 4` it rests near 35 degrees).

## Fixed on branch `sand-audit`

Items 1 through 9, item 10 (except `turn()` wind resampling on non-multiple-of-16 phone worlds, left as a minor sampling trade-off), and item 11 are fixed on branch `sand-audit`, with regression tests added in `sand/tests/slow.rs`, `sand/src/world.rs`, `src/minis/sand-core.test.ts`, and `src/minis/worlds.test.ts`, and both WebAssembly modules rebuilt (`sand.wasm` at 130,775 bytes / 127.7 KiB, `sand-scalar.wasm` at 132,414 bytes / 129.3 KiB).

