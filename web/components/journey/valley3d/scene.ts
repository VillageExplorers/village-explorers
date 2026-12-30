import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { createBlocks } from "./blocks";
import { createCrew } from "./crew";
import { clamp, evenly, ramp, smooth, track } from "./ease";
import { DAY, FILM, FOLLOW, FOLLOW_TALL, HOLD, SECTIONS, SHOTS, WALKERS, type Point, type Shot, type Stop } from "./film";
import { createFolk, type Joint } from "./folk";
import { createGround, type GroundData, type Line } from "./ground";
import { cloudUrl, handUrl } from "./model";
import { createPaint } from "./paint";
import { cover, faces, type Fonts, type Pose, type Surface, type Words } from "./stops";

/*
  The world of the homepage in 3D (modelled in scripts/valley3d): one long
  walk from the clouds to the lantern, filmed as film.ts says. The place is
  alive on its own as well: a breeze in the trees and the grass, the windmill,
  cloud shadows, birds, smoke, a fire.

  The sky is not drawn here: the canvas is clear above the hills and the page
  paints the sky behind it (journey.module.css). Loaded only when it can run
  well (stage.ts); without it the page is the drawn one.
*/
type Place = [x: number, y: number, z: number, turn: number, size: number];
type Board = { name: string; length: number; height: number; left: boolean; z: number; tilt: number };
type Layout = { joints: Joint[]; places: Record<string, Place[]>; ones: Record<string, Place>; road: Line; sides: Line[]; ground: GroundData; boards: Board[] };
export type Box = { x: number; y: number; w: number; h: number };
export type Script = { signs: string[]; words: Words; fonts: Omit<Fonts, "hand">; photos: HTMLImageElement[]; small: boolean; model: Promise<ArrayBuffer> };
/** Lets the page move between two pieces of work. */
const breathe = () => new Promise<void>((go) => setTimeout(go));

const SWAYS: Record<string, number> = { oak: 0.02, roundtree: 0.026, pine: 0.018, oak_near: 0.012, roundtree_near: 0.016, pine_near: 0.012, bush: 0.03, grass: 0.26, flower_clay: 0.2, flower_honey: 0.2, flower_cream: 0.2 };
/** Small things are only drawn this near, in metres. */
const NEAR: Record<string, number> = { grass: 46, flower_clay: 60, flower_honey: 60, flower_cream: 60, mushroom: 40, rock: 80 };
/** Swapped for a simpler model beyond this. */
const FAR: Record<string, number> = { cottage: 64, cottage_brown: 64 };
/** What only matters from nearby: not drawn beyond this. */
const REACH: Record<string, number> = { shelf: 40, table: 40, campers: 78, writer: 70, campfire: 90, blanket: 60, picnic: 70, garden: 60, notices: 110 };
const CHUNK = 24;
const HEAD = new THREE.Vector3(0, 1, 0);

const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

