// Sand's stepping keeps to a budget each frame: the first step always, more only while they fit, so a
// world whose steps are dear runs slower rather than making every frame later than the last. Also
// undo/redo preservation on failed fills, living oil reporting, and teardown before load finishes.
import { expect, test } from "bun:test";
import { core, KEPT, STEP_BUDGET, stepFits, type FromCore } from "./sand-core";

const wasmBytes = await Bun.file(new URL("../../public/wasm/sand.wasm", import.meta.url)).arrayBuffer();
const fakeCanvas = () => ({ width: 0, height: 0, getContext: () => null }) as unknown as HTMLCanvasElement;

async function withWasmFetch<T>(run: () => Promise<T>): Promise<T> {
    const prior = globalThis.fetch;
    globalThis.fetch = (async () => new Response(wasmBytes.slice(0))) as unknown as typeof fetch;
    try {
        return await run();
    } finally {
        globalThis.fetch = prior;
    }
}

test("the first step of a frame is always taken", () => {
    expect(stepFits(0, 0)).toBe(true);
    expect(stepFits(0, 100)).toBe(true);
});

test("cheap steps catch up; a dear one stops the frame's stepping", () => {
    // a still world: steps of a millisecond, so several fit
    expect(stepFits(1, 1)).toBe(true);
    expect(stepFits(3, 3)).toBe(true);
    // a forest on fire: one step of 10 ms, and a second would take the frame past its budget
    expect(stepFits(1, 10)).toBe(false);
    // two of 4 ms fit, a third would not
    expect(stepFits(1, 4)).toBe(true);
    expect(stepFits(2, 8)).toBe(false);
    expect(STEP_BUDGET).toBeLessThan(16);
});

test("a failed flood keeps undo and redo intact, and living tracks oil", async () => {
    await withWasmFetch(async () => {
        const seen: FromCore[] = [];
        const handle = core((message) => seen.push(message));
        handle({ t: "start", canvas: fakeCanvas() });
        handle({ t: "make", columns: 64, rows: 64, seed: 1 });
        await new Promise((resolve) => setTimeout(resolve, 20));
        // fill undo past capacity, then undo once so redo has an entry
        for (let k = 0; k < KEPT + 1; k++) {
            handle({ t: "keep" });
            handle({ t: "paint", of: 3, from: [k % 60, 10], to: [k % 60, 10], cells: 0, fill: 100 });
        }
        handle({ t: "back", redo: false });
        // clicking flood on open air fails and must not wipe redo or drop an undo entry
        handle({ t: "flood", id: 1, of: 2, x: 32, y: 32, most: 100 });
        handle({ t: "frame", dt: 0, paused: true });
        const flooded = seen.find((m) => m.t === "flooded" && m.id === 1);
        expect(flooded && flooded.t === "flooded" ? flooded.filled : -1).toBe(0);
        const frame = seen.filter((m) => m.t === "frame").pop();
        expect(frame?.t).toBe("frame");
        if (frame?.t === "frame") {
            expect(frame.stats.past).toBe(KEPT - 1);
            expect(frame.stats.future).toBe(1);
            expect(frame.stats.living).toBe(false);
        }
        // painting oil sets living; clearing turns it back off
        handle({ t: "paint", of: 9, from: [10, 50], to: [10, 50], cells: 1, fill: 100 });
        handle({ t: "frame", dt: 0, paused: true });
        const withOil = seen.filter((m) => m.t === "frame").pop();
        expect(withOil?.t === "frame" && withOil.stats.living).toBe(true);
        handle({ t: "clear" });
        handle({ t: "frame", dt: 0, paused: true });
        const cleared = seen.filter((m) => m.t === "frame").pop();
        expect(cleared?.t === "frame" && cleared.stats.living).toBe(false);
        handle({ t: "end" });
    });
});

test("ending before the module finishes loading ignores the late load", async () => {
    const prior = globalThis.fetch;
    let release!: (response: Response) => void;
    globalThis.fetch = (() => new Promise<Response>((resolve) => (release = resolve))) as unknown as typeof fetch;
    try {
        const seen: FromCore[] = [];
        const handle = core((message) => seen.push(message));
        handle({ t: "start", canvas: fakeCanvas() });
        handle({ t: "make", columns: 32, rows: 32, seed: 1 });
        handle({ t: "end" });
        release(new Response(wasmBytes.slice(0)));
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(seen).toEqual([]);
    } finally {
        globalThis.fetch = prior;
    }
});
