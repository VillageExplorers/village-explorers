import * as THREE from "three";

/*
  Everyone in the valley is alive while they stay where they are: they breathe,
  look about, blink, turn the hot dogs and write. Each moving part hangs from a
  joint that people.py put in the model (JOINTS).
*/
export type Joint = { of: string; name: string; up: string | null; at: [number, number, number]; turn: number; axis?: [number, number, number] };

const smooth = (x: number) => x * x * (3 - 2 * x);
const dice = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
/** Looks at one thing for a while, then at another: -1 to 1, a new pick every `every` seconds. */
const glance = (clock: number, seed: number, every: number) => {
  const s = clock / every + seed * 7.3, k = Math.floor(s), pick = (n: number) => dice(n + seed * 31.7) * 2 - 1;
  return pick(k) + (pick(k + 1) - pick(k)) * smooth(Math.min(1, (s - k) * every * 1.3));
};

export function createFolk(joints: Joint[], single: (name: string) => THREE.Object3D) {
  const turns = new Map<string, THREE.Group>();

  /** Hangs the moving parts of `model` on it. */
  const dress = (model: THREE.Object3D, of: string) => {
    const rest = new Map<string, THREE.Matrix4>(), one = new THREE.Vector3(1, 1, 1);
    for (const j of joints.filter((j) => j.of === of)) {
      const q = new THREE.Quaternion();
      if (j.axis) q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(j.axis[0], j.axis[2], -j.axis[1]));
      else q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), j.turn);
      const here = new THREE.Matrix4().compose(new THREE.Vector3(j.at[0], j.at[2], -j.at[1]), q, one);
      rest.set(j.name, here);
      const holder = new THREE.Group(), turn = new THREE.Group(), body = single(`${of}_${j.name}`);
      (j.up ? new THREE.Matrix4().copy(rest.get(j.up)!).invert().multiply(here) : here.clone()).decompose(holder.position, holder.quaternion, holder.scale);
      here.clone().invert().decompose(body.position, body.quaternion, body.scale);
      turn.add(body);
      holder.add(turn);
      (j.up ? turns.get(`${of}_${j.up}`)! : model).add(holder);
      turns.set(`${of}_${j.name}`, turn);
    }
    return model;
  };

  const set = (name: string, x: number, y: number, z = 0) => turns.get(name)?.rotation.set(x, y, z);
  const blink = (name: string, clock: number, seed: number) => {
    const lids = turns.get(name), s = clock / 3.4 + seed * 5.1, k = Math.floor(s);
    if (lids) lids.visible = Math.abs((s - k) * 3.4 - 0.4 - dice(k + seed) * 2.4) < 0.07;
  };

  return {
    dress,
    turn: (name: string) => turns.get(name),
    /** Everyone as they were made, for working out where the camera goes. */
    still: () => turns.forEach((t, name) => {
      t.rotation.set(0, 0, 0);
      if (name.endsWith("lids")) t.visible = false;
    }),
    /** `card` is 1 while the camera reads the dinner card, which must not move then. */
    fire(clock: number, card: number) {
      ["boy", "girl", "gran", "mum"].forEach((who, i) => {
        const p = `campers_${who}_`, a = clock + i * 2.7, child = i < 2, lively = child ? 1.7 : 1, calm = who === "mum" ? 1 - card : 1;
        set(`${p}up`, 0.011 * Math.sin(a * 1.3) * calm, 0.02 * Math.sin(a * 0.31) * lively * calm, 0.014 * Math.sin(a * 0.47) * lively * calm);
        set(`${p}head`, -0.06 + 0.1 * glance(clock, i + 1.3, 3.1) + 0.02 * Math.sin(a * 2.1), 0.42 * glance(clock, i + 0.4, 4.2) * lively ** 0.4, 0.07 * glance(clock, i + 2.2, 5.1));
        blink(`${p}lids`, clock, i + 1);
        set(`${p}arms`, (0.036 * Math.sin(a * 0.9) + 0.022 * Math.sin(a * 0.37)) * calm, 0.032 * Math.sin(a * 0.53) * lively * calm);
        if (child) {
          // Feet off the ground: one swings, then the other, then neither for a bit.
          const swing = 0.16 + 0.14 * glance(clock, i + 3.6, 3.7);
          set(`${p}shinr`, swing * (1 + Math.sin(a * 3.1)), 0);
          set(`${p}shinl`, swing * (1 - Math.sin(a * 3.1)), 0);
        }
        // Turning the hot dog so that it browns all round.
        set(`${p}stick`, 0, 0, 1.5 * Math.sin(a * 0.6) + 0.5 * Math.sin(a * 0.23));
      });
    },
    writer(clock: number) {
      // Along the line, then back to the start of the next with the pencil off the page.
      const s = (clock * 0.17) % 1, back = s > 0.86 ? smooth((s - 0.86) / 0.14) : 0, line = s > 0.86 ? 1 - back : s / 0.86;
      const lift = Math.sin(Math.PI * back), busy = 1 - Math.min(1, lift * 4);
      set("writer_arms", 0.022 * lift + 0.0035 * Math.sin(clock * 13) * busy, -0.055 * (line - 0.5) + 0.006 * Math.sin(clock * 9.1) * busy);
      // Eyes on the page, and up now and then to think.
      const k = (clock % 11) / 11, up = k > 0.74 ? Math.sin(Math.PI * ((k - 0.74) / 0.26)) ** 0.6 : 0;
      set("writer_up", 0.008 * Math.sin(clock * 1.3), 0, 0.004 * Math.sin(clock * 0.5));
      set("writer_head", -0.2 + 0.24 * up, (-0.07 - 0.09 * (line - 0.5)) * (1 - up) + 0.4 * up * (Math.floor(clock / 11) % 2 ? 1 : -1), 0.05 * Math.sin(clock * 0.4));
      blink("writer_lids", clock, 9);
    },
    /** `reading` is 1 while the grown-up has the journal or the phone out. */
    walkers(clock: number, reading: number) {
      const down = 0.5 + 0.5 * glance(clock, 3.7, 4.6);
      set("grownup_head", -0.05 - 0.16 * reading - 0.1 * down * (1 - reading) + 0.015 * Math.sin(clock * 1.1), 0.2 * reading + (0.12 - 0.62 * down) * (1 - reading), 0.03 * Math.sin(clock * 0.7));
      set("child_head", 0.05 + 0.12 * glance(clock, 6.1, 2.6), 0.5 * glance(clock, 5.2, 3.3), 0.09 * glance(clock, 8.4, 3.9));
    },
  };
}
