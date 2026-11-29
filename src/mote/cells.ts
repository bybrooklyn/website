// Mote's drawing of a grid of cells, each a whole number of pixels: a falling sand world, a game of
// life, a tile map. The cells are four bytes each, read straight from wherever they are kept (a
// WebAssembly module's memory, say) into one texture, and colored by the graphics card: the first
// byte picks a color from a palette, the second moves it lighter or darker. WebGL 2, no library.
//
//   const grid = cells(canvas);                   // undefined where WebGL 2 is missing
//   grid.palette(colors);                         // 256 colors, then 256 shade ranges (see `palette`)
//   grid.place(fitted(canvas.width, canvas.height, columns, rows));
//   grid.draw(bytes, stride, border, 0, rows - 1); // the rows that changed, then the whole grid is shown
//
// The palette also says how each kind of cell is drawn. A cell can take its color from a third row,
// picked by its second byte (stripes of a flag that a grain keeps as it falls). A cell can give light,
// as bright as its third byte says (fire, lava): the light of every such cell is gathered at half the
// grid's size, blurred across and down, and added over the grid as a soft glow around it, so that the
// cells themselves stay sharp; blurred once more at an eighth of the grid's size, it is added again as
// a wide, faint halo, the light a fire throws on what is round it. A cell can be soft (smoke, steam, a
// flame): it is drawn faint and spread a little into the air around it by the same blur, so that cells
// of it near each other read as one body, and can fade, as opaque as its second byte says. A cell can be deep (water: lighter at its surface, darker
// below), and can be spray: paler the faster it is falling, by the speed in its fourth byte's high half, where it has
// air beside it.

/**
 * Where a grid sits on its canvas, in the canvas's own pixels: how many pixels a side each cell is, and
 * its top left corner. A grid larger than its canvas is a view onto part of it: its corner then lies
 * up and left of the canvas's, and `scale` may be any size, less than one pixel a cell when the view
 * is far out, where the cells a pixel covers are drawn together.
 */
export interface Place {
    columns: number;
    rows: number;
    scale: number;
    left: number;
    top: number;
    /**
     * How many quarter turns the cells as they are kept lie from the grid as it is seen, 0 to 3: the
     * cell seen at column x, row y is kept at (y, columns - 1 - x) for one turn (`keptCell`), and the
     * grid kept is then as wide as the one seen is high. For a grid whose keeper turns it, as a world
     * of sand is turned to turn its gravity, and which is to be seen as it was.
     */
    turn?: number;
}

/** Where the cell seen at column `x`, row `y` of a grid `columns` by `rows` is kept, for `turn` quarter turns. */
export function keptCell([x, y]: [number, number], turn: number, columns: number, rows: number): [x: number, y: number] {
    if (turn === 1) return [y, columns - 1 - x];
    if (turn === 2) return [columns - 1 - x, rows - 1 - y];
    if (turn === 3) return [rows - 1 - y, x];
    return [x, y];
}

/**
 * A grid of `columns` by `rows` placed in the middle of a canvas `wide` by `high` pixels, its cells
 * as large as fit in whole pixels, and never smaller than one pixel (a grid larger than its canvas is
 * then cut at its edges).
 */
export function fitted(wide: number, high: number, columns: number, rows: number): Place {
    const scale = Math.max(1, Math.floor(Math.min(wide / columns, high / rows)));
    return { columns, rows, scale, left: Math.floor((wide - columns * scale) / 2), top: Math.floor((high - rows * scale) / 2) };
}

/**
 * The cell under a point of the canvas, given in CSS pixels with the canvas's ratio of its pixels to
 * CSS pixels; it may lie outside the grid.
 */
export function cellUnder(x: number, y: number, at: Place, ratio: number): [column: number, row: number] {
    return [Math.floor((x * ratio - at.left) / at.scale), Math.floor((y * ratio - at.top) / at.scale)];
}

/** How a kind of cell is drawn, the fourth byte of its entry in the palette's second row: its second byte picks its color from the third row. */
export const STRIPED = 1;
/** It gives light, as bright as its third byte says; unless it is soft as well, the lowest three bits of its second byte are a grain, each a step darker (`GRAIN`). */
export const LIGHT = 2;

/** How much darker the darkest grain of a cell that gives light is drawn: lava is a glowing grain that is seen to flow, not a flat slab. */
export const GRAIN = 0.28;

/** How much less of the near light is added over a cell that gives light itself. */
export const SELF_LIT = 0.6;
/** It is drawn faint and spread softly into the air around it. */
export const SOFT = 4;

/** It is drawn with depth: lighter in its top cell, darker the deeper below its surface. */
export const DEEP = 8;
/** It is drawn paler the faster it is falling, where it is loose (not its own kind on every side): the high half of its fourth byte is its speed. */
export const SPRAY = 16;
/** Its second byte is how thick it is, not how light: it is drawn as opaque as that (smoke that thins as it rises). */
export const FADE = 32;

/** The speed at which spray is as pale as it gets, and how far toward white that is. */
const FOAM = { speed: 9, pale: 0.38 };

/** A cloud: how many cells down it greys through, how much brighter its top is, and what its deepest part is multiplied by (grey-blue). */
const CLOUD = { cells: 16, top: 1.1, under: [0.6, 0.6, 0.68] };

/** Lava drawn molten: the heat it sets at and comes out at, how much cooler a streak is, the heat below which a crust forms all through, how many cells across a plate of crust is, and how many cells deep a settled pool's crust is. */
const MOLTEN = { set: 100, fresh: 250, streak: 0.18, crustFrom: 0.55, plate: 9, skin: 6 };

/** Oil's sheen: how strongly the swirl shows through its body, the film along its top, and the film where it lies on another liquid, against the top's. */
const SHEEN = { body: 0.45, edge: 0.7, under: 0.8 };

/** How many cells below its surface a deep cell darkens through, how much lighter its top cell is drawn, and how much darker a grain or block is for each of four looks above it (2, 4, 8 and 16 cells) that finds something there. */
const DEPTH = { cells: 12, top: 1.3, step: 0.03, buried: 0.045 };

/** Water's surface waves: the heights of its two waves, in cells, and how white foam is where water falls in. */
const WAVES = { high: 1.4, low: 0.8, foam: 0.75 };

/** Still water's life: how bright the glints running along its top are, and the shimmer just under it. */
const WATER_LIGHT = { glint: 0.4, shimmer: 0.06 };

/** Shadows from fire and lava: how many cells apart the looks toward the light are and how many there are, how steep the light must be to cast one, how much of the light a shadow takes, and how little light there may be where none is looked for. */
const SHADOW = { step: 4, steps: 8, slope: 0.0005, strength: 0.55, least: 0.012 };

/** How much more strongly light shows in empty air than on a grain: the glow round flames and lava. */
export const GLOW_AIR = 1.2;

/** How strongly the wide halo is added, how many times smaller than the near glow's picture its picture is each way, and how many of its texels apart its blur samples, so it reaches far. */
export const HALO = { strength: 4, smaller: 8, spread: 1 };

/** How many cells past what the canvas shows the light and haze are worked out, as far as the halo reaches. */
const REACH = 240;

