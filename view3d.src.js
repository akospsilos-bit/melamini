/* Ρεαλιστική 3D προβολή για τα «Μέτρα Μελαμίνης».
   Πηγαίος κώδικας. Το view3d.js βγαίνει από εδώ μαζί με το three.js:
   npx esbuild view3d.src.js --bundle --minify --format=iife --outfile=view3d.js */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const RAW = '#b08a5c'; // σόκορο χωρίς PVC
const DECORS = [
  [/hdf/, '#cdc4b6', 0], [/λευκ|white|ασπρ|άσπρ/, '#f3f1ea', 0], [/ανθρακ/, '#4a4d50', 0], [/μαυρ|μαύρ|black/, '#2b2b2c', 0],
  [/γκρι|grey|gray/, '#a3a5a6', 0], [/μέταλλ|μεταλλ|metal/, '#4e5258', 0],
  [/καρυδ|walnut/, '#7a5236', 1], [/βέγγε|βεγγε|wenge/, '#453229', 1], [/κερασ|cherry/, '#9c5a3a', 1], [/σονομ|sonoma/, '#cdb18c', 1],
  [/δρυ|oak/, '#c39a68', 1], [/οξι|beech/, '#d6a878', 1], [/πευκ|πεύκ|pine/, '#e0c08c', 1],
  [/μπλε|blue/, '#41607f', 0], [/πρασ|πράσ|green|ελια|ελιά/, '#6d7f64', 0], [/κοκκιν|κόκκιν|μπορντ/, '#8d3b38', 0],
  [/μπεζ|κρεμ|beige|κασμιρ/, '#ddd0b8', 0], [/κιτριν|κίτριν/, '#d9b44a', 0], [/ροζ/, '#d9aaa6', 0]
];
const decorOf = d => { const t = String(d || '').toLowerCase(); for (const r of DECORS) if (r[0].test(t)) return { c: r[1], wood: r[2] }; return { c: '#c9a27a', wood: 1 }; };

