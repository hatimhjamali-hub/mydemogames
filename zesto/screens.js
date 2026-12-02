// The five screens around a round: start, 3-2-1 countdown, results with the
// mystery code, the leaderboard form, and today's top 10.
// Demo only: codes are made up and everything is saved on this device.
import { BRAND } from './assets.js';
import { sfx, unlockAudio } from './audio.js';

const $ = id => document.getElementById(id);
const P = BRAND.prize;
const screens = ['screen-start', 'screen-results', 'screen-form', 'screen-board'];
let current = 'screen-start';
function show(id) {
  current = id;
  screens.forEach(s => ($(s).hidden = s !== id));
  $('attract').hidden = id !== 'attract';
}

// ---------- Storage (this device only) ----------
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const boardKey = () => `zesto-board-${today()}`;
function board() { return load(boardKey(), []); }

// ---------- Mystery code ----------
// The code says nothing about the drink: the prize behind it is stored separately
// (in a real event this lives in the client's sheet, not on the player's phone).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L mix-ups
function randomPart(n) {
  let s = '';
  for (let i = 0; i < n; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}
function issueCode(score) {
  const codes = load('zesto-codes', []);
  let code;
  do code = `${P.codePrefix}-${randomPart(4)}-${randomPart(4)}`;
  while (codes.some(c => c.code === code));
  const goldenDraw = score >= P.goldenScore;
  const prize = goldenDraw && Math.random() < P.goldenOdds
    ? 'golden'
    : BRAND.flavours[Math.floor(Math.random() * BRAND.flavours.length)].name;
  codes.push({ code, prize, score, at: new Date().toISOString() });
  save('zesto-codes', codes);
  return { code, goldenDraw };
}

// ---------- Start ----------
function drawStart() {
  const top = board()[0];
  $('today-best').textContent = top ? `Today's best: ${top.name} · ${top.score}` : 'No scores yet today. Be the first!';
  $('prize-line').textContent = `Score ${P.regularScore}+ to win a mystery Zesto`;
}

// ---------- Countdown ----------
let startRound = () => {};
function countdown() {
  unlockAudio();
  show('play');
  const el = $('countdown');
  el.hidden = false;
  const steps = ['3', '2', '1', 'GO!'];
  let i = 0;
  const next = () => {
    if (i === steps.length) { el.hidden = true; startRound(); return; }
    el.textContent = steps[i];
    el.classList.remove('beat'); void el.offsetWidth; el.classList.add('beat');
    if (i < 3) sfx.tick();
    i++;
    setTimeout(next, i === steps.length ? 450 : 750);
  };
  next();
}

// ---------- Results ----------
let last = null; // { score, code, rowId }
export function showResults(s) {
  last = { score: s.score, code: null, rowId: null };
  $('final').textContent = s.score;
  $('end-detail').textContent =
    `${s.caught} caught · ${s.golden} golden · best combo ${s.best} · ${s.bees} bee${s.bees === 1 ? '' : 's'}`;
  const won = s.score >= P.regularScore;
  $('prize-win').hidden = !won;
  $('prize-lose').hidden = won;
  if (won) {
    const { code, goldenDraw } = issueCode(s.score);
    last.code = code;
    $('code').textContent = code;
    $('copy-code').textContent = 'COPY';
    $('golden-badge').hidden = !goldenDraw;
    $('golden-gap').hidden = goldenDraw;
    if (!goldenDraw) $('golden-gap').textContent = `${P.goldenScore - s.score} more points next time for a shot at Golden.`;
  } else {
    $('lose-gap').textContent = `${P.regularScore - s.score} more points for a mystery Zesto. Try again!`;
  }
  // wait a moment so the last splash is seen before the screen covers it
  setTimeout(() => show('screen-results'), 700);
}

// ---------- Copy the code ----------
async function copyCode() {
  const code = $('code').textContent, btn = $('copy-code');
  let ok = false;
  try { await navigator.clipboard.writeText(code); ok = true; } catch {
    // older browsers: select the code and use the old copy command
    const r = document.createRange(); r.selectNodeContents($('code'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    try { ok = document.execCommand('copy'); } catch {}
    sel.removeAllRanges();
  }
  btn.textContent = ok ? 'COPIED ✓' : 'HOLD TO COPY';
}

// ---------- Leaderboard form ----------
function openForm() {
  $('lead-form').reset(); // never show the previous player's details
  $('form-score').textContent = last.score;
  $('form-error').textContent = '';
  show('screen-form');
}
function cleanName(v) { return v.replace(/[^\p{L} '-]/gu, '').trim().slice(0, 12); }
function submitForm(e) {
  e.preventDefault();
  const name = cleanName($('f-name').value);
  const contact = $('f-contact').value.trim();
  const consent = $('f-consent').checked;
  const err = $('form-error');
  if (!name) { err.textContent = 'Please add your first name.'; return; }
  if (contact && !/^\+?[\d\s-]{8,15}$|^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
    err.textContent = 'That phone number or email doesn\'t look right.'; return;
  }
  if (contact && !consent) { err.textContent = 'Tick the box so Zesto may contact you, or clear the contact field.'; return; }
  const rows = board();
  const row = { id: Date.now(), name, score: last.score };
  rows.push(row);
  rows.sort((a, b) => b.score - a.score || a.id - b.id);
  save(boardKey(), rows.slice(0, 10));
  last.rowId = row.id;
  if (contact) {
    const leads = load('zesto-leads', []);
    leads.push({ name, contact, consent: true, score: last.score, code: last.code, at: new Date().toISOString() });
    save('zesto-leads', leads);
  }
  showBoard();
}

// ---------- Today's top 10 ----------
function showBoard() {
  const rows = board();
  const list = $('board-list');
  list.replaceChildren();
  rows.forEach((r, i) => {
    const li = document.createElement('li');
    if (r.id === last?.rowId) li.className = 'me';
    const rank = document.createElement('span'); rank.className = 'rank'; rank.textContent = i + 1;
    const nm = document.createElement('span'); nm.className = 'name'; nm.textContent = r.name;
    const sc = document.createElement('span'); sc.className = 'pts'; sc.textContent = r.score;
    li.append(rank, nm, sc);
    list.appendChild(li);
  });
  $('board-empty').hidden = rows.length > 0;
  const placed = rows.some(r => r.id === last?.rowId);
  $('board-note').textContent = last?.rowId && !placed
    ? `Your ${last.score} didn't make today's top 10 this time.` : '';
  show('screen-board');
}

// ---------- Attract mode + idle reset (for a screen at a stall) ----------
let game = {};
let lastInput = Date.now();
function enterAttract() {
  const top = board()[0];
  $('attract-prize').textContent = `Score ${P.regularScore}+ to win a mystery Zesto`;
  $('attract-best').textContent = top ? `Today's best: ${top.name} · ${top.score}` : '';
  show('attract');
  game.startDemo();
}
function goHome() {
  game.stopDemo();
  $('lead-form').reset(); $('form-error').textContent = '';
  last = null;
  drawStart();
  show('screen-start');
}
function drawQR() {
  if (!window.qrcode) { $('qr-box').remove(); return; } // QR library didn't load: just leave it out
  const q = window.qrcode(0, 'M');
  q.addData(BRAND.playUrl);
  q.make();
  $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
function watchIdle() {
  ['pointerdown', 'keydown', 'input'].forEach(ev =>
    window.addEventListener(ev, () => { lastInput = Date.now(); }, true));
  setInterval(() => {
    const idle = (Date.now() - lastInput) / 1000;
    if (current === 'screen-start' && idle >= BRAND.kiosk.attractAfter) enterAttract();
    else if (['screen-results', 'screen-form', 'screen-board'].includes(current) && idle >= BRAND.kiosk.resetAfter) { goHome(); enterAttract(); }
  }, 1000);
  // any tap or key leaves the demo and shows the start screen (it doesn't start a round by itself)
  $('attract').addEventListener('click', goHome);
  window.addEventListener('keydown', () => { if (current === 'attract') goHome(); });
}

// ---------- Wiring ----------
export function initScreens(opts) {
  game = opts;
  startRound = opts.startRound;
  drawQR();
  watchIdle();
  $('play').addEventListener('click', countdown);
  $('again').addEventListener('click', countdown);
  $('to-form').addEventListener('click', openForm);
  $('copy-code').addEventListener('click', copyCode);
  $('skip-form').addEventListener('click', () => { last.rowId = null; showBoard(); });
  $('lead-form').addEventListener('submit', submitForm);
  $('f-name').addEventListener('input', e => { e.target.value = e.target.value.slice(0, 12); });
  drawStart();
  show('screen-start');
}
export function hideScreens() { show('play'); }
