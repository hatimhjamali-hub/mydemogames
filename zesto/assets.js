// Zesto look: textures, bottles, crate, bee. Everything here is shared and cached,
// so a reskin for another brand mostly means swapping the files in /assets and BRAND.
import * as THREE from 'three';

export const BRAND = {
  labels: {
    mango: 'assets/label-mango.png',
    orange: 'assets/label-orange.png',
    lime: 'assets/label-lime.png',
    golden: 'assets/label-golden.png',
  },
  crateLogo: 'assets/logo-reversed.png',
  // What the player moves: bottle-crate, cooler, juice-glass, wicker-basket or wood-crate
  // (see zesto/buckets.html for pictures of each).
  bucket: 'bottle-crate',
  // juice = colour of the bottle glass (deeper than the label so the label stands out)
  // splash = colour of the juice splash when caught
  flavours: [
    { name: 'mango',  juice: 0xD9780A, splash: 0xFFB020, cap: 0x8A3A06 },
    { name: 'orange', juice: 0xC8460C, splash: 0xFF7A1A, cap: 0x7A2A06 },
    { name: 'lime',   juice: 0x3E8E22, splash: 0x7CC242, cap: 0x1F4F14 },
  ],
  golden: { juice: 0xF2B705, splash: 0xFFE27A, cap: 0x8A5A00 },
  music: 'assets/music.mp3', // CC0: "Happy Clappy Loop" by OwlishMedia (opengameart.org/content/happy-clappy-loop)
  outline: 0x2B1600,
  // Prize rules: the client sets these numbers for their event.
  prize: {
    regularScore: 500,   // reach this to win a mystery drink code
    goldenScore: 900,    // reach this and the code also enters the Golden draw
    goldenOdds: 0.25,    // chance a Golden-draw code turns out to be Golden
    codePrefix: 'ZST',
  },
  // Stall screen: after this many idle seconds the start screen turns into a
  // self-playing demo, and a finished player's screens go back to the start.
  kiosk: { attractAfter: 30, resetAfter: 60 },
  playUrl: 'https://mydemogames.duckdns.org/zesto/', // what the QR code opens
};