const texCache = {};
function woodTex(hex) {
  if (texCache[hex]) return texCache[hex];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = hex; x.fillRect(0, 0, 1024, 512);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 230; i++) {
    const y0 = rnd() * 512, amp = 2 + rnd() * 7, ph = rnd() * 6.28, k = 1 + Math.floor(rnd() * 2);
    x.strokeStyle = rnd() < .6 ? `rgba(60,34,14,${.03 + rnd() * .1})` : `rgba(255,240,215,${.03 + rnd() * .09})`;
    x.lineWidth = .6 + rnd() * 2.6; x.beginPath();
    for (let u = 0; u <= 1024; u += 32) { const v = y0 + Math.sin(u / 1024 * 6.2832 * k + ph) * amp; u ? x.lineTo(u, v) : x.moveTo(u, v); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return texCache[hex] = t;
}

/* Κουτί με υφή που ακολουθεί τα νερά (άξονας L). Συντεταγμένες επίπλου σε mm: x δεξιά, y πίσω, z πάνω. */
function boardGeo(p) {
  const { sx, sy, sz } = p; const g = new THREE.BoxGeometry(sx, sz, sy);
  const pos = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, La = p.La;
  for (let i = 0; i < pos.count; i++) {
    const P = { x: pos.getX(i) + p.x, z: pos.getY(i) + p.z, y: p.y - pos.getZ(i) };
    const N = Math.abs(n.getX(i)) > .5 ? 'x' : Math.abs(n.getY(i)) > .5 ? 'z' : 'y';
    const rest = ['x', 'y', 'z'].filter(a => a !== N); const u = rest.includes(La) ? La : rest[0], v = rest.find(a => a !== u);
    uv.setXY(i, P[u] / 1400, P[v] / 620);
  }
  return g;
}

/* ===== Από τα μέτρα της εφαρμογής σε θέσεις κομματιών ===== */
function boxPieces(m, s, W, H, D, ox, oy, oz, O) {
  const { num, RUNNERS } = O; const P = [];
  const T = num(m.thk), DT = num(s.doorThk), bm = m.backMode, bT = bm === 'none' ? 0 : num(m.backThk);
  const Dc = bm === 'flush' ? D - bT : D, Din = bm === 'groove' ? Dc - num(s.grooveFromBack) - bT : Dc;
  const add = (key, role, La, Wa, x, y, z, sx, sy, sz, ex) => P.push({ key, role, La, Wa, x: ox + x, y: oy + y, z: oz + z, sx, sy, sz, ...ex });
  const kb = !!m.kitchenBase, topover = m.build === 'topover' && !kb, sb = m.build === 'sidesBetween', tw = num(m.traverseW);
  if (sb) {
    const h = kb ? H - T : H - 2 * T;
    add('side', 'carcass', 'z', 'y', 0, 0, T, T, Dc, h); add('side', 'carcass', 'z', 'y', W - T, 0, T, T, Dc, h);
    add('bottom', 'carcass', 'x', 'y', 0, 0, 0, W, Dc, T); if (!kb) add('top', 'carcass', 'x', 'y', 0, 0, H - T, W, Dc, T);
  } else {
    const h = topover ? H - T : H;
    add('side', 'carcass', 'z', 'y', 0, 0, 0, T, Dc, h); add('side', 'carcass', 'z', 'y', W - T, 0, 0, T, Dc, h);
    add('bottom', 'carcass', 'x', 'y', T, 0, 0, W - 2 * T, Dc, T);
    if (topover) add('top', 'carcass', 'x', 'y', 0, 0, H - T, W, Dc, T); else if (!kb) add('top', 'carcass', 'x', 'y', T, 0, H - T, W - 2 * T, Dc, T);
  }
  if (kb) { add('trav', 'carcass', 'x', 'y', T, 0, H - T, W - 2 * T, tw, T); add('trav', 'carcass', 'x', 'y', T, Dc - tw, H - T, W - 2 * T, tw, T); }
  const iH = H - 2 * T, nDr = num(m.drawers); let n;
  if (m.dividers === 'auto' || m.dividers == null || m.dividers === '') {
    const span = W - 2 * T, mx = num(s.autoDivMax) || 800; n = nDr > 0 ? 0 : (span > mx ? Math.ceil(span / (mx + T)) - 1 : 0);
    while (n < 20 && (span - n * T) / (n + 1) > mx) n++;
  } else n = num(m.dividers);
  const sw = (W - 2 * T - n * T) / (n + 1);
  for (let i = 0; i < n; i++) add('div', 'carcass', 'z', 'y', T + (i + 1) * sw + i * T, 0, T, T, Din, iH);
  // συρτάρια
  const g = num(s.gap); let zFree = T;
  const over = nDr > 0 && m.drFront === 'overlay', fH = over ? (H - nDr * g) / nDr : 0;
  if (nDr > 0) {
    const tD = num(s.drThk), bD = num(s.drBotThk), Wd = W - 2 * T - num(s.drClear), hd = num(m.drH); let Ld = 0;
    if (m.drLen && m.drLen !== 'auto') Ld = num(m.drLen); else for (const l of RUNNERS) if (l <= Din - 5) Ld = l;
    for (let i = 0; i < nDr; i++) {
      const id = 'd' + ox + '_' + oz + '_' + i, ex = { drw: id, run: Ld || 300 }, x = (W - Wd) / 2;
      const z = over ? Math.max(T + 4, i * (fH + g) + g / 2 + Math.max(0, (fH - hd - bD) / 2)) : T + num(s.drMinGap) / 2 + i * (hd + bD + num(s.drMinGap));
      if (Ld) {
        const fbB = s.drBuild === 'fbBetween', y = 0;
        const sy0 = fbB ? y : y + tD, sl = fbB ? Ld : Ld - 2 * tD, fw = fbB ? Wd - 2 * tD : Wd, fx = fbB ? x + tD : x;
        add('dr_side', 'drawer', 'y', 'z', x, sy0, z + bD, tD, sl, hd, ex); add('dr_side', 'drawer', 'y', 'z', x + Wd - tD, sy0, z + bD, tD, sl, hd, ex);
        add('dr_fb', 'drawer', 'x', 'z', fx, y, z + bD, fw, tD, hd, ex); add('dr_fb', 'drawer', 'x', 'z', fx, y + Ld - tD, z + bD, fw, tD, hd, ex);
        add('dr_bot', 'drawer', 'y', 'x', x, y, z, Wd, Ld, bD, ex);
        zFree = Math.max(zFree, z + bD + hd + 20);
      }
      if (over) add('dr_front', 'front', 'z', 'x', g / 2, -DT, i * (fH + g) + g / 2, W - g, DT, fH, ex);
    }
  }
  // ράφια στον ελεύθερο χώρο πάνω από τα συρτάρια
  const k = num(m.shelves), free = Math.max(0, H - T - zFree), play = num(s.shelfPlay), sb0 = num(s.shelfSetback);
  for (let c = 0; c <= n; c++) for (let i = 0; i < k; i++)
    add('shelf', 'carcass', 'x', 'y', T + c * (sw + T) + play / 2, sb0, zFree + (free - k * T) / (k + 1) * (i + 1) + i * T, sw - play, Din - sb0, T);
  if (bm === 'flush') { const r = num(m.backReduce); add('back', 'back', 'z', 'x', r, Dc, r, W - 2 * r, bT, H - 2 * r); }
  if (bm === 'groove') { const gd = num(s.grooveDepth) - 1; add('back', 'back', 'z', 'x', T - gd, Din, T - gd, W - 2 * T + 2 * gd, bT, H - 2 * T + 2 * gd); }
  const nd = over ? 0 : num(m.doors);
  if (nd > 0) {
    let dw, dh, dz, x0; const ins = m.overlay === 'inset';
    if (ins) { dw = (W - 2 * T - (nd + 1) * g) / nd; dh = H - 2 * T - 2 * g; dz = T + g; x0 = T + g; }
    else if (m.overlay === 'half') { dw = (W - T - nd * g) / nd; dh = H - g; dz = g / 2; x0 = T / 2 + g / 2; }
    else { dw = (W - nd * g) / nd; dh = H - g; dz = g / 2; x0 = g / 2; }
    if (m.doorH !== '' && m.doorH != null && num(m.doorH) > 0) dh = num(m.doorH) * O.U;
    for (let i = 0; i < nd; i++) add('door', 'door', 'z', 'x', x0 + i * (dw + g), ins ? 0 : -DT, dz, dw, DT, dh, { hinge: hingeOf(m, i, nd), dir: 'front' });
  }
  return P;
}
const hingeOf = (m, i, nd) => m.hingeSide === 'L' ? 'L' : m.hingeSide === 'R' ? 'R' : nd === 1 ? 'L' : i % 2 ? 'R' : 'L';

function casingPieces(m, s, O) {
  const { num } = O, U = O.U, W = num(m.W) * U, H = num(m.H) * U, D = num(m.D) * U, Tc = num(m.casingThk), Td = num(s.doorThk), g = num(s.gap), P = [];
  const add = (key, role, La, Wa, x, y, z, sx, sy, sz, ex) => P.push({ key, role, La, Wa, x, y, z, sx, sy, sz, ...ex });
  const l = m.cL ? Tc : 0, r = m.cR ? Tc : 0, b = m.cBot ? Tc : 0, t = m.cTop ? Tc : 0;
  if (m.cL) add('c_side', 'casing', 'z', 'y', 0, 0, b, Tc, D, H - b - t); if (m.cR) add('c_side', 'casing', 'z', 'y', W - Tc, 0, b, Tc, D, H - b - t);
  if (m.cBot) add('c_tb', 'casing', 'x', 'y', 0, 0, 0, W, D, Tc); if (m.cTop) add('c_tb', 'casing', 'x', 'y', 0, 0, H - Tc, W, D, Tc);
  const Wi = W - l - r, Hi = H - b - t, nd = num(m.doors), Db = nd > 0 ? D - Td - num(m.front) : D, nb = Math.max(0, num(m.nb));
  for (let i = 0; i < nb; i++) P.push(...boxPieces({ ...m, doors: 0, kitchenBase: false, drFront: 'none' }, s, Wi / nb, Hi, Db, l + i * Wi / nb, D - Db, b, O));
  if (nd > 0) {
    const tT = m.cTop ? num(m.clrTB) : g / 2, tB = m.cBot ? num(m.clrTB) : g / 2, sL = m.cL ? num(m.clrSide) : g / 2, sR = m.cR ? num(m.clrSide) : g / 2;
    let dH = Hi - tT - tB; if (m.doorH !== '' && m.doorH != null && num(m.doorH) > 0) dH = num(m.doorH) * U;
    const dW = (Wi - sL - sR - (nd - 1) * g) / nd;
    for (let i = 0; i < nd; i++) add('door', 'door', 'z', 'x', l + sL + i * (dW + g), num(m.front), b + tB, dW, Td, dH, { hinge: hingeOf(m, i, nd), dir: 'front' });
  }
  return P;
}
export function piecesOf(m, s, api) {
  const num = v => +v || 0, O = { num, RUNNERS: api.RUNNERS, U: s.unit === 'mm' ? 1 : 10 }, U = O.U;
  if (m.type === 'cad') {
    const ps = m.pieces || [], bb = api.cadBBox(ps), cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
    return ps.map(p => {
      const ax = [['x', +p.sx], ['y', +p.sy], ['z', +p.sz]].sort((a, b) => b[1] - a[1]), q = { ...p, x: +p.x, y: +p.y, z: +p.z, sx: +p.sx, sy: +p.sy, sz: +p.sz, La: ax[0][0], Wa: ax[1][0], pid: p.id };
      const r = v => Math.round(v * 10) / 10; q.key = 'c_' + p.name + '|' + r(ax[0][1]) + '|' + r(ax[1][1]) + '|' + r(ax[2][1]) + '|' + p.decor;
      if (p.role === 'door' || p.role === 'front' || p.role === 'drawer') { const cxp = q.x + q.sx / 2, cyp = q.y + q.sy / 2; q.dir = p.face || (q.sy <= q.sx ? (cyp <= cy ? 'front' : 'back') : (cxp <= cx ? 'left' : 'right')); }
      if (p.drw) q.run = Math.max(300, ...ps.filter(o => o.drw === p.drw).map(o => +o.runner || 0));
      return q;
    });
  }
  if (m.type === 'casing') return casingPieces(m, s, O);
  if (m.withCasing) {
    const Tc = num(m.casingThk) || 18, nd = num(m.doors), ex = nd > 0 ? num(s.doorThk) + num(m.front) : 0;
    return casingPieces({ ...m, casingThk: Tc, nb: 1, W: (num(m.W) * U + ((m.cL ? 1 : 0) + (m.cR ? 1 : 0)) * Tc) / U, H: (num(m.H) * U + ((m.cTop ? 1 : 0) + (m.cBot ? 1 : 0)) * Tc) / U, D: (num(m.D) * U + ex) / U }, s, O);
  }
  return boxPieces(m, s, num(m.W) * U, num(m.H) * U, num(m.D) * U, 0, 0, 0, O);
}

/* ===== Προβολή ===== */
let V = null;
function fade() { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c); }
const CSS = `
#v3{position:fixed;inset:0;z-index:50;background:#e9e6e0;display:flex;flex-direction:column;font-size:15px;color:#1f2328}
#v3 .top{display:flex;align-items:center;gap:10px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));background:#24201c;color:#fff}
#v3 .top b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#v3 .top small{color:#c9c2b8}
#v3 .stage{flex:1;position:relative;min-height:0}
#v3 canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#v3 .info{position:absolute;left:10px;right:10px;bottom:10px;max-width:460px;margin:auto;background:#fff;border-radius:12px;padding:12px 44px 12px 14px;box-shadow:0 4px 18px rgba(0,0,0,.18);line-height:1.5}
#v3 .info b.big{font-size:20px}
#v3 .info .x{position:absolute;right:4px;top:4px;width:40px;height:40px;border:0;background:none;font-size:20px;color:#6b7280}
#v3 .info i{display:inline-block;width:16px;height:5px;border-radius:2px;margin-right:5px;vertical-align:middle}
#v3 .hint{position:absolute;top:10px;left:0;right:0;text-align:center;color:#6d675f;font-size:13px;pointer-events:none}
#v3 .bar{display:flex;gap:6px;overflow-x:auto;padding:8px 10px;background:#fff;border-top:1px solid #e3e1dc}
#v3 .bar .btn{flex:0 0 auto;min-height:42px}
#v3 .dims{display:flex;gap:8px;overflow-x:auto;padding:8px 10px;background:#fff;border-top:1px solid #e3e1dc;padding-bottom:max(8px,env(safe-area-inset-bottom))}
#v3 .dims label{flex:0 0 78px}`;

