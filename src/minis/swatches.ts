// The column's swatches, alive: each square a small window onto its material doing what it does, sand
// trickling into a heap, water pouring and sloshing, fire licking at wood, steam and smoke rising, a
// cloud raining, lava glowing, pride sand pouring its stripes. As the owner chose on 27 and 28 November
// 2026: live windows, no names.
//
// One small engine of its own, on the page's thread, holds every window side by side, walled from one
// another by glass, which nothing eats. It steps a few dozen times a second and only while the column
// is in sight and the page is seen, and each window is drawn into its swatch's canvas from the cells,
// a pixel a cell, in the engine's own colors. With reduced motion asked for, the swatches stay still.

import { engineAddress, start, swatchColor, type Engine, type Material } from "./grains";

/** How many cells across and down a window is. */
export const WINDOW = 18;
/** How many steps of the windows' world a second. */
const RATE = 30;
/** How many steps a window plays before it is cleared and begins again, staggered window by window. */
const ROUND = 240;

/** A swatch to keep alive: its canvas and the material it shows, none for erase. */
export interface Live {
    canvas: HTMLCanvasElement;
    material: Material | undefined;
}

/** Where window `index` starts across its world: a wall of glass, then the window. */
const left = (index: number) => 1 + index * (WINDOW + 1);

/**
 * Keeps `swatches` alive until `signal` aborts. `palette` is the engine's colors (with the stripes'
 * row), `materials` every material offered, and `stripes` the flag the brush pours, read each time
 * pride sand is poured.
 */
export async function liveSwatches(swatches: Live[], palette: Uint8Array, materials: Material[], stripes: () => { first: number; count: number }, signal: AbortSignal): Promise<void> {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || swatches.length === 0) return;
    let engine: Engine;
    try {
        engine = await start(await (await fetch(engineAddress(), { signal })).arrayBuffer());
    } catch {
        return;
    }
    if (signal.aborted) return;
    const named = (name: string) => materials.find((material) => material.name === name)?.number ?? 0;
    const [glass, wood, water] = [named("glass"), named("wood"), named("water")];
    const columns = left(swatches.length);
    const rows = WINDOW + 1;
    if (!engine.create(columns, rows, 0x5a7c4, 0)) return;
    engine.set_weather(1);
    // the walls between the windows and the floor under them
    for (let index = 0; index <= swatches.length; index++) engine.paint(glass, left(index) - 1, 0, left(index) - 1, rows - 1, 0, 100, 1);
    engine.paint(glass, 0, rows - 1, columns - 1, rows - 1, 0, 100, 1);

    /** Fills a box of cells with `of`, a row at a time (a stroke from corner to corner would be a line). */
    const box = (of: number, x0: number, y0: number, x1: number, y1: number) => {
        for (let y = y0; y <= y1; y++) engine.paint(of, x0, y, x1, y, 0, 100, 1);
    };
    /** Clears window `index` and sets its scene up again. */
    const begin = (index: number) => {
        const x0 = left(index);
        box(0, x0, 0, x0 + WINDOW - 1, WINDOW - 1);
        const material = swatches[index]!.material;
        if (!material) return;
        const middle = x0 + WINDOW / 2;
        if (material.kind === "solid") {
            // a solid as a block on the floor, and fire's fuel the same
            box(material.number, x0 + 3, WINDOW - 8, x0 + WINDOW - 4, WINDOW - 1);
        } else if (material.kind === "fire") {
            box(wood, x0 + 2, WINDOW - 5, x0 + WINDOW - 3, WINDOW - 1);
        } else if (material.kind === "bolt") {
            box(water, x0, WINDOW - 4, x0 + WINDOW - 1, WINDOW - 1);
        } else if (material.name === "cloud") {
            engine.paint(material.number, middle, 4, middle, 4, 4, 100, 1);
        }
    };
    /** What window `index` does at its own step `t` of a round. */
    const play = (index: number, t: number) => {
        const material = swatches[index]!.material;
        if (!material) return;
        const middle = left(index) + Math.floor(WINDOW / 2);
        switch (material.kind) {
            case "powder":
            case "liquid":
                // a thin pour for a while, about a third of the window's worth, then it settles
                if (t < ROUND * 0.4) {
                    if (material.striped) {
                        const { first, count } = stripes();
                        engine.paint_striped(material.number, middle, 1, middle, 1, 1, 40, first, count);
                    } else engine.paint(material.number, middle, 1, middle, 1, 0, 100, 0);
                }
                break;
            case "gas":
                if (material.name !== "cloud" && t < ROUND * 0.6 && t % 2 === 0) engine.paint(material.number, middle, WINDOW - 2, middle, WINDOW - 2, 1, 70, 0);
                break;
            case "fire":
                if (t < 12 || t % 50 === 0) engine.paint(material.number, middle, WINDOW - 7, middle, WINDOW - 7, 2, 80, 0);
                break;
            case "bolt":
                if (t % 80 === 10) engine.paint(material.number, middle, 0, middle, 0, 0, 100, 0);
                break;
        }
    };

    for (let index = 0; index < swatches.length; index++) begin(index);
    const clocks = swatches.map((_, index) => Math.floor((index * ROUND) / swatches.length) % ROUND);

    const images = swatches.map(({ canvas }) => {
        canvas.width = canvas.height = WINDOW;
        canvas.style.imageRendering = "pixelated";
        return { context: canvas.getContext("2d")!, image: new ImageData(WINDOW, WINDOW) };
    });
    /** Draws every window into its swatch, a pixel a cell, in the engine's colors. */
    const draw = () => {
        const [stride, border] = [engine.stride(), engine.border()];
        const cells = new Uint32Array(engine.memory.buffer, engine.cells(), stride * (rows + 2 * border));
        swatches.forEach(({ material }, index) => {
            const { context, image } = images[index]!;
            const data = image.data;
            for (let y = 0; y < WINDOW; y++) {
                for (let x = 0; x < WINDOW; x++) {
                    const cell = cells[(y + border) * stride + left(index) + x + border]!;
                    const of = cell & 255;
                    const at = (y * WINDOW + x) * 4;
                    if (of === 0 || !material) {
                        data[at + 3] = 0;
                        continue;
                    }
                    const [r, g, b, a] = swatchColor(palette, of, (cell >>> 8) & 255);
                    data[at] = r;
                    data[at + 1] = g;
                    data[at + 2] = b;
                    data[at + 3] = a;
                }
            }
            context.putImageData(image, 0, 0);
        });
    };

    // only while the column is in sight and the page is seen
    let inSight = true;
    const sight = new IntersectionObserver((entries) => (inSight = entries.some((entry) => entry.isIntersecting)));
    sight.observe(swatches[0]!.canvas.closest(".mote-panel") ?? swatches[0]!.canvas);
    signal.addEventListener("abort", () => sight.disconnect());
    let last = performance.now();
    let owed = 0;
    const frame = (now: number) => {
        if (signal.aborted) return;
        owed = Math.min(owed + (now - last) / 1000, 4 / RATE);
        last = now;
        if (inSight && document.visibilityState === "visible" && owed >= 1 / RATE) {
            while (owed >= 1 / RATE) {
                owed -= 1 / RATE;
                for (let index = 0; index < swatches.length; index++) {
                    clocks[index] = (clocks[index]! + 1) % ROUND;
                    if (clocks[index] === 0) begin(index);
                    play(index, clocks[index]!);
                }
                engine.step(1);
            }
            draw();
        }
        requestAnimationFrame(frame);
    };
    draw();
    requestAnimationFrame(frame);
}
