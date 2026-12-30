/* The files of the 3D world (scripts/valley3d). On its own so a build can swap how they are fetched. */
export async function modelBytes(): Promise<ArrayBuffer> {
  const res = await fetch("/journey/valley.glb");
  if (!res.ok) throw new Error(`valley.glb: ${res.status}`);
  return res.arrayBuffer();
}
export const cloudUrl = (n: 1 | 2 | 3 | 4) => `/journey/cloud-${n}.webp`;
/** Handwriting for the journal and the notebook: Caveat, under the SIL Open Font License (hand-LICENSE.txt). */
export const handUrl = () => "/journey/hand.woff2";
