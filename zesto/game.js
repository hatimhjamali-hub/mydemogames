import * as THREE from 'three';
import { BRAND, makeBottle, makeBee, makeBucket } from './assets.js';
import { sfx, unlockAudio, toggleMute, isMuted, startMusic, stopMusic, setQuiet } from './audio.js';
import { initScreens, showResults, hideScreens } from './screens.js';

// ---------- Rules (from the agreed plan) ----------
const RULES = {
  roundSeconds: 45,
  bottlePoints: 10,
  goldenPoints: 50,
  beePenalty: -20,
  speedUpEvery: 15,      // seconds
  speedUpFactor: 0.25,   // +25% fall speed per step
  comboNeeded: 5,        // catches in a row before points double
  comboMultiplier: 2,
  warmupMin: 5,          // slow opening lasts a random 5–8 seconds
  warmupMax: 8,
  warmupFall: 0.7,       // fall speed during the warm-up (70%)
  warmupInterval: 0.95,  // seconds between items during the warm-up
};

const SPAWN = {
  baseInterval: 0.62,    // seconds between items at the start
  minInterval: 0.36,
  intervalStep: 0.1,     // shorter gap after each speed-up
  beeChance: 0.24,
  goldenChance: 0.04,
  pairChance: 0.3,       // sometimes two items drop at once, far apart: you must choose
  beeEscort: 0.35,       // chance a bottle comes with a bee right next to it
  baseFall: 5.4,         // world units per second
  goldenSpeed: 1.6,
};
const BASKET_MAX_SPEED = 12; // world units per second: the crate can't teleport to the mouse

const FLAVOURS = BRAND.flavours;

// ---------- Scene ----------
const VIEW_H = 16;            // world units visible vertically
const MAX_PLAY_W = 11;        // cap the play width on wide screens
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, VIEW_H / 2, -VIEW_H / 2, 0.1, 100);
camera.position.set(0, 0, 20);

