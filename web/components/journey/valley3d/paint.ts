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
const CLOUDY = /* glsl */ `
  float drift = sin(vAt.x * 0.045 + uTime * 0.11) * sin(vAt.z * 0.05 - uTime * 0.07 + 1.3) + 0.5 * sin(vAt.x * 0.09 - vAt.z * 0.07 + uTime * 0.16);
  outgoingLight *= 1.0 - 0.2 * uDay * smoothstep(0.35, 0.95, drift);`;

export function createPaint() {
  const shared = { uTime: { value: 0 }, uDay: { value: 1 }, uLamps: { value: 0 } };
  type Options = { sway?: number; windows?: boolean; ground?: boolean; road?: boolean };
  const build = (o: Options, base: THREE.MeshLambertMaterialParameters) => {
    const m = new THREE.MeshLambertMaterial(base);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, { uSway: { value: o.sway ?? 0 } });
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\nuniform float uTime, uSway;\nvarying vec3 vAt;\n${o.ground ? "attribute float aNear;\nvarying float vNear;" : ""}${o.road ? "varying vec2 vLane;" : ""}`)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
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
      let frag = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uTime, uDay, uLamps;\nvarying vec3 vAt;\n${o.ground ? "varying float vNear;" : ""}${o.road ? "varying vec2 vLane;" : ""}\n${o.ground || o.road ? NOISE : ""}`);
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
      frag = frag.replace(
        "#include <opaque_fragment>",
        `${o.ground || o.road ? CLOUDY : ""}
        ${o.windows ? "float pane = smoothstep(0.42, 0.7, vColor.r) * smoothstep(0.34, 0.5, vColor.g) * (1.0 - smoothstep(0.36, 0.5, vColor.b)) * step(vColor.b * 1.45, vColor.g);\noutgoingLight += uLamps * pane * vec3(1.0, 0.66, 0.26) * 1.15;" : ""}
        #include <opaque_fragment>`,
      );
      s.fragmentShader = frag;
    };
    m.customProgramCacheKey = () => JSON.stringify([!!o.ground, !!o.road, !!o.windows]);
    return m;
  };
  const plain = build({}, { vertexColors: true });
  return {
    shared,
    plain,
    lit: build({ windows: true }, { vertexColors: true }),
    leafy: (sway: number) => build({ sway }, { vertexColors: true, side: THREE.DoubleSide }),
    ground: () => build({ ground: true }, {}),
    road: () => build({ road: true }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
  };
}
export type Paint = ReturnType<typeof createPaint>;