const loader = new THREE.TextureLoader();
function tex(url) {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- Crate wood: drawn once on a canvas ----------
function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  const planks = 3;
  for (let i = 0; i < planks; i++) {
    const y = (i * 256) / planks, h = 256 / planks;
    ctx.fillStyle = ['#D08A40', '#C47E36', '#D99550'][i];
    ctx.fillRect(0, y, 512, h);
    // grain
    ctx.strokeStyle = 'rgba(120,60,10,0.18)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      const gy = y + 8 + Math.random() * (h - 16);
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, gy + Math.sin(x / 60 + k) * 3);
      ctx.stroke();
    }
    // gap between planks
    ctx.fillStyle = '#7A3E0E';
    ctx.fillRect(0, y + h - 5, 512, 5);
  }
  // nails
  ctx.fillStyle = '#5A2D08';
  for (let i = 0; i < planks; i++) {
    const y = (i * 256) / planks + 256 / planks / 2;
    for (const x of [18, 494]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Shared geometry ----------
// Bottle silhouette: rounded base, straight body, curved shoulder, neck.
const profile = [
  [0.0, -0.62], [0.30, -0.62], [0.37, -0.57], [0.38, -0.5],
  [0.38, 0.22], [0.36, 0.32], [0.30, 0.42], [0.21, 0.52],
  [0.16, 0.6], [0.15, 0.72], [0.0, 0.72],
].map(([x, y]) => new THREE.Vector2(x, y));
const bottleGeo = new THREE.LatheGeometry(profile, 32);
const LABEL_ARC = Math.PI * 1.3; // label wraps 234° of the bottle, centred on the front
const labelGeo = new THREE.CylinderGeometry(0.386, 0.386, 0.62, 40, 1, true, -LABEL_ARC / 2, LABEL_ARC);
const capGeo = new THREE.CylinderGeometry(0.175, 0.175, 0.16, 20);
const ringGeo = new THREE.TorusGeometry(0.165, 0.025, 6, 20);

// Cartoon outline: a slightly bigger copy drawn inside-out in dark ink
const outlineMat = new THREE.MeshBasicMaterial({ color: BRAND.outline, side: THREE.BackSide });
function outlineOf(geo, scale = 1.08) {
  const o = new THREE.Mesh(geo, outlineMat);
  o.scale.setScalar(scale);
  return o;
}

const cache = new Map();
function bottleMaterials(key) {
  if (cache.has(key)) return cache.get(key);
  const isGold = key === 'golden';
  const spec = isGold ? BRAND.golden : BRAND.flavours.find(f => f.name === key);
  const mats = {
    body: new THREE.MeshPhysicalMaterial({
      color: spec.juice, roughness: 0.18, metalness: isGold ? 0.55 : 0.0,
      clearcoat: 1, clearcoatRoughness: 0.15,
      emissive: spec.juice, emissiveIntensity: isGold ? 0.3 : 0.18,
    }),
    label: new THREE.MeshStandardMaterial({
      map: tex(BRAND.labels[key]),
      roughness: 0.55,
    }),
    cap: new THREE.MeshStandardMaterial({ color: spec.cap, roughness: 0.4, metalness: isGold ? 0.6 : 0.1 }),
  };
  cache.set(key, mats);
  return mats;
}

export function makeBottle(key) {
  const m = bottleMaterials(key);
  const g = new THREE.Group();
  const body = new THREE.Mesh(bottleGeo, m.body);
  const label = new THREE.Mesh(labelGeo, m.label);
  label.position.y = -0.16;
  const cap = new THREE.Mesh(capGeo, m.cap);
  cap.position.y = 0.8;
  const ring = new THREE.Mesh(ringGeo, m.cap);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.7;
  const capLine = outlineOf(capGeo, 1.3);
  capLine.position.y = 0.8;
  g.add(outlineOf(bottleGeo, 1.13), capLine, body, label, cap, ring);
  g.scale.setScalar(key === 'golden' ? 1.45 : 1.3);
  return g;
}

// ---------- Bee ----------
const beeMats = {
  yellow: new THREE.MeshStandardMaterial({ color: 0xFFD21F, roughness: 0.45 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1E1B18, roughness: 0.6 }),
  wing: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, roughness: 0.2 }),
  white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
};
const beeGeo = {
  body: new THREE.SphereGeometry(0.42, 20, 16),
  stripe: new THREE.TorusGeometry(0.4, 0.075, 8, 24),
  wing: new THREE.SphereGeometry(0.26, 12, 8),
  eye: new THREE.SphereGeometry(0.1, 10, 8),
  pupil: new THREE.SphereGeometry(0.05, 8, 6),
  sting: new THREE.ConeGeometry(0.08, 0.22, 8),
};
export function makeBee() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(beeGeo.body, beeMats.yellow);
  body.scale.set(1.3, 1, 1);
  const line = outlineOf(beeGeo.body, 1);
  line.scale.set(1.3 * 1.13, 1.13, 1.13);
  g.add(line);
  const s1 = new THREE.Mesh(beeGeo.stripe, beeMats.black);
  s1.rotation.y = Math.PI / 2; s1.position.x = -0.12;
  const s2 = new THREE.Mesh(beeGeo.stripe, beeMats.black);
  s2.rotation.y = Math.PI / 2; s2.position.x = 0.2; s2.scale.setScalar(0.92);
  const w1 = new THREE.Mesh(beeGeo.wing, beeMats.wing);
  w1.scale.set(1, 0.5, 0.3); w1.position.set(0, 0.42, 0.12);
  const w2 = new THREE.Mesh(beeGeo.wing, beeMats.wing);
  w2.scale.set(1, 0.5, 0.3); w2.position.set(0, 0.42, -0.12);
  const eye = new THREE.Mesh(beeGeo.eye, beeMats.white);
  eye.position.set(-0.42, 0.12, 0.25);
  const pupil = new THREE.Mesh(beeGeo.pupil, beeMats.black);
  pupil.position.set(-0.49, 0.12, 0.31);
  const sting = new THREE.Mesh(beeGeo.sting, beeMats.black);
  sting.rotation.z = -Math.PI / 2; sting.position.x = 0.6;
  g.add(body, s1, s2, w1, w2, eye, pupil, sting);
  g.userData.wings = [w1, w2];
  return g;
}

