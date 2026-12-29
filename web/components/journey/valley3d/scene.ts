import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createBlocks } from "./blocks";
import { FILM, JOIN } from "./film";
import { modelBytes } from "./model";

/*
  The valley in 3D: the world modelled in scripts/valley3d/build.py, with the
  camera flown by the scroll. You come down out of the clouds, walk behind the
  two explorers to the signpost, and the last frame hands over to the page's
  own road. The place is alive on its own as well: a breeze in the trees, the
  windmill turning, cloud shadows crossing the hills, birds, chimney smoke.

  The sky stays the hero's own (components/explore/CloudSky.tsx): the canvas
  is clear above the horizon. Loaded only when needed (journeyMotion.ts);
  without it the drawn valley is used instead.
*/
type Place = [x: number, y: number, z: number, turn: number, size: number];
type Board = { name: string; length: number; height: number; left: boolean; z: number; tilt: number };
type Layout = { places: Record<string, Place[]>; ones: Record<string, Place>; walk: [number, number, number][]; boards: Board[] };
export type Box = { x: number; y: number; w: number; h: number };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const SWAYS: Record<string, number> = { oak: 0.02, roundtree: 0.026, pine: 0.018, swingtree: 0.02, tuft: 0.24, flower_clay: 0.2, flower_honey: 0.2, flower_cream: 0.2 };
/*
  Empty rows under the picture, out of sight below the scene. While the canvas
  slides under the sticky header, Chrome can leave out as many rows at the
  foot as the header covers at the top; it leaves out these.
*/
const SPARE = 96;
const HAZE = "#cfdcd6";

