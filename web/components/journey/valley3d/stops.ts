import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { checkInNotes, sampleWeek } from "@/content/explore";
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
export type Fonts = { /** Headlines. */ head: string; /** Everything else. */ body: string; /** Handwriting. */ hand: string };
export type Words = Partial<Record<Stop, string>>;

const paper = (w: number, h: number, draw: (g: Pen) => void, sharp = 1) => {
  const c = document.createElement("canvas");
  c.width = w * sharp;
  c.height = h * sharp;
  const g = c.getContext("2d")!;
  g.scale(sharp, sharp);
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
/** A painted leaf: a wash of colour, one half darker, with its veins. */
const leaf = (g: Pen, x: number, y: number, s: number, turn: number, colour: string) => {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  const half = (side: number) => {
    g.beginPath();
    g.moveTo(0, s);
    g.bezierCurveTo(side * s * 0.8, s * 0.3, side * s * 0.5, -s * 0.7, 0, -s);
    g.closePath();
  };
  const wash = g.createLinearGradient(0, -s, 0, s);
  wash.addColorStop(0, "rgb(255 255 255 / 0.28)");
  wash.addColorStop(0.55, "rgb(255 255 255 / 0)");
  wash.addColorStop(1, "rgb(48 40 20 / 0.2)");
  for (const side of [-1, 1]) {
    half(side);
    g.fillStyle = colour;
    g.fill();
    g.fillStyle = wash;
    g.fill();
    if (side > 0) {
      g.fillStyle = "rgb(48 60 30 / 0.13)";
      g.fill();
    }
  }
  g.lineCap = "round";
  g.strokeStyle = "rgb(48 60 36 / 0.5)";
  g.lineWidth = s * 0.035;
  g.beginPath();
  g.moveTo(0, -s * 0.9);
  g.quadraticCurveTo(s * 0.03, s * 0.2, 0, s * 1.24);
  g.stroke();
  g.lineWidth = s * 0.018;
  g.beginPath();
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
    const at = s * (0.72 - i * 0.26), l = s * 0.36 * Math.sin(((i + 1.2) / 7.4) * Math.PI);
    g.moveTo(0, at);
    g.quadraticCurveTo(side * l * 0.6, at - l * 0.35, side * l, at - l * 0.95);
  }
  g.stroke();
  g.restore();
};
/** Paper is never one flat colour: fibres, a little mottling, darker towards its edges. */
const grain = (g: Pen, w: number, h: number, seed = 1) => {
  let n = seed * 7919;
  const dice = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1500; i++) {
    const x = dice() * w, y = dice() * h, l = 3 + dice() * 9, a = dice() * 6.3;
    g.strokeStyle = dice() < 0.5 ? "rgb(120 92 40 / 0.07)" : "rgb(255 255 255 / 0.2)";
    g.lineWidth = 0.5 + dice() * 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.7) * l * 1.7, y + Math.sin(a + 0.7) * l * 1.7);
    g.stroke();
  }
  const edge = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
  edge.addColorStop(0, "rgb(150 110 50 / 0)");
  edge.addColorStop(1, "rgb(150 110 50 / 0.13)");
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
};
const INK = "#304d3b";