// ---------- Buckets: what the player moves ----------
// Every bucket fits the same box (W wide, rim at H/2, about 1.1 deep), so catching works
// the same whichever one a client picks: set BRAND.bucket.
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}
function logoPlate(width, x, y, z) {
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width * 272 / 508),
    new THREE.MeshStandardMaterial({ map: tex(BRAND.crateLogo), roughness: 0.5 })
  );
  plate.position.set(x, y, z);
  return plate;
}

// The plain wooden crate (the first version).
function woodCrate(W, H) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.85 });
  const inside = mat(0x6E3A10, { roughness: 0.9 });
  const D = 1.1, T = 0.16;
  g.add(
    box(W, H, T, inside, 0, 0, -D / 2 + T / 2),
    box(W, H * 0.8, T, wood, 0, -H * 0.1, D / 2 - T / 2),
    box(W, T, D, inside, 0, -H / 2 + T / 2, 0),
    box(T + 0.04, H, D, wood, -W / 2 + T / 2, 0, 0),
    box(T + 0.04, H, D, wood, W / 2 - T / 2, 0, 0),
    logoPlate(1.15, 0, -H * 0.1, D / 2 + 0.005),
  );
  return g;
}

// Plastic drinks crate in brand orange: 10 slots, a hand hole, and the bottles you
// catch show up standing in the slots.
function bottleCrate(W, H) {
  const g = new THREE.Group();
  const shell = mat(0xFF7A1A, { roughness: 0.45 });
  const rib = mat(0xE8590C, { roughness: 0.45 });
  const dark = mat(0xA9430B, { roughness: 0.7 });
  const D = 1.1, T = 0.1;
  const fz = D / 2 - T / 2;
  // back, bottom, sides
  g.add(box(W, H, T, dark, 0, 0, -D / 2 + T / 2), box(W, T, D, dark, 0, -H / 2 + T / 2, 0));
  for (const sx of [-1, 1]) g.add(box(T, H, D, shell, sx * (W / 2 - T / 2), 0, 0));
  // front: lower panel, a band with a hand hole in the middle, top bar
  const lowH = H * 0.62, holeH = H * 0.22, topH = H - lowH - holeH, holeW = 0.72;
  const lowY = -H / 2 + lowH / 2, holeY = -H / 2 + lowH + holeH / 2, topY = H / 2 - topH / 2;
  const sideW = (W - holeW) / 2;
  g.add(
    box(W, lowH, T, shell, 0, lowY, fz),
    box(sideW, holeH, T, shell, -(holeW + sideW) / 2, holeY, fz),
    box(sideW, holeH, T, shell, (holeW + sideW) / 2, holeY, fz),
    box(W + 0.03, topH, T + 0.04, rib, 0, topY, fz),       // thick top lip
    box(W + 0.03, 0.06, T + 0.04, rib, 0, -H / 2 + 0.05, fz), // foot rib
    logoPlate(0.86, 0, lowY + 0.02, D / 2 + 0.006),
  );
  // slot dividers: 5 across, 2 deep
  const iw = W - 2 * T, id = D - 2 * T, divH = H * 0.75, divY = -H / 2 + T + divH / 2 - 0.05;
  for (let k = 1; k < 5; k++) g.add(box(0.035, divH, id, dark, -iw / 2 + (k * iw) / 5, divY, 0));
  g.add(box(iw, divH, 0.035, dark, 0, divY, 0));
  // bottle tops for the slots, hidden until caught; back row first (it's the one you can see)
  const neckGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.42, 12);
  const capGeo2 = new THREE.CylinderGeometry(0.095, 0.095, 0.08, 12);
  const capMat = mat(BRAND.outline, { roughness: 0.4 });
  const slots = [];
  for (const z of [-id / 4, id / 4]) {
    for (let k = 0; k < 5; k++) {
      const top = new THREE.Group();
      const neck = new THREE.Mesh(neckGeo, mat(0xffffff, { roughness: 0.25 }));
      const cap = new THREE.Mesh(capGeo2, capMat);
      cap.position.y = 0.25;
      top.add(neck, cap);
      top.position.set(-iw / 2 + ((k + 0.5) * iw) / 5, H / 2 + 0.2, z);
      top.visible = false;
      g.add(top); slots.push(top);
    }
  }
  let filled = 0;
  g.userData.addBottle = color => {
    if (filled >= slots.length) return; // shortcut: a full crate stays full for the rest of the round
    const top = slots[filled++];
    top.children[0].material.color.setHex(color);
    top.visible = true;
  };
  g.userData.reset = () => { filled = 0; slots.forEach(t => (t.visible = false)); };
  return g;
}