export async function createValley(canvas: HTMLCanvasElement, labels: string[], font: string) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  const bytes = await modelBytes();
  const gltf = await new GLTFLoader().parseAsync(bytes, "");
  const layout: Layout = JSON.parse((gltf.scene.userData.valley ?? gltf.userData.valley) as string);
  const models = new Map<string, THREE.Mesh>();
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) models.set(o.name, o as THREE.Mesh);
  });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HAZE, 55, 215);
  const camera = new THREE.PerspectiveCamera(FILM.lens, 1, 0.3, 420);
  scene.add(new THREE.HemisphereLight("#eaf3ff", "#a9bf80", 2.0));
  const sun = new THREE.DirectionalLight("#ffe7b8", 2.35);
  sun.position.set(46, 58, -46);
  sun.target.position.set(0, 0, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 46, bottom: -46, near: 5, far: 190 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Only the sun and things that stand still cast shadows, so they are worked out once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  /* ---------- paint: per-vertex colour, a breeze, cloud shadows, and the hand-over to the page ---------- */
  const shared = { uTime: { value: 0 }, uJoin: { value: 0 }, uFoot: { value: new THREE.Vector2(0, 1) } };
  const paint = (page: string, sway = 0, cloudy = false) => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, { uPage: { value: new THREE.Color(page) }, uSway: { value: sway } });
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime, uSway;\nvarying vec3 vAt;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec4 at = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            vec3 root = instanceMatrix[3].xyz;
            float bend = uSway * max(0.0, transformed.y);
            float gust = 0.6 + 0.4 * sin(uTime * 0.5 + root.x * 0.06 - root.z * 0.05);
            transformed.x += bend * gust * (0.5 + sin(uTime * 1.5 + root.x * 0.7 + root.z * 0.4 + transformed.y * 0.5));
            transformed.z += bend * gust * 0.5 * sin(uTime * 1.9 + root.z * 0.8);
            at = instanceMatrix * vec4(transformed, 1.0);
          #endif
          vAt = (modelMatrix * at).xyz;`,
        );
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uTime, uJoin;\nuniform vec2 uFoot;\nuniform vec3 uPage;\nvarying vec3 vAt;")
        .replace(
          "#include <opaque_fragment>",
          `${cloudy ? `float drift = sin(vAt.x * 0.045 + uTime * 0.11) * sin(vAt.z * 0.05 - uTime * 0.07 + 1.3) + 0.5 * sin(vAt.x * 0.09 - vAt.z * 0.07 + uTime * 0.16);
          outgoingLight *= 1.0 - 0.17 * smoothstep(0.35, 0.95, drift);` : ""}
          #include <opaque_fragment>`,
        )
        // Last of all, after the haze: the foot of the last frame turns into the page's own ground.
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferOETF(vec4(uPage, 1.0)).rgb, uJoin * smoothstep(uFoot.y, uFoot.x, gl_FragCoord.y));");
    };
    m.customProgramCacheKey = () => `valley${sway > 0}${cloudy}`;
    return m;
  };
  const plain = paint(JOIN.ground);

  const single = (name: string, material: THREE.Material = plain, shadow = true) => {
    const mesh = new THREE.Mesh(models.get(name)!.geometry, material);
    mesh.scale.copy(models.get(name)!.scale);
    mesh.position.copy(models.get(name)!.position);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    // Quantised models carry a scale and offset of their own, so what moves is a group around them.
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

  for (const [name, page] of [["land", JOIN.ground], ["verge", JOIN.verge], ["road", JOIN.road]] as const) {
    const m = paint(page, 0, true);
    if (name !== "land") Object.assign(m, { polygonOffset: true, polygonOffsetFactor: name === "road" ? -4 : -2, polygonOffsetUnits: name === "road" ? -4 : -2 });
    const g = single(name, m, false);
    g.name = name;
    g.children[0].renderOrder = name === "land" ? 0 : name === "verge" ? 1 : 2;
    scene.add(g);
  }

  const dummy = new THREE.Object3D();
  for (const [name, places] of Object.entries(layout.places)) {
    const model = models.get(name)!;
    // Baked back to metres, so the breeze can bend by height.
    const geometry = model.geometry.clone();
    const pos = geometry.getAttribute("position"), real = new Float32Array(pos.count * 3), v = new THREE.Vector3();
    model.updateMatrix();
    for (let i = 0; i < pos.count; i++) v.fromBufferAttribute(pos, i).applyMatrix4(model.matrix).toArray(real, i * 3);
    geometry.setAttribute("position", new THREE.BufferAttribute(real, 3));
    const many = new THREE.InstancedMesh(geometry, SWAYS[name] ? paint(JOIN.ground, SWAYS[name]) : plain, places.length);
    places.forEach(([x, y, z, turn, size], i) => {
      dummy.position.set(x, z, -y);
      dummy.rotation.set(0, turn, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      many.setMatrixAt(i, dummy.matrix);
    });
    many.frustumCulled = false;
    many.castShadow = !/tuft|flower/.test(name);
    many.receiveShadow = true;
    scene.add(many);
  }
  for (const [name, place] of Object.entries(layout.ones)) stand(single(name), place);

  /* ---------- the windmill ---------- */
  const mill = layout.ones.windmill;
  const sails = new THREE.Group();
  const wheel = single("sails", plain, false);
  wheel.position.set(0, 5.05, 1.62);
  sails.add(wheel);
  stand(sails, mill);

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
    const text = b.left ? `← ${labels[i]}` : `${labels[i]} →`;
    let size = c.height * 0.64;
    do ink.font = `800 ${(size -= 2)}px ${font}`;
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

  /* ---------- the two explorers ---------- */
  const crew = new THREE.Group();
  scene.add(crew);
  const part = (name: string, x = 0, y = 0, parent: THREE.Object3D = crew) => {
    const g = single(name, plain, false);
    g.position.set(x, y, 0);
    parent.add(g);
    return g;
  };
  const grown = new THREE.Group(), kid = new THREE.Group();
  grown.position.x = -0.4;
  kid.position.x = 0.42;
  crew.add(grown, kid);
  part("grownup", 0, 0, grown);
  part("child", 0, 0, kid);
  const legs = [part("grownup_leg", -0.1, 0.95, grown), part("grownup_leg", 0.1, 0.95, grown), part("child_leg", -0.07, 0.5, kid), part("child_leg", 0.07, 0.5, kid)];
  const arms = [part("grownup_arm", -0.21, 1.4, grown), part("child_arm", 0.14, 0.79, kid)];
  const holds = [part("grownup_hold", 0.21, 1.4, grown), part("child_hold", -0.14, 0.79, kid)];
  // Hand in hand: both arms reach for the same point between them.
  const aim = (g: THREE.Object3D, x: number, y: number) => g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(x, y, 0).normalize());
  aim(holds[0], 0.22, -0.54);
  aim(holds[1], -0.25, 0.07);
  const soft = document.createElement("canvas");
  soft.width = soft.height = 64;
  const pen = soft.getContext("2d")!;
  const glow = pen.createRadialGradient(32, 32, 4, 32, 32, 32);
  glow.addColorStop(0, "rgb(30 50 36 / 0.5)");
  glow.addColorStop(1, "rgb(30 50 36 / 0)");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 64, 64);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -60 }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(-0.15, 0.11, 0.15);
  shade.renderOrder = 3;
  crew.add(shade);

  /* ---------- the letter blocks ---------- */
  const land = scene.getObjectByName("land")!.children[0] as THREE.Mesh;
  const down = new THREE.Raycaster();
  const height = (x: number, z: number) => {
    down.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
    land.updateWorldMatrix(true, false);
    return down.intersectObject(land, false)[0]?.point.y ?? 0;
  };
  const blocks = createBlocks(scene, land, height, font);

  /* ---------- birds, and smoke from the chimneys ---------- */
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
  const puffs = [layout.places.cottage[0], layout.places.cottage[1], layout.places.cottage_brown[1]].flatMap(([x, y, z, , size], c) =>
    Array.from({ length: 5 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 2), new THREE.MeshLambertMaterial({ color: "#fffaf0", transparent: true, depthWrite: false }));
      scene.add(m);
      return { m, at: [x + 0.8, z + 3.7 * size, -y - 0.3], k: i / 5 + c * 0.13 };
    }),
  );

  /* ---------- where the road goes ---------- */
  const walk = layout.walk.map(([x, y, z]) => new THREE.Vector3(x, z, -y));
  const onRoad = (d: number, out = new THREE.Vector3()) => {
    const k = clamp(d, 0, walk.length - 1.001), i = Math.floor(k);
    return out.copy(walk[i]).lerp(walk[i + 1], k - i);
  };

  let W = 1, H = 1, tall = false;
  let state = { fall: 0, walk: 0 };
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
  const face = (q: THREE.Quaternion, from: THREE.Vector3, to: THREE.Vector3) => q.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, THREE.Object3D.DEFAULT_UP));

  const film = ({ fall, walk: w }: typeof state) => {
    const d = FILM.start + (FILM.stop - FILM.start) * w;
    onRoad(d - FILM.behind, eye);
    // The camera steadies the bends of the road instead of copying them.
    const keep = tall ? 0.85 : 0.45;
    eye.x *= keep;
    eye.y = Math.max(eye.y, onRoad(d, a).y - 0.4) + FILM.height;
    onRoad(d + FILM.ahead, look);
    // On a tall screen it keeps right behind the walkers; a wide one lets them stray.
    const x = onRoad(d, a).x;
    look.x = tall ? eye.x + ((x - eye.x) * (FILM.behind + FILM.ahead)) / FILM.behind : (look.x + x) * 0.4;
    look.y = a.y * 0.6 + look.y * 0.4 + 0.95;
    face(q0, eye, look);

    const last = tall ? FILM.arriveTall : FILM.arrive;
    const up = smooth(clamp((w - FILM.rise) / (1 - FILM.rise)));
    if (up > 0) {
      const goal = new THREE.Vector3().fromArray(last.from);
      face(q1, goal, b.fromArray(last.look));
      // Measured from the walkers, so they never slip out of the frame on the way.
      const now = onRoad(d, new THREE.Vector3());
      eye.sub(now).lerp(goal.sub(onRoad(FILM.stop, a)), up).add(now);
      q0.slerp(q1, up);
    }
    const drop = smooth(clamp((1 - fall) / 0.92));
    if (drop > 0) {
      a.set(eye.x, eye.y + FILM.sky.height * drop ** 1.5, eye.z + FILM.sky.back * drop);
      q1.setFromEuler(new THREE.Euler((FILM.sky.pitch * Math.PI) / 180, 0, 0));
      eye.copy(a);
      q0.slerp(q1, drop);
    }
    camera.position.copy(eye);
    camera.quaternion.copy(q0);
    camera.updateMatrixWorld();
    shared.uJoin.value = smooth(clamp((w - 0.72) / 0.26));
  };

  const pixel = (v: THREE.Vector3): [number, number] => {
    v.project(camera);
    return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
  };

  let clock = 0;
  const draw = (dt: number) => {
    clock += dt;
    shared.uTime.value = clock;
    const { walk: w, fall } = state;
    const d = FILM.start + (FILM.stop - FILM.start) * w;
    wheel.rotation.z = -clock * 0.55;

    onRoad(d, crew.position);
    onRoad(d + 1.2, a).sub(crew.position);
    // At the signpost they turn to read it.
    const read = smooth(clamp((w - 0.9) / 0.1));
    crew.rotation.y = Math.atan2(-a.x, -a.z) * (1 - read) - 0.42 * read;
    const step = d * 2.5, pace = 1 - read;
    legs.forEach((g, i) => (g.rotation.x = Math.sin(step * (i > 1 ? 1.45 : 1) + (i % 2) * Math.PI) * (i > 1 ? 0.52 : 0.42) * pace));
    arms.forEach((g, i) => (g.rotation.x = Math.sin(step * (i ? 1.45 : 1) + (i ? 0 : Math.PI)) * 0.4 * pace));
    grown.position.y = Math.abs(Math.cos(step)) * 0.035 * pace + 0.05;
    kid.position.y = Math.abs(Math.cos(step * 1.45)) * 0.04 * pace + 0.05 + Math.max(0, Math.sin(clock * 5)) * 0.03 * read * Math.max(0, Math.sin(clock * 0.7));
    grown.rotation.z = Math.sin(step) * 0.022 * pace + Math.sin(clock * 1.1) * 0.006;
    kid.rotation.z = Math.sin(step * 1.45) * 0.035 * pace;

    birds.forEach(({ g, l, r, flock, i }) => {
      const t = clock * (flock ? 0.055 : 0.07) + flock * 2.6;
      const R = flock ? 30 : 23, k = i * 0.09;
      const row = (i % 2 ? 1 : -1) * Math.ceil((i % 5) / 2);
      g.position.set(Math.cos(t - k) * R + row * 0.8 + (flock ? 14 : -10), 15 + flock * 5 + Math.sin(clock * 0.6 + i) * 0.5, -34 + Math.sin(t - k) * R * 0.5);
      g.rotation.y = -(t - k) + Math.PI;
      const flap = Math.sin(clock * 7 + i * 1.3) * (0.35 + 0.3 * Math.sin(clock * 0.5 + i));
      r.rotation.z = flap + 0.12;
      l.rotation.z = -flap - 0.12;
    });
    puffs.forEach(({ m, at, k }) => {
      const t = (clock * 0.085 + k) % 1;
      m.position.set(at[0] + t * t * 3.4, at[1] + t * 4.6, at[2] - t);
      m.scale.setScalar(0.45 + t * 1.9);
      (m.material as THREE.MeshLambertMaterial).opacity = Math.min(1, t * 6) * (1 - t) * 0.75;
    });
    boards.forEach((o) => {
      o.rock *= Math.exp(-dt * 2.4);
      o.g.rotation.z = o.rest + Math.sin(clock * 9) * o.rock * 0.09 + Math.sin(clock * 0.9 + o.z) * 0.004;
    });
    film(state);
    // Their shadows move with them; everything else's stay put.
    if (blocks.update(w, dt)) renderer.shadowMap.needsUpdate = true;
    if (fall > 0.02) renderer.render(scene, camera);
    else renderer.clear();
  };

  const resize = (w: number, h: number, density: number) => {
    W = w;
    H = h;
    tall = w / h < 0.85;
    renderer.setPixelRatio(density);
    renderer.setSize(w, h + SPARE, false);
    renderer.setViewport(0, SPARE, w, h);
    camera.aspect = w / h;
    camera.fov = tall ? FILM.lensTall : FILM.lens;
    // A squarer window keeps the signpost in the frame by stepping back a little.
    if (!tall && camera.aspect < 1.5) camera.fov = Math.min(56, FILM.lens * (1.5 / camera.aspect));
    camera.updateProjectionMatrix();
    shared.uFoot.value.set(SPARE * density, (SPARE + h * 0.24) * density);
  };

  return {
    resize,
    draw,
    set: (fall: number, w: number) => (state = { fall, walk: w }),
    rock: (i: number) => (boards[i].rock = 1),
    /** The letter block at a point of the scene, in its own pixels; -1 for none. */
    blockAt: (x: number, y: number) => blocks.at((x / W) * 2 - 1, 1 - (y / H) * 2, camera),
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
    /** The road as the last frame shows it, from the horizon to the foot of the window, and its width there. */
    lastRoad: (): { line: [number, number][]; width: number } => {
      const was = state;
      film({ fall: 1, walk: 1 });
      const line: [number, number][] = [];
      let width = 60;
      const behind = camera.position.z;
      for (let d = walk.length - 34; d > 0; d -= 1) {
        const at = onRoad(d);
        if (at.z > behind - 2) break;
        const p = pixel(at.clone());
        line.push(p);
        if (p[1] >= H) {
          const s = pixel(at.clone().add(new THREE.Vector3(0.9, 0, 0)))[0] - pixel(at.clone().add(new THREE.Vector3(-0.9, 0, 0)))[0];
          width = Math.abs(s);
          const o = line[line.length - 2];
          if (o) {
            const t = (H - o[1]) / (p[1] - o[1]);
            line[line.length - 1] = [o[0] + (p[0] - o[0]) * t, H];
          }
          break;
        }
      }
      film(was);
      return { line, width };
    },
    stop: () => {
      blocks.stop();
      scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      renderer.dispose();
    },
  };
}
export type Valley3D = Awaited<ReturnType<typeof createValley>>;
