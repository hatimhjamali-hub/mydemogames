// Zesto look: textures, bottles, crate, bee. Everything here is shared and cached,
// so a reskin for another brand mostly means swapping the files in /assets and BRAND.
import * as THREE from 'three';

export const BRAND = {
  labels: {
    mango: 'assets/label-mango.png',
    orange: 'assets/label-orange.png',
    lime: 'assets/label-lime.png',
  },
  crateLogo: 'assets/logo-reversed.png',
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

// ---------- Golden label: made from the mango label at load time ----------
function makeGoldenLabel() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = async () => {
    try { await document.fonts.load('800 64px Outfit'); await document.fonts.load('500 26px Outfit'); } catch {}
    ctx.drawImage(img, 0, 0);
    // turn every colour gold while keeping light and shade
    ctx.globalCompositeOperation = 'color';
    const g = ctx.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, '#FFE27A'); g.addColorStop(1, '#E0A800');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
    ctx.globalCompositeOperation = 'source-over';
    // swap the flavour text for GOLDEN
    ctx.fillStyle = '#FFD44D';
    ctx.fillRect(60, 210, 520, 140);
    ctx.fillStyle = '#2E2200';
    ctx.font = '800 64px Outfit';
    ctx.textBaseline = 'top';
    ctx.fillText('GOLDEN', 72, 222);
    ctx.font = '500 26px Outfit';
    ctx.fillText('Limited edition  ·  +50 points', 72, 306);
    t.needsUpdate = true;
  };
  img.src = BRAND.labels.mango;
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
      map: isGold ? makeGoldenLabel() : tex(BRAND.labels[key]),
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

// ---------- Crate ----------
export function makeCrate(W, H) {
  const g = new THREE.Group();
  const woodTex = makeWoodTexture();
  const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 });
  const inside = new THREE.MeshStandardMaterial({ color: 0x6E3A10, roughness: 0.9 });
  const D = 1.1, T = 0.16;
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, H, T), inside);
  back.position.z = -D / 2 + T / 2;
  const front = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.8, T), wood);
  front.position.set(0, -H * 0.1, D / 2 - T / 2);
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), inside);
  bottom.position.y = -H / 2 + T / 2;
  const l = new THREE.Mesh(new THREE.BoxGeometry(T + 0.04, H, D), wood);
  l.position.x = -W / 2 + T / 2;
  const r = l.clone(); r.position.x = W / 2 - T / 2;
  // logo plate on the front
  const logoTex = tex(BRAND.crateLogo);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15 * 272 / 508),
    new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.5 })
  );
  plate.position.set(0, -H * 0.1, D / 2 + 0.005);
  g.add(back, front, bottom, l, r, plate);
  return g;
}
