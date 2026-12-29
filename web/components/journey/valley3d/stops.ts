import * as THREE from "three";
import type { Stop } from "./film";

/*
  What the camera closes in on: a shelf, a blanket, a page, a card, a phone,
  a billboard. Each is a flat surface; cover() stands the camera where that
  surface just fills the window, whatever the window's shape.
*/
export type Pose = { eye: THREE.Vector3; look: THREE.Vector3; up: THREE.Vector3 };
/** A flat surface: an object whose own z faces the reader and y is up. */
export type Surface = { on: THREE.Object3D; w: number; h: number };

export function cover({ on, w, h }: Surface, aspect: number, lens: number): Pose {
  on.updateWorldMatrix(true, false);
  const look = new THREE.Vector3().setFromMatrixPosition(on.matrixWorld);
  const x = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3();
  on.matrixWorld.extractBasis(x, up, out);
  const tan = Math.tan((lens * Math.PI) / 360) * 2;
  const away = Math.min(h / tan, w / (tan * aspect)) * 0.95;
  return { look, up: up.normalize(), eye: out.normalize().multiplyScalar(away).add(look) };
}

type Pen = CanvasRenderingContext2D;
export type Fonts = { /** Headlines. */ head: string; /** Everything else. */ body: string };
export type Words = Partial<Record<Stop, string>>;

const paper = (w: number, h: number, draw: (g: Pen) => void) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.textAlign = "center";
  g.textBaseline = "middle";
  draw(g);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};
/** Letters that fit: broken over lines, as large as the space allows. */
const letter = (g: Pen, text: string, x: number, y: number, w: number, size: number, font: string, colour: string, weight = 600) => {
  g.fillStyle = colour;
  g.font = `${weight} ${size}px ${font}`;
  const lines: string[] = [""];
  for (const word of text.split(" ")) {
    const next = `${lines[lines.length - 1]} ${word}`.trim();
    if (g.measureText(next).width > w && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.12));
};
const leaf = (g: Pen, x: number, y: number, s: number, turn: number, colour: string) => {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(0, s);
  g.bezierCurveTo(-s * 0.8, s * 0.3, -s * 0.5, -s * 0.7, 0, -s);
  g.bezierCurveTo(s * 0.5, -s * 0.7, s * 0.8, s * 0.3, 0, s);
  g.fill();
  g.restore();
};
const INK = "#304d3b";

