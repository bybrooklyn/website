// What the scripts in this folder share: where the repo is, and how to read
// the content files.

import { readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

export const root = resolve(new URL("..", import.meta.url).pathname);

/** A path inside the repo. */
export const at = (...parts: string[]) => join(root, ...parts);

/**
 * A path inside a package, the package found the way an import finds it: a git worktree inside the
 * repo has no packages of its own and takes the repo's, where a path from the worktree's own root
 * found nothing and its build and its model tests failed.
 */
export function packageAt(name: string, ...parts: string[]): string {
    const entry = createRequire(import.meta.url).resolve(name);
    const marker = `/node_modules/${name}/`;
    return join(entry.slice(0, entry.lastIndexOf(marker) + marker.length), ...parts);
}

/**
 * The files of ONNX Runtime the site serves under /ort/, by the names it serves them (core/onnx.ts asks
 * for them). The two JavaScript entries are the WebAssembly-only one (ort.wasm.min.mjs) and the one with
 * WebGPU (ort.min.mjs); each is paired with the .wasm file and glue it loads, so a browser downloads only
 * the pair it can use. The WebGPU .wasm is over the 25 MiB Cloudflare Pages takes for one file, so it is
 * served gzipped and the page unpacks it.
 */
export const ORT = ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm", "ort.min.mjs", "ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm.gz"];
const ortKept = new Map<string, Buffer<ArrayBuffer>>();

/** One of those files as it is served: its bytes and its type, or undefined for any other name. */
export function ortFile(name: string): { body: Buffer<ArrayBuffer>; type: string } | undefined {
    if (!ORT.includes(name)) return undefined;
    let body = ortKept.get(name);
    if (!body) {
        const raw = readFileSync(packageAt("onnxruntime-web", "dist", name.replace(/\.gz$/, "")));
        body = name.endsWith(".gz") ? gzipSync(raw, { level: 9 }) : raw;
        ortKept.set(name, body);
    }
    return { body, type: name.endsWith(".gz") ? "application/gzip" : name.endsWith(".wasm") ? "application/wasm" : "text/javascript" };
}

/** The same as an answer, for the servers the scripts and tests run. */
export function ortAnswer(name: string): Response | undefined {
    const file = ortFile(name);
    return file && new Response(file.body, { headers: { "Content-Type": file.type } });
}

/**
 * One `key: value` line from a file's frontmatter (the lines between the first two `---`), without
 * its quotes or a `# comment` after it. A line of the same shape in the text below is not read.
 */
export function frontmatter(source: string, key: string): string | undefined {
    const block = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(source)?.[1];
    const value = block === undefined ? undefined : new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(block)?.[1]?.trim();
    if (!value) return undefined;
    const quoted = /^(["'])(.*)\1(\s+#.*)?$/.exec(value);
    return quoted ? quoted[2] : value.replace(/\s+#.*$/, "");
}

export async function isDraft(path: string): Promise<boolean> {
    return frontmatter(await Bun.file(at(path)).text(), "draft") === "true";
}

/**
 * Writes a data file with one record to a line: each top-level entry on its own line, and each item
 * of a top-level list on its own. A change to one photo is then one changed line.
 */
export function writeJson(path: string | URL, value: object): Promise<number> {
    const entry = (item: unknown) => (Array.isArray(item) ? `[\n${item.map((one) => `        ${JSON.stringify(one)}`).join(",\n")}\n    ]` : JSON.stringify(item));
    return Bun.write(path, `{\n${Object.entries(value).map(([key, item]) => `    ${JSON.stringify(key)}: ${entry(item)}`).join(",\n")}\n}\n`);
}

/** The Markdown files in a folder, by name. */
export async function listMdx(folder: string): Promise<string[]> {
    const names = await readdir(at(folder)).catch(() => []);
    return names.filter((name) => /\.mdx?$/.test(name)).sort();
}

/** A file name without its extension. */
export const stem = (name: string) => name.replace(/\.\w+$/, "");

/** Text as it can appear in an address or a file name. */
export function slug(text: string): string {
    return text
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}