/**
 * A fire is drawn as one body, not flame by flame. Its flames are gathered, by how hot each is, into a
 * field blurred with the light, and the field is colored by how strong it is at each place: deep red at
 * its fringe, through orange and gold, to near white at its heart. `gathered` and `gain` are how much a
 * flame counts for where it is gathered and where it is drawn; `from` and `full` the strengths between
 * which the body comes in; `sharp` how strongly a flame's own cell is still drawn
 * (a fleck in the body); and `over` how much of the body shows over a grain, so that burning wood is seen
 * through its flames. Before 17 Nov 2026 each flame was a cell of its own color with a haze round it, and
 * a fire was a spray of orange dots.
 */
export const FLAME = { gathered: 2, gain: 2.6, from: 0.08, full: 0.2, sharp: 0.3, over: 0.4 };

/**
 * How the body of a fire is spread, in texels of the half-sized picture (two cells each): `across`, the
 * weights from the middle out to each side, narrow, so that flames side by side are tongues and not one
 * lump; `up`, the weights of the flames from where a point is down to some cells below it, so each flame
 * is drawn out above itself, fading, and nothing shows below the lowest. Each adds up to 1. Until
 * 26 Nov 2026 the body was blurred with the light, about five cells every way, and a fire was drawn as a
 * glowing rounded lump.
 */
export const TONGUE = { across: [0.7, 0.15], up: [0.16, 0.15, 0.14, 0.12, 0.11, 0.09, 0.08, 0.06, 0.05, 0.04] };

/**
 * How strongly a soft cell is drawn itself, from 0 to 1; the rest of it is the haze spread around it. How
 * much a soft cell counts for where the haze is gathered; and how the haze is brought up where it is
 * thin: as 1 - e^(-`thick` x), so that a few cells of smoke far apart read as a wisp of smoke and not
 * as grey grains, while a thick cloud is no more solid than it was.
 */
export const SOFT_SHARP = 0.3;
/** How strongly a soft cell that fades (smoke) is drawn itself: less, so that smoke is a haze and not grains. */
export const FADE_SHARP = 0.15;
const HAZE = { gathered: 0.4, thick: 4.5 };

/**
 * The weights of a blur across `taps` texels either side of the middle, as a bell curve of spread
 * `sigma`, each pair of neighbours read as one sample between them (the graphics card blends two
 * texels for the price of one): the offsets, and the weight of each, the middle first. They add up to 1.
 */
export function blurred(taps: number, sigma: number): { offsets: number[]; weights: number[] } {
    const bell = (k: number) => Math.exp(-(k * k) / (2 * sigma * sigma));
    const raw = Array.from({ length: taps + 1 }, (_, k) => bell(k));
    const total = raw[0]! + 2 * raw.slice(1).reduce((sum, one) => sum + one, 0);
    const offsets = [0];
    const weights = [raw[0]! / total];
    for (let k = 1; k <= taps; k += 2) {
        const [a, b] = [raw[k]!, raw[k + 1] ?? 0];
        offsets.push((k * a + (k + 1) * b) / (a + b));
        weights.push((a + b) / total);
    }
    return { offsets, weights };
}

/** Where a cell kept at column `x`, row `y` is seen, in a grid seen `columns` by `rows`, for `turn` quarter turns: `keptCell` undone. */
export function seenCell([x, y]: [number, number], turn: number, columns: number, rows: number): [x: number, y: number] {
    if (turn === 1) return [columns - 1 - y, x];
    if (turn === 2) return [columns - 1 - x, rows - 1 - y];
    if (turn === 3) return [y, rows - 1 - x];
    return [x, y];
}

/** A grid of cells drawn on a canvas. */
export interface Cells {
    /**
     * The colors: 2048 or 3072 bytes, two or three rows of 256. The first row is a color for each
     * value of a cell's first byte, red, green, blue and opacity, for a cell of middle shade; the
     * second is how far the second byte, from 0 to 255, moves red, green and blue, from darker to
     * lighter, and how it is drawn (`STRIPED`, `LIGHT`, `SOFT`, `DEEP`, `SPRAY`, `FADE`, added together). The third row is
     * the colors a striped cell picks from: its second byte over 4 is which, and its lowest two bits
     * a step of lightness, toward black or white by up to the second row's red.
     */
    palette(colors: Uint8Array): void;
    /** Where the grid is drawn. A new size makes a new texture, so the next `draw` should send every row. */
    place(at: Place): void;
    /**
     * Sends rows `from` to `to` (both counted; none when `to` is less than `from`) of the cells to the
     * graphics card, and shows the whole grid. `bytes` holds `stride` cells to a row, the grid starting
     * `border` cells in from the left and from the top, as a grid with a frame around it is kept. When
     * nothing is sent and nothing else changed, the canvas is left as it is.
     */
    draw(bytes: Uint8Array, stride: number, border: number, from: number, to: number): void;
    /**
     * Sends rows `from` to `to` to the graphics card and shows nothing yet: for a grid whose changed
     * rows lie in several runs, each sent by this, then all shown by one `draw` that sends none. With
     * `left` and `right`, only those columns of the rows are sent: what changed in one corner of a wide
     * grid is not sent across the whole of it.
     */
    send(bytes: Uint8Array, stride: number, border: number, from: number, to: number, left?: number, right?: number): void;
    /**
     * Whether the grid is drawn every frame even when nothing changed, for cells drawn as moving on
     * their own (`SHEEN`): off at first.
     */
    living: boolean;
    /** Lets go of what is held on the graphics card. */
    dispose(): void;
}