// Drinks cooler with the lid open and ice inside.
function cooler(W, H) {
  const g = new THREE.Group();
  const body = mat(0xFF7A1A, { roughness: 0.4 });
  const band = mat(0xF4F8FA, { roughness: 0.35 });
  const inside = mat(0xA9D8EC, { roughness: 0.5 });
  const D = 1.1, T = 0.14;
  g.add(
    box(W, H, T, inside, 0, 0, -D / 2 + T / 2),
    box(W, T, D, inside, 0, -H / 2 + T / 2, 0),
    box(W, H, T, body, 0, 0, D / 2 - T / 2),
    box(T, H, D, body, -W / 2 + T / 2, 0, 0),
    box(T, H, D, body, W / 2 - T / 2, 0, 0),
    box(W + 0.04, 0.16, D + 0.04, band, 0, -H / 2 + 0.08, 0), // white base band
    logoPlate(0.9, 0, 0.02, D / 2 + 0.006),
  );
  // lid, hinged at the back and swung open
  const hinge = new THREE.Group();
  hinge.position.set(0, H / 2, -D / 2);
  hinge.add(box(W + 0.06, 0.16, D + 0.04, band, 0, 0.08, D / 2));
  hinge.rotation.x = -2.85; // tipped well back, so it reads as an open lid without hiding much
  g.add(hinge);
  // ice cubes peeking over the rim (fixed layout, so every cooler looks the same)
  const ice = new THREE.MeshPhysicalMaterial({ color: 0xE6F7FF, roughness: 0.08, transparent: true, opacity: 0.85, clearcoat: 1, emissive: 0x9CCFE3, emissiveIntensity: 0.45 }); // glow a little so the warm light doesn't make it look dirty
  const cubeGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
  [[-0.8, 0.1, 0.3], [-0.45, -0.2, 0.5], [-0.1, 0.25, 0.6], [0.3, -0.15, 0.2], [0.65, 0.2, 0.9], [0.85, -0.25, 0.4], [-0.95, -0.15, 1.1], [0.05, -0.05, 1.4]]
    .forEach(([x, z, r]) => {
      const c = new THREE.Mesh(cubeGeo, ice);
      c.position.set(x, H / 2 - 0.12, z);
      c.rotation.set(r, r * 1.7, r * 0.6);
      g.add(c);
    });
  return g;
}

