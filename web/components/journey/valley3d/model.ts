/* The files of the 3D world (scripts/valley3d). On its own so a build can swap how they are fetched. */

/** Browsers keep these for good; the stamp changes when any of them does (next.config.ts). */
export const file = (name: string) => `/journey/${name}?v=${process.env.NEXT_PUBLIC_JOURNEY_STAMP}`;
export async function modelBytes(): Promise<ArrayBuffer> {
  const res = await fetch(file("valley.glb"));
  if (!res.ok) throw new Error(`valley.glb: ${res.status}`);
  return res.arrayBuffer();
}
export const cloudUrl = (n: 1 | 2 | 3 | 4) => file(`cloud-${n}.webp`);
/** Handwriting for the journal and the notebook: Caveat, under the SIL Open Font License (hand-LICENSE.txt). */
export const handUrl = () => file("hand.woff2");
