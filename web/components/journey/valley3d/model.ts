/* The valley modelled in Blender (scripts/valley3d/build.py). On its own so a build can swap how it is fetched. */
export async function modelBytes(): Promise<ArrayBuffer> {
  const res = await fetch("/journey/valley.glb");
  if (!res.ok) throw new Error(`valley.glb: ${res.status}`);
  return res.arrayBuffer();
}