function start(modId, api) {
  close(); const st = document.createElement('style'); st.textContent = CSS;
  const el = document.createElement('div'); el.id = 'v3';
  el.innerHTML = `<div class="top"><b></b><small></small><button class="btn" data-v="close">Κλείσιμο</button></div>
  <div class="stage"><canvas></canvas><div class="hint">Σύρε για περιστροφή · πάτα πόρτα ή συρτάρι για άνοιγμα</div><div class="info" hidden></div></div>
  <div class="bar"><button class="btn pri" data-v="open">Άνοιξε όλα</button><button class="btn" data-v="xray">Χωρίς πόρτες</button><button class="btn" data-v="expl">Αποσυναρμολόγηση</button><button class="btn" data-v="dim">Διαστάσεις</button><button class="btn" data-v="home">Κέντρο</button></div><div class="dims"></div>`;
  document.body.append(st, el); document.body.style.overflow = 'hidden';
  const cv = el.querySelector('canvas'); let ren;
  try { ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: false }); }
  catch (e) { el.remove(); st.remove(); document.body.style.overflow = ''; api.toast('Το κινητό δεν υποστηρίζει 3D προβολή'); return; }
  ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.0;
  const sc = new THREE.Scene(); sc.background = new THREE.Color('#e9e6e0');
  const pm = new THREE.PMREMGenerator(ren); sc.environment = pm.fromScene(new RoomEnvironment(), .04).texture; sc.environmentIntensity = .55;
  const sun = new THREE.DirectionalLight('#fff4e4', 2.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = 2; sun.shadow.radius = 5; sc.add(sun, sun.target);
  sc.add(new THREE.HemisphereLight('#ffffff', '#b8a68f', .5));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: '#cbbfae', roughness: .95, transparent: true, alphaMap: fade(), envMapIntensity: .6 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const cam = new THREE.PerspectiveCamera(34, 1, 10, 60000), ctl = new OrbitControls(cam, cv); ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.maxPolarAngle = Math.PI * .56;
  V = { el, st, ren, sc, cam, ctl, sun, floor, api, modId, root: null, movers: {}, meshes: [], sel: null, expl: 0, explT: 0, hide: false, dim: false, dirty: true, dead: false, pm };
  ctl.addEventListener('change', () => { V && (V.dirty = true); });
  V.ro = new ResizeObserver(size); V.ro.observe(el.querySelector('.stage')); size(); build(true); fields(); pointer(cv);
  el.addEventListener('click', onClick); el.querySelector('.dims').addEventListener('input', onField);
  history.pushState({ v3: 1 }, ''); addEventListener('popstate', onPop); loop();
}
const onPop = () => close(true);
const mod = () => V.api.state().modules.find(m => m.id === V.modId);
function size() { if (!V) return; const r = V.el.querySelector('.stage').getBoundingClientRect(); if (!r.width) return; V.ren.setSize(r.width, r.height, false); V.cam.aspect = r.width / r.height; V.cam.updateProjectionMatrix(); V.dirty = true; }
export function close(pop) {
  if (!V) return; const v = V; V = null; v.dead = true; removeEventListener('popstate', onPop); v.ro.disconnect(); v.ctl.dispose();
  v.sc.traverse(o => { o.geometry && o.geometry.dispose(); }); v.pm.dispose(); v.ren.dispose(); v.el.remove(); v.st.remove(); document.body.style.overflow = '';
  if (pop !== true) history.back(); v.api.done && v.api.done();
}
const S3 = (x, y, z) => new THREE.Vector3(x, z, -y); // έπιπλο → three (y πάνω). Μπροστά = -y → +z