// A big glass of juice with a straw and an orange slice.
function juiceGlass(W, H) {
  const g = new THREE.Group();
  const h = 1.5, rTop = W / 2 * 0.95, rBot = rTop * 0.8, y0 = H / 2 - h / 2;
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.3, side: THREE.DoubleSide, clearcoat: 1 });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 40, 1, true), glassMat);
  glass.position.y = y0;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(rBot, rBot, 0.1, 40), glassMat);
  base.position.y = y0 - h / 2 + 0.05;
  const hJ = h * 0.6, rJ = rBot + (rTop - rBot) * 0.6;
  const juice = new THREE.Mesh(new THREE.CylinderGeometry(rJ * 0.97, rBot * 0.97, hJ, 40),
    new THREE.MeshPhysicalMaterial({ color: 0xFF8A1F, roughness: 0.2, transparent: true, opacity: 0.9, clearcoat: 0.6 }));
  juice.position.y = y0 - h / 2 + 0.1 + hJ / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(rTop, 0.03, 8, 48), mat(0xffffff, { roughness: 0.2 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = H / 2;
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 12), mat(0xE8590C, { roughness: 0.4 }));
  straw.position.set(-0.45, H / 2 - 0.1, -0.2); straw.rotation.z = 0.35;
  // orange slice sitting on the rim
  const slice = new THREE.Group();
  slice.add(new THREE.Mesh(new THREE.CircleGeometry(0.4, 32, 0, Math.PI), mat(0xFF8A1F, { side: THREE.DoubleSide })));
  const pith = new THREE.Mesh(new THREE.CircleGeometry(0.33, 32, 0, Math.PI), mat(0xFFC46B, { side: THREE.DoubleSide }));
  pith.position.z = 0.005; slice.add(pith);
  slice.position.set(rTop * 0.75, H / 2 - 0.05, rTop * 0.55); slice.rotation.y = -0.6;
  const logo = logoPlate(0.8, 0, y0 - 0.1, rTop * 0.92);
  g.add(base, juice, glass, rim, straw, slice, logo);
  return g;
}

// Woven picnic basket.
function makeWickerTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7A4A1C'; ctx.fillRect(0, 0, 256, 128);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 9; col++) {
      const x = col * 32 - (row % 2 ? 16 : 0), y = row * 16;
      ctx.fillStyle = (row + col) % 2 ? '#C8914E' : '#B97F3E';
      ctx.beginPath(); ctx.ellipse(x + 16, y + 8, 15, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}
function wickerBasket(W, H) {
  const g = new THREE.Group();
  const D = 1.1;
  const weave = new THREE.MeshStandardMaterial({ map: makeWickerTexture(), roughness: 0.9, side: THREE.DoubleSide });
  // a square frustum: a 4-sided cylinder turned 45°, squashed to the basket's depth
  const rTop = W / Math.SQRT2, rBot = rTop * 0.82;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, H, 4, 1, true).rotateY(Math.PI / 4), weave);
  body.scale.z = D / W;
  const bottom = box(W * 0.82, 0.08, D * 0.82, mat(0x6A3E15), 0, -H / 2 + 0.04, 0);
  // rope rim along the top edges
  const rope = mat(0xE2B877, { roughness: 0.8 });
  const rimX = new THREE.CylinderGeometry(0.07, 0.07, W + 0.1, 10), rimZ = new THREE.CylinderGeometry(0.07, 0.07, D + 0.1, 10);
  for (const z of [-D / 2, D / 2]) { const r = new THREE.Mesh(rimX, rope); r.rotation.z = Math.PI / 2; r.position.set(0, H / 2, z); g.add(r); }
  for (const x of [-W / 2, W / 2]) { const r = new THREE.Mesh(rimZ, rope); r.rotation.x = Math.PI / 2; r.position.set(x, H / 2, 0); g.add(r); }
  g.add(body, bottom, logoPlate(0.8, 0, -0.02, D / 2 + 0.02));
  return g;
}

export const BUCKETS = {
  'bottle-crate': bottleCrate,
  'cooler': cooler,
  'juice-glass': juiceGlass,
  'wicker-basket': wickerBasket,
  'wood-crate': woodCrate,
};
export function makeBucket(kind, W, H) { return (BUCKETS[kind] ?? bottleCrate)(W, H); }