/** The faces of everything there is to read, painted once. */
export function faces(words: Words, fonts: Fonts, photos: HTMLImageElement[]) {
  const { head } = fonts;
  const sheet = (w: number, h: number, map: THREE.Texture, lit = false) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshBasicMaterial({ map }) : new THREE.MeshLambertMaterial({ map }));
    m.receiveShadow = !lit;
    return m;
  };
  const lines = (g: Pen, x0: number, x1: number, y0: number, y1: number, step: number) => {
    g.strokeStyle = "rgb(111 157 176 / 0.4)";
    g.lineWidth = 2;
    for (let y = y0; y < y1; y += step) {
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1, y);
      g.stroke();
    }
  };
  const scrawl = (g: Pen, x0: number, y: number, length: number, seed: number) => {
    g.strokeStyle = "rgb(48 77 59 / 0.8)";
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x < length; x += 5) {
      const gap = Math.sin(x * 0.05 + seed) > 0.86;
      const yy = y - 7 + Math.sin(x * 0.55 + seed) * 7 * (0.6 + 0.4 * Math.sin(x * 0.17 + seed * 2));
      if (gap || !x) g.moveTo(x0 + x, yy);
      else g.lineTo(x0 + x, yy);
    }
    g.stroke();
  };

  const journal = new THREE.Group();
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.39, 0.016), new THREE.MeshLambertMaterial({ color: "#a5644c" }));
  cover.position.z = -0.014;
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.526, 0.36, 0.012), new THREE.MeshLambertMaterial({ color: "#efe6c9" }));
  block.position.z = -0.0065;
  const spread = sheet(0.52, 0.355, paper(1200, 820, (g) => {
    g.fillStyle = "#f7f1d9";
    g.fillRect(0, 0, 1200, 820);
    const fold = g.createLinearGradient(520, 0, 680, 0);
    fold.addColorStop(0, "rgb(120 96 50 / 0)");
    fold.addColorStop(0.5, "rgb(120 96 50 / 0.42)");
    fold.addColorStop(1, "rgb(120 96 50 / 0)");
    g.fillStyle = fold;
    g.fillRect(520, 0, 160, 820);
    letter(g, words.journal ?? "", 300, 250, 430, 78, head, INK);
    leaf(g, 190, 560, 74, -0.5, "#91ad80");
    leaf(g, 300, 590, 88, 0.1, "#d58b70");
    leaf(g, 410, 555, 70, 0.6, "#eac66b");
    lines(g, 690, 1120, 130, 760, 62);
    for (let i = 0; i < 8; i++) scrawl(g, 700, 192 + i * 62, 270 + ((i * 97) % 130), i * 1.7);
  }));
  journal.add(cover, block, spread);

  const card = new THREE.Group();
  const dinner = sheet(0.4, 0.3, paper(960, 720, (g) => {
    g.fillStyle = "#fbf1d6";
    g.fillRect(0, 0, 960, 720);
    g.strokeStyle = "#eac66b";
    g.lineWidth = 16;
    g.strokeRect(34, 34, 892, 652);
    letter(g, words.card ?? "", 480, 340, 700, 116, head, INK);
    [["#d58b70", 170, 160, -0.5], ["#91ad80", 790, 160, 0.5], ["#91ad80", 170, 570, 0.4], ["#d58b70", 790, 570, -0.4]].forEach(([c, x, y, r]) => leaf(g, x as number, y as number, 46, r as number, c as string));
  }), true);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.404, 0.304, 0.006), new THREE.MeshLambertMaterial({ color: "#d58b70" }));
  back.position.z = -0.004;
  card.add(dinner, back);

  const notebook = new THREE.Group();
  const page = sheet(0.4, 0.27, paper(900, 610, (g) => {
    g.fillStyle = "#fbf0d9";
    g.fillRect(0, 0, 900, 610);
    lines(g, 40, 860, 70, 590, 46);
    for (let i = 0; i < 6; i++) scrawl(g, 60 + (i % 2) * 20, 116 + i * 46, 300 - ((i * 83) % 110), i * 2.3);
    for (let i = 0; i < 9; i++) scrawl(g, 500, 116 + i * 46, 340 - ((i * 61) % 120), i * 1.3 + 4);
    leaf(g, 200, 470, 66, 0.3, "#91ad80");
    leaf(g, 300, 490, 52, -0.4, "#eac66b");
    g.fillStyle = "rgb(120 96 50 / 0.3)";
    g.fillRect(446, 0, 8, 610);
  }));
  const boards = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.295, 0.014), new THREE.MeshLambertMaterial({ color: "#4f7a86" }));
  boards.position.z = -0.009;
  notebook.add(page, boards);

  const phone = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.32, 0.016), new THREE.MeshLambertMaterial({ color: "#24392c" }));
  shell.position.z = -0.0095;
  const screen = sheet(0.152, 0.3, paper(608, 1200, (g) => {
    g.fillStyle = "#304d3b";
    g.fillRect(0, 0, 608, 1200);
    letter(g, words.phone ?? "", 304, 230, 480, 78, head, "#f7f3e8");
    [["#f7f3e8", 420], ["#eac66b", 610], ["#91ad80", 800], ["#d58b70", 990]].forEach(([c, y]) => {
      g.fillStyle = "rgb(247 243 232 / 0.12)";
      g.beginPath();
      g.roundRect(44, y as number, 520, 160, 28);
      g.fill();
      g.fillStyle = c as string;
      g.beginPath();
      g.arc(124, (y as number) + 80, 40, 0, 7);
      g.fill();
      g.fillRect(200, (y as number) + 54, 280, 16);
      g.globalAlpha = 0.5;
      g.fillRect(200, (y as number) + 92, 200, 14);
      g.globalAlpha = 1;
    });
  }), true);
  phone.add(shell, screen);

  const poster = sheet(5.92, 3.52, paper(1480, 880, (g) => {
    g.fillStyle = "#f4dccf";
    g.fillRect(0, 0, 1480, 880);
    g.fillStyle = "#eac9b6";
    g.beginPath();
    g.ellipse(740, 960, 1000, 260, 0, 0, 7);
    g.fill();
    photos.forEach((img, i) => {
      const x = i ? 1140 : 60, w = 280, h = 350;
      if (!img.naturalWidth) return;
      g.save();
      g.translate(x + w / 2, 470);
      g.rotate(i ? 0.05 : -0.05);
      g.fillStyle = "#fffaf0";
      g.fillRect(-w / 2 - 18, -h / 2 - 18, w + 36, h + 70);
      g.drawImage(img, -w / 2, -h / 2, w, h);
      g.restore();
    });
    letter(g, words.billboard ?? "", 740, 430, 640, 128, head, INK);
    leaf(g, 640, 150, 44, -0.5, "#91ad80");
    leaf(g, 740, 130, 52, 0, "#d58b70");
    leaf(g, 840, 150, 44, 0.5, "#eac66b");
  }), true);
  const notice = (text: string, ground: string, accent: string) => sheet(2.34, 1.64, paper(1100, 770, (g) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, 1100, 770);
    letter(g, text, 550, 330, 820, 112, head, INK);
    g.fillStyle = accent;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.arc(370 + i * 60, 600 + Math.sin(i * 0.9) * 14, 11, 0, 7);
      g.fill();
    }
  }), true);
  return { journal, spread, card, dinner, notebook, page, phone, screen, poster, members: notice(words.members ?? "", "#f0e3d6", "#d58b70"), questions: notice(words.questions ?? "", "#dde3d3", "#6b8a5c") };
}