export async function createValley(canvas: HTMLCanvasElement, script: Script) {
  const { small } = script;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  const loader = new THREE.TextureLoader();
  // Without the handwriting the pages are written in the site's own type.
  const written = new FontFace("Explorer Hand", `url(${handUrl()})`).load().then((f) => (document.fonts.add(f), `"Explorer Hand", ${script.fonts.body}`), () => script.fonts.body);
  const [bytes, hand, ...clouds] = await Promise.all([script.model, written, ...([1, 2, 3, 4] as const).map((n) => loader.loadAsync(cloudUrl(n)))]);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, "");
  const layout: Layout = JSON.parse((gltf.scene.userData.valley ?? gltf.userData.valley) as string);
  const models = new Map<string, THREE.Mesh>();
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) models.set(o.name, o as THREE.Mesh);
  });

  const scene = new THREE.Scene();
  const haze = new THREE.Fog(DAY[0].haze, 52, 225);
  scene.fog = haze;
  const camera = new THREE.PerspectiveCamera(FILM.lens, 1, 0.3, 250);
  const fill = new THREE.HemisphereLight("#eaf3ff", "#a9bf80", 1.7);
  scene.add(fill);
  // One low sun from the right, a little behind: every trunk and hill has a bright and a dark side.
  const sun = new THREE.DirectionalLight("#ffe7b8", 2.5);
  sun.target.position.set(0, 0, -56);
  sun.position.set(78, 66, -18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 3072 : 4096, small ? 2048 : 3072);
  Object.assign(sun.shadow.camera, { left: -118, right: 118, top: 62, bottom: -62, near: 5, far: 210 });
  sun.shadow.bias = -0.0009;
  sun.shadow.normalBias = 0.09;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const lamp = new THREE.PointLight("#ffb45a", 0, 16, 1.6);
  scene.add(lamp);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Only what stands still casts a shadow, so shadows are worked out once (draw).
  renderer.shadowMap.autoUpdate = false;

  await breathe();
  const paint = createPaint();
  const ground = createGround(layout.ground, layout.road, layout.sides, paint);
  scene.add(ground.group);

  await breathe();

  // Models are packed small; back to metres, so the breeze and the grain of things can go by real size.
  const metres = new Map<string, THREE.BufferGeometry>();
  const shape = (name: string) => {
    if (!metres.has(name)) {
      const model = models.get(name)!, geometry = model.geometry, pos = geometry.getAttribute("position");
      const real = new Float32Array(pos.count * 3), v = new THREE.Vector3();
      model.updateMatrix();
      for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(model.matrix).toArray(real, i * 3);
      geometry.setAttribute("position", new THREE.BufferAttribute(real, 3));
      geometry.boundingBox = geometry.boundingSphere = null;
      metres.set(name, geometry);
    }
    return metres.get(name)!;
  };
  const single = (name: string, material?: THREE.Material, shadow = true) => {
    const geometry = shape(name);
    const mesh = new THREE.Mesh(geometry, material ?? paint.of(geometry, { windows: true }));
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    const g = new THREE.Group();
    g.add(mesh);
    return g;
  };
  const stand = (o: THREE.Object3D, [x, y, z, turn, size]: Place) => {
    o.position.set(x, z, -y);
    o.rotation.y = turn;
    o.scale.setScalar(size);
    scene.add(o);
    return o;
  };

  const folk = createFolk(layout.joints, (name) => single(name));

  /* ---------- trees, houses, grass ---------- */
  const dice = random(7);
  const lawn: Place[] = [];
  for (let ahead = -52; ahead < 156; ahead += small ? 0.3 : 0.17) {
    const at = ground.at(ahead), side = dice() < 0.5 ? -1 : 1;
    const x = at.x + side * (1.75 + dice() ** 1.7 * 9), z = at.z;
    // Not in the house, on the blanket or round the fire.
    if (ahead > 25 && ahead < 37 && Math.abs(x) < 5.6) continue;
    if (Math.hypot(x + 4.7, ahead - 45) < 3 || Math.hypot(x - 11, ahead - 73) < 3.4) continue;
    if (ground.offRoad(x, z) < 1.62) continue;
    lawn.push([x, ahead, ground.height(x, z) - 0.02, dice() * 6.3, 0.7 + dice() * 0.75]);
  }
  const places = { ...layout.places, grass: [...(layout.places.grass ?? []), ...lawn] };
  const near: { mesh: THREE.Object3D; z: number; reach: number; beyond?: boolean }[] = [];
  const dummy = new THREE.Object3D();
  for (const [name, all] of Object.entries(places)) {
    if (!models.has(name) || !all.length) continue;
    const geometry = shape(name), far = FAR[name] ? shape(`${name}_far`) : null;
    const material = paint.of(geometry, SWAYS[name] ? { sway: SWAYS[name] } : { windows: true });
    // In stretches along the walk, so what is behind the camera is not drawn.
    const stretches = new Map<number, Place[]>();
    for (const p of all) {
      const k = Math.floor(p[1] / CHUNK);
      stretches.set(k, [...(stretches.get(k) ?? []), p]);
    }
    for (const [k, list] of stretches) {
      for (const beyond of far ? [false, true] : [false]) {
        const many = new THREE.InstancedMesh(beyond ? far! : geometry, beyond ? paint.of(far!, { windows: true }) : material, list.length);
        list.forEach(([x, y, z, turn, size], i) => {
          dummy.position.set(x, z, -y);
          dummy.rotation.set(0, turn, 0);
          dummy.scale.setScalar(size);
          dummy.updateMatrix();
          many.setMatrixAt(i, dummy.matrix);
        });
        many.computeBoundingSphere();
        many.castShadow = !beyond && !/grass|flower|mushroom/.test(name);
        many.receiveShadow = true;
        scene.add(many);
        if (far) near.push({ mesh: many, z: -(k + 0.5) * CHUNK, reach: FAR[name], beyond });
        else if (NEAR[name]) near.push({ mesh: many, z: -(k + 0.5) * CHUNK, reach: NEAR[name] + CHUNK / 2 });
      }
    }
  }
  for (const [name, place] of Object.entries(layout.ones)) if (name !== "glow") {
    const o = stand(name === "campers" || name === "writer" ? folk.dress(single(name), name) : single(name), place);
    if (REACH[name]) near.push({ mesh: o, z: -place[1], reach: REACH[name] });
  }
  const flame = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2 });
  if (layout.ones.glow) stand(single("glow", flame, false), layout.ones.glow);

  const sails = new THREE.Group();
  const wheel = single("sails", undefined, false);
  wheel.position.set(0, 5.05, 1.62);
  sails.add(wheel);
  stand(sails, layout.ones.windmill);

  await breathe();

  /* ---------- the signpost, lettered with the page's own links ---------- */
  const [sx, sy, sz] = layout.ones.sign;
  const boards = layout.boards.map((b, i) => {
    const g = single(b.name);
    g.position.set(sx + 0.02, sz + b.z, -sy + 0.16);
    g.rotation.z = b.tilt * (b.left ? 1 : -1);
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = Math.round((512 * b.height) / (b.length - 0.3));
    const ink = c.getContext("2d")!;
    ink.fillStyle = "#fff6df";
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    const text = b.left ? `← ${script.signs[i]}` : `${script.signs[i]} →`;
    let size = c.height * 0.64;
    do ink.font = `800 ${(size -= 2)}px ${script.fonts.body}`;
    while (ink.measureText(text).width > 480);
    ink.fillText(text, 256, c.height * 0.53);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(b.length - 0.3, b.height), new THREE.MeshBasicMaterial({ map, transparent: true, fog: false }));
    face.position.set((b.left ? -1 : 1) * (b.length / 2 - 0.03), 0, 0.056);
    g.add(face);
    scene.add(g);
    return { ...b, g, rest: g.rotation.z, rock: 0 };
  });

  /* ---------- what the camera closes in on ---------- */
  const read = faces(script.words, { ...script.fonts, hand }, script.photos, small);
  await breathe();
  const crew = createCrew((name) => single(name, paint.of(shape(name)), false), read.journal, read.phone, folk);
  scene.add(crew.group);
  const fix = (o: THREE.Object3D, name: string, x: number, y: number, z: number, tilt = 0, turn = 0) => {
    // Given in the model's own frame: x across, y towards its back, z up.
    const holder = new THREE.Group();
    o.position.set(x, z, -y);
    o.rotation.set(tilt, turn, 0, "YXZ");
    holder.add(o);
    return stand(holder, layout.ones[name]);
  };
  fix(read.poster, "billboard", 0, -0.045, 4.3);
  fix(read.members, "notices", -1.375, -0.075, 1.72);
  fix(read.questions, "notices", 1.375, -0.075, 1.72);
  // On the writer's knees, tipped towards them (people.py, PAGE).
  fix(read.notebook, "writer", 0, 0.43, 0.655, -1.266);
  // The dinner card is held up by the one with the headscarf (people.py, round_the_fire).
  {
    const a = 0.95, mum = new THREE.Vector2(0, -1.75 + 0.5).rotateAround(new THREE.Vector2(), a);
    fix(read.card, "campers", mum.x, mum.y, 1.0, -0.16, a + Math.PI);
    // It moves with the arms that hold it.
    scene.updateMatrixWorld(true);
    folk.turn("campers_mum_arms")!.attach(read.card);
  }
  const flat = (name: string, x: number, y: number, z: number, tilt = 0) => {
    const o = new THREE.Object3D();
    fix(o, name, x, y, z, tilt);
    return o;
  };
  const surfaces: Partial<Record<Stop, Surface>> = {
    shelf: { on: flat("shelf", 0, -0.2, 1.42), w: 6.3, h: 2.7 },
    blanket: { on: flat("blanket", 0, 0, 0.06, -Math.PI / 2), w: 4.4, h: 3.2 },
    journal: { on: read.spread, w: 0.52, h: 0.355 },
    card: { on: read.dinner, w: 0.4, h: 0.3 },
    notebook: { on: read.page, w: 0.4, h: 0.27 },
    phone: { on: read.screen, w: 0.152, h: 0.3 },
    billboard: { on: read.poster, w: 5.9, h: 3.5 },
    members: { on: read.members, w: 2.34, h: 1.64 },
    questions: { on: read.questions, w: 2.34, h: 1.64 },
  };

  await breathe();
  const blocks = createBlocks(scene, ground.land, ground.height, script.fonts.body);

  /* ---------- birds, smoke, the fire, the clouds ---------- */
  const wing = new THREE.BufferGeometry();
  wing.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, -0.22, 0, 0, 0.26, 1, 0.08, 0.12]), 3));
  const feather = new THREE.MeshBasicMaterial({ color: "#4a6470", side: THREE.DoubleSide });
  const birds = Array.from({ length: 9 }, (_, i) => {
    const g = new THREE.Group();
    const l = new THREE.Mesh(wing, feather), r = new THREE.Mesh(wing, feather);
    l.scale.x = -1;
    g.add(l, r);
    g.scale.setScalar(0.75);
    scene.add(g);
    return { g, l, r, flock: i < 5 ? 0 : 1, i };
  });
  const ball = new THREE.IcosahedronGeometry(0.34, 2);
  const puff = (at: [number, number, number], k: number, tone: string, size: number) => {
    const m = new THREE.Mesh(ball, new THREE.MeshLambertMaterial({ color: tone, transparent: true, depthWrite: false }));
    scene.add(m);
    return { m, at, k, size };
  };
  const [hx, hy, hz] = layout.ones.house, [fx, fy, fz] = layout.ones.campfire;
  const puffs = [
    ...(layout.places.cottage ?? []).slice(0, 3).flatMap(([x, y, z, , size], c) => Array.from({ length: 5 }, (_, i) => puff([x + 0.8, z + 3.7 * size, -y - 0.3], i / 5 + c * 0.13, "#fffaf0", 1))),
    ...Array.from({ length: 6 }, (_, i) => puff([hx + 2.6, hz + 6.2, -hy - 1.6], i / 6, "#fffaf0", 1.3)),
    ...Array.from({ length: 5 }, (_, i) => puff([fx, fz + 1.2, -fy], i / 5, "#d8d3c6", 0.5)),
  ];
  const tear = Array.from({ length: 13 }, (_, k) => new THREE.Vector2(0.155 * Math.sin(Math.PI * (k / 12) ** 0.62) * (1 - (k / 12) ** 3 * 0.4), (k / 12) * 0.78));
  const tongues = Array.from({ length: 7 }, (_, i) => {
    const g = new THREE.LatheGeometry(tear, 18);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: ["#ffcf5a", "#ff9d3c", "#f2713a"][i % 3], transparent: true, opacity: 0.88, depthWrite: false }));
    const a = i * 2.4;
    m.position.set(fx + Math.cos(a) * 0.13 * (i ? 1 : 0), fz + 0.12, -fy + Math.sin(a) * 0.13 * (i ? 1 : 0));
    scene.add(m);
    return { m, i, tall: i ? 0.65 + ((i * 7) % 5) * 0.1 : 1.15 };
  });
  const throng = random(21);
  const many = small ? 13 : 19;
  // The last three wait along the foot of the window at the top of the page.
  const banks = Array.from({ length: many + 3 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: clouds[i % 4], transparent: true, depthWrite: false, fog: false }));
    clouds[i % 4].colorSpace = THREE.SRGBColorSpace;
    const side = i % 2 ? 1 : -1, wide = 26 + throng() * 20;
    m.scale.setScalar(wide);
    m.renderOrder = 10;
    scene.add(m);
    if (i >= many) return m.scale.setScalar(30), { m, side, wide: 30, x: [-15, 13, -1][i - many], up: null, away: [22, 26, 30][i - many] };
    return { m, side, wide, x: side * (3 + throng() * 17), up: 0.1 + (i / 19) * 0.78 * (small ? 19 / 13 : 1), away: 16 + throng() * 24 };
  });

  /* ---------- the film ---------- */
  const walkers = track(WALKERS.map(([t, d]) => ({ t, v: [d] })));
  const day = track(DAY.map((h) => {
    const c = (hex: string) => new THREE.Color(hex).toArray() as number[];
    return { t: h.t, v: [...c(h.sun), h.sunlight, ...c(h.sky), ...c(h.earth), h.fill, ...c(h.haze), h.lamps, h.day] };
  }));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3();
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const one: number[] = [0], one9: number[] = [], hour: number[] = [], seen: number[] = [];
  const along = (t: number) => walkers(t, one)[0];
  const post = (d: number) => {
    ground.at(d, crew.group.position);
    ground.at(d + 1, a).sub(crew.group.position);
    crew.group.rotation.set(0, Math.atan2(-a.x, -a.z), 0);
  };
  const where = ([x, h, ahead]: Point) => new THREE.Vector3(x, ground.height(x, -ahead) + h, -ahead);
  let W = 1, H = 1, tall = false, lens = FILM.lens as number;
  let camPath = track([{ t: 0, v: [0, 0, 0, 0, 0, 0, 0, 1, 0] }, { t: 1, v: [0, 0, 0, 0, 0, 0, 0, 1, 0] }]);

  // When the camera gets where: scroll time to film time, one piece for each walk between two stops.
  let pace: { from: number; to: number; at: (t: number) => number }[] = [];
  const paced = (t: number) => pace.find((p) => t > p.from && t < p.to)?.at(t) ?? t;

  const direct = () => {
    folk.still();
    scene.updateMatrixWorld(true);
    const clip = Math.max(camera.aspect, 0.4);
    const pose = (stop: Stop): Pose => {
      if (stop === "arrive") {
        const p = tall ? FILM.arriveTall : FILM.arrive;
        return { eye: new THREE.Vector3().fromArray(p.from), look: new THREE.Vector3().fromArray(p.look), up: HEAD };
      }
      if (stop === "lantern") return tall ? { eye: where([0.2, 2.2, 141]), look: where([0.9, 1.9, 151]), up: HEAD } : { eye: where([-0.7, 1.75, 144.2]), look: where([1.1, 1.75, 151]), up: HEAD };
      if (stop === "journal" || stop === "phone") {
        crew.still();
        post(along(SECTIONS.findIndex((s) => s.stop === stop)));
        crew.group.updateMatrixWorld(true);
      }
      return cover(surfaces[stop]!, clip, lens);
    };
    // Close behind them every bend of the road counts, so the camera keeps up with them between the shots too.
    const shots = !tall ? SHOTS : SHOTS.flatMap((s, i) => {
      const n = SHOTS[i + 1];
      if (!n || !("follow" in s) || !("follow" in n) || s.side || n.side) return [s];
      const steps = Math.ceil((n.t - s.t) / 0.03);
      return Array.from({ length: steps }, (_, k): Shot => {
        const p = k / steps, t = s.t + (n.t - s.t) * p, mix = (key: "back" | "high" | "ahead" | "up") => (s[key] ?? FOLLOW_TALL[key]) * (1 - p) + (n[key] ?? FOLLOW_TALL[key]) * p;
        return { t, follow: along(t) + (s.follow - along(s.t)) * (1 - p) + (n.follow - along(n.t)) * p, back: mix("back"), high: mix("high"), ahead: mix("ahead"), up: mix("up") };
      });
    });
    camPath = track(shots.map((s) => {
      let p: Pose;
      if ("stop" in s) p = pose(s.stop);
      else if ("from" in s) p = { eye: where(s.from), look: where(s.to), up: HEAD };
      else {
        const d = s.follow, on = ground.at(d), f = tall ? FOLLOW_TALL : FOLLOW, steady = tall && !s.side ? 0.9 : 0.35;
        const e = ground.at(d - (s.back ?? f.back) * (tall && s.side ? 1.35 : 1)), l = ground.at(d + (s.ahead ?? f.ahead));
        // The camera steadies the bends of the road instead of copying them.
        e.x += (on.x - e.x) * steady + (s.side ?? (tall ? 0.2 : 0)) * (tall ? 1.5 : 1);
        l.x += (on.x - l.x) * (tall ? 0.95 : 0.4);
        e.y = Math.max(e.y, on.y - 0.5, ground.height(e.x, e.z)) + (s.high ?? f.high);
        l.y = on.y * 0.5 + l.y * 0.5 + (s.up ?? f.up);
        p = { eye: e, look: l, up: HEAD };
      }
      return { t: s.t, v: [...p.eye.toArray(), ...p.look.toArray(), ...p.up.toArray()] };
    }));
    // Round off the corners between shots, except where the camera rests.
    const raw = camPath, STEP = 0.0125, keys: { t: number; v: number[] }[] = [];
    const last = SECTIONS.length - 1 + HOLD;
    for (let k = 0; k <= Math.round((last + 1) / STEP); k++) {
      const t = -1 + k * STEP, i = Math.floor(t + 1e-6), into = t - i;
      const room = t < 0 ? Math.min(-t, t + 1 + 0.08) : into <= HOLD ? 0 : Math.min(into - HOLD, 1 - into);
      const wide = Math.min(0.07, room * 0.6), v = new Array<number>(9).fill(0);
      let weight = 0;
      for (let j = -6; j <= 6; j++) {
        const g = Math.exp(-(j * j) / 12);
        raw(Math.max(-1, t + (j / 6) * wide), one9).forEach((n, d) => (v[d] += n * g));
        weight += g;
      }
      keys.push({ t, v: v.map((n) => n / weight) });
    }
    camPath = track(keys);
    // How much the picture changes from one moment to the next: nearing something counts by proportion, turning by angle.
    const p0 = new Array<number>(9), p1 = new Array<number>(9), d0 = new THREE.Vector3(), d1 = new THREE.Vector3();
    const change = (t0: number, t1: number) => {
      camPath(t0, p0);
      camPath(t1, p1);
      d0.set(p0[3] - p0[0], p0[4] - p0[1], p0[5] - p0[2]);
      d1.set(p1[3] - p1[0], p1[4] - p1[1], p1[5] - p1[2]);
      const near = clamp((d0.length() + d1.length()) / 2, 0.2, 7);
      const moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) / near;
      return Math.hypot(moved, d0.angleTo(d1) * 1.5, Math.hypot(p1[6] - p0[6], p1[7] - p0[7], p1[8] - p0[8]) * 0.5) + 0.0004;
    };
    pace = [{ from: -1, to: 0, at: evenly(-1, 0, change, 0.12) }];
    for (let i = 0; i < SECTIONS.length - 1; i++) pace.push({ from: i + HOLD, to: i + 1, at: evenly(i + HOLD, i + 1, change) });
  };

  const film = (t: number) => {
    const v = camPath(Math.max(t, -1), seen);
    eye.fromArray(v, 0);
    look.fromArray(v, 3);
    up.fromArray(v, 6).normalize();
    const close = eye.distanceTo(look);
    camera.up.copy(up);
    q0.setFromRotationMatrix(m4.lookAt(eye, look, up));
    const drop = smooth(clamp((-1 - t) / 0.95));
    if (drop > 0) {
      eye.y += FILM.sky.height * drop ** 1.35;
      eye.z += FILM.sky.back * drop;
      q1.setFromEuler(new THREE.Euler((FILM.sky.pitch * Math.PI) / 180, 0, 0));
      q0.slerp(q1, drop);
    }
    camera.position.copy(eye);
    camera.quaternion.copy(q0);
    const nearest = clamp(close * 0.045, 0.012, 0.25);
    if (Math.abs(nearest - camera.near) > 0.002) {
      camera.near = nearest;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  };

  const pixel = (v: THREE.Vector3): [number, number] => {
    v.project(camera);
    return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
  };

  /* ---------- what the graphics card has not had yet ---------- */
  const toSend: (() => void)[] = [], glimpse = new THREE.PerspectiveCamera(), ALONE = 5;
  glimpse.layers.set(ALONE);
  scene.traverse((o) => (o as THREE.Light).isLight && o.layers.enable(ALONE));
  let shaded = false;
  /** Draws one thing by itself, tiny. */
  const first = (o: THREE.Object3D) => {
    const hidden: THREE.Object3D[] = [], culled = o.frustumCulled;
    for (let up: THREE.Object3D | null = o; up; up = up.parent) if (!up.visible) hidden.push(up), (up.visible = true);
    o.layers.enable(ALONE);
    o.frustumCulled = false;
    renderer.render(scene, glimpse);
    o.frustumCulled = culled;
    o.layers.disable(ALONE);
    hidden.forEach((h) => (h.visible = false));
  };
  /** Right before a frame is drawn, so that what it leaves on the canvas is never seen. */
  const send = (ms: number) => {
    const began = performance.now();
    renderer.setViewport(0, 0, 8, 8);
    while (toSend.length && performance.now() - began < ms) toSend.shift()!();
    renderer.setViewport(0, 0, W, H);
  };

  let clock = 0, now = -2;
  const draw = (scroll: number, dt: number) => {
    const t = paced(scroll);
    now = t;
    clock += dt;
    paint.shared.uTime.value = clock;
    wheel.rotation.z = -clock * 0.55;

    // The light of the hour.
    day(t, hour);
    sun.color.fromArray(hour, 0);
    sun.intensity = hour[3];
    fill.color.fromArray(hour, 4);
    fill.groundColor.fromArray(hour, 7);
    // Indoors the light comes from everywhere.
    fill.intensity = hour[10] * (1 + 0.55 * ramp(t, 0.68, 0.8) * (1 - ramp(t, 1.36, 1.5)));
    haze.color.fromArray(hour, 11);
    const lamps = hour[14];
    paint.shared.uLamps.value = lamps;
    paint.shared.uDay.value = hour[15];
    // The billboard and the notice board have lights of their own: they only dim a little.
    for (const o of [read.poster, read.members, read.questions, read.dinner]) (o.material as THREE.MeshBasicMaterial).color.setScalar(0.8 + 0.2 * hour[15]);
    flame.opacity = 0.25 + 0.75 * Math.min(1, lamps);
    const flicker = 0.9 + 0.1 * Math.sin(clock * 9) * Math.sin(clock * 5.3);
    if (t < 6.4) {
      lamp.position.set(fx, fz + 0.9, -fy);
      lamp.intensity = 5 + 16 * lamps * flicker;
    } else {
      const [lx, ly, lz] = layout.ones.lantern;
      lamp.position.set(lx + 0.4, lz + 2.2, -ly + 0.3);
      lamp.intensity = 26 * lamps;
    }

    const d = along(t);
    post(d);
    // At the signpost they turn to read it.
    const reading = ramp(t, -0.12, 0) * (1 - ramp(t, HOLD, HOLD + 0.08));
    crew.group.rotation.y = crew.group.rotation.y * (1 - reading) - 0.42 * reading;
    crew.hold(t > 2.3 && t < 3.66 ? "journal" : t > 4.7 && t < 6.66 ? "phone" : null);
    crew.move(d, reading, clock, dt);
    if (t > 2.2 && t < 5.7) folk.fire(clock, ramp(t, 3.74, 3.86) * (1 - ramp(t, 4 + HOLD, 4.32)));
    if (t > 2.2 && t < 5.7) folk.writer(clock);
    crew.group.visible = t > -1.9 && t < 10.4;

    birds.forEach(({ g, l, r, flock, i }) => {
      const s = clock * (flock ? 0.055 : 0.07) + flock * 2.6;
      const R = flock ? 30 : 23, k = i * 0.09;
      const row = (i % 2 ? 1 : -1) * Math.ceil((i % 5) / 2);
      g.position.set(Math.cos(s - k) * R + row * 0.8 + (flock ? 14 : -10), 17 + flock * 5 + Math.sin(clock * 0.6 + i) * 0.5, camera.position.z - 62 + Math.sin(s - k) * R * 0.5);
      g.rotation.y = -(s - k) + Math.PI;
      g.visible = t > -1.5 && t < 7.4;
      const flap = Math.sin(clock * 7 + i * 1.3) * (0.35 + 0.3 * Math.sin(clock * 0.5 + i));
      r.rotation.z = flap + 0.12;
      l.rotation.z = -flap - 0.12;
    });
    puffs.forEach(({ m, at, k, size }) => {
      const s = (clock * 0.085 + k) % 1;
      m.position.set(at[0] + s * s * 3.4 * size, at[1] + s * 4.6 * size, at[2] - s * size);
      m.scale.setScalar((0.45 + s * 1.9) * size);
      (m.material as THREE.MeshLambertMaterial).opacity = Math.min(1, s * 6) * (1 - s) * (size < 1 ? 0.4 : 0.75);
    });
    tongues.forEach(({ m, i, tall: k }) => {
      const s = k * (0.85 + 0.25 * Math.sin(clock * (7 + i) + i * 2));
      m.scale.set(0.8 + 0.2 * Math.sin(clock * 6 + i), s, 0.8 + 0.2 * Math.cos(clock * 5 + i));
      m.rotation.z = Math.sin(clock * 4 + i * 1.7) * 0.16;
    });
    boards.forEach((o) => {
      o.rock *= Math.exp(-dt * 2.4);
      o.g.rotation.z = o.rest + Math.sin(clock * 9) * o.rock * 0.09 + Math.sin(clock * 0.9 + o.z) * 0.004;
    });

    film(t);
    // The banks you fall through: they part as they come close.
    const falling = t < -1.02;
    const base = ground.at(-37 - FOLLOW.back, a);
    banks.forEach(({ m, side, x, up: high, away }) => {
      m.visible = falling;
      if (!falling) return;
      const p = clamp((t + 2) * 1.05);
      const h = high ?? 1 + (Math.tan(((FILM.sky.pitch - lens / 2) * Math.PI) / 180) * (away + FILM.sky.back * 0.4) + 1.5) / FILM.sky.height;
      m.position.set(base.x + x + side * p * 7 + Math.sin(clock * 0.1 + h * 9) * 0.8, base.y + 3 + h * FILM.sky.height, base.z + FILM.sky.back * 0.6 - away);
      m.quaternion.copy(camera.quaternion);
      const gap = b.copy(m.position).sub(camera.position).length();
      (m.material as THREE.MeshBasicMaterial).opacity = clamp((gap - 7) / 9) * clamp((-1.02 - t) * 9) * 0.97;
    });
    for (const n of near) n.mesh.visible = Math.abs(n.z - camera.position.z) < n.reach !== !!n.beyond;
    blocks.update(t > HOLD + 0.35 ? -1 : t + 1, dt);
    if (toSend.length) send(5);
    // Shadows are worked out once: when everything is there, or before the land comes into view.
    if (!shaded && (!toSend.length || t > -1.8)) renderer.shadowMap.needsUpdate = shaded = true;
    renderer.render(scene, camera);
  };

  return {
    resize(w: number, h: number, density: number) {
      W = w;
      H = h;
      const aspect = w / h;
      tall = aspect < 0.85;
      lens = tall ? FILM.lensTall : aspect < 1.5 ? Math.min(56, FILM.lens * (1.5 / aspect)) : FILM.lens;
      renderer.setPixelRatio(density);
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      camera.fov = lens;
      camera.updateProjectionMatrix();
      direct();
    },
    draw,
    /**
     * Get every material ready, which is enough for the sky at the top of the
     * page. The rest goes to the graphics card a little with each frame
     * (send), or all of it now, for someone who is already further down.
     */
    async ready(all: boolean) {
      await renderer.compileAsync(scene, camera);
      const maps = new Set<THREE.Texture>();
      scene.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        for (const m of [(o as THREE.Mesh).material].flat() as THREE.MeshBasicMaterial[]) for (const map of [m.map, m.alphaMap]) if (map) maps.add(map);
        toSend.push(() => first(o));
      });
      toSend.unshift(...Array.from(maps, (map) => () => renderer.initTexture(map)));
      while (all && toSend.length) {
        send(12);
        await breathe();
      }
    },
    rock: (i: number) => (boards[i].rock = 1),
    /** The letter block at a point of the window; -1 for none. */
    /** Still sending things to the graphics card: frames take longer than they will. */
    busy: () => toSend.length > 0,
    blockAt: (x: number, y: number) => (now > -0.15 && now < HOLD + 0.15 ? blocks.at((x / W) * 2 - 1, 1 - (y / H) * 2, camera) : -1),
    hop: blocks.hop,
    /** Where each board of the signpost is in the window, for the links laid over them. */
    signs: (): Box[] =>
      boards.map((o) => {
        const xs: number[] = [], ys: number[] = [];
        for (const x of [-0.16, o.length]) for (const y of [-1, 1]) {
          const [px, py] = pixel(o.g.localToWorld(a.set(o.left ? -x : x, (y * o.height) / 2, 0.05)));
          xs.push(px);
          ys.push(py);
        }
        const x = Math.min(...xs), y = Math.min(...ys);
        return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
      }),
    info: () => renderer.info.render,
    stop: () => {
      blocks.stop();
      scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      renderer.dispose();
    },
  };
}
export type Valley3D = Awaited<ReturnType<typeof createValley>>;