const VERTEX = `#version 300 es
void main() {
    // one triangle that covers the whole of the viewport
    vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** The color of a cell, as the first and second rows of the palette and, for a striped one, the third say. */
const COLOR = `
uniform usampler2D cells;
uniform sampler2D colors;
vec4 colorOf(uvec4 cell, out uint mode) {
    vec4 base = texelFetch(colors, ivec2(int(cell.r), 0), 0);
    vec4 vary = texelFetch(colors, ivec2(int(cell.r), 1), 0);
    mode = uint(vary.a * 255.0 + 0.5);
    vec3 rgb;
    if ((mode & 1u) != 0u) {
        // the stripe's color, each grain a step lighter or darker by its lowest two bits, toward
        // white or black by up to the shade range's red, as plain sand's grains vary: white can
        // only darken and near black only lighten, and the stripe still reads as its own color
        vec3 stripe = texelFetch(colors, ivec2(int(cell.g >> 2), 2), 0).rgb;
        float by = (float(cell.g & 3u) / 1.5 - 1.0) * vary.r;
        rgb = by < 0.0 ? stripe * (1.0 + by) : stripe + (1.0 - stripe) * by;
    } else if ((mode & 32u) != 0u) {
        // its shade is how thick it is: its color as it is, as opaque as it is thick
        return vec4(base.rgb, base.a * float(cell.g) / 255.0);
    } else {
        rgb = base.rgb + (float(cell.g) / 255.0 - 0.5) * vary.rgb;
    }
    return vec4(clamp(rgb, 0.0, 1.0), base.a);
}
// A cloud's color where it is (soft and deep together, \`CLOUD\`): bright where it meets the sky above,
// greyer and bluer the more of it lies above, as a cloud's underside is.
vec3 billow(vec3 rgb, uvec4 raw, ivec2 at) {
    int over = 0;
    for (int k = 1; k <= ${CLOUD.cells}; k++) {
        if (at.y - k < 0 || texelFetch(cells, ivec2(at.x, at.y - k), 0).r != raw.r) break;
        over++;
    }
    float deep = float(over) / ${CLOUD.cells.toFixed(1)};
    vec3 lit = min(rgb * ${CLOUD.top.toFixed(2)}, vec3(1.0));
    return over == 0 ? lit : mix(rgb, rgb * vec3(${CLOUD.under.join(", ")}), deep);
}`;

/** Gathers the light and the soft cells of each two by two cells into one texel of each of two pictures half the grid's size. */
const GATHER = `#version 300 es
precision highp float;
precision highp usampler2D;
${COLOR}
uniform ivec2 size;
layout(location = 0) out vec4 light;
layout(location = 1) out vec4 soft;
void main() {
    ivec2 low = ivec2(gl_FragCoord.xy);
    vec3 shine = vec3(0.0);
    vec4 haze = vec4(0.0);
    float flame = 0.0;
    for (int dy = 0; dy < 2; dy++) {
        for (int dx = 0; dx < 2; dx++) {
            // counted up from the bottom here, and from the top in the cells
            ivec2 up = low * 2 + ivec2(dx, dy);
            if (up.x >= size.x || up.y >= size.y) continue;
            uvec4 cell = texelFetch(cells, ivec2(up.x, size.y - 1 - up.y), 0);
            uint mode;
            vec4 color = colorOf(cell, mode);
            if ((mode & 2u) != 0u) {
                float t = clamp((float(cell.b) - 70.0) / 170.0, 0.0, 1.0);
                float eased = t * t * (3.0 - 2.0 * t);
                shine += color.rgb * eased * eased;
                // a flame is soft and gives light: it is gathered into the body of the fire, by its heat
                if ((mode & 4u) != 0u) flame += 0.35 + 0.65 * eased;
            } else if ((mode & 4u) != 0u) {
                if ((mode & 8u) != 0u) color.rgb = billow(color.rgb, cell, ivec2(up.x, size.y - 1 - up.y));
                haze += vec4(color.rgb * color.a, color.a);
            }
        }
    }
    // the fourth number of the light is the fire's body
    light = vec4(shine * 0.25, min(flame * 0.25 * ${FLAME.gathered.toFixed(1)}, 1.0));
    soft = min(haze * ${HAZE.gathered.toFixed(2)}, 1.0);
}`;

/** Blurs both pictures one way, across or down, by the weights of `blurred`, into pictures of size `target`. */
const BLUR = (taps: number) => `#version 300 es
precision highp float;
precision highp usampler2D;
${COLOR}
uniform ivec2 size;
// Whether the two by two cells of a texel of the half-sized pictures, counted up from the bottom, hold
// one that a flame's tongue does not show through: a cell drawn that neither gives light nor is soft.
bool blocks(ivec2 low) {
    for (int k = 0; k < 4; k++) {
        ivec2 up = low * 2 + ivec2(k & 1, k >> 1);
        if (up.x < 0 || up.y < 0 || up.x >= size.x || up.y >= size.y) continue;
        uvec4 cell = texelFetch(cells, ivec2(up.x, size.y - 1 - up.y), 0);
        uint mode;
        vec4 color = colorOf(cell, mode);
        if (color.a > 0.5 && (mode & 6u) == 0u) return true;
    }
    return false;
}
uniform sampler2D light;
uniform sampler2D soft;
uniform vec2 step;
uniform vec2 target;
uniform float offsets[${taps}];
uniform float weights[${taps}];
const float TONGUE_ACROSS[${TONGUE.across.length}] = float[](${TONGUE.across.map((w) => w.toFixed(3)).join(", ")});
const float TONGUE_UP[${TONGUE.up.length}] = float[](${TONGUE.up.map((w) => w.toFixed(3)).join(", ")});
// 1 where the fire's body (the light's fourth number) is drawn out as tongues: narrowly across, and
// down only from below, so each flame shows above itself and not round itself
uniform int tongues;
layout(location = 0) out vec4 lightOut;
layout(location = 1) out vec4 softOut;
void main() {
    // by the size of the picture drawn into, so the same blur makes a smaller, wider one from a larger
    vec2 texel = 1.0 / target;
    vec2 uv = gl_FragCoord.xy * texel;
    vec2 way = step * texel;
    vec4 l = texture(light, uv) * weights[0];
    vec4 s = texture(soft, uv) * weights[0];
    for (int k = 1; k < ${taps}; k++) {
        vec2 off = way * offsets[k];
        l += (texture(light, uv + off) + texture(light, uv - off)) * weights[k];
        s += (texture(soft, uv + off) + texture(soft, uv - off)) * weights[k];
    }
    if (tongues == 1) {
        float body = 0.0;
        if (step.x > 0.0) {
            for (int k = -${TONGUE.across.length - 1}; k <= ${TONGUE.across.length - 1}; k++) body += texture(light, uv + way * float(k)).a * TONGUE_ACROSS[abs(k)];
        } else {
            // the pictures count rows up from the bottom: what lies below is at a smaller row; a tongue
            // stops at a shelf, a wall or a grain, and is not drawn through or over it
            ivec2 here = ivec2(gl_FragCoord.xy);
            for (int k = 0; k < ${TONGUE.up.length}; k++) {
                if (blocks(here - ivec2(0, k))) break;
                body += texture(light, uv - way * float(k)).a * TONGUE_UP[k];
            }
        }
        l.a = body;
    }
    lightOut = l;
    softOut = s;
}`;

/** When nothing has changed, a grid with something moving on its own is drawn again every this many frames. */
const LIVING_EVERY = 3;

/** How many cells across and down are drawn together in one pixel at most, when the view is far out. */
const TOGETHER = 4;

/** Draws the cells sharp, a soft cell faint over the blurred haze, and the blurred light added over it all. */
const FRAGMENT = `#version 300 es
precision highp float;
precision highp usampler2D;
${COLOR}
uniform sampler2D light;
uniform sampler2D soft;
uniform sampler2D far;
uniform vec2 origin;
uniform float scale;
uniform ivec2 size;
uniform int turn;
uniform vec2 grid;
uniform float glow;
uniform float time;
out vec4 color;
// Where a cell seen at column and row \`seen\`, counted from the top left, is kept: \`keptCell\`.
ivec2 kept(ivec2 seen) {
    if (turn == 1) return ivec2(seen.y, size.x - 1 - seen.x);
    if (turn == 2) return ivec2(size.x - 1 - seen.x, size.y - 1 - seen.y);
    if (turn == 3) return ivec2(size.y - 1 - seen.y, seen.x);
    return seen;
}
// How many of the cells drawn into this pixel give light themselves (and are not soft), counted by \`shade\`.
float giving = 0.0;
// How many of them are molten (\`lava\`), which are drawn by their own colors alone: the light they give,
// gathered from a whole pool, washed one to a flat yellow glare.
float melted = 0.0;
// The colors of a film of oil: a rainbow that runs with \`phase\`.
vec3 film(float phase) {
    return 0.5 + 0.5 * cos(6.2832 * (phase + vec3(0.0, 0.33, 0.67)));
}
// How many cells down into a liquid under it the bottom of a sheen is drawn, at column \`x\`: a slow
// wave from 0 to 3, so where oil meets water is not a ruled line.
float wobble(float x) {
    return 1.5 + 1.5 * sin(x * 0.13 + time * 0.9) * sin(x * 0.041 - time * 0.5 + 1.3);
}
// A cell drawn with a sheen (oil): a slow swirl of rainbow through its body, and a bright running film
// along its top and where it lies on another liquid.
vec3 sheen(vec3 rgb, uvec4 raw, ivec2 at, bool edges) {
    ivec2 last = textureSize(cells, 0) - 1;
    float x = float(at.x), y = float(at.y);
    uint above = at.y > 0 ? texelFetch(cells, at - ivec2(0, 1), 0).r : 0u;
    uint below = at.y < last.y ? texelFetch(cells, at + ivec2(0, 1), 0).r : 0u;
    float swirl = sin(x * 0.09 + sin(y * 0.13 + time * 0.4) * 2.0 + time * 0.25) * sin(y * 0.11 - x * 0.03 + time * 0.3);
    vec3 body = film(x * 0.012 + y * 0.02 + swirl * 0.35 + time * 0.05);
    rgb = mix(rgb, rgb * 0.55 + body * 0.35, ${SHEEN.body.toFixed(2)} * smoothstep(0.1, 0.9, swirl * 0.5 + 0.5));
    float edge = 0.0;
    if (above != raw.r) edge = 1.0;
    else if (below != raw.r && below != 0u && wobble(x) < 1.0) edge = ${SHEEN.under.toFixed(2)};
    if (edges && edge > 0.0) {
        vec3 shine = film(x * 0.03 + sin(x * 0.05 + time * 0.7) * 0.25 + time * 0.12 + float(raw.g) / 900.0);
        rgb = mix(rgb, shine, edge * ${SHEEN.edge.toFixed(2)});
    }
    return rgb;
}
// Two numbers from 0 to 1 for a point of a grid.
vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
}
// How far a point is from the nearest edge between the cells of a jittered grid: 0 on an edge.
float cracks(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 r = g + hash2(i + g) - f;
            float d = dot(r, r);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
    }
    return sqrt(d2) - sqrt(d1);
}
// The color of molten rock this hot, from 0 (about to set) to 1 (fresh).
vec3 molten(float t) {
    vec3 a = vec3(0.30, 0.03, 0.02), b = vec3(0.78, 0.12, 0.03), c = vec3(1.0, 0.45, 0.05), d = vec3(1.0, 0.88, 0.5);
    return t < 0.4 ? mix(a, b, t / 0.4) : t < 0.85 ? mix(b, c, (t - 0.4) / 0.45) : mix(c, d, (t - 0.85) / 0.15);
}
// A cell drawn molten (lava): hot color by its heat, streaks carried in its grain, and a crust with
// glowing cracks that grows as it cools, from the top down.
vec3 lava(uvec4 raw, ivec2 at) {
    ivec2 last = textureSize(cells, 0) - 1;
    float t = clamp((float(raw.b) - ${MOLTEN.set.toFixed(1)}) / ${(MOLTEN.fresh - MOLTEN.set).toFixed(1)}, 0.0, 1.0);
    vec2 p = vec2(at);
    // a slow shimmer through the hot part, and streaks a little cooler than what is round them
    float shimmer = sin(time * 2.1 + p.x * 0.23 + p.y * 0.31) * sin(time * 1.3 - p.x * 0.11 + p.y * 0.17);
    float streak = float(raw.g & 7u) / 7.0;
    vec3 hot = molten(clamp(t * (1.0 - ${MOLTEN.streak.toFixed(2)} * streak) + 0.05 + 0.06 * shimmer, 0.0, 1.0));
    // how near the top: a settled pool wears a crust there, as thick as \`MOLTEN.skin\`, and one cooling
    // all through as it sets; fresh lava at its full heat, falling or just landed, none
    float top = 0.0;
    for (int k = 1; k <= ${MOLTEN.skin}; k++) {
        if (texelFetch(cells, clamp(at - ivec2(0, k), ivec2(0), last), 0).r != raw.r) { top = 1.0 - float(k - 1) / ${MOLTEN.skin.toFixed(1)}; break; }
    }
    float crust = clamp(smoothstep(${MOLTEN.crustFrom.toFixed(2)}, 0.15, t) + top * smoothstep(0.995, 0.9, t), 0.0, 1.0);
    // what is falling or flowing has no crust: it is torn as it goes
    if ((raw.a >> 4u) != 0u) crust = 0.0;
    if (crust <= 0.0) return hot;
    float edge = cracks(p / ${MOLTEN.plate.toFixed(1)});
    // cracks narrow as it cools, until they close
    float crack = 1.0 - smoothstep(0.0, 0.05 + 0.2 * t, edge);
    vec3 rock = vec3(0.12, 0.08, 0.07) * (0.8 + 0.4 * float((raw.g >> 3u) & 7u) / 7.0);
    vec3 seam = molten(min(t + 0.35, 1.0)) * (0.7 + 0.3 * shimmer);
    return mix(hot, mix(rock, seam, crack), crust);
}
// How high water's surface stands over column \`x\` now, about -1.8 to 1.8 cells: two waves running
// opposite ways, so the top of still water rises and falls as they pass.
float swell(float x) {
    return ${WAVES.high.toFixed(2)} * sin(x * 0.07 - time * 1.4) + ${WAVES.low.toFixed(2)} * sin(x * 0.19 + time * 2.1);
}
// Whether the cell at \`at\` is the top of a stretch of still water at least three cells wide, with air
// over it: where waves are drawn, and not on a lone drop.
bool calmTop(ivec2 at) {
    ivec2 last = textureSize(cells, 0) - 1;
    if (at.y <= 0 || at.y > last.y || at.x <= 0 || at.x >= last.x) return false;
    uvec4 c = texelFetch(cells, at, 0);
    uint m;
    colorOf(c, m);
    if ((m & 24u) != 24u || (c.a >> 4u) != 0u || texelFetch(cells, at - ivec2(0, 1), 0).r != 0u) return false;
    return texelFetch(cells, at - ivec2(1, 0), 0).r == c.r && texelFetch(cells, at + ivec2(1, 0), 0).r == c.r;
}
// A cell as it is drawn itself, its color times its opacity: \`depth\` is how many cells above a deep one are looked at.
vec4 shade(ivec2 at, int depth) {
    uint mode;
    uvec4 raw = texelFetch(cells, at, 0);
    vec4 cell = colorOf(raw, mode);
    // Still water's surface waves: air over it is drawn as water where a wave stands up into it, and the
    // top of the water as air where a trough lies.
    if (raw.r == 0u && depth > 3) {
        float h = swell(float(at.x));
        ivec2 below = at + ivec2(0, 1);
        if ((h > 0.5 && calmTop(below)) || (h > 1.3 && texelFetch(cells, below, 0).r == 0u && calmTop(below + ivec2(0, 1)))) {
            raw = texelFetch(cells, h > 1.3 && texelFetch(cells, below, 0).r == 0u ? below + ivec2(0, 1) : below, 0);
            cell = colorOf(raw, mode);
        }
    } else if ((mode & 24u) == 24u && depth > 3 && swell(float(at.x)) < -0.9 && calmTop(at)) {
        return vec4(0.0);
    }
    // a deep liquid just under a sheen is drawn as the sheen as far down as the wave reaches
    if ((mode & 12u) == 8u && (mode & 64u) == 0u && at.y > 0) {
        float w = wobble(float(at.x));
        for (int k = 1; k <= 3; k++) {
            if (float(k) > w + 1.0 || at.y - k < 0) break;
            uvec4 up = texelFetch(cells, ivec2(at.x, at.y - k), 0);
            if (up.r == raw.r) continue;
            uint upMode;
            vec4 upCell = colorOf(up, upMode);
            if ((upMode & 64u) == 0u || float(k) > w) break;
            // the lowest of them carries the film where the two meet
            vec3 rgb = sheen(upCell.rgb, up, at, false);
            if (float(k) + 1.0 > w) rgb = mix(rgb, film(float(at.x) * 0.03 + sin(float(at.x) * 0.05 + time * 0.7) * 0.25 + time * 0.12), ${SHEEN.edge.toFixed(2)} * ${SHEEN.under.toFixed(2)});
            return vec4(rgb * upCell.a, upCell.a);
        }
    }
    // a cell that gives light and is not soft (lava, embers) has a grain, darker by its second byte's
    // lowest three bits, which it carries as it flows
    // a flame on its own, a spark thrown up from a fire, is a sharp bright point, not a faint haze
    if ((mode & 6u) == 6u) {
        ivec2 last = textureSize(cells, 0) - 1;
        bool alone = true;
        for (int k = 0; k < 8; k++) {
            ivec2 o = ivec2(k < 3 ? k - 1 : k == 3 ? -1 : k == 4 ? 1 : k - 6, k < 3 ? -1 : k < 5 ? 0 : 1);
            if (texelFetch(cells, clamp(at + o, ivec2(0), last), 0).r == raw.r) { alone = false; break; }
        }
        if (alone) return vec4(1.0, 0.82, 0.45, 1.0);
    }
    if ((mode & 6u) == 2u) {
        if ((mode & 128u) != 0u) {
            cell.rgb = lava(raw, at);
            melted += 1.0;
        }
        else cell.rgb *= 1.0 - ${GRAIN.toFixed(2)} * float(raw.g & 7u) / 7.0;
        giving += 1.0;
    }
    if ((mode & 12u) == 12u) cell.rgb = billow(cell.rgb, raw, at);
    // (water falling is a stream in the air, not deep in a body: it is not shaded by what falls above it)
    if ((mode & 12u) == 8u && !((mode & 16u) != 0u && (raw.a >> 4u) != 0u)) {
        // a deep cell: lighter at the surface, darker the more of it lies above
        int over = 0;
        for (int k = 1; k <= ${DEPTH.cells}; k++) {
            if (k > depth || at.y - k < 0) break;
            // only still water over it is depth: water falling onto it is a stream, not a body
            uvec4 above = texelFetch(cells, ivec2(at.x, at.y - k), 0);
            if (above.r != raw.r || (above.a >> 4u) != 0u) break;
            over++;
        }
        cell.rgb = clamp(cell.rgb * (over == 0 ? ${DEPTH.top.toFixed(2)} : 1.06 - ${DEPTH.step.toFixed(3)} * float(over)), 0.0, 1.0);
        if ((mode & 24u) == 24u) {
            // water is clear: a bright line at its top, light and clear near it, deepening to a rich blue,
            // with faint light moving in the top cells
            float deep = float(over) / ${DEPTH.cells.toFixed(1)};
            cell.rgb = over == 0 ? min(cell.rgb + vec3(0.12, 0.2, 0.22), vec3(1.0)) : mix(cell.rgb * 1.08, vec3(0.07, 0.17, 0.42), deep * 0.55);
            if (over > 0 && over < 9) {
                vec2 p = vec2(at) * 0.21;
                float web = abs(sin(p.x + time * 0.9 + sin(p.y * 1.3 + time * 0.5)) * sin(p.y * 1.1 - time * 0.7 + sin(p.x * 0.8)));
                cell.rgb += vec3(0.05, 0.09, 0.12) * pow(web, 3.0) * (1.0 - float(over) / 9.0);
            }
            // foam where water falls in: a top with water falling into it from just above
            if (over == 0) {
                ivec2 last = textureSize(cells, 0) - 1;
                float churn = 0.0;
                for (int k = 1; k <= 3; k++) {
                    for (int dx = -1; dx <= 1; dx++) {
                        uvec4 f = texelFetch(cells, clamp(at + ivec2(dx, -k), ivec2(0), last), 0);
                        if (f.r == raw.r && (f.a >> 4u) != 0u) churn += 1.0;
                    }
                }
                cell.rgb = mix(cell.rgb, vec3(0.9, 0.95, 1.0), min(churn / 3.0, 1.0) * ${WAVES.foam.toFixed(2)});
            }
        }
        // still water is alive: glints run slowly along its top, and a faint shimmer just under it
        if ((mode & 64u) == 0u && over < 4) {
            float x = float(at.x);
            float run = sin(x * 0.11 + time * 1.3) * sin(x * 0.037 - time * 0.6 + 1.7);
            float glint = over < 2 ? max(run, 0.0) * ${WATER_LIGHT.glint.toFixed(2)} / float(over + 1) : run * ${WATER_LIGHT.shimmer.toFixed(2)} / float(over);
            cell.rgb = clamp(cell.rgb + vec3(0.55, 0.75, 1.0) * glint, 0.0, 1.0);
        }
    }
    // a grain or a block with more of the world over it is a little darker: piles and walls have depth
    if ((mode & 14u) == 0u && cell.a > 0.5 && depth > 3) {
        float over = 0.0;
        for (int k = 0; k < 4; k++) {
            int up = 2 << k;
            if (at.y - up >= 0 && texelFetch(cells, ivec2(at.x, at.y - up), 0).r != 0u) over += 1.0;
        }
        cell.rgb *= 1.0 - ${DEPTH.buried.toFixed(3)} * over;
    }
    if ((mode & 16u) != 0u && (raw.a >> 4u) != 0u) {
        // spray: paler the faster it falls, and only as far as it is loose: a drop with air all round
        // it is spray, the edge of a falling body is flecked with it, and the inside of one is water
        ivec2 last = textureSize(cells, 0) - 1;
        float loose = 0.0;
        for (int k = 0; k < 4; k++) {
            ivec2 beside = at + ivec2(k == 0 ? -1 : k == 1 ? 1 : 0, k == 2 ? -1 : k == 3 ? 1 : 0);
            if (texelFetch(cells, clamp(beside, ivec2(0), last), 0).r != raw.r) loose += 0.5;
        }
        float fast = min(float(raw.a >> 4u) / ${FOAM.speed.toFixed(1)}, 1.0);
        // falling, it is a smooth stream: its grain is all but gone, so it does not read as grains
        cell.rgb = mix(cell.rgb, texelFetch(colors, ivec2(int(raw.r), 0), 0).rgb * 1.12, 0.75);
        // and about to land in still water, it churns white
        float into = 0.0;
        for (int k = 1; k <= 4; k++) {
            uvec4 f = texelFetch(cells, clamp(at + ivec2(0, k), ivec2(0), last), 0);
            if (f.r == raw.r && (f.a >> 4u) == 0u) { into = 1.0 - float(k - 1) / 4.0; break; }
            if (f.r != raw.r) break;
        }
        cell.rgb = mix(cell.rgb, vec3(0.9, 0.95, 1.0), into * ${WAVES.foam.toFixed(2)});
        cell.rgb = mix(cell.rgb, vec3(0.86, 0.93, 1.0), fast * min(loose, 1.0) * ${FOAM.pale.toFixed(2)});
    }
    if ((mode & 64u) != 0u) cell.rgb = sheen(cell.rgb, raw, at, true);
    vec4 sharp = vec4(cell.rgb * cell.a, cell.a);
    // a soft cell is fainter itself, the rest of it in the haze around it; strong enough that a wisp of
    // steam reads as light and not as a grey grain
    if ((mode & 4u) != 0u) sharp *= (mode & 2u) != 0u ? ${FLAME.sharp.toFixed(2)} : (mode & 32u) != 0u ? ${FADE_SHARP.toFixed(2)} : ${SOFT_SHARP.toFixed(2)};
    return sharp;
}
void main() {
    vec2 inside = (gl_FragCoord.xy - origin) / scale;
    // past the grid's edges nothing is drawn
    if (inside.x < 0.0 || inside.y < 0.0 || inside.x >= float(size.x) || inside.y >= float(size.y)) {
        color = vec4(0.0);
        return;
    }
    vec4 sharp;
    if (scale >= 1.0) {
        sharp = shade(kept(ivec2(int(inside.x), size.y - 1 - int(inside.y))), ${DEPTH.cells});
    } else {
        // cells smaller than a pixel: those a pixel covers are drawn together, so that a thread of water
        // one cell wide is a faint line and not a row of dots that comes and goes
        int n = min(int(ceil(1.0 / scale)), ${TOGETHER});
        // from the cell at the pixel's own corner, not its middle
        ivec2 first = ivec2(floor((gl_FragCoord.xy - 0.5 - origin) / scale + 0.001));
        vec4 sum = vec4(0.0);
        float count = 0.0;
        for (int dy = 0; dy < ${TOGETHER}; dy++) {
            for (int dx = 0; dx < ${TOGETHER}; dx++) {
                ivec2 at = first + ivec2(dx, dy);
                if (dx >= n || dy >= n || at.x < 0 || at.y < 0 || at.x >= size.x || at.y >= size.y) continue;
                sum += shade(kept(ivec2(at.x, size.y - 1 - at.y)), 3);
                count += 1.0;
            }
        }
        sharp = sum / max(count, 1.0);
        giving /= max(count, 1.0);
        melted /= max(count, 1.0);
    }
    // the same point among the cells as they are kept, which the pictures of light and haze follow,
    // counted up from the bottom as they are
    vec2 seen = vec2(inside.x, float(size.y) - inside.y);
    vec2 held = turn == 1 ? vec2(seen.y, float(size.x) - seen.x) : turn == 2 ? vec2(float(size.x) - seen.x, float(size.y) - seen.y) : turn == 3 ? vec2(float(size.y) - seen.y, seen.x) : seen;
    vec2 uv = vec2(held.x, float(turn == 1 || turn == 3 ? size.x : size.y) - held.y) / grid;
    vec4 haze = texture(soft, uv);
    // thin haze is brought up, so that scattered cells of a gas are a wisp and not grains
    if (haze.a > 0.001) haze *= (1.0 - exp(-${HAZE.thick.toFixed(1)} * haze.a)) / haze.a;
    vec4 out4 = sharp + haze * (1.0 - sharp.a);
    if (glow > 0.0) {
        // The body of a fire: how strong the gathered flames are here and below here (toward the ground
        // as the cells are kept), drawn out upward as tongues (\`TONGUE\`); colored by that strength.
        float body = texture(light, uv).a;
        float f = clamp(body * ${FLAME.gain.toFixed(2)}, 0.0, 1.0);
        if (f > 0.02) {
            vec3 fire = f < 0.3 ? mix(vec3(0.50, 0.05, 0.02), vec3(1.0, 0.36, 0.05), f / 0.3) : f < 0.65 ? mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.80, 0.22), (f - 0.3) / 0.35) : mix(vec3(1.0, 0.80, 0.22), vec3(1.0, 0.97, 0.82), (f - 0.65) / 0.35);
            float cover = smoothstep(${FLAME.from.toFixed(2)}, ${FLAME.full.toFixed(2)}, f) * (1.0 - ${(1 - FLAME.over).toFixed(2)} * out4.a);
            out4 = vec4(mix(out4.rgb, fire, cover), max(out4.a, cover));
        }
    }
    // the light falls on the grains near fire and lava, and glows more strongly in the air round them
    // (on a cell that gives the light itself, less of it, so lava shows its own color and grain and is
    // not washed out to one flat glare)
    // Shadows: from here toward where the light comes from (up the slope of the light gathered from fire
    // and lava), a few steps; where a solid, a grain or a liquid stands in the way, the light is mostly
    // blocked, so a wall throws a shadow away from a fire. Only as the cells are kept, not turned.
    float shadow = 1.0;
    vec3 near = texture(light, uv).rgb, wide = texture(far, uv).rgb;
    // only where there is light enough to shade: most of the picture has none, and is spared the looks
    if (glow > 0.0 && turn == 0 && max(max(near.r, wide.r), max(near.g, wide.g)) > ${SHADOW.least.toFixed(3)}) {
        vec2 across = vec2(${SHADOW.step.toFixed(1)}, 0.0) / grid, down = vec2(0.0, ${SHADOW.step.toFixed(1)}) / grid;
        // near and far light together, so a shadow falls as far as the light reaches
        vec3 one = vec3(1.0);
        float lx = dot(texture(light, uv + across).rgb - texture(light, uv - across).rgb + texture(far, uv + across * 4.0).rgb - texture(far, uv - across * 4.0).rgb, one);
        float ly = dot(texture(light, uv + down).rgb - texture(light, uv - down).rgb + texture(far, uv + down * 4.0).rgb - texture(far, uv - down * 4.0).rgb, one);
        if (abs(lx) + abs(ly) > ${SHADOW.slope.toFixed(4)}) {
            vec2 toward = normalize(vec2(lx, ly));
            float blocked = 0.0;
            for (int k = 1; k <= ${SHADOW.steps}; k++) {
                vec2 p = inside + toward * float(k) * ${SHADOW.step.toFixed(1)};
                if (p.x < 0.0 || p.y < 0.0 || p.x >= float(size.x) || p.y >= float(size.y)) break;
                uint m;
                vec4 c = colorOf(texelFetch(cells, kept(ivec2(int(p.x), size.y - 1 - int(p.y))), 0), m);
                if (c.a > 0.5 && (m & 6u) == 0u) blocked += 1.0;
                if (blocked >= 2.0) break;
            }
            shadow = 1.0 - ${SHADOW.strength.toFixed(2)} * min(blocked / 2.0, 1.0);
        }
    }
    vec3 lit = texture(light, uv).rgb * glow * shadow * (1.0 + ${GLOW_AIR.toFixed(2)} * (1.0 - sharp.a)) * (1.0 - ${SELF_LIT.toFixed(2)} * giving);
    // and, far wider and fainter, on everything round a fire
    lit += texture(far, uv).rgb * glow * ${HALO.strength.toFixed(2)} * (0.4 + 0.6 * shadow);
    out4.rgb = min(out4.rgb + lit * (1.0 - melted), 1.0);
    // light over empty cells is kept a color the page can blend: as opaque as it is bright
    out4.a = max(out4.a, max(out4.r, max(out4.g, out4.b)));
    color = out4;
}`;

/** How many samples the blur takes each way, the middle one counted: 1 and 3 pairs of texels, each pair read as one. */
const TAPS = 4;

/** A grid of cells on `canvas`, or undefined where the browser has no WebGL 2. */
export function cells(canvas: HTMLCanvasElement | OffscreenCanvas): Cells | undefined {
    const g = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true });
    if (!g) return undefined;
    const shader = (kind: number, source: string) => {
        const made = g.createShader(kind)!;
        g.shaderSource(made, source);
        g.compileShader(made);
        if (!g.getShaderParameter(made, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(made) ?? "a shader did not compile");
        return made;
    };
    const vertex = shader(g.VERTEX_SHADER, VERTEX);
    const program = (fragment: string) => {
        const made = g.createProgram();
        g.attachShader(made, vertex);
        g.attachShader(made, shader(g.FRAGMENT_SHADER, fragment));
        g.linkProgram(made);
        if (!g.getProgramParameter(made, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(made) ?? "the shaders did not link");
        const where = new Map<string, WebGLUniformLocation | null>();
        return { made, at: (name: string) => (where.has(name) ? where.get(name)! : where.set(name, g.getUniformLocation(made, name)).get(name)!) };
    };
    const drawn = program(FRAGMENT);
    const gather = program(GATHER);
    const blur = program(BLUR(TAPS));
    const { offsets, weights } = blurred(2 * (TAPS - 1), 2.6);
    const empty = g.createVertexArray();

    const texture = (unit: number, smooth = false) => {
        const made = g.createTexture();
        g.activeTexture(g.TEXTURE0 + unit);
        g.bindTexture(g.TEXTURE_2D, made);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, smooth ? g.LINEAR : g.NEAREST);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, smooth ? g.LINEAR : g.NEAREST);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
        return made;
    };
    const colors = texture(1);
    g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, 256, 3);
    let grid: WebGLTexture | undefined;
    let at: Place = { columns: 0, rows: 0, scale: 1, left: 0, top: 0 };
    /** The grid as it is kept: as wide as it is seen high when it is a quarter or three turned. */
    const kept = (of = at) => ((of.turn ?? 0) % 2 ? { columns: of.rows, rows: of.columns } : { columns: of.columns, rows: of.rows });
    /** Whether any kind of cell gives light or is soft, so that the half-sized pictures are worth making. */
    let effects = false;
    /** Something besides the cells changed since the canvas was last drawn. */
    let stale = true;
    /** Frames drawn with nothing changed, for what moves on its own (`LIVING_EVERY`). */
    let idle = 0;

    /** Two pairs of half-sized pictures, light and haze, the blur going from one pair to the other and back. */
    interface Pair {
        light: WebGLTexture;
        soft: WebGLTexture;
        frame: WebGLFramebuffer;
    }
    let pairs: [Pair, Pair] | undefined;
    /** Two more pairs, smaller again, for the wide halo. */
    let fars: [Pair, Pair] | undefined;
    const half = () => [Math.max(1, Math.ceil(kept().columns / 2)), Math.max(1, Math.ceil(kept().rows / 2))] as const;
    const small = () => [Math.max(1, Math.ceil(half()[0] / HALO.smaller)), Math.max(1, Math.ceil(half()[1] / HALO.smaller))] as const;
    const makePairs = () => {
        for (const pair of [...(pairs ?? []), ...(fars ?? [])]) {
            g.deleteTexture(pair.light);
            g.deleteTexture(pair.soft);
            g.deleteFramebuffer(pair.frame);
        }
        let [wide, high] = half();
        const one = (): Pair => {
            const light = texture(2, true);
            g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, wide, high);
            const soft = texture(2, true);
            g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, wide, high);
            const frame = g.createFramebuffer();
            g.bindFramebuffer(g.FRAMEBUFFER, frame);
            g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, light, 0);
            g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, soft, 0);
            g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
            g.bindFramebuffer(g.FRAMEBUFFER, null);
            return { light, soft, frame };
        };
        pairs = [one(), one()];
        [wide, high] = small();
        fars = [one(), one()];
    };
    const bind = (unit: number, made: WebGLTexture) => {
        g.activeTexture(g.TEXTURE0 + unit);
        g.bindTexture(g.TEXTURE_2D, made);
    };

    /** Sends rows `from` to `to` of the cells to the graphics card, all their columns or those from `left` to `right`. */
    const send: Cells["send"] = (bytes, stride, border, from, to, left = 0, right = Infinity) => {
        if (!grid) return;
        from = Math.max(0, from);
        to = Math.min(kept().rows - 1, to);
        left = Math.max(0, left);
        right = Math.min(kept().columns - 1, right);
        if (to < from || right < left) return;
        stale = true;
        // read straight out of `bytes`, a row at a time with its frame stepped over
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, grid);
        g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
        g.pixelStorei(g.UNPACK_ROW_LENGTH, stride);
        g.pixelStorei(g.UNPACK_SKIP_PIXELS, border + left);
        g.pixelStorei(g.UNPACK_SKIP_ROWS, border + from);
        g.texSubImage2D(g.TEXTURE_2D, 0, left, from, right - left + 1, to - from + 1, g.RGBA_INTEGER, g.UNSIGNED_BYTE, bytes);
    };

    return {
        palette(bytes) {
            g.activeTexture(g.TEXTURE1);
            g.bindTexture(g.TEXTURE_2D, colors);
            g.pixelStorei(g.UNPACK_ROW_LENGTH, 0);
            g.pixelStorei(g.UNPACK_SKIP_PIXELS, 0);
            g.pixelStorei(g.UNPACK_SKIP_ROWS, 0);
            g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 256, Math.min(3, Math.floor(bytes.length / 1024)), g.RGBA, g.UNSIGNED_BYTE, bytes);
            effects = false;
            for (let k = 0; k < 256; k++) effects ||= (bytes[1024 + k * 4 + 3]! & (LIGHT | SOFT)) !== 0;
            stale = true;
        },
        place(next) {
            const resized = !grid || kept(next).columns !== kept().columns || kept(next).rows !== kept().rows;
            at = next;
            if (resized) {
                if (grid) g.deleteTexture(grid);
                grid = texture(0);
                g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8UI, kept().columns, kept().rows);
                makePairs();
            }
            stale = true;
        },
        send,
        living: false,
        draw(bytes, stride, border, from, to) {
            if (!grid || !pairs || !fars) return;
            send(bytes, stride, border, from, to);
            // what moves on its own (oil's sheen, lava's shimmer, water's glints) is drawn again every
            // `LIVING_EVERY`th frame when nothing else changed: slow as it moves, that is smooth enough, and
            // drawing the whole picture every frame for it alone made a still world cost as much as a busy one
            if (!stale && (!this.living || ++idle % LIVING_EVERY !== 0)) return;
            const changed = stale;
            stale = false;
            g.bindVertexArray(empty);
            bind(0, grid);
            bind(1, colors);
            const [wide, high] = half();
            if (effects && changed) {
                // The light and the haze, gathered at half size, then blurred across and down, and the
                // blurred light across and down again at the halo's size: only over the part of the grid
                // the canvas shows and as far round it as the halo reaches, which in a grid far larger
                // than its canvas is a small part of it.
                // the columns and rows the canvas shows, as seen, then where those lie among the cells as kept
                const [sx0, sx1, sy0, sy1] = [-at.left / at.scale, (canvas.width - at.left) / at.scale, -at.top / at.scale, (canvas.height - at.top) / at.scale];
                const turn = at.turn ?? 0;
                const [kx0, kx1, ky0, ky1] = turn === 1 ? [sy0, sy1, at.columns - sx1, at.columns - sx0] : turn === 2 ? [at.columns - sx1, at.columns - sx0, at.rows - sy1, at.rows - sy0] : turn === 3 ? [at.rows - sy1, at.rows - sy0, sx0, sx1] : [sx0, sx1, sy0, sy1];
                const cut = (smaller: number, width: number, height: number) => {
                    const [x0, x1] = [Math.floor((kx0 - REACH) / smaller), Math.ceil((kx1 + REACH) / smaller)];
                    // rows are counted from the top in the grid and from the bottom in these pictures
                    const [y0, y1] = [Math.floor((kept().rows - ky1 - REACH) / smaller), Math.ceil((kept().rows - ky0 + REACH) / smaller)];
                    const [left, bottom] = [Math.max(0, x0), Math.max(0, y0)];
                    g.scissor(left, bottom, Math.max(0, Math.min(width, x1) - left), Math.max(0, Math.min(height, y1) - bottom));
                };
                g.enable(g.SCISSOR_TEST);
                g.viewport(0, 0, wide, high);
                cut(2, wide, high);
                g.bindFramebuffer(g.FRAMEBUFFER, pairs[0].frame);
                g.useProgram(gather.made);
                g.uniform1i(gather.at("cells"), 0);
                g.uniform1i(gather.at("colors"), 1);
                g.uniform2i(gather.at("size"), kept().columns, kept().rows);
                g.drawArrays(g.TRIANGLES, 0, 3);
                g.useProgram(blur.made);
                g.uniform1i(blur.at("cells"), 0);
                g.uniform1i(blur.at("colors"), 1);
                g.uniform2i(blur.at("size"), kept().columns, kept().rows);
                g.uniform1i(blur.at("light"), 2);
                g.uniform1i(blur.at("soft"), 3);
                g.uniform1fv(blur.at("offsets"), offsets);
                g.uniform1fv(blur.at("weights"), weights);
                const [less, lower] = small();
                for (const [source, target, way, size, smaller, tongues] of [[pairs[0], pairs[1], [1, 0], [wide, high], 2, 1], [pairs[1], pairs[0], [0, 1], [wide, high], 2, 1], [pairs[0], fars[1], [HALO.spread, 0], [less, lower], 2 * HALO.smaller, 0], [fars[1], fars[0], [0, HALO.spread], [less, lower], 2 * HALO.smaller, 0], [fars[0], fars[1], [HALO.spread, 0], [less, lower], 2 * HALO.smaller, 0], [fars[1], fars[0], [0, HALO.spread], [less, lower], 2 * HALO.smaller, 0]] as const) {
                    g.viewport(0, 0, size[0], size[1]);
                    cut(smaller, size[0], size[1]);
                    g.bindFramebuffer(g.FRAMEBUFFER, target.frame);
                    bind(2, source.light);
                    bind(3, source.soft);
                    g.uniform2f(blur.at("step"), way[0], way[1]);
                    g.uniform2f(blur.at("target"), size[0], size[1]);
                    g.uniform1i(blur.at("tongues"), tongues);
                    g.drawArrays(g.TRIANGLES, 0, 3);
                }
                g.bindFramebuffer(g.FRAMEBUFFER, null);
                g.disable(g.SCISSOR_TEST);
            }
            g.viewport(0, 0, canvas.width, canvas.height);
            g.clearColor(0, 0, 0, 0);
            g.clear(g.COLOR_BUFFER_BIT);
            g.useProgram(drawn.made);
            g.uniform1i(drawn.at("cells"), 0);
            g.uniform1i(drawn.at("colors"), 1);
            g.uniform1i(drawn.at("light"), 2);
            g.uniform1i(drawn.at("soft"), 3);
            g.uniform2f(drawn.at("origin"), at.left, canvas.height - at.top - at.rows * at.scale);
            g.uniform1f(drawn.at("scale"), at.scale);
            g.uniform2i(drawn.at("size"), at.columns, at.rows);
            g.uniform1i(drawn.at("turn"), at.turn ?? 0);
            // the half-sized pictures cover a whole number of texels, a cell more than the grid when it is odd
            g.uniform2f(drawn.at("grid"), wide * 2, high * 2);
            g.uniform1i(drawn.at("far"), 4);
            g.uniform1f(drawn.at("glow"), effects ? 1 : 0);
            // seconds, kept small so a float holds them finely
            g.uniform1f(drawn.at("time"), (performance.now() / 1000) % 3600);
            bind(0, grid);
            bind(1, colors);
            bind(2, pairs[0].light);
            bind(3, pairs[0].soft);
            bind(4, fars[0].light);
            g.drawArrays(g.TRIANGLES, 0, 3);
        },
        dispose() {
            if (grid) g.deleteTexture(grid);
            for (const pair of [...(pairs ?? []), ...(fars ?? [])]) {
                g.deleteTexture(pair.light);
                g.deleteTexture(pair.soft);
                g.deleteFramebuffer(pair.frame);
            }
            g.deleteTexture(colors);
            for (const one of [drawn, gather, blur]) g.deleteProgram(one.made);
            g.deleteVertexArray(empty);
        },
    };
}