/** The faces of everything there is to read, painted once. */
export function faces(words: Words, fonts: Fonts, photos: HTMLImageElement[], small: boolean) {
  const sharp = small ? 1.5 : 2;
  const { head, body, hand } = fonts;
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
  /** A line in someone's hand: every word sits a little differently. */
  const write = (g: Pen, text: string, x: number, y: number, size: number, colour = "#33473c") => {
    g.save();
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.fillStyle = colour;
    g.font = `600 ${size}px ${hand}`;
    text.split(" ").forEach((word, i) => {
      g.save();
      g.translate(x, y + Math.sin(i * 2.3 + y) * size * 0.035);
      g.rotate(Math.sin(i * 1.7 + y * 0.3) * 0.012);
      g.fillText(word, 0, 0);
      g.restore();
      x += g.measureText(`${word} `).width;
    });
    g.restore();
    return x;
  };
  const stroke = (g: Pen, colour: string, width: number, path: () => void) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    path();
    g.stroke();
  };
  /** Wednesday's jar, with its cloud and its rain, in coloured pencil. */
  const jar = (g: Pen, x: number, y: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.fillStyle = "rgb(111 157 176 / 0.28)";
    g.beginPath();
    g.roundRect(-46, -20, 92, 74, 14);
    g.fill();
    g.fillStyle = "#fffdf6";
    g.strokeStyle = "#6f8f9f";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(-22, -26, 15, 2.6, 5.6);
    g.arc(2, -38, 19, 3.6, 6);
    g.arc(26, -26, 14, 4.2, 0.6);
    g.closePath();
    g.fill();
    g.stroke();
    ["#6f9db0", "#d58b70", "#6f9db0", "#91ad80", "#6f9db0"].forEach((c, i) => stroke(g, c, 3.4, () => {
      g.moveTo(-26 + i * 13, -8 + (i % 2) * 6);
      g.lineTo(-28 + i * 13, 12 + (i % 2) * 14);
    }));
    stroke(g, "#33473c", 4, () => {
      g.moveTo(-40, -66);
      g.quadraticCurveTo(-52, -54, -50, -40);
      g.lineTo(-49, 46);
      g.quadraticCurveTo(-46, 60, -30, 59);
      g.lineTo(32, 60);
      g.quadraticCurveTo(48, 58, 49, 44);
      g.lineTo(50, -42);
      g.quadraticCurveTo(51, -56, 39, -66);
      g.moveTo(-43, -66);
      g.quadraticCurveTo(0, -60, 43, -67);
      g.lineTo(42, -80);
      g.quadraticCurveTo(0, -75, -42, -79);
      g.closePath();
    });
    g.restore();
  };
  /** The edge of many pages, seen from the side. */
  const leaves = paper(8, 64, (g) => {
    g.fillStyle = "#efe3c2";
    g.fillRect(0, 0, 8, 64);
    for (let y = 0; y < 64; y += 4) {
      g.fillStyle = `rgb(140 112 66 / ${0.22 + 0.2 * Math.sin(y * 1.9) ** 2})`;
      g.fillRect(0, y, 8, 1.6);
    }
  });
  /** An open book: a cover with round corners, and two blocks of pages that rise from the fold and curve down to their edges. */
  const openBook = (w: number, h: number, thick: number, colour: string, face: THREE.Texture) => {
    const book = new THREE.Group(), rim = 0.016, r = 0.02;
    const rounded = new THREE.Shape();
    const W = w / 2 + rim, H = h / 2 + rim;
    rounded.moveTo(-W + r, -H).lineTo(W - r, -H).quadraticCurveTo(W, -H, W, -H + r).lineTo(W, H - r).quadraticCurveTo(W, H, W - r, H).lineTo(-W + r, H).quadraticCurveTo(-W, H, -W, H - r).lineTo(-W, -H + r).quadraticCurveTo(-W, -H, -W + r, -H);
    const hide = new THREE.MeshLambertMaterial({ color: colour });
    const boards = new THREE.Mesh(new THREE.ExtrudeGeometry(rounded, { depth: 0.005, bevelSize: 0.0025, bevelThickness: 0.0025, bevelSegments: 3, curveSegments: 6 }), hide);
    boards.position.z = -thick - 0.0095;
    const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, h + rim * 2 - 0.018, 4, 12), hide);
    spine.position.z = -thick - 0.0095;
    spine.scale.x = 2;
    book.add(boards, spine);
    // How high the page is, from the fold (0) out to its edge (1).
    const rise = (x: number) => {
      const u = Math.min(1, Math.abs(x) / (w / 2));
      return thick * (-0.62 * Math.exp(-u * 17) + 0.34 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.8 - 0.42 * u ** 3);
    };
    const sheetOf = new THREE.PlaneGeometry(w, h, 72, 1), p = sheetOf.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setZ(i, rise(p.getX(i)));
    sheetOf.computeVertexNormals();
    const top = new THREE.Mesh(sheetOf, new THREE.MeshLambertMaterial({ map: face }));
    top.receiveShadow = true;
    const at: number[] = [], uv: number[] = [], ix: number[] = [];
    const skirt = (x0: number, y0: number, x1: number, y1: number, steps: number) => {
      for (let i = 0; i <= steps; i++) {
        const x = x0 + ((x1 - x0) * i) / steps, y = y0 + ((y1 - y0) * i) / steps, b = at.length / 3;
        at.push(x, y, rise(x), x * 1.012, y * 1.012, -thick - 0.002);
        uv.push(i / steps, 1, i / steps, 0);
        if (i) ix.push(b - 2, b - 1, b, b, b - 1, b + 1);
      }
    };
    skirt(-w / 2, -h / 2, w / 2, -h / 2, 48);
    skirt(w / 2, -h / 2, w / 2, h / 2, 1);
    skirt(w / 2, h / 2, -w / 2, h / 2, 48);
    skirt(-w / 2, h / 2, -w / 2, -h / 2, 1);
    const sides = new THREE.BufferGeometry();
    sides.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    sides.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    sides.setIndex(ix);
    sides.computeVertexNormals();
    book.add(top, new THREE.Mesh(sides, new THREE.MeshLambertMaterial({ map: leaves, side: THREE.DoubleSide })));
    // A ribbon to keep the place.
    const ribbon = new THREE.PlaneGeometry(0.009, h + 0.075, 1, 24), q = ribbon.getAttribute("position");
    for (let i = 0; i < q.count; i++) {
      const y = q.getY(i) - 0.036, over = Math.max(0, -h / 2 - y);
      q.setXYZ(i, q.getX(i) + 0.004 + 0.012 * Math.sin(over * 30), y, over ? rise(0) + 0.002 - over * 0.45 : rise(0) + 0.0022);
    }
    ribbon.computeVertexNormals();
    book.add(new THREE.Mesh(ribbon, new THREE.MeshLambertMaterial({ color: "#c2694c", side: THREE.DoubleSide })));
    return { book, top };
  };
  /** The shade that gathers in the fold. */
  const fold = (g: Pen, x: number, h: number, wide: number) => {
    const f = g.createLinearGradient(x - wide, 0, x + wide, 0);
    f.addColorStop(0, "rgb(120 92 46 / 0)");
    f.addColorStop(0.36, "rgb(120 92 46 / 0.07)");
    f.addColorStop(0.49, "rgb(96 70 34 / 0.42)");
    f.addColorStop(0.5, "rgb(70 48 22 / 0.75)");
    f.addColorStop(0.51, "rgb(96 70 34 / 0.42)");
    f.addColorStop(0.64, "rgb(120 92 46 / 0.07)");
    f.addColorStop(1, "rgb(120 92 46 / 0)");
    g.fillStyle = f;
    g.fillRect(x - wide, 0, wide * 2, h);
  };

  // The week that the section shows, as someone would keep it.
  const { book: journal, top: spread } = openBook(0.52, 0.355, 0.017, "#a5644c", paper(1200, 820, (g) => {
    g.fillStyle = "#f7f0d8";
    g.fillRect(0, 0, 1200, 820);
    grain(g, 1200, 820, 3);
    letter(g, words.journal ?? "", 300, 240, 430, 78, head, INK);
    leaf(g, 185, 555, 74, -0.5, "#91ad80");
    leaf(g, 300, 580, 88, 0.1, "#d58b70");
    leaf(g, 415, 552, 70, 0.6, "#eac66b");
    write(g, "found on our walk", 214, 742, 38, "#7c6a48");
    lines(g, 680, 1130, 190, 580, 62);
    write(g, sampleWeek.theme, 690, 112, 66, "#a4523a");
    stroke(g, "#d58b70", 4, () => {
      g.moveTo(690, 130);
      g.bezierCurveTo(790, 120, 900, 140, 1010, 126);
    });
    sampleWeek.days.slice(0, 5).forEach((d, i) => {
      const y = 243 + i * 62;
      write(g, d.short, 690, y, 46, "#a4523a");
      write(g, d.title.replace("Around the Table: ", ""), 780, y, 46);
      if (i < 3) stroke(g, "#5f8a4f", 5, () => {
        g.moveTo(1098, y - 16);
        g.lineTo(1107, y - 5);
        g.lineTo(1126, y - 32);
      });
    });
    jar(g, 1062, 694, 1.1);
    const asked = sampleWeek.days[2].ask.split(" "), half = Math.ceil(asked.length / 2);
    write(g, asked.slice(0, half).join(" "), 690, 650, 42, "#3f6476");
    write(g, asked.slice(half).join(" "), 690, 694, 42, "#3f6476");
    write(g, "After lunch!", 690, 756, 46, "#a4523a");
    stroke(g, "#a4523a", 3.5, () => {
      g.moveTo(896, 748);
      g.quadraticCurveTo(940, 754, 984, 730);
      g.moveTo(968, 728);
      g.lineTo(985, 729);
      g.lineTo(977, 744);
    });
    fold(g, 600, 820, 130);
  }, sharp));

  const card = new THREE.Group();
  const dinner = sheet(0.4, 0.3, paper(960, 720, (g) => {
    g.fillStyle = "#fbf1d6";
    g.fillRect(0, 0, 960, 720);
    grain(g, 960, 720, 5);
    g.strokeStyle = "#eac66b";
    g.lineWidth = 16;
    g.strokeRect(34, 34, 892, 652);
    letter(g, words.card ?? "", 480, 340, 700, 116, head, INK);
    [["#d58b70", 170, 160, -0.5], ["#91ad80", 790, 160, 0.5], ["#91ad80", 170, 570, 0.4], ["#d58b70", 790, 570, -0.4]].forEach(([c, x, y, r]) => leaf(g, x as number, y as number, 52, r as number, c as string));
  }, sharp), true);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.404, 0.304, 0.006), new THREE.MeshLambertMaterial({ color: "#d58b70" }));
  back.position.z = -0.004;
  card.add(dinner, back);

  const { book: notebook, top: page } = openBook(0.4, 0.27, 0.013, "#4f7a86", paper(900, 610, (g) => {
    g.fillStyle = "#fbf0d9";
    g.fillRect(0, 0, 900, 610);
    grain(g, 900, 610, 9);
    lines(g, 40, 420, 116, 590, 46);
    lines(g, 480, 860, 116, 590, 46);
    // How it went: the notes that the check-in in this section offers.
    write(g, sampleWeek.days[2].title, 66, 82, 54, "#a4523a");
    const notes = checkInNotes.filter((n) => n.label !== "No note").map((n) => n.label);
    notes.forEach((n, i) => {
      const words = n.split(" "), half = Math.ceil(words.length / 2), y = 156 + i * 138;
      g.fillStyle = "#d58b70";
      g.beginPath();
      g.arc(66, y - 11, 6, 0, 7);
      g.fill();
      write(g, words.slice(0, half).join(" "), 88, y, 43);
      write(g, words.slice(half).join(" "), 88, y + 46, 43);
    });
    // The page being written: the pencil is at the end of the last word (people.py, writing).
    write(g, "Next week", 500, 82, 54, "#a4523a");
    write(g, "less mess,", 504, 202, 43);
    write(g, "more", 504, 248, 43);
    write(g, "clouds", 504, 294, 43);
    leaf(g, 548, 500, 58, 0.3, "#91ad80");
    leaf(g, 632, 524, 48, -0.4, "#eac66b");
    fold(g, 450, 610, 100);
  }, sharp));

  const phone = new THREE.Group();
  const shell = new THREE.Mesh(new RoundedBoxGeometry(0.168, 0.32, 0.017, 5, 0.008), new THREE.MeshLambertMaterial({ color: "#1d2c23" }));
  shell.position.z = -0.0095;
  const screen = sheet(0.152, 0.3, paper(608, 1200, (g) => {
    g.fillStyle = "#304d3b";
    g.fillRect(0, 0, 608, 1200);
    letter(g, words.phone ?? "", 304, 230, 480, 78, head, "#f7f3e8");
    sampleWeek.days.slice(0, 4).forEach((d, i) => {
      const y = 400 + i * 188;
      g.fillStyle = i === 2 ? "#eac66b" : "#fffaf0";
      g.beginPath();
      g.roundRect(40, y, 528, 164, 28);
      g.fill();
      g.fillStyle = i === 2 ? "#304d3b" : "#e4ecd8";
      g.beginPath();
      g.arc(120, y + 82, 46, 0, 7);
      g.fill();
      g.fillStyle = i === 2 ? "#f7f3e8" : INK;
      g.font = `800 30px ${body}`;
      g.fillText(d.short, 120, y + 84);
      g.textAlign = "left";
      g.fillStyle = "#24392c";
      let size = 38;
      const title = d.title.replace("Around the Table: ", "");
      do g.font = `800 ${--size}px ${body}`;
      while (g.measureText(title).width > (i < 2 ? 262 : 350));
      g.fillText(title, 190, y + 62);
      g.fillStyle = "#4d6353";
      g.font = `600 27px ${body}`;
      g.fillText(`${d.who.split(",")[0]} · ${d.minutes} min`, 190, y + 108);
      g.textAlign = "center";
      if (i < 2) {
        g.fillStyle = "#91ad80";
        g.beginPath();
        g.arc(514, y + 82, 27, 0, 7);
        g.fill();
        stroke(g, "#fffaf0", 6, () => {
          g.moveTo(502, y + 83);
          g.lineTo(511, y + 92);
          g.lineTo(527, y + 72);
        });
      }
    });
  }, sharp), true);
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
  }, sharp), true);
  const notice = (text: string, ground: string, accent: string) => sheet(2.34, 1.64, paper(1100, 770, (g) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, 1100, 770);
    grain(g, 1100, 770, accent.length + text.length);
    letter(g, text, 550, 330, 820, 112, head, INK);
    // A sprig under the words.
    stroke(g, "#6b7f5c", 5, () => {
      g.moveTo(385, 620);
      g.bezierCurveTo(480, 588, 610, 648, 715, 606);
    });
    for (let i = 0; i < 8; i++) leaf(g, 408 + i * 41, 612 + Math.sin(i * 0.85 + 2.6) * 12 + (i % 2 ? 22 : -22), 25, (i % 2 ? 2.2 : 0.75), i % 3 === 1 ? "#eac66b" : accent);
  }, sharp), true);
  return { journal, spread, card, dinner, notebook, page, phone, screen, poster, members: notice(words.members ?? "", "#f0e3d6", "#d58b70"), questions: notice(words.questions ?? "", "#dde3d3", "#6b8a5c") };
}