function build(first) {
  const m = mod(), s = V.api.settings(); if (V.root) { V.sc.remove(V.root); V.root.traverse(o => o.geometry && o.geometry.dispose()); }
  const root = V.root = new THREE.Group(); V.sc.add(root); const old = V.movers; V.movers = {}; V.meshes = [];
  const r = V.api.genParts(m, s), parts = {}; r.parts.forEach(p => { parts[p.key] = p; });
  const ps = piecesOf(m, s, V.api).filter(p => p.sx > 0 && p.sy > 0 && p.sz > 0), bb = V.api.cadBBox(ps);
  const C = [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2]; V.bb = bb; root.position.set(-C[0], -bb.z0, C[1]);
  const lineM = new THREE.LineBasicMaterial({ color: '#3b2f24', transparent: true, opacity: .28 });
  const mats = {}; const mat = (c, wood) => mats[c + wood] || (mats[c + wood] = new THREE.MeshStandardMaterial(wood ? { map: woodTex(c), roughness: .62 } : { color: c, roughness: .55 }));
  ps.forEach((p, i) => {
    const part = parts[p.key], e = part ? part.edges : [1, 1, 1, 1], dc = decorOf(part ? part.decor : p.decor), body = mat(dc.c, dc.wood), raw = mat(RAW, 0);
    // όψεις BoxGeometry: +x -x πάνω κάτω μπροστά πίσω
    const F = { x1: 0, x0: 1, z1: 2, z0: 3, y0: 4, y1: 5 }, M = Array(6).fill(body);
    if (part && p.role !== 'leg') {
      const w0 = p.Wa === 'z' ? 'z1' : p.Wa + '0', w1 = p.Wa === 'z' ? 'z0' : p.Wa + '1';
      [w0, w1, p.La + '0', p.La + '1'].forEach((f, k) => { if (!e[k]) M[F[f]] = raw; });
    }
    const mesh = new THREE.Mesh(boardGeo(p), M); mesh.castShadow = mesh.receiveShadow = true; mesh.userData = { p, part };
    const ln = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), lineM); ln.raycast = () => { }; mesh.add(ln);
    const c = S3(p.x + p.sx / 2, p.y + p.sy / 2, p.z + p.sz / 2); let id = null;
    if (p.role === 'door') {
      id = 'door' + (p.pid || i); const d = p.dir || 'front', L = p.hinge !== 'R';
      const h = d === 'front' ? [L ? p.x : p.x + p.sx, p.y] : d === 'back' ? [L ? p.x + p.sx : p.x, p.y + p.sy] : d === 'left' ? [p.x, L ? p.y + p.sy : p.y] : [p.x + p.sx, L ? p.y : p.y + p.sy];
      const piv = new THREE.Group(); piv.position.copy(S3(h[0], h[1], 0)); mesh.position.copy(c).sub(piv.position); piv.add(mesh); root.add(piv);
      V.movers[id] = { type: 'door', o: piv, sg: L ? -1 : 1, v: 0, t: 0 };
    } else {
      mesh.position.copy(c);
      if (p.drw) { id = 'drw' + p.drw; let mv = V.movers[id]; if (!mv) { const g = new THREE.Group(); root.add(g); const d = p.dir || 'front'; mv = V.movers[id] = { type: 'drw', o: g, run: p.run * .8, ax: d === 'left' || d === 'right' ? 'x' : 'z', sg: d === 'back' || d === 'left' ? -1 : 1, v: 0, t: 0 }; } mv.o.add(mesh); }
      else root.add(mesh);
    }
    if (id && old[id]) { V.movers[id].v = old[id].v; V.movers[id].t = old[id].t; }
    mesh.userData.mv = id; mesh.userData.base = mesh.position.clone();
    const k = new THREE.Vector3(c.x - C[0], (c.y - (bb.z0 + bb.z1) / 2), c.z + C[1]); const t = [['x', p.sx], ['z', p.sy], ['y', p.sz]].sort((a, b) => a[1] - b[1])[0][0];
    mesh.userData.ex = p.role === 'leg' || p.drw ? new THREE.Vector3(0, 0, p.drw ? k.z * .0 : 0) : new THREE.Vector3(t === 'x' ? k.x * .75 : 0, t === 'y' ? k.y * .45 : 0, t === 'z' ? k.z * 1.5 : 0);
    if (t === 'y') mesh.userData.ex.y = Math.max(mesh.userData.ex.y, -(c.y - bb.z0) + p.sz / 2 + 2);
    V.meshes.push(mesh);
  });
  const R = Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0, bb.z1 - bb.z0) || 1000; V.R = R;
  V.floor.scale.setScalar(R * 2.2); V.floor.position.y = -1; V.sun.position.set(-R * .7, R * 1.5, R * 1.1); V.sun.target.position.set(0, (bb.z1 - bb.z0) / 2, 0);
  const q = V.sun.shadow.camera; q.left = q.bottom = -R * 1.3; q.right = q.top = R * 1.3; q.near = 10; q.far = R * 5; q.updateProjectionMatrix();
  V.sel = null; dims(); apply(); if (first) home();
  const u = V.api.toU, un = V.api.unit(); V.el.querySelector('.top b').textContent = m.name;
  V.el.querySelector('.top small').textContent = `${u(bb.x1 - bb.x0)} × ${u(bb.z1 - bb.z0)} × ${u(bb.y1 - bb.y0)} ${un}`; V.dirty = true;
  btns();
}
function home() {
  const b = V.bb, h = b.z1 - b.z0, w = Math.max(b.x1 - b.x0, b.y1 - b.y0), a = V.cam.aspect, t = Math.tan(17 * Math.PI / 180);
  const d = Math.max(h * .5 / t, ((b.x1 - b.x0) * .5 + (b.y1 - b.y0) * .3) / t / a) * 1.36 + (b.y1 - b.y0) / 2;
  V.ctl.target.set(0, h * .48, 0); V.cam.position.set(-Math.sin(.5) * d, h * .5 + d * .2, Math.cos(.5) * d); V.ctl.minDistance = 200; V.ctl.maxDistance = d * 4; V.ctl.update(); V.dirty = true;
}
function sprite(t) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = '600 44px system-ui'; const w = x.measureText(t).width + 36; c.width = w; c.height = 68; x.font = '600 44px system-ui';
  x.fillStyle = '#b4531a'; x.beginPath(); x.roundRect ? x.roundRect(0, 0, w, 68, 16) : x.rect(0, 0, w, 68); x.fill(); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, 18, 36);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false, toneMapped: false })); s.scale.set(w / 68 * .03, .03, 1); s.renderOrder = 9; s.raycast = () => { }; return s;
}
function dims() {
  const g = V.dimG = new THREE.Group(); V.root.add(g); g.visible = V.dim; const b = V.bb, o = V.R * .05, u = V.api.toU, un = V.api.unit();
  const L = (A, B, t) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([S3(...A), S3(...B)]), new THREE.LineBasicMaterial({ color: '#b4531a' })); l.raycast = () => { }; g.add(l); const s = sprite(t + ' ' + un); s.position.copy(S3((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2)); g.add(s); };
  L([b.x0, b.y0 - o, b.z0], [b.x1, b.y0 - o, b.z0], u(b.x1 - b.x0)); L([b.x0 - o, b.y0, b.z0], [b.x0 - o, b.y0, b.z1], u(b.z1 - b.z0)); L([b.x0 - o, b.y0, b.z1], [b.x0 - o, b.y1, b.z1], u(b.y1 - b.y0));
}
function apply() {
  for (const id in V.movers) { const m = V.movers[id], e = m.v; if (m.type === 'door') m.o.rotation.y = m.sg * e * 1.75; else m.o.position[m.ax] = m.sg * e * m.run; }
  V.meshes.forEach(o => { o.position.copy(o.userData.base).addScaledVector(o.userData.ex, V.expl); const r = o.userData.p.role; o.visible = !(V.hide && (r === 'door' || r === 'front')); });
}
function loop() {
  if (!V) return; requestAnimationFrame(loop); let b = false;
  for (const id in V.movers) { const m = V.movers[id]; if (Math.abs(m.t - m.v) > .002) { m.v += (m.t - m.v) * .13; b = true; } else if (m.v !== m.t) { m.v = m.t; b = true; } }
  if (Math.abs(V.explT - V.expl) > .002) { V.expl += (V.explT - V.expl) * .12; b = true; } else if (V.expl !== V.explT) { V.expl = V.explT; b = true; }
  if (b) { apply(); V.dirty = true; } V.ctl.update(); if (V.dirty) { V.dirty = false; V.ren.render(V.sc, V.cam); }
}
function select(o) {
  if (V.sel) V.sel.material = V.sel.userData.m0; V.sel = o; const box = V.el.querySelector('.info'); V.dirty = true;
  V.el.querySelector('.hint').hidden = true;
  if (!o) { box.hidden = true; return; }
  o.userData.m0 = o.material; o.material = o.material.map(m => { const c = m.clone(); c.color.set('#e8813f'); c.emissive = new THREE.Color('#b4531a'); c.emissiveIntensity = .45; return c; });
  const { p, part } = o.userData, a = V.api, esc = a.esc, s = a.settings(); let h;
  if (!part) h = `<b>${esc(p.name || 'Κομμάτι')}</b><br>${a.fmt(Math.max(p.sx, p.sy, p.sz))} mm`;
  else {
    const c = a.cutDims(part, s); let L = c.L, W = c.W, e = part.edges; if (s.longFirst && W > L) { [L, W] = [W, L]; e = [e[2], e[3], e[0], e[1]]; }
    const T = { 1: ['#2563eb', a.fmt(s.pvcThin)], 2: ['#b4531a', a.fmt(s.pvcThick)] }, pv = [];
    [1, 2].forEach(k => { const nl = (e[0] === k) + (e[1] === k), nw = (e[2] === k) + (e[3] === k); if (nl + nw) pv.push(`<i style="background:${T[k][0]}"></i>PVC ${T[k][1]} mm: ` + [nl && `${nl} × ${a.fmt(L)}`, nw && `${nw} × ${a.fmt(W)}`].filter(Boolean).join(' και ')); });
    h = `<b>${esc(part.name)}</b><br><b class="big">${a.fmt(L)} × ${a.fmt(W)}</b> mm · πάχος ${part.thk}<br>${esc(part.decor)} · ${part.qty} τεμ. ίδια<br>${pv.join('<br>') || 'Χωρίς PVC'}`;
  }
  box.innerHTML = h + '<button class="x" data-v="unsel" aria-label="Κλείσιμο">✕</button>'; box.hidden = false;
}
function pointer(cv) {
  let d = null; const ray = new THREE.Raycaster(), n = new Set();
  cv.addEventListener('pointerdown', e => { n.add(e.pointerId); d = n.size === 1 ? [e.clientX, e.clientY] : null; });
  const end = e => { n.delete(e.pointerId); };
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerup', e => {
    end(e); if (!V || !d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 8) return; d = null; const r = cv.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), V.cam);
    const hit = ray.intersectObjects(V.meshes.filter(o => o.visible), false)[0]; if (!hit) { select(null); return; }
    select(hit.object); const mv = V.movers[hit.object.userData.mv]; if (mv) { mv.t = mv.t ? 0 : 1; btns(); }
  });
}
function btns() {
  const q = k => V.el.querySelector(`[data-v=${k}]`), mv = Object.values(V.movers), any = mv.some(m => m.t);
  q('open').hidden = !mv.length; q('open').textContent = any ? 'Κλείσε όλα' : 'Άνοιξε όλα'; q('xray').classList.toggle('pri', V.hide); q('xray').hidden = !V.meshes.some(o => /door|front/.test(o.userData.p.role));
  q('expl').classList.toggle('pri', !!V.explT); q('dim').classList.toggle('pri', V.dim);
}
function onClick(e) {
  const b = e.target.closest('[data-v]'); if (!b) return; const k = b.dataset.v;
  if (k === 'close') return close(); if (k === 'unsel') return select(null);
  if (k === 'open') { const any = Object.values(V.movers).some(m => m.t); for (const i in V.movers) V.movers[i].t = any ? 0 : 1; }
  if (k === 'xray') { V.hide = !V.hide; apply(); } if (k === 'expl') { V.explT = V.explT ? 0 : 1; V.cam.position.sub(V.ctl.target).multiplyScalar(V.explT ? 1.3 : 1 / 1.3).add(V.ctl.target); } if (k === 'dim') { V.dim = !V.dim; V.dimG.visible = V.dim; } if (k === 'home') home();
  V.dirty = true; btns();
}
function fields() {
  const m = mod(), el = V.el.querySelector('.dims'); if (m.type === 'cad') { el.style.display = 'none'; return; }
  const un = V.api.unit(), F = [['W', `Φάρδος ${un}`], ['H', `Ύψος ${un}`], ['D', `Βάθος ${un}`], ['doors', 'Πόρτες'], ['shelves', 'Ράφια'], ['drawers', 'Συρτάρια']]; if (m.type === 'casing') F.splice(3, 0, ['nb', 'Κουτιά']);
  el.innerHTML = F.map(([k, l]) => `<label>${l}<input type="number" min="0" inputmode="decimal" data-f="${k}" value="${m[k]}"></label>`).join('');
}
function onField(e) {
  const k = e.target.dataset.f; if (!k) return; const v = e.target.value, big = 'WHD'.includes(k); if (v === '' || !isFinite(+v) || +v < 0 || (big && !(+v > 0)) || (!big && (+v > 20 || +v % 1))) return;
  mod()[k] = +v; V.api.save(); select(null); build(); home();
}
window.View3D = { open: start, close, piecesOf };