scene.add(new THREE.HemisphereLight(0xffffff, 0xffc27a, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(-4, 8, 10);
scene.add(sun);

let viewW = 10, playW = 10;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  if (!w || !h) return; // hidden/zero-size window: keep the last good size
  renderer.setSize(w, h, false);
  viewW = VIEW_H * (w / h);
  playW = Math.min(viewW, MAX_PLAY_W);
  camera.left = -viewW / 2; camera.right = viewW / 2;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Ground strip
const ground = new THREE.Mesh(
  new THREE.BoxGeometry(60, 1.2, 1),
  new THREE.MeshStandardMaterial({ color: 0xE8590C, roughness: 0.9 })
);
ground.position.set(0, -VIEW_H / 2 + 0.3, -1);
scene.add(ground);

// ---------- Basket (crate) ----------
const BASKET_W = 2.3, BASKET_H = 0.95;
const BASKET_Y = -VIEW_H / 2 + 2.0;
const basket = makeBucket(BRAND.bucket, BASKET_W, BASKET_H);
basket.position.set(0, BASKET_Y, 0);
basket.rotation.x = 0.35;
scene.add(basket);

// ---------- Particles (juice splash) ----------
const particles = [];
const splashGeo = new THREE.SphereGeometry(0.1, 8, 6);
const ringGeo = new THREE.RingGeometry(0.3, 0.42, 32);
function splash(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(splashGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.set(x, y, 0.6);
    m.scale.setScalar(0.6 + Math.random() * 0.9);
    const a = Math.random() * Math.PI, sp = 3 + Math.random() * 4;
    m.userData = { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + Math.random() * 0.3 };
    scene.add(m); particles.push(m);
  }
  // a quick expanding ring
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  ring.position.set(x, y + 0.2, 0.7);
  ring.userData = { ring: true, life: 0.35 };
  scene.add(ring); particles.push(ring);
}

// ---------- Floating "+10" text ----------
const popups = document.getElementById('popups');
const tmp = new THREE.Vector3();
function popText(x, y, text, kind) {
  tmp.set(x, y, 0).project(camera);
  const el = document.createElement('div');
  el.className = `pop ${kind}`;
  el.textContent = text;
  el.style.left = `${(tmp.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-tmp.y * 0.5 + 0.5) * window.innerHeight}px`;
  popups.appendChild(el);
  setTimeout(() => el.remove(), 800);
}

// ---------- Game state ----------
const state = {
  running: false, time: 0, score: 0, combo: 0, best: 0,
  caught: 0, golden: 0, bees: 0,
  spawnTimer: 0, shake: 0, wobble: 0,
};
const items = [];

const $ = id => document.getElementById(id);
const hud = $('hud'), scoreEl = $('score'), timeEl = $('time');
const comboBox = $('combo-box'), comboEl = $('combo');

function tier() { return Math.floor(state.time / RULES.speedUpEvery); }
function warmingUp() { return state.time < state.warmup; }
function multiplier() { return state.combo >= RULES.comboNeeded ? RULES.comboMultiplier : 1; }

function spawn(forceKind, atX) {
  const r = Math.random();
  let kind, mesh, speed = SPAWN.baseFall * (1 + RULES.speedUpFactor * tier())
    * (warmingUp() ? RULES.warmupFall : 1);
  if (forceKind === 'bee') {
    kind = 'bee'; mesh = makeBee(); speed *= 0.85;
  } else if (forceKind === 'bottle') {
    const f = FLAVOURS[Math.floor(Math.random() * FLAVOURS.length)];
    kind = 'bottle'; mesh = makeBottle(f.name); mesh.userData.color = f.splash;
  } else if (forceKind === 'golden' || r < SPAWN.goldenChance) {
    kind = 'golden'; mesh = makeBottle('golden'); speed *= SPAWN.goldenSpeed;
  } else if (r < SPAWN.goldenChance + SPAWN.beeChance) {
    kind = 'bee'; mesh = makeBee(); speed *= 0.85;
  } else {
    const f = FLAVOURS[Math.floor(Math.random() * FLAVOURS.length)];
    kind = 'bottle'; mesh = makeBottle(f.name); mesh.userData.color = f.splash;
  }
  const half = playW / 2 - 0.6;
  const x = atX ?? (-half + Math.random() * half * 2);
  mesh.position.set(THREE.MathUtils.clamp(x, -half, half), VIEW_H / 2 + 1, 0);
  // bottles sway so the label stays mostly facing the player
  mesh.rotation.set(0, 0, Math.random() * 0.5 - 0.25);
  mesh.userData.tilt = mesh.rotation.z;
  mesh.userData.kind = kind;
  mesh.userData.speed = speed;
  mesh.userData.spin = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 1.5);
  mesh.userData.phase = Math.random() * 10;
  scene.add(mesh);
  items.push(mesh);
  return mesh;
}

// One "drop": sometimes a single item, sometimes a pair far apart,
// sometimes a bottle with a bee tucked right beside it.
function spawnWave() {
  const first = spawn();
  const x = first.position.x;
  if (warmingUp()) return; // single items only during the warm-up
  if (first.userData.kind !== 'bee' && Math.random() < SPAWN.beeEscort) {
    const side = x > 0 ? -1 : 1;
    const bee = spawn('bee', x + side * (0.9 + Math.random() * 0.4));
    bee.position.y += 0.6 + Math.random() * 0.8;
    bee.userData.speed = first.userData.speed;
  } else if (Math.random() < SPAWN.pairChance) {
    const half = playW / 2 - 0.6;
    const far = x > 0 ? -half + Math.random() * half * 0.6 : half - Math.random() * half * 0.6;
    spawn('bottle', far);
  }
}

// Items fall at different speeds (golden is faster, bees slower, the speed steps up),
// so a fast one can catch up with a slow one. When two overlap, slide them apart
// sideways so a faster bottle squeezes past instead of passing through.
const SIZE = { bottle: [0.55, 0.95], golden: [0.62, 1.05], bee: [0.65, 0.5] }; // half width, half height
function separate(dt) {
  const edge = playW / 2 - 0.6;
  const rate = Math.min(1, dt * 10);
  for (let a = 0; a < items.length; a++) {
    const A = items[a], da = A.userData;
    if (da.knocked) continue;
    for (let b = a + 1; b < items.length; b++) {
      const B = items[b], db = B.userData;
      if (db.knocked) continue;
      if (Math.abs(A.position.y - B.position.y) >= SIZE[da.kind][1] + SIZE[db.kind][1]) continue;
      const dx = A.position.x - B.position.x;
      const overlap = SIZE[da.kind][0] + SIZE[db.kind][0] - Math.abs(dx);
      if (overlap <= 0) continue;
      const dir = dx === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(dx);
      const push = (overlap * rate) / 2;
      // if one is against the wall, the other one takes the part it couldn't move
      const clamp = x => THREE.MathUtils.clamp(x, -edge, edge);
      const ax = A.position.x + dir * push, bx = B.position.x - dir * push;
      const axC = clamp(ax), bxC = clamp(bx);
      A.position.x = clamp(axC - (bx - bxC));
      B.position.x = clamp(bxC - (ax - axC));
      // a little wobble so it reads as a bump
      if (da.kind !== 'bee') da.tilt = THREE.MathUtils.clamp(da.tilt + dir * 0.6 * rate, -0.45, 0.45);
      if (db.kind !== 'bee') db.tilt = THREE.MathUtils.clamp(db.tilt - dir * 0.6 * rate, -0.45, 0.45);
    }
  }
}

function removeItem(i) {
  const m = items[i];
  scene.remove(m); // geometry and materials are shared, so nothing to dispose
  items.splice(i, 1);
}

function catchItem(m) {
  const { kind } = m.userData;
  const x = m.position.x, y = m.position.y;
  if (kind === 'bee') {
    state.score = Math.max(0, state.score + RULES.beePenalty);
    state.combo = 0; state.bees++;
    state.shake = 0.35; state.wobble = 0.5;
    popText(x, y, `${RULES.beePenalty}`, 'bad');
    sfx.bee();
    if (!state.demo && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(80);
  } else {
    state.combo++;
    const pts = (kind === 'golden' ? RULES.goldenPoints : RULES.bottlePoints) * multiplier();
    state.score += pts; state.caught++;
    state.best = Math.max(state.best, state.combo);
    if (kind === 'golden') { state.golden++; splash(x, y, BRAND.golden.splash, 22); popText(x, y, `+${pts}`, 'gold'); sfx.golden(); }
    else { splash(x, y, m.userData.color, 10); popText(x, y, `+${pts}`, 'good'); sfx.catch(state.combo); }
    basket.userData.addBottle?.(kind === 'golden' ? BRAND.golden.splash : m.userData.color); // only the bottle crate shows caught bottles
    if (state.combo === RULES.comboNeeded) { sfx.combo(); popText(x, y + 1.2, 'COMBO x2!', 'gold'); }
  }
}

function missItem(m) {
  if (m.userData.kind !== 'bee') state.combo = 0;
}

// ---------- Input ----------
let targetX = 0;
const keys = { left: false, right: false };
function pointerToWorld(clientX) {
  return (clientX / window.innerWidth - 0.5) * viewW;
}
// Touch: the crate stays under the finger (no speed cap, a capped crate lagging
// behind your finger feels broken). Mouse/keys: speed cap, so a mouse can't teleport it.
let inputType = 'mouse';
window.addEventListener('pointerdown', e => {
  inputType = e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'mouse';
  if (state.running) targetX = pointerToWorld(e.clientX);
});
window.addEventListener('pointermove', e => {
  inputType = e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'mouse';
  if (!state.running) return;
  if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) targetX = pointerToWorld(e.clientX);
});
window.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
});
window.addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
});

