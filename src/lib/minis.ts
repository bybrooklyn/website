// The minis, in the order they are listed.
import { getCollection, type CollectionEntry } from "astro:content";
import { visible } from "./drafts";

export type Mini = CollectionEntry<"minis">;

/** In the order set by each mini's `order`. Drafts are left out of production builds, and hidden minis out of every build. */
/** Where a mini is opened: the page of its own, if it has one, and otherwise its page under /minis/. */
export const miniPage = (mini: Mini): string => mini.data.opens ?? `/minis/${mini.id}/`;

export async function getMinis(): Promise<Mini[]> {
    const minis = await getCollection("minis", (mini) => visible(mini) && !mini.data.hidden);
    return minis.sort((a, b) => a.data.order - b.data.order);
}
