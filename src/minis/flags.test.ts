// The flags pride sand is poured in, held to: the trans flag in the colors of the site's name, the
// stripes of every flag fitting the engine's colors, and the row of colors laid out as `place` says.

import { expect, test } from "bun:test";
import { colorRow, FLAGS, MOST_STRIPES, place, rgb } from "./flags";

test("the trans flag is offered in the colors the site's name takes when pointed at", async () => {
    const css = await Bun.file(new URL("../styles/base.css", import.meta.url)).text();
    const name = /\.site-name:is\([^{]*\{([^}]*)\}/.exec(css)![1]!;
    for (const stripe of FLAGS.find((flag) => flag.name === "trans")!.stripes) expect(name.replace(/#fff\b/g, "#ffffff")).toContain(stripe);
    expect(FLAGS[0]!.name).toBe("rainbow");
});

test("every flag's stripes fit among the engine's colors, each where place says, in order", () => {
    const row = colorRow();
    const total = FLAGS.reduce((sum, flag) => sum + flag.stripes.length, 0);
    expect(total).toBeLessThanOrEqual(MOST_STRIPES);
    FLAGS.forEach((flag, index) => {
        const { first, count } = place(index);
        expect(count).toBe(flag.stripes.length);
        flag.stripes.forEach((stripe, k) => expect([...row.slice((first + k) * 4, (first + k) * 4 + 4)]).toEqual([...rgb(stripe), 255]));
    });
    expect(rgb("#5bcefa")).toEqual([91, 206, 250]);
});