// ---------- Round flow (screens live in screens.js) ----------
function startRound() {
  stopDemo();
  basket.userData.reset?.();
  while (items.length) removeItem(0);
  Object.assign(state, { running: true, time: 0, score: 0, combo: 0, best: 0,
    caught: 0, golden: 0, bees: 0, spawnTimer: 0.4,
    warmup: RULES.warmupMin + Math.random() * (RULES.warmupMax - RULES.warmupMin) });
  targetX = 0; basket.position.x = 0; lastTick = 0;
  hideScreens(); hud.hidden = false;
  unlockAudio(); sfx.start(); startMusic(BRAND.music);
}
let lastTick = 0;
function endRound() {
  state.running = false;
  sfx.end(); stopMusic();
  showResults({ ...state });
}

// ---------- Attract mode: the game plays itself while nobody is at the stall ----------
function startDemo() {
  basket.userData.reset?.();
  while (items.length) removeItem(0);
  Object.assign(state, { running: true, demo: true, time: 0, score: 0, combo: 0, best: 0,
    caught: 0, golden: 0, bees: 0, spawnTimer: 0.4, warmup: 3 });
  hud.hidden = true; setQuiet(true);
}
function stopDemo() {
  if (!state.demo) return;
  state.demo = false; state.running = false; setQuiet(false);
  while (items.length) removeItem(0);
  targetX = 0;
}
// aim for the lowest bottle still above the crate, and lean away from nearby bees
function demoPilot() {
  const rimY = BASKET_Y + BASKET_H / 2;
  const next = items
    .filter(m => m.userData.kind !== 'bee' && !m.userData.knocked && m.position.y > rimY + 0.2)
    .sort((a, b) => a.position.y - b.position.y)[0];
  let aim = next ? next.position.x : targetX;
  for (const b of items) {
    if (b.userData.kind !== 'bee' || b.position.y < rimY || b.position.y > rimY + 3) continue;
    if (Math.abs(b.position.x - aim) < BASKET_W * 0.7) aim += (aim > b.position.x ? 1 : -1) * 1.2;
  }
  targetX = aim;
}
initScreens({ startRound, startDemo, stopDemo });
const muteBtn = $('mute');
function drawMute() { muteBtn.textContent = isMuted() ? 'SOUND OFF' : 'SOUND ON'; }
muteBtn.addEventListener('pointerdown', e => e.stopPropagation());
muteBtn.addEventListener('click', e => { e.stopPropagation(); unlockAudio(); toggleMute(); drawMute(); });
drawMute();

