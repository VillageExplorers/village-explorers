import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/*
  Something to play with at the end of the walk: wooden letter blocks that
  tumble out onto the grass by the signpost and hop when you tap them. The
  physics is Rapier, fetched only once the walk is under way. If it cannot
  run, the blocks simply lie there.
*/
const SIZE = 0.46;
/** Middle of the pile, in the scene's metres. */
const AT = [2.6, 1.55] as const;
const BLOCKS: [letter: string, colour: string, x: number, z: number][] = [
  ["E", "#d58b70", -0.55, 0.3],
  ["X", "#eac66b", 0.1, -0.35],
  ["P", "#7fa06d", 0.6, 0.35],
  ["L", "#6f9db0", 0.02, 0.45],
  ["O", "#d58b70", -0.35, -0.2],
  ["R", "#eac66b", 0.45, -0.1],
  ["E", "#7fa06d", 0.1, 0.15],
];

const face = (letter: string, colour: string, font: string) => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ecd2a2";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = colour;
  g.beginPath();
  g.roundRect(13, 13, 102, 102, 12);
  g.fill();
  g.fillStyle = "#fff8e6";
  g.font = `800 88px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(letter, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

const smudge = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 6, 32, 32, 32);
  r.addColorStop(0, "rgb(24 40 28 / 0.6)");
  r.addColorStop(1, "rgb(24 40 28 / 0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};

export function createBlocks(scene: THREE.Scene, land: THREE.Mesh, height: (x: number, z: number) => number, font: string) {
  const shape = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 3, 0.045);
  const shades: THREE.Mesh[] = [];
  const spot = new THREE.PlaneGeometry(SIZE * 2.1, SIZE * 2.1);
  const dark = new THREE.MeshBasicMaterial({ map: smudge(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -40 });
  const settle = () =>
    shades.forEach((s, i) => {
      const p = meshes[i].position, y = height(p.x, p.z);
      s.visible = meshes[i].visible;
      s.position.set(p.x - 0.06, y + 0.04, p.z + 0.02);
      s.scale.setScalar(Math.max(0.3, 1.15 - (p.y - y) * 0.35));
    });
  const meshes = BLOCKS.map(([letter, colour]) => {
    const mesh = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ map: face(letter, colour, font) }));
    mesh.receiveShadow = true;
    mesh.visible = false;
    // A soft shadow of its own, so the world's shadows need not be worked out again while it rolls.
    const shade = new THREE.Mesh(spot, dark);
    shade.rotation.x = -Math.PI / 2;
    shade.renderOrder = 4;
    shade.visible = false;
    scene.add(shade);
    shades.push(shade);
    scene.add(mesh);
    return mesh;
  });
  type Rapier = typeof import("@dimforge/rapier3d-compat");
  let world: InstanceType<Rapier["World"]> | null = null;
  let bodies: ReturnType<InstanceType<Rapier["World"]>["createRigidBody"]>[] = [];
  let state: "none" | "loading" | "ready" | "still" = "none";
  let out = false, spare = 0;

  const load = async () => {
    state = "loading";
    try {
      // It is a large file for a small pleasure: not over a slow connection.
      const speed = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
      if (speed && speed !== "4g") throw new Error("slow connection");
      const R = (await import("@dimforge/rapier3d-compat")).default;
      await R.init();
      world = new R.World({ x: 0, y: -9.8, z: 0 });
      // Only the ground around the pile.
      const pos = land.geometry.getAttribute("position"), idx = land.geometry.index!, v = new THREE.Vector3();
      land.updateMatrixWorld();
      const points: number[] = [], kept = new Map<number, number>(), tris: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(land.matrixWorld);
        if (Math.hypot(v.x - AT[0], v.z - AT[1]) > 10) continue;
        kept.set(i, points.length / 3);
        points.push(v.x, v.y, v.z);
      }
      for (let i = 0; i < idx.count; i += 3) {
        const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)].map((k) => kept.get(k));
        if (t.every((k) => k !== undefined)) tris.push(...(t as number[]));
      }
      const ground = world.createRigidBody(R.RigidBodyDesc.fixed());
      world.createCollider(R.ColliderDesc.trimesh(new Float32Array(points), new Uint32Array(tris)).setFriction(1.1), ground);
      // The signpost and the two explorers are in the way too.
      for (const [x, z, r] of [[2.6, -0.9, 0.2], [-0.2, 0.8, 0.5]]) world.createCollider(R.ColliderDesc.cylinder(1.5, r).setTranslation(x, height(x, z) + 1.5, z), ground);
      bodies = meshes.map(() => {
        const b = world!.createRigidBody(R.RigidBodyDesc.dynamic().setLinearDamping(0.25).setAngularDamping(0.5));
        world!.createCollider(R.ColliderDesc.roundCuboid(SIZE / 2 - 0.04, SIZE / 2 - 0.04, SIZE / 2 - 0.04, 0.04).setRestitution(0.38).setFriction(0.8).setDensity(1), b);
        b.setEnabled(false);
        return b;
      });
      state = "ready";
    } catch {
      state = "still";
    }
  };

  const drop = () => {
    out = true;
    meshes.forEach((m, i) => {
      const [, , dx, dz] = BLOCKS[i], x = AT[0] + dx, z = AT[1] + dz;
      m.visible = true;
      if (state === "still") {
        // No physics: in a loose pile.
        m.position.set(AT[0] + dx * 1.5, height(AT[0] + dx * 1.5, AT[1] + dz * 1.5) + SIZE / 2, AT[1] + dz * 1.5);
        m.rotation.y = i * 1.3;
        settle();
        return;
      }
      const b = bodies[i];
      b.setEnabled(true);
      b.setTranslation({ x, y: height(x, z) + 2.6 + i * 0.55, z }, true);
      b.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 1.1, i * 0.7, i * 1.9)), true);
      b.setLinvel({ x: -dx, y: 0, z: 0.3 - dz }, true);
      b.setAngvel({ x: 3 - i, y: i % 3, z: i - 3 }, true);
    });
  };

  const ray = new THREE.Raycaster();
  return {
    /** Returns true while something moves. */
    update(walk: number, dt: number) {
      if (walk > 0.35 && state === "none") void load();
      if (walk < 0.6 && out) {
        out = false;
        meshes.forEach((m) => (m.visible = false));
        settle();
        bodies.forEach((b) => b.setEnabled(false));
        return true;
      }
      if (walk > 0.84 && !out && (state === "ready" || state === "still")) {
        drop();
        return true;
      }
      if (!out || !world || bodies.every((b) => b.isSleeping())) return false;
      spare = Math.min(spare + dt, 0.06);
      while (spare > world.timestep) {
        world.step();
        spare -= world.timestep;
      }
      meshes.forEach((m, i) => {
        m.position.copy(bodies[i].translation());
        m.quaternion.copy(bodies[i].rotation());
      });
      settle();
      return true;
    },
    /** The block under this point of the window (-1 to 1 each way), if any. */
    at(x: number, y: number, camera: THREE.Camera) {
      if (!out || state !== "ready") return -1;
      ray.setFromCamera(new THREE.Vector2(x, y), camera);
      const hit = ray.intersectObjects(meshes, false)[0];
      return hit ? meshes.indexOf(hit.object as (typeof meshes)[number]) : -1;
    },
    hop(i: number) {
      const b = bodies[i], m = b.mass(), p = b.translation();
      const away = Math.sign(AT[0] - p.x) || 1;
      b.applyImpulse({ x: away * m * 0.6, y: m * 4.6, z: (AT[1] - p.z) * m * 0.5 }, true);
      b.applyTorqueImpulse({ x: m * 0.35 * SIZE, y: m * 0.2 * SIZE, z: -away * m * 0.4 * SIZE }, true);
    },
    stop: () => world?.free(),
  };
}
