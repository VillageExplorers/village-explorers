import * as THREE from "three";
import type { createFolk } from "./folk";

/* The two explorers: they walk as far as the story has got, and stand still when it does. */
export function createCrew(single: (name: string) => THREE.Object3D, journal: THREE.Object3D, phone: THREE.Object3D, folk: ReturnType<typeof createFolk>) {
  const crew = new THREE.Group(), grown = new THREE.Group(), kid = new THREE.Group();
  grown.position.x = -0.4;
  kid.position.x = 0.43;
  crew.add(grown, kid);
  const part = (name: string, x: number, y: number, parent: THREE.Object3D) => {
    const g = single(name);
    g.position.set(x, y, 0);
    parent.add(g);
    return g;
  };
  folk.dress(part("grownup", 0, 0, grown), "grownup");
  folk.dress(part("child", 0, 0, kid), "child");
  const legs = [part("grownup_leg", -0.1, 0.95, grown), part("grownup_leg", 0.1, 0.95, grown), part("child_leg", -0.07, 0.5, kid), part("child_leg", 0.07, 0.5, kid)];
  const arms = [part("grownup_arm", -0.21, 1.4, grown), part("child_arm", 0.14, 0.79, kid)];
  // Hand in hand: the two hands are one piece, and both arms reach for it wherever the walk has taken the shoulders.
  const hands = part("clasped", 0, 0, crew);
  const holds = [
    { arm: part("grownup_hold", 0, 0, crew), body: grown, at: new THREE.Vector3(0.21, 1.4, 0), wrist: new THREE.Vector3(-0.012, 0.098, 0), long: 0.48 },
    { arm: part("child_hold", 0, 0, crew), body: kid, at: new THREE.Vector3(-0.14, 0.79, 0), wrist: new THREE.Vector3(0.066, -0.012, 0.004), long: 0.21 },
  ];
  const down = new THREE.Vector3(0, -1, 0), to = new THREE.Vector3();
  const join = (swing: number) => {
    hands.position.set(0.035, 0.87 + (grown.position.y + kid.position.y) / 2, -swing);
    for (const h of holds) {
      h.arm.position.copy(h.at).applyQuaternion(h.body.quaternion).add(h.body.position);
      to.copy(hands.position).add(h.wrist).sub(h.arm.position);
      h.arm.scale.y = to.length() / h.long;
      h.arm.quaternion.setFromUnitVectors(down, to.normalize());
    }
  };
  const carry = part("grownup_carry", -0.21, 1.4, grown), calling = part("grownup_phone", -0.21, 1.4, grown);
  // Held out and tipped up towards the face, a little to the side so there is a view over the shoulder.
  journal.position.set(-0.3, 1.235, -0.46);
  phone.position.set(-0.19, 1.31, -0.375);
  for (const o of [journal, phone]) {
    o.rotation.set(o === phone ? -0.62 : -0.8, 0, 0);
    grown.add(o);
  }

  const soft = document.createElement("canvas");
  soft.width = soft.height = 64;
  const pen = soft.getContext("2d")!;
  const dark = pen.createRadialGradient(32, 32, 4, 32, 32, 32);
  dark.addColorStop(0, "rgb(24 40 28 / 0.55)");
  dark.addColorStop(1, "rgb(24 40 28 / 0)");
  pen.fillStyle = dark;
  pen.fillRect(0, 0, 64, 64);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -60 }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(-0.2, 0.12, 0.05);
  shade.renderOrder = 4;
  crew.add(shade);

  let pace = 0, last = 0, reading = 0;
  return {
    group: crew,
    /** What the grown-up has in hand. */
    hold(what: "journal" | "phone" | null) {
      journal.visible = what === "journal";
      phone.visible = what === "phone";
      carry.visible = what === "journal";
      calling.visible = what === "phone";
      arms[0].visible = !what;
      reading += ((what ? 1 : 0) - reading) * 0.08;
    },
    /** `d` metres along the road; `read` 1 when they have turned to the signpost. */
    move(d: number, read: number, clock: number, dt: number) {
      const speed = dt > 0 ? Math.min(1, Math.abs(d - last) / dt / 0.8) : 0;
      last = d;
      pace += (speed - pace) * Math.min(1, dt * 7);
      const step = d * 2.5;
      legs.forEach((g, i) => (g.rotation.x = Math.sin(step * (i > 1 ? 1.45 : 1) + (i % 2) * Math.PI) * (i > 1 ? 0.52 : 0.42) * pace));
      arms.forEach((g, i) => (g.rotation.x = Math.sin(step * (i ? 1.45 : 1) + (i ? 0 : Math.PI)) * 0.4 * pace));
      grown.position.y = Math.abs(Math.cos(step)) * 0.035 * pace + 0.05;
      kid.position.y = Math.abs(Math.cos(step * 1.45)) * 0.04 * pace + 0.05 + Math.max(0, Math.sin(clock * 5)) * 0.03 * read * Math.max(0, Math.sin(clock * 0.7));
      // Standing still, they breathe and shift their weight; less so with a page to be read.
      const idle = 1 - pace;
      grown.rotation.z = Math.sin(step) * 0.022 * pace + Math.sin(clock * 0.6) * 0.009 * idle * (1 - reading);
      kid.rotation.z = Math.sin(step * 1.45) * 0.035 * pace + Math.sin(clock * 1.15) * 0.03 * idle;
      arms[1].rotation.x += Math.sin(clock * 1.7) * 0.16 * idle;
      join(Math.sin(step) * 0.05 * pace);
      folk.walkers(clock, reading);
    },
    /** Standing still, for working out where the camera goes. */
    still() {
      grown.position.y = kid.position.y = 0.05;
      grown.rotation.z = kid.rotation.z = 0;
      join(0);
    },
  };
}