// ---------- Main loop ----------
const clock = new THREE.Clock();
function update(dt) {
  if (state.demo) demoPilot();
  // basket movement
  const half = playW / 2 - BASKET_W / 2;
  if (keys.left) targetX -= 14 * dt;
  if (keys.right) targetX += 14 * dt;
  targetX = THREE.MathUtils.clamp(targetX, -half, half);
  if (inputType === 'touch') {
    basket.position.x += (targetX - basket.position.x) * Math.min(1, dt * 30);
  } else {
    const want = (targetX - basket.position.x) * Math.min(1, dt * 18);
    const maxStep = BASKET_MAX_SPEED * dt;
    basket.position.x += THREE.MathUtils.clamp(want, -maxStep, maxStep);
  }
  state.wobble = Math.max(0, state.wobble - dt);
  basket.rotation.z = Math.sin(state.wobble * 40) * state.wobble * 0.5;

  if (state.running) {
    state.time += dt;
    if (state.time >= RULES.roundSeconds) {
      if (state.demo) state.time = 0; // the demo just keeps looping
      else { state.time = RULES.roundSeconds; endRound(); }
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.running) {
      spawnWave();
      state.spawnTimer = warmingUp()
        ? RULES.warmupInterval
        : Math.max(SPAWN.minInterval, SPAWN.baseInterval - tier() * SPAWN.intervalStep);
    }
  }

  // items
  separate(dt);
  const rimY = BASKET_Y + BASKET_H / 2;
  const innerHalf = BASKET_W / 2 - 0.32;   // the opening, inside the side walls
  const outerHalf = BASKET_W / 2 + 0.3;    // walls plus the item's own width
  for (let i = items.length - 1; i >= 0; i--) {
    const m = items[i], d = m.userData;
    const prevY = m.position.y;
    if (d.knocked) {
      // bounced off the crate wall: fly sideways and fall, can't be caught
      d.vy -= 22 * dt;
      m.position.x += d.vx * dt;
      m.position.y += d.vy * dt;
      m.rotation.z += d.vx * dt * 2;
      if (m.position.y < -VIEW_H / 2 - 1) { if (state.running) missItem(m); removeItem(i); }
      continue;
    }
    m.position.y -= d.speed * dt;
    d.phase += dt;
    if (d.kind === 'bee') m.rotation.y += d.spin * dt * 0.3;
    else {
      m.rotation.y = Math.sin(d.phase * Math.abs(d.spin) * 1.2) * 0.75;
      m.rotation.z = d.tilt + Math.sin(d.phase * 2.1) * 0.08;
    }
    if (d.kind === 'bee') {
      d.phase += dt * 4;
      const edge = playW / 2 - 0.6;
      m.position.x = THREE.MathUtils.clamp(m.position.x + Math.sin(d.phase) * dt * 1.6, -edge, edge);
      const flap = Math.sin(d.phase * 12) * 0.5;
      m.userData.wings.forEach((w, k) => (w.rotation.x = k ? -flap : flap));
    }
    // only count an item when it drops through the rim inside the opening
    const crossedRim = prevY >= rimY && m.position.y < rimY;
    if (state.running && crossedRim) {
      const dx = m.position.x - basket.position.x;
      if (Math.abs(dx) < innerHalf) { catchItem(m); removeItem(i); continue; }
      if (Math.abs(dx) < outerHalf) {
        d.knocked = true;
        d.vx = Math.sign(dx || 1) * (3 + Math.random() * 2);
        d.vy = 3;
        state.wobble = Math.max(state.wobble, 0.2);
        sfx.bounce();
        continue;
      }
    }
    if (m.position.y < -VIEW_H / 2 - 1) {
      if (state.running) missItem(m);
      removeItem(i);
    }
  }

  // particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i], u = p.userData;
    u.life -= dt;
    if (u.ring) {
      p.scale.setScalar(1 + (0.35 - u.life) * 6);
      p.material.opacity = Math.max(0, u.life * 2.5);
    } else {
      u.vy -= 14 * dt;
      p.position.x += u.vx * dt; p.position.y += u.vy * dt;
      p.material.opacity = Math.max(0, u.life * 2);
    }
    if (u.life <= 0) { scene.remove(p); p.material.dispose(); particles.splice(i, 1); }
  }

  // screen shake
  state.shake = Math.max(0, state.shake - dt);
  camera.position.x = (Math.random() - 0.5) * state.shake * 0.8;
  camera.position.y = (Math.random() - 0.5) * state.shake * 0.8;

  // HUD
  scoreEl.textContent = state.score;
  const left = Math.ceil(RULES.roundSeconds - state.time);
  timeEl.textContent = left;
  timeEl.classList.toggle('low', left <= 10);
  if (state.running && left <= 5 && left !== lastTick) { lastTick = left; sfx.tick(); }
  const mult = multiplier();
  comboBox.hidden = mult === 1;
  if (mult > 1) comboEl.textContent = `x${mult} COMBO · ${state.combo}`;
}

function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();

// Test hook, only on this PC: on the live site it would let anyone set their own score
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__zesto = {
  state, items, RULES, startRound, startDemo, stopDemo, spawn, basket,
  step: (seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) update(dt); },
  setTarget: x => { targetX = x; },
};
