import * as THREE from "three";

/*
  How everything is coloured. Models carry their colour in their vertices;
  the ground and the roads get theirs here, in detail: mottled grass, a
  quilt of fields with rows, hedges between them, ruts and pebbles.
*/
const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return 0.5 * noise(p) + 0.3 * noise(p * 2.1 + 7.0) + 0.2 * noise(p * 4.3 + 3.0); }`;
/*
  What each thing is made of (kit.py, KINDS) comes in the alpha of its vertex
  colours. Up close the surface gets its grain, knit, tiles or bark from this,
  as height: the light then picks it out. It fades before it could shimmer.
*/
const MATTER = /* glsl */ `
  varying vec3 vBody, vTurn;
  float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float seen(float size, float px) { return 1.0 - smoothstep(0.16, 0.45, px / size); }
  // x: height in metres, y: how much lighter or darker.
  vec2 matter(int kind, vec3 p, vec3 n, float px) {
    vec3 a = abs(n);
    if (kind >= 1 && kind <= 3) {
      vec3 q = kind == 1 ? p.xyz : kind == 3 ? p.yzx : p.zxy;
      float ring = noise3(vec3(q.x * 1.1, q.yz * 11.0)) * 5.0;
      float grain = noise3(vec3(q.x * 5.0, q.yz * 95.0)), wave = 0.5 + 0.5 * sin(ring * 6.2832);
      float s = seen(0.02, px), l = seen(0.09, px);
      return vec2(0.0011 * grain * s + 0.0016 * wave * l, (grain - 0.5) * 0.26 * s + (wave - 0.5) * 0.16 * l);
    }
    if (kind == 4) {
      float r = noise3(vec3(p.x * 17.0, p.y * 4.0, p.z * 17.0)), f = noise3(vec3(p.x * 46.0, p.y * 15.0, p.z * 46.0));
      float ridge = 1.0 - abs(2.0 * r - 1.0), s = seen(0.06, px);
      return vec2((0.014 * ridge + 0.004 * f * seen(0.022, px)) * s, ((ridge - 0.62) * 0.75 + (f - 0.5) * 0.25) * s);
    }
    if (kind == 5) {
      // Stitches: little leaning pairs, row on row.
      float u = (a.x > a.z && a.x > a.y ? p.z : p.x) / 0.0125, v = (a.y > max(a.x, a.z) * 1.6 ? p.z : p.y) / 0.0105;
      float s = seen(0.0085, px), side = abs(fract(u) - 0.5) * 2.0;
      float row = fract(v + side * 0.62), st = sin(row * 3.1416) * (1.0 - 0.75 * smoothstep(0.7, 1.0, side)) * (1.0 - 0.55 * smoothstep(0.3, 0.0, side));
      return vec2(0.0016 * st * s, (st - 0.52) * 0.3 * s + (noise3(p * 38.0) - 0.5) * 0.12);
    }
    if (kind == 6) {
      float u = (a.x > a.z ? p.z : p.x) / 0.17, v = p.y / 0.115;
      float r = floor(v); u += 0.5 * mod(r, 2.0) + 0.06 * hash(vec2(r, 3.0));
      vec2 f = vec2(fract(u) - 0.5, fract(v));
      float s = seen(0.12, px), foot = 0.34 * (4.0 * f.x * f.x);
      float gap = smoothstep(0.5, 0.42, abs(f.x)) * smoothstep(foot - 0.02, foot + 0.1, f.y);
      return vec2(0.02 * gap * (1.0 - 0.6 * f.y) * s, ((gap - 0.85) * 0.75 + (hash(vec2(floor(u), r)) - 0.5) * 0.34) * s);
    }
    if (kind == 7) {
      float big = noise3(p * 9.0), fine = noise3(p * 44.0);
      return vec2(0.012 * big + 0.0035 * fine * seen(0.022, px), (big - 0.5) * 0.4 + (fine - 0.5) * 0.3 * seen(0.022, px));
    }
    if (kind == 8) {
      float big = noise3(p * 3.2), fine = noise3(p * 26.0);
      return vec2(0.004 * fine * seen(0.04, px) + 0.006 * big, (big - 0.5) * 0.13 + (fine - 0.5) * 0.08 * seen(0.04, px));
    }
    if (kind == 9) return vec2(0.0, (noise3(p * 30.0) - 0.5) * 0.05);
    if (kind == 10) {
      float t = noise3(vec3(p.x * 160.0, p.y * 40.0, p.z * 160.0));
      return vec2(0.0011 * t, (t - 0.45) * 0.55) * seen(0.007, px);
    }
    if (kind == 11) {
      float l = noise3(p * 7.5), m = noise3(p * 19.0);
      return vec2(0.05 * l * seen(0.13, px) + 0.02 * m * seen(0.05, px), (l - 0.5) * 0.55 * seen(0.13, px) + (m - 0.5) * 0.4 * seen(0.05, px));
    }
    return vec2(0.0, (noise3(p * 14.0) - 0.5) * 0.08);
  }`;
const COLOURED = /* glsl */ `
  int kind = int(vColor.a * 16.0 + 0.5);
  float px = max(length(dFdx(vBody)), length(dFdy(vBody)));
  vec3 turn = normalize(vTurn);
  float cut = 0.0;
  #ifdef USE_MAP
    cut = step(vMapUv.x, 0.752);
  #endif
  vec2 made = matter(kind, vBody, turn, px) * (1.0 - cut);
  diffuseColor.rgb *= vColor.rgb * (1.0 + made.y);`;
const RAISED = /* glsl */ `
  if (cut < 0.5) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1) * faceDirection;
    vec3 slope = sign(det) * (dFdx(made.x) * r1 + dFdy(made.x) * r2);
    normal = normalize(abs(det) * normal - slope * uRelief);
  }`;
const EDGED = /* glsl */ `
  // A soft edge of sky on what turns away, and light coming through leaves.
  float away = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
  outgoingLight += diffuseColor.rgb * away * (kind == 9 ? vec3(0.62, 0.3, 0.2) : vec3(0.32, 0.36, 0.4)) * (0.35 + 0.65 * uDay);
  if (kind == 11) outgoingLight *= 1.0 + 0.16 * away;`;

/** Leaves, needles and grass to cut cards from; the last quarter is left plain for everything else. */
function leafSheet() {
  const N = 512, c = document.createElement("canvas");
  c.width = N * 4;
  c.height = N;
  const g = c.getContext("2d")!;
  let seed = 5;
  const dice = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tone = (l: number) => `rgb(${Math.round(255 * l)},${Math.round(255 * Math.min(1, l * 1.02))},${Math.round(236 * l)})`;
  const leaf = (x: number, y: number, a: number, l: number, w: number, light: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    for (const side of [-1, 1]) {
      g.fillStyle = tone(light * (side < 0 ? 0.86 : 1));
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(side * w, -l * 0.22, side * w * 0.95, -l * 0.7, 0, -l);
      g.fill();
    }
    g.strokeStyle = tone(light * 0.72);
    g.lineWidth = Math.max(1.5, w * 0.07);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -l * 0.94);
    for (let i = 1; i < 5; i++) for (const side of [-1, 1]) {
      g.moveTo(0, -l * i * 0.17);
      g.lineTo(side * w * 0.5, -l * (i * 0.17 + 0.15));
    }
    g.stroke();
    g.restore();
  };
  // A sprig.
  g.lineCap = "round";
  g.strokeStyle = tone(0.5);
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(256, 508);
  g.quadraticCurveTo(236, 300, 262, 120);
  g.stroke();
  for (let i = 0; i < 9; i++) {
    const y = 470 - i * 41, side = i % 2 ? 1 : -1, k = 1 - Math.abs(i - 4) * 0.05;
    leaf(250, y, side * (1.05 - i * 0.05), 205 * k, 66 * k, 0.74 + dice() * 0.26);
    leaf(252, y - 14, side * -(0.62 - i * 0.02), 168 * k, 56 * k, 0.72 + dice() * 0.28);
  }
  leaf(260, 160, 0.04, 152, 58, 1);
  // A bough of needles.
  g.strokeStyle = tone(0.45);
  g.lineWidth = 12;
  g.beginPath();
  g.moveTo(768, 512);
  g.lineTo(768, 40);
  g.stroke();
  // Twigs off the bough, needles off the twigs.
  for (let i = 0; i < 30; i++) {
    const v = i / 30, y = 500 - v * 420, side = i % 2 ? 1 : -1, l = (225 - 150 * v ** 1.5) * (0.85 + dice() * 0.2);
    const dx = side * 0.8, dy = -0.6;
    for (let k = 0; k <= 9; k++) for (const turn of [-1, 1]) {
      const at = (k / 9) * l, n = 62 * (1 - (k / 9) * 0.45), a = Math.atan2(dy, dx) + turn * (0.62 + dice() * 0.25);
      g.strokeStyle = tone(0.56 + 0.3 * (k / 9) + dice() * 0.14);
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(768 + dx * at, y + dy * at);
      g.lineTo(768 + dx * at + Math.cos(a) * n, y + dy * at + Math.sin(a) * n);
      g.stroke();
    }
  }
  for (let i = 0; i < 60; i++) {
    const v = i / 60, y = 505 - v * 440, side = i % 2 ? 1 : -1, l = 46;
    g.strokeStyle = tone(0.55 + dice() * 0.3);
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(768, y);
    g.quadraticCurveTo(768 + side * l * 0.55, y - l * 0.28, 768 + side * l, y - l * 0.42 - 6);
    g.stroke();
  }
  // Grass.
  for (let i = 0; i < 34; i++) {
    const x = 1280 + (i / 33 - 0.5) * 330 + dice() * 20 - 10, h = 250 + dice() * 240, bend = (dice() - 0.5) * 170, w = 9 + dice() * 7;
    g.fillStyle = tone(0.66 + dice() * 0.34);
    g.beginPath();
    g.moveTo(x - w, 512);
    g.quadraticCurveTo(x - w * 0.6, 512 - h * 0.6, x + bend, 512 - h);
    g.quadraticCurveTo(x + w * 1.2, 512 - h * 0.55, x + w, 512);
    g.fill();
  }
  // What is seen through is still leaf-coloured, or the leaves would get dark edges from afar.
  const all = g.getImageData(0, 0, N * 3, N);
  for (let i = 0; i < all.data.length; i += 4) if (all.data[i + 3] < 8) all.data.set([198, 202, 184, 1], i);
  g.putImageData(all, 0, 0);
  g.fillStyle = "#fff";
  g.fillRect(N * 3, 0, N, N);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  t.premultiplyAlpha = false;
  return t;
}

const CLOUDY = /* glsl */ `
  float drift = sin(vAt.x * 0.045 + uTime * 0.11) * sin(vAt.z * 0.05 - uTime * 0.07 + 1.3) + 0.5 * sin(vAt.x * 0.09 - vAt.z * 0.07 + uTime * 0.16);
  outgoingLight *= 1.0 - 0.2 * uDay * smoothstep(0.35, 0.95, drift);`;

export function createPaint() {
  const shared = { uTime: { value: 0 }, uDay: { value: 1 }, uLamps: { value: 0 }, uRelief: { value: 1 } };
  const sheet = leafSheet();
  type Options = { sway?: number; windows?: boolean; ground?: boolean; road?: boolean };
  const build = (o: Options, base: THREE.MeshLambertMaterialParameters) => {
    const m = new THREE.MeshLambertMaterial(base);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, { uSway: { value: o.sway ?? 0 } });
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\nuniform float uTime, uSway;\nvarying vec3 vAt, vBody, vTurn;\n${o.ground ? "attribute float aNear;\nvarying float vNear;" : ""}${o.road ? "varying vec2 vLane;" : ""}`)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vBody = transformed;
          vTurn = normal;
          vec4 at = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            vec3 root = instanceMatrix[3].xyz;
            if (uSway > 0.0) {
              float bend = uSway * max(0.0, transformed.y);
              float gust = 0.6 + 0.4 * sin(uTime * 0.5 + root.x * 0.06 - root.z * 0.05);
              transformed.x += bend * gust * (0.5 + sin(uTime * 1.5 + root.x * 0.7 + root.z * 0.4 + transformed.y * 0.5));
              transformed.z += bend * gust * 0.5 * sin(uTime * 1.9 + root.z * 0.8);
            }
            at = instanceMatrix * vec4(transformed, 1.0);
          #endif
          vAt = (modelMatrix * at).xyz;
          ${o.ground ? "vNear = aNear;" : ""}${o.road ? "vLane = uv;" : ""}`,
        );
      let frag = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uTime, uDay, uLamps, uRelief;\nvarying vec3 vAt;\n${o.ground ? "varying float vNear;" : ""}${o.road ? "varying vec2 vLane;" : ""}\n${NOISE}\n${o.ground || o.road ? "" : MATTER}`);
      if (o.ground)
        frag = frag.replace(
          "#include <color_fragment>",
          /* glsl */ `
          vec2 g = vAt.xz;
          float patches = fbm(g * 0.09), fine = noise(g * 2.6) * 0.6 + noise(g * 7.0) * 0.4;
          vec3 col = mix(vec3(0.235, 0.415, 0.125), vec3(0.475, 0.655, 0.255), smoothstep(0.25, 0.75, patches));
          float close = 1.0 - smoothstep(18.0, 60.0, distance(cameraPosition, vAt));
          col *= 1.0 + (fine - 0.5) * 0.34 * close;
          col = mix(col, col * vec3(1.12, 1.1, 0.8), smoothstep(0.55, 0.8, noise(g * 0.35 + 9.0)) * 0.6);
          // A quilt of fields over the hillsides.
          float wild = smoothstep(17.0, 25.0, abs(vAt.x) + 5.0 * (patches - 0.5));
          if (wild > 0.0) {
            vec2 q = mat2(0.94, 0.34, -0.34, 0.94) * g + 3.0 * vec2(noise(g * 0.05), noise(g * 0.05 + 30.0));
            q.x += step(1.0, mod(floor(q.y / 13.0), 2.0)) * 9.0;
            vec2 id = floor(q / vec2(18.0, 13.0)), f = fract(q / vec2(18.0, 13.0));
            float kind = hash(id + 3.7), turn = hash(id + 11.0) * 3.14;
            float rows = dot(g, vec2(cos(turn), sin(turn))) * 4.4;
            float seen = 1.0 - smoothstep(0.7, 2.2, fwidth(rows));
            float row = (0.5 + 0.5 * sin(rows)) * seen + 0.5 * (1.0 - seen);
            vec3 a = vec3(0.30, 0.49, 0.16), b = vec3(0.50, 0.68, 0.28);
            if (kind > 0.80) { a = vec3(0.56, 0.42, 0.13); b = vec3(0.86, 0.70, 0.30); }
            else if (kind > 0.66) { a = vec3(0.24, 0.40, 0.16); b = vec3(0.46, 0.33, 0.52); }
            else if (kind > 0.42) { a = vec3(0.17, 0.34, 0.12); b = vec3(0.44, 0.60, 0.22); }
            else if (kind > 0.24) { a = b = vec3(0.60, 0.71, 0.32); }
            vec3 field = mix(a, b, row) * (0.9 + 0.2 * patches);
            float edge = min(min(f.x, 1.0 - f.x) * 18.0, min(f.y, 1.0 - f.y) * 13.0);
            field = mix(vec3(0.07, 0.17, 0.06) * (0.8 + 0.7 * noise(g * 1.6)), field, smoothstep(0.32, 0.62, edge + 0.3 * noise(g * 1.4)));
            col = mix(col, field, wild);
          }
          // Shorter, paler grass beside the road.
          col = mix(col, vec3(0.56, 0.70, 0.33) * (0.92 + 0.16 * fine), 0.6 * smoothstep(0.1, 0.8, vNear));
          diffuseColor.rgb = col;`,
        );
      if (o.road)
        frag = frag.replace(
          "#include <color_fragment>",
          /* glsl */ `
          float side = abs(vLane.x) + (noise(vAt.xz * 2.2) - 0.5) * 0.16 + (noise(vAt.xz * 8.0) - 0.5) * 0.08;
          float grain = noise(vAt.xz * 9.0) * 0.6 + noise(vAt.xz * 23.0) * 0.4;
          vec3 sand = mix(vec3(0.80, 0.665, 0.43), vec3(0.945, 0.845, 0.625), 0.35 + 0.5 * grain);
          // Two ruts, worn by carts.
          sand *= 1.0 - 0.13 * (smoothstep(0.13, 0.0, abs(abs(vLane.x) - 0.36)));
          float stone = smoothstep(0.80, 0.86, noise(vAt.xz * 5.2 + 4.0));
          sand = mix(sand, vec3(0.70, 0.62, 0.48), stone * 0.55);
          vec3 earth = vec3(0.56, 0.41, 0.18) * (0.85 + 0.3 * grain);
          diffuseColor.rgb = mix(sand, earth, smoothstep(0.66, 0.80, side));
          diffuseColor.a = 1.0 - smoothstep(0.86, 0.97, side);`,
        );
      if (!o.ground && !o.road)
        frag = frag
          // Keeps far-off leaves from thinning out as their picture gets smaller.
          .replace("#include <map_fragment>", `#include <map_fragment>
            #ifdef USE_MAP
              vec2 texel = vMapUv * vec2(${512 * 4}.0, 512.0);
              float level = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
              diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + level * 0.28));
            #endif`)
          .replace("#include <color_fragment>", COLOURED)
          .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>${RAISED}`);
      frag = frag.replace(
        "#include <opaque_fragment>",
        `${o.ground || o.road ? CLOUDY : EDGED}
        ${o.windows ? "float pane = float(kind == 0) * smoothstep(0.42, 0.7, vColor.r) * smoothstep(0.34, 0.5, vColor.g) * (1.0 - smoothstep(0.36, 0.5, vColor.b)) * step(vColor.b * 1.45, vColor.g);\noutgoingLight += uLamps * pane * vec3(1.0, 0.66, 0.26) * 1.15;" : ""}
        #include <opaque_fragment>`,
      );
      s.fragmentShader = frag;
    };
    m.customProgramCacheKey = () => JSON.stringify([!!o.ground, !!o.road, !!o.windows, !!base.map]);
    return m;
  };
  // Edges of leaves are blended by coverage, so they stay smooth without sorting.
  const cutOut = { map: sheet, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
  const made = new Map<string, THREE.Material>();
  return {
    shared,
    sheet,
    /** The material for a model: with the leaf sheet if it has leaves on it. */
    of(geometry: THREE.BufferGeometry, o: { sway?: number; windows?: boolean } = {}) {
      const leaves = !!geometry.getAttribute("uv"), key = JSON.stringify([leaves, o]);
      if (!made.has(key)) made.set(key, build(o, { vertexColors: true, ...(leaves ? cutOut : o.sway ? { side: THREE.DoubleSide } : {}) }));
      return made.get(key)!;
    },
    ground: () => build({ ground: true }, {}),
    road: () => build({ road: true }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
  };
}
export type Paint = ReturnType<typeof createPaint>;
