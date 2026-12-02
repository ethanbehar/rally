/* rally flyer renderer: draws a flyer to a canvas and returns an image url */
window.RallyFly = { render: function (cb, opts) {
if (typeof document === 'undefined') return; opts = opts || {}; const P = Object.assign(this._flyParams(), opts.params || {}); const print = !!opts.print;
const W = 1080, H = 1350; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); if (!g) return;
const RM = P.remap || {}; const seen = []; const nc = this._flyNC || (this._flyNC = document.createElement('canvas').getContext('2d'));
const norm = (c) => { if (typeof c !== 'string') return null; nc.fillStyle = '#000000'; nc.fillStyle = c; const v = nc.fillStyle; if (v[0] === '#') return [v, 1]; const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(v); if (!m) return null; return ['#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join(''), m[4] != null ? +m[4] : 1]; };
const mapC = (c) => { const n = norm(c); if (!n) return c; if (n[1] > 0.04 && seen.indexOf(n[0]) < 0) seen.push(n[0]); const r = RM[n[0]]; if (!r) return c; if (n[1] >= 1) return r; const rr = parseInt(r.slice(1, 3), 16), gg = parseInt(r.slice(3, 5), 16), bb = parseInt(r.slice(5, 7), 16); return 'rgba(' + rr + ',' + gg + ',' + bb + ',' + n[1] + ')'; };
const CP = Object.getPrototypeOf(g); ['fillStyle', 'strokeStyle'].forEach((pn) => { const d = Object.getOwnPropertyDescriptor(CP, pn); Object.defineProperty(g, pn, { configurable: true, get() { return d.get.call(g); }, set(v) { d.set.call(g, typeof v === 'string' ? mapC(v) : v); } }); });
['createLinearGradient', 'createRadialGradient'].forEach((fn) => { const f0 = g[fn].bind(g); g[fn] = (...a) => { const gr = f0(...a); const ad = gr.addColorStop.bind(gr); gr.addColorStop = (o, c) => ad(o, mapC(c)); return gr; }; });
const BGS = this._flyBgs || [];
const bg = BGS.find((b) => b.k === P.bg) || BGS[0] || { k: 'pink', fill: '#ffd5d8', ink: '#4E4440' };
const ink = P.inkO || bg.ink; const accent = P.accO || bg.accent || '#c8878b';
const LOGO = '/goose.png';
const FAM = { clean: "'Etna Sans Serif', Etna, Outfit, Figtree, sans-serif", hand: 'Caveat, cursive', serif: "Georgia, 'Times New Roman', serif" };
const HW = { clean: '800', hand: '700', serif: '700' };
const headKey = P.font || (P.tpl === 'poster' ? 'hand' : 'clean');
const F = (w, px, fam) => w + ' ' + px + 'px ' + (fam || FAM.clean);
const HF = (px) => F(HW[headKey], px, FAM[headKey]);
const rr = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
this._flyImgs = this._flyImgs || {};
const VPH = P.tpl === 'vintage' ? (P.photo || bg.photo || '/demo/leaves.jpg') : null;
const need = [bg.photo, VPH, (P.fx.duck || print) ? LOGO : null].concat(opts.bake ? (P.boxes || []).filter((b) => b.kind === 'img').map((b) => b.src) : []).filter(Boolean);
const ready = need.every((u) => { const c = this._flyImgs[u]; return c && c.complete && c.naturalWidth; });
if (!ready) { const pend = need.filter((u) => { const c = this._flyImgs[u]; return !(c && c.complete && (c.naturalWidth || c._bad)); });
if (pend.length) { let left = pend.length; const done = () => { if (--left === 0) this._flyRender(cb, opts); };
pend.forEach((u) => { let im = this._flyImgs[u]; if (!im) { im = new Image(); this._flyImgs[u] = im; im.addEventListener('error', () => { im._bad = true; }); im.src = u; } im.addEventListener('load', done, { once: true }); im.addEventListener('error', done, { once: true }); }); return; } }
const img = (u) => { const c = this._flyImgs[u]; return c && c.complete && c.naturalWidth && !c._bad ? c : null; };
const wrapLines = (text, maxW) => { const words = String(text).split(/\s+/); const lines = []; let line = ''; words.forEach((w) => { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }); if (line) lines.push(line); return lines; };
const wrap = (text, x, y, maxW, lh, maxL, align) => { const lines = wrapLines(text, maxW); const out = lines.slice(0, maxL); if (lines.length > maxL) out[maxL - 1] = out[maxL - 1].replace(/\s*\S*$/, '') + '…'; g.textAlign = align || 'left'; out.forEach((l, i) => g.fillText(l, x, y + i * lh)); g.textAlign = 'left'; return y + out.length * lh; };
const fitHead = (text, maxPx, minPx, maxW, maxL) => { let px = maxPx; while (px > minPx) { g.font = HF(px); if (wrapLines(text, maxW).length <= maxL) break; px -= 6; } g.font = HF(px); return px; };
const pill = (text, x, y, fill, color, px, align) => { g.font = F('800', px); const tw = g.measureText(text).width; const ph = px * 1.7, pw = tw + px * 1.6; const x0 = align === 'center' ? x - pw / 2 : (align === 'right' ? x - pw : x); g.fillStyle = fill; rr(x0, y, pw, ph, ph / 2); g.fill(); g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, x0 + px * 0.8, y + ph / 2 + 2); g.textBaseline = 'alphabetic'; return pw; };
const star = (x, y, r, color, rot) => { g.save(); g.translate(x, y); g.rotate(rot || 0); g.fillStyle = color; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const rad = k % 2 ? r * 0.28 : r; g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } g.closePath(); g.fill(); g.restore(); };
let seed = 7; for (const ch of P.head + P.when) seed = (seed * 31 + ch.charCodeAt(0)) % 100003; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
// background
if (bg.grad) { const gr = g.createLinearGradient(0, 0, W * 0.4, H); bg.grad.forEach((c, i) => gr.addColorStop(i / (bg.grad.length - 1), c)); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
else if (bg.mesh) { g.fillStyle = bg.mesh[0]; g.fillRect(0, 0, W, H); bg.mesh[1].forEach(([x, y, c]) => { const rg = g.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * 0.85); rg.addColorStop(0, c); rg.addColorStop(1, c + '00'); g.fillStyle = rg; g.fillRect(0, 0, W, H); }); }
else { g.fillStyle = bg.fill || '#ffd5d8'; g.fillRect(0, 0, W, H); }
const ph = bg.photo ? img(bg.photo) : null;
if (ph) { const r = Math.max(W / ph.width, H / ph.height); g.drawImage(ph, (W - ph.width * r) / 2, (H - ph.height * r) / 2, ph.width * r, ph.height * r); const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(20,14,10,0.45)'); sh.addColorStop(0.45, 'rgba(20,14,10,0.15)'); sh.addColorStop(1, 'rgba(20,14,10,0.72)'); g.fillStyle = sh; g.fillRect(0, 0, W, H); }
// extras behind
if (P.fx.dots) { g.fillStyle = ink; g.globalAlpha = 0.14; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const d = Math.hypot(i, j); const r = Math.max(0, 11 - d * 1.3); if (r > 0) { g.beginPath(); g.arc(W - 60 - i * 40, 60 + j * 40, r, 0, Math.PI * 2); g.fill(); } } g.globalAlpha = 1; }
if (P.fx.wave) { const path = new Path2D('M0 20 C 30 6, 62 6, 95 17 S 158 31, 195 19 S 262 5, 297 16 S 362 30, 390 15'); const yb = P.tpl === 'ticket' ? H - 110 : 62; const bk = bg.k || ''; [[/lagoon|blue/.test(bk) ? '#7fd3e2' : '#b9f0f9', -10.5], [/cotton|sunset|peach|pink/.test(bk) ? '#f2a9b0' : '#ffd5d8', -3.5]].forEach(([c, dy]) => { g.save(); g.translate(0, yb + dy * 2.6); g.scale(W / 390, 2.6); g.strokeStyle = c; g.lineWidth = 7.6; g.stroke(path); g.restore(); }); }
if (P.fx.snow) { for (let i = 0; i < 70; i++) { const r0 = 2 + rnd() * 9; g.globalAlpha = 0.45 + rnd() * 0.5; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(rnd() * W, rnd() * H, r0, 0, Math.PI * 2); g.fill(); } g.globalAlpha = 1; }
if (P.fx.sparkles) { const spots = [[0.86, 0.2], [0.12, 0.48], [0.9, 0.56], [0.7, 0.08], [0.2, 0.9]]; spots.forEach(([fx, fy], k) => star(W * fx, H * fy, 26 + rnd() * 30, k % 2 ? accent : (bg.k === 'butter' ? '#c8878b' : '#FFF0C4'), rnd())); }
const tpl = P.tpl; const head = P.head; const sub = P.sub; const when = P.when; const place = P.place; const host = P.host;
const freeTxt = P.free ? (P.free === 'food trucks' ? 'food trucks · free' : P.free) : '';
const hits = {}; const nrm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9$:]+/g, ' ').trim(); const FLD = [['head', nrm(P.head)], ['when', nrm(P.when)], ['place', nrm(P.place)], ['sub', nrm(P.sub)], ['free', nrm(freeTxt)], ['host', nrm(P.host)]];
const ft0 = g.fillText.bind(g); const FC = P.fcol || {}, FC2 = P.fcol2 || {}, FZ = P.fsz || {}; g.fillText = (t, x, y, mw) => { const n = nrm(t); let key = g._fld || null; if (!key && n.length >= 2) { const f = FLD.find(([k, v]) => v && (v.indexOf(n) >= 0 || (n.indexOf(v) >= 0 && v.length > 2))); if (f) key = f[0]; }
const sc = key && FZ[key] ? FZ[key] : 1; const col = key && FC[key] ? FC[key] : null; const col2 = col && FC2[key] ? FC2[key] : null; if (sc !== 1 || col) { g.save(); g.translate(x, y); g.scale(sc, sc); if (col2) { const lw = g.measureText(t).width; const al0 = g.textAlign; const lx = al0 === 'center' ? -lw / 2 : (al0 === 'right' || al0 === 'end' ? -lw : 0); const gr = g.createLinearGradient(lx, 0, lx + lw, 0); gr.addColorStop(0, col); gr.addColorStop(1, col2); g.fillStyle = gr; } else if (col) g.fillStyle = col; if (mw != null) ft0(t, 0, 0, mw); else ft0(t, 0, 0); g.restore(); } else if (mw != null) ft0(t, x, y, mw); else ft0(t, x, y);
if (!key || n.length < 1) return; const w = g.measureText(t).width * sc; const m = /(\d+(?:\.\d+)?)px/.exec(g.font); const px = (m ? +m[1] : 40) * sc; const al = g.textAlign; const x0 = al === 'center' ? x - w / 2 : (al === 'right' || al === 'end' ? x - w : x); const T = g.getTransform(); [[x0, y - px * 0.82], [x0 + w, y - px * 0.82], [x0, y + px * 0.22], [x0 + w, y + px * 0.22]].forEach(([a, b]) => { const X = T.a * a + T.c * b + T.e, Y = T.b * a + T.d * b + T.f; const h = hits[key] || (hits[key] = [X, Y, X, Y]); h[0] = Math.min(h[0], X); h[1] = Math.min(h[1], Y); h[2] = Math.max(h[2], X); h[3] = Math.max(h[3], Y); }); };
const qr = (x, y, size, dark) => { if (!print) return; const n = 21, m = size / n; g.fillStyle = '#fffdf6'; rr(x - 18, y - 18, size + 36, size + 36, 22); g.fill();
let h = 7; for (const ch of head + when) h = (h * 31 + ch.charCodeAt(0)) % 100003; g.fillStyle = '#2b2522';
for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const fin = (a, b) => i >= a && i < a + 7 && j >= b && j < b + 7; if (fin(0, 0) || fin(0, 14) || fin(14, 0) || (i >= 7 && i < 14 && j >= 7 && j < 14)) continue; h = (h * 1103515245 + 12345) % 2147483648; if (h % 100 < 47) g.fillRect(x + j * m, y + i * m, m + 0.5, m + 0.5); }
[[0, 0], [0, 14], [14, 0]].forEach(([a, b]) => { g.fillStyle = '#2b2522'; rr(x + b * m, y + a * m, 7 * m, 7 * m, m * 1.6); g.fill(); g.fillStyle = '#fffdf6'; rr(x + (b + 1) * m, y + (a + 1) * m, 5 * m, 5 * m, m); g.fill(); g.fillStyle = '#c8878b'; rr(x + (b + 2) * m, y + (a + 2) * m, 3 * m, 3 * m, m * 0.8); g.fill(); });
g.fillStyle = '#fffdf6'; rr(x + 7 * m, y + 7 * m, 7 * m, 7 * m, m * 1.5); g.fill(); const lg = img(LOGO); if (lg) { const s2 = 6 * m; const r = Math.min(s2 / lg.width, s2 / lg.height); g.drawImage(lg, x + 7.5 * m + (s2 - lg.width * r) / 2, y + 7.5 * m + (s2 - lg.height * r) / 2, lg.width * r, lg.height * r); }
g.font = F('800', 26); g.fillStyle = dark || ink; g.textAlign = 'center'; g.fillText('scan · open in rally', x + size / 2, y + size + 62); g.textAlign = 'left'; };
g.fillStyle = ink;
if (tpl === 'bold') {
g.font = F('800', 40); g.fillText(host.toLowerCase(), 90, 150);
const px = fitHead(head.toLowerCase(), 168, 80, W - 180, 3); let y = wrap(head.toLowerCase(), 90, 180 + px, W - 180, px * 1.02, 3);
g.font = F('600', 52); g.globalAlpha = 0.85; wrap(sub, 90, y + 30, W - 180, 64, 2); g.globalAlpha = 1;
if (freeTxt) pill(freeTxt, 90, H - 420, accent, '#fffdf6', 44);
g.fillStyle = ink; g.font = F('800', 84); g.fillText(when, 90, H - 200); g.font = F('600', 48); if (place) g.fillText(place, 90, H - 130);
qr(W - 290, H - 330, 190);
} else if (tpl === 'poster') {
g.textAlign = 'center'; g.font = F('800', 40); g.fillText(host.toLowerCase(), W / 2, 160); g.textAlign = 'left';
const px = fitHead(head.toLowerCase(), 190, 90, W - 160, 2); g.save(); g.translate(W / 2, 0); g.rotate(-0.04); wrap(head.toLowerCase(), 0, 220 + px * 0.8, W - 160, px * 0.95, 2, 'center'); g.restore();
g.fillStyle = accent; g.beginPath(); g.arc(W / 2, 800, 190, 0, Math.PI * 2); g.fill();
g.fillStyle = '#fffdf6'; g.textAlign = 'center'; g.font = F('800', when.length > 12 ? 60 : 80); wrap(when, W / 2, 790, 300, 74, 3, 'center'); g.textAlign = 'left';
g.fillStyle = ink; g.textAlign = 'center'; g.font = F('600', 50); if (place) g.fillText(place, W / 2, 1075); g.font = F('600', 42); g.globalAlpha = 0.8; g.fillText(sub, W / 2, 1140); g.globalAlpha = 1; g.textAlign = 'left';
if (freeTxt) pill(freeTxt, W / 2, 1180, ink, ink === '#fffdf6' ? '#2b2522' : '#fffdf6', 42, 'center');
qr(W - 230, H - 270, 140);
} else if (tpl === 'ticket') {
const x0 = 80, y0 = 150, w = W - 160, h = H - 330; g.fillStyle = '#fffdf6'; rr(x0, y0, w, h, 46); g.fill();
g.fillStyle = bg.grad ? bg.grad[0] : (bg.mesh ? bg.mesh[0] : (bg.fill || '#ffd5d8')); const cut = y0 + h - 330; g.beginPath(); g.arc(x0, cut, 40, 0, Math.PI * 2); g.arc(x0 + w, cut, 40, 0, Math.PI * 2); g.fill();
g.strokeStyle = '#d8cbc2'; g.lineWidth = 5; g.setLineDash([20, 16]); g.beginPath(); g.moveTo(x0 + 60, cut); g.lineTo(x0 + w - 60, cut); g.stroke(); g.setLineDash([]);
g.fillStyle = '#c8878b'; g.font = F('800', 38); g.fillText(('admit all · ' + host).toLowerCase(), x0 + 70, y0 + 110);
g.fillStyle = '#4E4440'; const px = fitHead(head.toLowerCase(), 140, 70, w - 140, 3); let y = wrap(head.toLowerCase(), x0 + 70, y0 + 130 + px, w - 140, px * 1.02, 3);
g.font = F('600', 46); g.fillStyle = '#8A6450'; wrap(sub, x0 + 70, y + 26, w - 140, 58, 2);
g.fillStyle = '#4E4440'; g.font = F('800', 66); g.fillText(when, x0 + 70, cut + 120); g.font = F('600', 44); g.fillStyle = '#8A6450'; if (place) g.fillText(place, x0 + 70, cut + 190);
if (freeTxt) pill(freeTxt, x0 + 70, cut + 225, '#FFF0C4', '#8A5A12', 38);
qr(x0 + w - 250, cut + 60, 170, '#4E4440');
} else if (tpl === 'vintage') {
const GREEN = '#0d6b58', LAV = '#b9bfe0'; g.fillStyle = '#ece8d9'; g.fillRect(0, 0, W, H);
g.fillStyle = GREEN; const hpx = fitHead(head.toUpperCase(), 100, 54, W - 150, 2); g.font = F('900', hpx); wrap(head.toUpperCase(), W / 2, 60 + hpx, W - 150, hpx * 1.1, 2, 'center');
const fx0 = 200, fy0 = 330, fw = 680, fh = 600; g.fillStyle = LAV; g.fillRect(fx0 - 20, fy0 - 20, fw + 40, fh + 40);
const vp = img(VPH); if (vp) { g.save(); g.beginPath(); g.rect(fx0, fy0, fw, fh); g.clip(); const r = Math.max(fw / vp.width, fh / vp.height); g.drawImage(vp, fx0 + (fw - vp.width * r) / 2, fy0 + (fh - vp.height * r) / 2, vp.width * r, vp.height * r); g.restore(); } else { g.fillStyle = '#c9d7d0'; g.fillRect(fx0, fy0, fw, fh); }
const stick = (t, x, y, rot, px) => { if (!t) return; g.save(); g.translate(x, y); g.rotate(rot); g.font = F('700', px, FAM.hand); g.textAlign = 'center'; g.lineJoin = 'round'; const ls = wrapLines(t, 380).slice(0, 2); ls.forEach((l, i) => { g.lineWidth = 16; g.strokeStyle = LAV; g.strokeText(l, 0, i * px * 0.95); g.fillStyle = GREEN; g.fillText(l, 0, i * px * 0.95); }); g.restore(); g.textAlign = 'left'; };
stick(sub, fx0 + fw - 40, fy0 + 150, 0.3, 84); stick(freeTxt || 'join the club!', fx0 + 40, fy0 + fh - 170, -0.28, 84);
g.fillStyle = GREEN; g.font = F('900', 54); g.fillText(host.toUpperCase(), 90, 1080); g.font = F('800', 42); g.fillText(when.toUpperCase(), 90, 1140); if (place) { g.font = F('800', 40); wrap(place.toUpperCase(), 90, 1195, W - 420, 46, 2); }
if (print) { g.fillStyle = LAV; g.fillRect(W - 300, H - 330, 300, 330); } qr(W - 250, H - 285, 190, GREEN);
} else if (tpl === 'notebook') {
g.fillStyle = '#fdfdfb'; g.fillRect(0, 0, W, H); g.strokeStyle = '#bcd3ea'; g.lineWidth = 3; for (let y = 120; y < H; y += 54) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } g.strokeStyle = '#f0a3a3'; g.beginPath(); g.moveTo(140, 0); g.lineTo(140, H); g.stroke();
const HF2 = (px) => F('700', px, FAM.hand); g.fillStyle = '#222'; g.textAlign = 'center'; g.font = HF2(64); g.fillText(host.toUpperCase() + ' PRESENTS', W / 2 + 40, 110);
let hp = 190; g.font = HF2(hp); while (hp > 90 && wrapLines(head.toUpperCase(), W - 220).length > 2) { hp -= 10; g.font = HF2(hp); }
wrapLines(head.toUpperCase(), W - 220).slice(0, 2).forEach((l, i) => { const y = 270 + i * hp * 0.95; g.lineJoin = 'round'; g.lineWidth = 22; g.strokeStyle = '#ef4b4b'; g.strokeText(l, W / 2 + 46, y + 6); g.fillStyle = '#9be564'; g.fillText(l, W / 2 + 40, y); g.lineWidth = 4; g.strokeStyle = '#222'; g.strokeText(l, W / 2 + 40, y); });
const yA = 270 + Math.min(2, wrapLines(head.toUpperCase(), W - 220).length) * hp * 0.95 + 20;
g.font = HF2(70); g.fillStyle = '#e8459f'; wrap(sub, W / 2 + 40, yA + 40, W - 260, 78, 3, 'center'); g.textAlign = 'left';
[[230, yA - 40], [900, yA + 70], [260, yA + 260], [860, 330]].forEach(([x, y]) => { star(x, y, 34, '#ffe14d', 0.3); });
if (freeTxt) { g.save(); g.strokeStyle = '#222'; g.lineWidth = 4; g.beginPath(); g.ellipse(560, 900, 330, 80, -0.04, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#222'; g.font = HF2(54); g.textAlign = 'center'; g.fillText('also there is ' + freeTxt, 560, 918); g.restore(); g.textAlign = 'left'; }
g.fillStyle = '#222'; g.font = HF2(76); g.fillText('→ WHEN?!', 170, 1080); g.fillText('→ WHERE?!', 600, 1080); g.font = HF2(52); wrap(when.toUpperCase(), 190, 1150, 380, 58, 3); if (place) wrap(place.toUpperCase(), 620, 1150, 380, 58, 3);
qr(W - 220, 60, 130, '#222');
} else if (tpl === 'schedule') {
const rows = (P.dates && P.dates.length ? P.dates : [{ d: when, t: head, s: place }]).slice(0, 6);
g.save(); g.translate(170, H - 120); g.rotate(-Math.PI / 2); g.fillStyle = ink; let vp2 = 210; g.font = F('900', vp2); while (vp2 > 90 && g.measureText(head.toUpperCase()).width > H - 220) { vp2 -= 8; g.font = F('900', vp2); } g.fillText(head.toUpperCase(), 0, 0); g.restore();
const x0 = 330; g.fillStyle = ink; g.font = F('900', 58); g.fillText(host.toUpperCase(), x0, 130); g.font = F('600', 36); g.globalAlpha = 0.9; wrap(sub.toUpperCase(), x0, 180, W - x0 - 60, 42, 2); g.globalAlpha = 1;
const top = 270, bottom = H - 150, rh = Math.min(190, (bottom - top) / rows.length);
rows.forEach((r, i) => { const y = top + i * rh; g.strokeStyle = ink; g.globalAlpha = 0.85; g.lineWidth = 4; g.beginPath(); g.moveTo(x0 - 10, y + rh); g.lineTo(W - 30, y + rh); g.stroke(); g.globalAlpha = 1; star(x0 - 10, y + rh, 26, ink, 0.4);
g.fillStyle = ink; let dp = 92; g.font = F('500', dp); while (dp > 50 && g.measureText(r.d).width > 280) { dp -= 6; g.font = F('500', dp); } g.fillText(r.d, x0 + 20, y + rh * 0.62);
g.font = F('900', 40); wrap(String(r.t || '').toUpperCase(), x0 + 330, y + rh * 0.42, W - x0 - 380, 44, 2); g.font = F('500', 34); g.globalAlpha = 0.9; g.fillText(String(r.s || '').toUpperCase(), x0 + 330, y + rh * 0.42 + 92); g.globalAlpha = 1; });
if (freeTxt || place) { g.font = F('900', 36); g.fillStyle = ink; wrap((freeTxt ? freeTxt + ' · ' : '') + (P.dates && P.dates.length ? place : ''), x0, H - 80, W - x0 - 230, 40, 2); }
qr(W - 190, H - 210, 120);
} else if (tpl === 'minimal') {
g.font = F('700', 38); g.globalAlpha = 0.9; g.fillText(host.toLowerCase(), 90, 150); g.globalAlpha = 1;
g.fillStyle = ink; g.fillRect(90, H - 640, 120, 12);
const px = fitHead(head.toLowerCase(), 120, 64, W - 180, 3); let y = wrap(head.toLowerCase(), 90, H - 590 + px * 0.6, W - 180, px * 1.05, 3);
g.font = F('600', 46); g.globalAlpha = 0.85; wrap(when + (place ? ' · ' + place : ''), 90, y + 30, W - 420, 58, 2); g.globalAlpha = 1;
if (freeTxt) { g.font = F('800', 44); g.fillStyle = bg.photo ? '#FFE6A6' : accent; g.fillText(freeTxt, 90, H - 110); }
qr(W - 270, H - 330, 170);
} else if (tpl === 'gala' || tpl === 'certificate' || tpl === 'corporate' || tpl === 'deco') {
const NAVY = bg.navy || '#22385c', GOLD = bg.gold || '#b8903f', GOLD2 = '#e6cf8f', PAPER = bg.paper || '#f4ecd9';
const SERIF = "Georgia, 'Times New Roman', serif";
const bullets = (P.bul && P.bul.length ? P.bul : [sub]).filter(Boolean).slice(0, 4);
const goldGrad = (x0, y0, x1, y1) => { const gg = g.createLinearGradient(x0, y0, x1, y1); gg.addColorStop(0, '#8a6a2b'); gg.addColorStop(0.45, GOLD2); gg.addColorStop(1, '#9c7a33'); return gg; };
if (tpl === 'gala') {
g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
for (let i = 0; i < 1400; i++) { g.fillStyle = 'rgba(140,110,60,' + (0.03 + rnd() * 0.05) + ')'; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 3, 2 + rnd() * 3); }
const band = (top) => { g.save(); if (!top) { g.translate(W, H); g.rotate(Math.PI); }
g.fillStyle = NAVY; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 150); g.lineTo(W / 2, 205); g.lineTo(0, 150); g.closePath(); g.fill();
[[0, 150, W / 2, 205, 10], [0, 70, W * 0.62, 0, 8], [W * 0.3, 0, W, 120, 7], [W * 0.55, 0, W, 60, 5]].forEach(([a, b, c, d, lw]) => { g.strokeStyle = goldGrad(a, b, c, d); g.lineWidth = lw; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
g.strokeStyle = goldGrad(W / 2, 205, W, 150); g.lineWidth = 10; g.beginPath(); g.moveTo(W / 2, 205); g.lineTo(W, 150); g.stroke();
[[W * 0.3, 55], [W * 0.72, 95], [W * 0.88, 40]].forEach(([x, y]) => star(x, y, 14, '#fff6d8', 0));
g.restore(); };
band(true); band(false);
g.strokeStyle = GOLD; g.lineWidth = 6; g.strokeRect(W / 2 - 55, 250, 110, 110); g.lineWidth = 3; g.strokeRect(W / 2 - 40, 265, 80, 80); g.beginPath(); g.arc(W / 2, 240, 10, 0, Math.PI * 2); g.stroke();
g.fillStyle = NAVY; g.textAlign = 'center'; g.font = 'italic 400 44px ' + SERIF; g.fillText(host.replace(/\b\w/g, (m) => m.toUpperCase()) + ' presents…', W / 2, 440);
let hp = 112; g.font = '800 ' + hp + 'px ' + SERIF; while (hp > 60 && wrapLines(head.toUpperCase(), W - 140).length > 2) { hp -= 6; g.font = '800 ' + hp + 'px ' + SERIF; }
g.shadowColor = 'rgba(20,30,60,0.25)'; g.shadowOffsetY = 5; g.shadowBlur = 4; let y = 440 + hp * 1.25; wrapLines(head.toUpperCase(), W - 140).slice(0, 2).forEach((l) => { g.fillText(l, W / 2, y); y += hp * 1.08; }); g.shadowColor = 'transparent';
const barY = H - 300; const lim = barY - 50;
g.textAlign = 'left'; g.fillStyle = NAVY; g.font = '400 36px ' + SERIF; let by = y + 70; bullets.forEach((b0) => { const ls = wrapLines(b0, W - 330).slice(0, 2); if (by + (ls.length - 1) * 44 > lim) return; g.beginPath(); g.arc(160, by - 11, 6, 0, Math.PI * 2); g.fill(); ls.forEach((l, i) => { g.fillText(l, 190, by + i * 44); }); by += ls.length * 44 + 14; });
if (freeTxt && by <= lim) { g.font = 'italic 400 34px ' + SERIF; g.fillText(freeTxt.replace(/\b\w/g, (m) => m.toUpperCase()) + ' provided', 190, by); by += 44; }
const fb = Math.min(by - 10, lim + 10); g.strokeStyle = NAVY; g.lineWidth = 3; g.beginPath(); g.moveTo(90, y + 10); g.lineTo(90, fb - 30); g.moveTo(90, y + 10); g.lineTo(380, y + 10); g.moveTo(W - 90, fb); g.lineTo(W - 90, y + 50); g.moveTo(W - 90, fb); g.lineTo(W - 380, fb); g.stroke();
star(90, y + 10, 14, NAVY, 0); star(W - 90, fb, 14, NAVY, 0); g.fillStyle = goldGrad(90, barY, W - 90, barY + 90); rr(90, barY, W - 180, 92, 20); g.fill();
g.fillStyle = NAVY; g.textAlign = 'center'; g.font = '700 42px ' + SERIF; g.fillText((when + (place ? '   |   ' + place : '')).toUpperCase(), W / 2, barY + 60); g.textAlign = 'left';
qr(W - 230, 240, 120, NAVY);
} else if (tpl === 'certificate') {
g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
g.strokeStyle = GOLD; g.lineWidth = 14; g.strokeRect(50, 50, W - 100, H - 100); g.lineWidth = 3; g.strokeRect(80, 80, W - 160, H - 160);
[[80, 80], [W - 80, 80], [80, H - 80], [W - 80, H - 80]].forEach(([x, y]) => { g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.fill(); });
g.fillStyle = GOLD; g.textAlign = 'center'; g.font = '700 34px ' + SERIF; g.fillText(host.toUpperCase().split('').join(' '), W / 2, 220);
g.fillStyle = NAVY; g.font = 'italic 400 60px ' + SERIF; g.fillText('you are cordially invited to', W / 2, 340);
let hp = 110; g.font = '700 ' + hp + 'px ' + SERIF; while (hp > 60 && wrapLines(head, W - 260).length > 3) { hp -= 6; g.font = '700 ' + hp + 'px ' + SERIF; }
let y = 360 + hp * 1.15; wrapLines(head, W - 260).slice(0, 3).forEach((l) => { g.fillText(l, W / 2, y); y += hp * 1.1; });
g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 - 200, y); g.lineTo(W / 2 + 200, y); g.stroke(); star(W / 2, y, 16, GOLD, 0);
g.font = '400 42px ' + SERIF; g.fillStyle = NAVY; let by = y + 90; bullets.slice(0, 3).forEach((b0) => { wrapLines(b0, W - 300).slice(0, 2).forEach((l) => { g.fillText(l, W / 2, by); by += 52; }); by += 8; });
g.font = '700 50px ' + SERIF; g.fillText(when, W / 2, H - 260); g.font = 'italic 400 42px ' + SERIF; if (place) g.fillText(place, W / 2, H - 200); g.textAlign = 'left';
qr(W - 270, H - 330, 120, NAVY);
} else if (tpl === 'corporate') {
g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, W, H); g.fillStyle = NAVY; g.fillRect(0, 0, W, 520);
g.fillStyle = GOLD; g.fillRect(90, 520 - 6, 260, 12);
g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '700 34px ' + FAM.clean; g.fillText(host.toUpperCase(), 90, 140);
g.fillStyle = '#ffffff'; let hp = 104; g.font = '800 ' + hp + 'px ' + FAM.clean; while (hp > 56 && wrapLines(head, W - 180).length > 3) { hp -= 6; g.font = '800 ' + hp + 'px ' + FAM.clean; }
let y = 160 + hp * 1.1; wrapLines(head, W - 180).slice(0, 3).forEach((l) => { g.fillText(l, 90, y); y += hp * 1.05; });
const rowsC = [['WHEN', when], ['WHERE', place || 'tba'], ['WHO', sub || 'everyone welcome']].concat(freeTxt ? [['PERKS', freeTxt]] : []);
let ry = 640; rowsC.forEach(([k, v]) => { g.fillStyle = GOLD; g.font = '800 28px ' + FAM.clean; g.fillText(k, 90, ry); g.fillStyle = NAVY; g.font = '600 46px ' + FAM.clean; wrap(v, 290, ry + 4, W - 560, 54, 2); g.strokeStyle = '#dcdcd4'; g.lineWidth = 2; g.beginPath(); g.moveTo(90, ry + 50); g.lineTo(W - 90, ry + 50); g.stroke(); ry += 120; });
if (bullets.length > 1) { g.fillStyle = NAVY; g.font = '500 36px ' + FAM.clean; bullets.slice(0, 3).forEach((b0) => { g.fillText('—  ' + b0, 90, ry + 10); ry += 54; }); }
qr(W - 270, H - 310, 160, NAVY);
} else {
g.fillStyle = bg.deep || '#141419'; g.fillRect(0, 0, W, H);
g.save(); g.translate(W / 2, 0); for (let k = -9; k <= 9; k++) { g.strokeStyle = goldGrad(0, 0, 0, 360); g.globalAlpha = 0.85; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -40); g.lineTo(k * 70, 380); g.stroke(); } g.restore(); g.globalAlpha = 1;
g.fillStyle = bg.deep || '#141419'; g.beginPath(); g.arc(W / 2, 380, 120, 0, Math.PI * 2); g.fill(); g.strokeStyle = goldGrad(W / 2 - 120, 260, W / 2 + 120, 500); g.lineWidth = 6; g.stroke();
g.fillStyle = goldGrad(0, 340, 0, 420); g.textAlign = 'center'; g.font = '700 64px ' + SERIF; g.fillText(host.split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).map((w) => w[0]).join('').toUpperCase().slice(0, 3) || host.slice(0, 2).toUpperCase(), W / 2, 402);
let hp = 112; g.font = '700 ' + hp + 'px ' + SERIF; while (hp > 60 && wrapLines(head.toUpperCase(), W - 180).length > 2) { hp -= 6; g.font = '700 ' + hp + 'px ' + SERIF; }
g.fillStyle = goldGrad(0, 560, 0, 800); let y = 560 + hp; wrapLines(head.toUpperCase(), W - 180).slice(0, 2).forEach((l) => { g.fillText(l, W / 2, y); y += hp * 1.1; });
g.fillStyle = '#e9e2cf'; g.font = 'italic 400 44px ' + SERIF; wrap(sub, W / 2, y + 30, W - 220, 54, 2, 'center');
g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.moveTo(140, H - 300); g.lineTo(W - 140, H - 300); g.moveTo(140, H - 150); g.lineTo(W - 140, H - 150); g.stroke();
g.fillStyle = '#e9e2cf'; g.font = '700 50px ' + SERIF; g.textAlign = 'center'; g.fillText(when.toUpperCase(), W / 2, H - 215); g.font = '400 36px ' + SERIF; if (place) g.fillText(place.toUpperCase(), W / 2, H - 170); g.textAlign = 'left';
qr(W - 230, 60, 120, '#e9e2cf');
}
} else if (['stacked', 'vertical', 'diner', 'riso', 'repeat', 'woodcut', 'editorial', 'stripes', 'frame', 'chalk', 'sky', 'pattern', 'dashes'].indexOf(tpl) < 0) {
g.save(); g.translate(W / 2, 480); g.rotate(-0.06); const px = fitHead(head.toLowerCase(), 130, 70, W - 300, 3); const L = wrapLines(head.toLowerCase(), W - 300).slice(0, 3);
const bw = Math.max(...L.map((l) => g.measureText(l).width)) + 120, bh = L.length * px * 1.05 + 90; g.fillStyle = '#fffdf6'; g.shadowColor = 'rgba(40,20,10,0.25)'; g.shadowBlur = 30; g.shadowOffsetY = 12; rr(-bw / 2, -bh / 2, bw, bh, 40); g.fill(); g.shadowColor = 'transparent';
g.fillStyle = '#4E4440'; g.textAlign = 'center'; L.forEach((l, i) => g.fillText(l, 0, -bh / 2 + 45 + px * 0.85 + i * px * 1.05)); g.restore(); g.textAlign = 'left';
g.save(); g.translate(W / 2 + 160, 840); g.rotate(0.07); g.font = F('800', 64); const tw = g.measureText(when).width + 80; g.fillStyle = accent; rr(-tw / 2, -60, tw, 120, 60); g.fill(); g.fillStyle = '#fffdf6'; g.textAlign = 'center'; g.fillText(when, 0, 22); g.restore(); g.textAlign = 'left';
g.fillStyle = ink; g.textAlign = 'center'; g.font = F('600', 48); if (place) g.fillText(place, W / 2, 1010); g.font = F('800', 40); g.fillText(host.toLowerCase(), W / 2, 160); g.textAlign = 'left';
if (freeTxt) pill(freeTxt, 90, H - 230, '#FFF0C4', '#8A5A12', 42);
qr(W - 260, H - 320, 160);
}
const A2 = bg.accent2 || (ink === '#fffdf6' ? '#FFF0C4' : '#f2c230');
const wob = (pts, close, w, col, fill) => { g.beginPath(); pts.forEach(([x, y], i) => { const jx = x + (rnd() - 0.5) * 6, jy = y + (rnd() - 0.5) * 6; if (i) g.lineTo(jx, jy); else g.moveTo(jx, jy); }); if (close) g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (w) { g.lineWidth = w; g.strokeStyle = col; g.stroke(); } };
const circ = (cx, cy, r, n) => { const p = []; for (let k = 0; k <= (n || 28); k++) { const a = k / (n || 28) * Math.PI * 2; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; };
const doodle = (kind, x, y, s, col) => { g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 0.5); g.lineCap = 'round'; g.lineJoin = 'round';
if (kind === 'star') wob([[0, -s], [s * 0.25, -s * 0.3], [s, -s * 0.25], [s * 0.4, s * 0.15], [s * 0.6, s], [0, s * 0.45], [-s * 0.6, s], [-s * 0.4, s * 0.15], [-s, -s * 0.25], [-s * 0.25, -s * 0.3]], true, s * 0.14, col);
else if (kind === 'heart') wob([[0, s * 0.9], [-s, 0], [-s * 0.9, -s * 0.6], [-s * 0.4, -s * 0.8], [0, -s * 0.35], [s * 0.4, -s * 0.8], [s * 0.9, -s * 0.6], [s, 0]], true, 0, col, col);
else if (kind === 'squig') { const p = []; for (let k = 0; k <= 16; k++) p.push([-s + k * s / 8, Math.sin(k * 1.4) * s * 0.22]); wob(p, false, s * 0.14, col); }
else if (kind === 'sun') { wob(circ(0, 0, s * 0.42, 18), true, s * 0.12, col); for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; wob([[Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62], [Math.cos(a) * s, Math.sin(a) * s]], false, s * 0.11, col); } }
else if (kind === 'spark') { [[0, -s, 0, s], [-s, 0, s, 0], [-s * 0.5, -s * 0.5, s * 0.5, s * 0.5], [s * 0.5, -s * 0.5, -s * 0.5, s * 0.5]].forEach(([a, b, c, d], k) => wob([[a * (k > 1 ? 0.7 : 1), b * (k > 1 ? 0.7 : 1)], [c * (k > 1 ? 0.7 : 1), d * (k > 1 ? 0.7 : 1)]], false, s * 0.13, col)); }
else if (kind === 'flower') { for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; wob(circ(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5, s * 0.36, 12), true, s * 0.09, col); } wob(circ(0, 0, s * 0.26, 12), true, 0, col, col); }
else if (kind === 'arrow') { wob([[-s, s * 0.4], [-s * 0.3, -s * 0.2], [s * 0.4, s * 0.1], [s, -s * 0.5]], false, s * 0.12, col); wob([[s * 0.55, -s * 0.55], [s, -s * 0.5], [s * 0.95, -s * 0.05]], false, s * 0.12, col); }
g.restore(); };
const burst = (x, y, r, fill, text, color, px) => { g.save(); g.translate(x, y); g.rotate(-0.18); g.beginPath(); for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2; const rad = k % 2 ? r * 0.84 : r; g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } g.closePath(); g.fillStyle = fill; g.fill(); g.fillStyle = color; g.font = F('900', px); g.textAlign = 'center'; wrap(text, 0, px * 0.35 - (wrapLines(text, r * 1.4).length - 1) * px * 0.5, r * 1.4, px, 3, 'center'); g.restore(); };
const spaced = (text, x, y, px, sp, align, wt, fl) => { g._fld = fl || null; g.font = F(wt || '800', px); const ch = String(text).split(''); const tw = ch.reduce((a, c) => a + g.measureText(c).width + sp, -sp); let cx = align === 'center' ? x - tw / 2 : (align === 'right' ? x - tw : x); g.textAlign = 'left'; ch.forEach((c) => { g.fillText(c, cx, y); cx += g.measureText(c).width + sp; }); g._fld = null; return tw; };
const grain = (n, col, a) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * (0.4 + rnd()); const r0 = 1 + rnd() * 2.6; g.fillRect(rnd() * W, rnd() * H, r0, r0); } g.globalAlpha = 1; };
const bgBase = bg.grad ? bg.grad[0] : (bg.mesh ? bg.mesh[0] : (bg.fill || '#ffd5d8'));
const SER = FAM.serif, HAND = FAM.hand;
const HU = head.toUpperCase(), HL = head.toLowerCase();
if (tpl === 'stacked') {
const words = HU.split(/\s+/).filter(Boolean); let rows = words.length === 1 && words[0].length > 5 ? words[0].match(/.{1,3}/g) : words; rows = rows.slice(0, 4);
g.fillStyle = accent; g.font = F('800', 40); g.fillText((when + (place ? '  •  ' + place : '')).toUpperCase(), 90, 150);
let y = 230; rows.forEach((r, i) => { let px = 300; g.font = F('900', px); while (g.measureText(r + (i === rows.length - 1 ? '.' : '')).width > W * 0.56 && px > 90) { px -= 10; g.font = F('900', px); } g.fillStyle = ink === '#fffdf6' ? '#fffdf6' : (bg.deep || '#7a2a91'); y += px * 0.86; g.fillText(r + (i === rows.length - 1 ? '.' : ''), 82, y); y += 12; });
doodle('heart', W * 0.6 + 10, y - 40, 34, accent);
const cx = W * 0.8, cy = H * 0.46; doodle('flower', cx, cy - 170, 70, accent); doodle('sun', cx - 40, cy + 70, 90, ink); doodle('spark', cx + 90, cy - 20, 40, A2); doodle('flower', cx + 40, cy + 260, 52, accent); doodle('squig', cx - 60, cy + 380, 70, ink); doodle('spark', cx - 140, cy - 260, 30, ink); for (let i = 0; i < 26; i++) { g.fillStyle = [accent, ink, A2][i % 3]; g.beginPath(); g.arc(cx - 200 + rnd() * 380, cy - 330 + rnd() * 760, 4 + rnd() * 6, 0, Math.PI * 2); g.fill(); }
g.fillStyle = accent; g.font = F('800', 38); g.fillText(('by ' + host).toUpperCase(), 90, H - 120); if (freeTxt) pill(freeTxt, 90, H - 230, accent, '#fffdf6', 40); qr(W - 270, H - 300, 160);
} else if (tpl === 'vertical') {
g.fillStyle = 'rgba(20,14,10,0.35)'; if (!bg.photo) { g.fillStyle = 'rgba(0,0,0,0)'; }
const ws = HU.split(/\s+/); const l1 = ws.slice(0, Math.ceil(ws.length / 2)).join(' '), l2 = ws.slice(Math.ceil(ws.length / 2)).join(' ');
let px = 170; g.font = F('900', px); while (Math.max(g.measureText(l1).width, g.measureText(l2).width) > H - 260 && px > 70) { px -= 8; g.font = F('900', px); } const vx = 70 + px * (l2 ? 1.72 : 0.78); g.save(); g.translate(vx, H - 120); g.rotate(-Math.PI / 2); g.fillStyle = accent === '#c8878b' ? '#d6b8ff' : accent; g.fillText(l1, 0, -px * 0.95 - 10); if (l2) g.fillText(l2, 0, 0); g.restore();
const cx2 = vx + 40; g.fillStyle = A2; g.fillRect(cx2, 90, 4, H - 180); const tm = (when.match(/\d{1,2}(:\d\d)?\s*(am|pm)/i) || [''])[0]; const dt = when.replace(tm, '').replace(/[,\s]+$/, '').split(/[ ,]+/).filter(Boolean); const rx = cx2 + 50, rw = W - rx - 60;
g.fillStyle = A2; g.font = F('900', 96); g.fillText((dt[0] || '').toUpperCase(), rx, 200); let dp = 130; g.font = F('900', dp); const d2 = dt.slice(1).join(' ').toUpperCase(); while (g.measureText(d2).width > rw && dp > 60) { dp -= 8; g.font = F('900', dp); } g.fillText(d2, rx, 210 + dp);
g.fillStyle = ink; g.font = F('700', 52); g.fillText(tm.toUpperCase(), rx, 300 + dp); g.font = F('600', 44); wrap(sub.toUpperCase(), rx, 380 + dp, rw, 54, 2); g.font = F('500', 42); g.globalAlpha = 0.85; if (place) wrap(place, rx, H - 300, rw, 52, 2); g.fillText('presented by ' + host, rx, H - 180); g.globalAlpha = 1;
if (freeTxt) pill(freeTxt, rx, H - 420, A2, '#1f1d2e', 38);
} else if (tpl === 'diner') {
const NAV = ink === '#fffdf6' ? '#fffdf6' : (bg.navy || '#1f2a4a'), OR = accent;
g.strokeStyle = NAV; g.lineWidth = 16; g.strokeRect(46, 46, W - 92, H - 92); g.lineWidth = 6; g.strokeRect(74, 74, W - 148, H - 148);
g.fillStyle = OR; spaced(sub.toUpperCase().slice(0, 14), W / 2 - 40, 190, 28, 6, 'right', null, 'sub'); star(W / 2, 180, 26, NAV, 0.4); g.fillStyle = OR; spaced(host.toUpperCase().slice(0, 14), W / 2 + 40, 190, 28, 6, 'left', null, 'host');
g.fillStyle = NAV; let px = 150; g.font = '700 ' + px + 'px ' + HAND; while (wrapLines(head, W - 220).length > 2 && px > 80) { px -= 8; g.font = '700 ' + px + 'px ' + HAND; } g.save(); g.translate(W / 2, 0); g.rotate(-0.05); const y1 = wrap(head, 0, 230 + px, W - 220, px * 0.95, 2, 'center'); g.restore();
g.fillStyle = OR; let wp = 120; g.font = F('900', wp); const wd = when.toUpperCase(); while (g.measureText(wd).width > W - 260 && wp > 60) { wp -= 6; g.font = F('900', wp); } g.textAlign = 'center'; g.fillText(wd, W / 2, y1 + 150); g.textAlign = 'left';
g.fillStyle = NAV; spaced(('at ' + (place || 'campus')).toUpperCase().slice(0, 30), W / 2, y1 + 230, 32, 8, 'center', null, 'place');
const bx = 150, by = y1 + 300, bw = W - 300, bh = 300; g.fillStyle = NAV; g.fillRect(bx + 14, by + 14, bw, bh); g.fillStyle = bgBase; g.fillRect(bx, by, bw, bh); g.strokeStyle = NAV; g.lineWidth = 7; g.strokeRect(bx, by, bw, bh);
g.fillRect(bx + bw / 2 - 2, by + 50, 5, bh - 100); g.fillStyle = OR; g.font = '700 64px ' + HAND; g.textAlign = 'center'; g.fillText('when', bx + bw / 4, by + 100); g.fillText('perks', bx + bw * 0.75, by + 100); g.fillStyle = NAV; g.font = F('800', 40); wrap(when, bx + bw / 4, by + 170, bw / 2 - 60, 48, 2, 'center'); wrap(freeTxt || 'good company', bx + bw * 0.75, by + 170, bw / 2 - 60, 48, 2, 'center'); g.textAlign = 'left';
burst(W - 190, by - 10, 105, NAV, 'rsvp!', bgBase, 44); qr(W / 2 - 80, H - 330, 160, NAV);
} else if (tpl === 'riso') {
const BLUE = ink === '#fffdf6' ? '#fffdf6' : (bg.deep || '#2a43a0'); g.fillStyle = '#fbfaf7'; if (ink !== '#fffdf6') g.fillRect(40, 40, W - 80, H - 80);
const cx = W / 2, cy = 640, R = 330; g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip(); g.fillStyle = accent; g.fillRect(cx - R, cy - R, R * 2, R * 2); g.fillStyle = BLUE;
for (let yy = cy - R; yy < cy + R; yy += 18) for (let xx = cx - R + ((yy / 18) % 2) * 9; xx < cx + R; xx += 18) { const t = (yy - (cy - R)) / (2 * R); const wv = 0.5 + 0.5 * Math.sin((xx - cx) / 70 + t * 5); const r0 = 9 * Math.min(1, Math.max(0, t * 1.3 * wv + 0.1)); if (r0 > 0.6) { g.beginPath(); g.arc(xx, yy, r0, 0, Math.PI * 2); g.fill(); } } g.restore();
g.fillStyle = BLUE; g.font = '700 150px ' + HAND; g.save(); g.translate(110, 300); g.rotate(-0.08); wrap(HL, 0, 0, W - 260, 128, 2); g.restore();
g.fillStyle = accent; g.font = F('800', 38); g.fillText(host.toUpperCase(), 110, 150);
g.fillStyle = BLUE; g.font = F('900', 66); const y2 = wrap(sub.toUpperCase(), 100, 1080, 560, 70, 3);
g.fillStyle = accent; g.fillRect(720, 1010, 260, 4); g.font = F('800', 36); g.fillText(when.toUpperCase().slice(0, 14), 720, 1060); g.fillStyle = BLUE; g.font = F('700', 32); if (place) wrap(place.toUpperCase(), 720, 1104, 260, 38, 2); g.fillStyle = accent; g.fillRect(720, 1170, 260, 4); if (freeTxt) { g.fillStyle = BLUE; g.font = F('800', 32); g.fillText(freeTxt.toUpperCase(), 720, 1220); }
g.strokeStyle = BLUE; g.lineWidth = 5; g.beginPath(); g.arc(W - 170, 260, 82, 0, Math.PI * 2); g.stroke(); g.fillStyle = BLUE; g.font = F('800', 30); g.textAlign = 'center'; g.fillText('ALL', W - 170, 252); g.fillText('WELCOME', W - 170, 290); g.textAlign = 'left';
} else if (tpl === 'repeat') {
const word = String(P.bgWord || HU.split(/\s+/)[0] || HU).toUpperCase().slice(0, 10); g.globalAlpha = 0.32; g.fillStyle = accent; g._fld = 'bgword'; let px = 220; g.font = F('900', px); while (g.measureText(word).width > W - 120 && px > 100) { px -= 10; g.font = F('900', px); } g.textAlign = 'center'; for (let r = 0; r < 7; r++) g.fillText(word, W / 2, 230 + r * px * 0.88); g._fld = null; g.globalAlpha = 1;
g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(70, 110, W - 140, H - 220); g.fillStyle = bgBase; g.fillRect(W / 2 - 300, 86, 600, 48); g.fillStyle = accent; spaced(('• ' + host + ' presents •').toUpperCase(), W / 2, 124, 32, 6, 'center', null, 'host');
const cx = W / 2, cy = 640; g.lineWidth = 9; g.strokeStyle = '#2b2522'; wob([[cx - 300, cy - 20], [cx + 300, cy - 20], [cx + 270, cy + 120], [cx + 160, cy + 230], [cx - 160, cy + 230], [cx - 270, cy + 120]], true, 9, '#2b2522', '#fffdf6'); wob([[cx - 300, cy - 20], [cx - 200, cy - 70], [cx, cy - 90], [cx + 200, cy - 70], [cx + 300, cy - 20]], false, 9, '#2b2522');
for (let k = 0; k < 3; k++) { const sx = cx - 120 + k * 120; const p = []; for (let j = 0; j < 8; j++) p.push([sx + Math.sin(j * 1.2) * 18, cy - 120 - j * 26]); wob(p, false, 8, accent); }
doodle('heart', cx - 90, cy + 90, 34, accent); doodle('star', cx + 90, cy + 80, 36, A2);
burst(230, 380, 120, '#fffdf6', freeTxt || 'free', accent, freeTxt.length > 8 ? 34 : 50);
g.fillStyle = '#fffdf6'; g.fillRect(170, 980, W - 340, 260); g.strokeStyle = accent; g.lineWidth = 4; g.strokeRect(190, 1000, W - 380, 100); g.strokeRect(190, 1116, W - 380, 104); g.fillStyle = accent; g.font = F('900', 54); wrap(HU, W / 2, 1068, W - 420, 56, 1, 'center'); g.font = F('800', 34); wrap((when + (place ? ' · ' + place : '')).toUpperCase(), W / 2, 1180, W - 420, 40, 1, 'center'); g.textAlign = 'left';
} else if (tpl === 'woodcut') {
grain(2600, ink === '#fffdf6' ? '#000000' : '#5a2a1a', 0.18);
g.save(); g.translate(0, H); for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k / 8) * Math.PI / 2; g.strokeStyle = k % 2 ? accent : A2; g.lineWidth = 22; g.globalAlpha = 0.6; wob([[Math.cos(a) * 220, Math.sin(a) * 220], [Math.cos(a) * 1500, Math.sin(a) * 1500]], false, 22, k % 2 ? accent : A2); } g.globalAlpha = 1; g.restore();
const flags = 9; g.strokeStyle = ink; g.lineWidth = 4; wob([[40, 90], [W / 2, 140], [W - 40, 90]], false, 4, ink); for (let k = 0; k < flags; k++) { const fx2 = 80 + k * (W - 160) / (flags - 1); const fy = 90 + Math.sin(k / (flags - 1) * Math.PI) * 50; wob([[fx2 - 34, fy], [fx2 + 34, fy], [fx2, fy + 70]], true, 0, null, [accent, A2, '#3fb6c6'][k % 3]); }
let wpx = 170; g.font = F('900', wpx); while (wrapLines(HU, W - 260).length > 4 && wpx > 70) { wpx -= 8; g.font = F('900', wpx); } const ws = wrapLines(HU, W - 260).slice(0, 4); let y = 380; g._fld = 'head'; ws.forEach((w2) => { let px = wpx; g.font = F('900', px); let x = 110; w2.split('').forEach((c) => { const cw = g.measureText(c).width; g.save(); g.translate(x + cw / 2, y); g.rotate((rnd() - 0.5) * 0.16); g.fillStyle = '#2b1810'; g.fillText(c, -cw / 2 + 7, 7); g.fillStyle = ink === '#fffdf6' ? '#fffdf6' : '#fffdf6'; g.fillText(c, -cw / 2, (rnd() - 0.5) * 10); g.restore(); x += cw * 1.02; }); y += px * 0.95; }); g._fld = null;
g.save(); g.translate(W - 340, 220); g.rotate(-0.06); g.fillStyle = '#b8322a'; g.fillRect(0, 0, 260, 56); g.fillRect(0, 64, 260, 56); g.fillStyle = '#FFF0C4'; g.font = F('900', 34); g.textAlign = 'center'; g.fillText(when.toUpperCase().slice(0, 13), 130, 40); g.fillText(freeTxt ? freeTxt.toUpperCase().slice(0, 13) : 'ALL WELCOME', 130, 104); g.restore();
g.fillStyle = ink === '#fffdf6' ? '#fffdf6' : '#2b1810'; g.font = F('800', 46); if (place) g.fillText(place.toUpperCase(), 110, H - 170); g.font = '700 54px ' + HAND; g.fillText(sub, 110, H - 100); g.textAlign = 'left';
} else if (tpl === 'editorial') {
const K = ink === '#fffdf6' ? '#fffdf6' : '#1d1a16';
g.fillStyle = K; g.fillRect(90, 90, W - 180, 6); g.fillRect(90, 290, W - 180, 6);
let px = 92; g.font = '700 ' + px + 'px ' + SER; while (g.measureText(head).width > 560 && px > 52) { px -= 4; g.font = '700 ' + px + 'px ' + SER; } g.fillText(head, 90, 190); g.font = F('800', 30); g.fillText(sub.toUpperCase().slice(0, 30), 92, 250);
g.fillRect(680, 120, 4, 150); g.font = '700 30px ' + SER; wrap(when.toUpperCase(), 710, 160, W - 800, 36, 2); g.font = '600 26px ' + SER; if (place) wrap(place.toUpperCase(), 710, 236, W - 800, 30, 2);
const cx = W / 2, cy = 820; g.strokeStyle = K; g.lineWidth = 3.5; for (let r = 40; r < 420; r += 22) { g.beginPath(); g.arc(cx - 160, cy, r, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); g.beginPath(); g.arc(cx + 160, cy, r, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); }
g.fillStyle = accent === '#c8878b' ? '#fffdf6' : accent; [0, 1, 2].forEach((k) => { g.beginPath(); g.arc(cx, cy - 80 + k * 50, 14, 0, Math.PI * 2); g.fill(); });
g.fillStyle = K; for (let k = 0; k < 4; k++) g.fillRect(cx - 220 + k * 20, cy + 60 + k * 70, 440 - k * 40, 26);
g.font = F('800', 28); g.fillText(('presented by ' + host).toUpperCase(), 90, H - 110); if (freeTxt) { g.textAlign = 'right'; g.fillText(freeTxt.toUpperCase(), W - 90, H - 110); g.textAlign = 'left'; }
} else if (tpl === 'stripes') {
g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.strokeStyle = A2; g.lineWidth = 34; g.globalAlpha = 0.9; for (let k = -12; k < 20; k++) { if (k % 3 === 0) continue; g.beginPath(); g.moveTo(k * 110, H); g.lineTo(k * 110 + 900, H - 1500); g.stroke(); } g.restore(); g.globalAlpha = 1;
const letters = HU.replace(/\s+/g, '').slice(0, 12); const per = letters.length > 8 ? 3 : 2; const rows = letters.match(new RegExp('.{1,' + per + '}', 'g')) || []; let px = Math.min(230, (H - 420) / Math.max(rows.length, 1) * 0.95); g.font = F('900', px); g.fillStyle = '#fffdf6'; g.textAlign = 'center'; rows.forEach((r, i) => { g.save(); g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 20; g.fillText(r, W / 2 + (i % 2 ? 60 : -60), 200 + px * 0.9 + i * px * 0.92); g.restore(); }); g.textAlign = 'left';
g.save(); g.translate(W / 2 - 220, H - 230); g.rotate(-0.05); g.fillStyle = 'rgba(30,22,18,0.75)'; g.fillRect(0, 0, 440, 70); g.fillStyle = '#fffdf6'; g.font = F('900', 40); g.textAlign = 'center'; g.fillText(when.toUpperCase().slice(0, 18), 220, 50); g.restore(); g.textAlign = 'left';
g.fillStyle = '#fffdf6'; g.font = F('700', 40); g.textAlign = 'center'; g.fillText(host, W / 2, H - 90); g.textAlign = 'left'; [[120, 160, accent], [W - 150, 300, A2], [180, H - 380, accent]].forEach(([x, y, c]) => { g.strokeStyle = c; g.lineWidth = 8; g.beginPath(); g.arc(x, y, 26, 0, Math.PI * 2); g.stroke(); });
} else if (tpl === 'frame') {
const L = ink; g.fillStyle = L; g.fillRect(90, 110, 4, H - 220); g.fillRect(W - 94, 110, 4, H - 220); g.fillRect(480, 160, W - 480 - 94, 4); g.fillRect(90, H - 160, W - 400, 4);
g.save(); g.translate(110, 300); g.rotate(-0.05); g.fillStyle = '#fffdf6' === L ? '#fffdf6' : L; g.font = '700 190px ' + HAND; wrap(head, 0, 0, 640, 160, 2); g.restore();
const wd = when.split(/[ ,]+/); g.fillStyle = L; g.font = F('700', 66); g.textAlign = 'right'; g.fillText((wd[0] || '').toUpperCase(), W - 130, 250); g.fillText((wd.slice(1).join(' ') || '').toUpperCase().slice(0, 8), W - 130, 330);
g.textAlign = 'left'; pill(sub.toUpperCase().slice(0, 18), W - 130, 410, accent, '#fffdf6', 30, 'right'); if (freeTxt) { g.fillStyle = L; g.font = F('700', 32); g.textAlign = 'right'; g.fillText(freeTxt.toUpperCase(), W - 130, 520); g.textAlign = 'left'; }
doodle('flower', W / 2 + 20, 860, 120, accent); doodle('spark', W / 2 - 220, 760, 44, L); doodle('squig', W / 2 + 230, 1020, 70, L); doodle('heart', W / 2 - 160, 1040, 36, A2);
g.fillStyle = L; g.font = F('800', 52); if (place) wrap(place.toUpperCase(), 130, H - 290, 520, 58, 2); g.textAlign = 'right'; g.font = F('700', 34); g.fillText(host, W - 130, H - 180); g.textAlign = 'left';
g.save(); g.translate(60, 760); g.rotate(-Math.PI / 2); g.font = '700 40px ' + HAND; g.fillText('rally', 0, 0); g.restore();
} else if (tpl === 'chalk') {
g.fillStyle = '#23211f'; g.fillRect(0, 0, W, H); grain(5200, '#ffffff', 0.06); for (let k = 0; k < 6; k++) { const rg = g.createRadialGradient(rnd() * W, rnd() * H, 0, rnd() * W, rnd() * H, 400); rg.addColorStop(0, 'rgba(255,255,255,0.05)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); }
[[W - 150, 420, accent], [150, 640, A2], [W - 210, 1040, accent]].forEach(([x, y, c]) => { g.fillStyle = c; for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(x + (rnd() - 0.5) * 160, y + (rnd() - 0.5) * 130, 6 + rnd() * 26, 0, Math.PI * 2); g.fill(); } });
g.fillStyle = '#fffdf6'; g.font = '700 170px ' + HAND; g.textAlign = 'center'; g.save(); g.translate(W / 2, 240); g.rotate(-0.05); wrap(head, 0, 0, W - 200, 150, 2, 'center'); g.restore();
g.font = '700 64px ' + HAND; g.fillText(sub, W / 2, 560); doodle('squig', W / 2, 600, 140, accent);
g.strokeStyle = '#fffdf6'; g.lineWidth = 5; wob(circ(W / 2, 800, 150, 30), true, 6, '#fffdf6'); doodle('star', W / 2, 800, 70, A2);
g.textAlign = 'left'; g.fillStyle = '#fffdf6'; g.font = '700 84px ' + HAND; wrap(when, 100, H - 300, W - 500, 84, 2); g.font = F('700', 34); if (place) wrap(place.toUpperCase(), W - 380, H - 300, 290, 42, 3);
if (freeTxt) { g.fillStyle = A2; g.font = '700 60px ' + HAND; g.fillText(freeTxt, 100, H - 110); }
} else if (tpl === 'sky') {
const cloud = (x, y, s) => { g.fillStyle = '#ffffff'; [[0, 0, 1], [0.8, -0.3, 1.2], [1.7, 0, 1], [0.9, 0.3, 0.9]].forEach(([dx, dy, r]) => { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s * 0.8, 0, Math.PI * 2); g.fill(); }); };
cloud(120, 150, 50); cloud(W - 300, 120, 60); cloud(80, 560, 40); cloud(W - 220, 470, 46); cloud(W / 2 + 60, 240, 34);
const bal = (x, y, s) => { g.strokeStyle = accent; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y, s * 0.8, s, 0, 0, Math.PI * 2); g.stroke(); for (let k = -1; k <= 1; k++) { g.beginPath(); g.ellipse(x, y, s * 0.8 * Math.abs(k * 0.5), s, 0, 0, Math.PI * 2); g.stroke(); } g.strokeRect(x - s * 0.22, y + s * 1.25, s * 0.44, s * 0.3); };
bal(150, 380, 60); bal(W - 140, 300, 50);
g.fillStyle = A2 === '#f2c230' ? '#fbe08a' : A2; g.beginPath(); g.moveTo(W / 2 - 280, 300); g.lineTo(W / 2 + 280, 300); g.lineTo(W / 2 + 250, 340); g.lineTo(W / 2 + 280, 380); g.lineTo(W / 2 - 280, 380); g.lineTo(W / 2 - 250, 340); g.closePath(); g.fill(); g.fillStyle = '#2b3a55'; g.font = '700 42px ' + SER; g.textAlign = 'center'; g.fillText(host + ' presents', W / 2, 355);
g.fillStyle = ink === '#fffdf6' ? '#fffdf6' : '#2b3a55'; let px = 130; g.font = '400 ' + px + 'px ' + SER; while (wrapLines(HU, W - 180).length > 2 && px > 70) { px -= 6; g.font = '400 ' + px + 'px ' + SER; } const y3 = wrap(HU, W / 2, 400 + px, W - 180, px * 1.02, 2, 'center'); g.textAlign = 'center';
g.font = F('800', 36); g.fillText('★ ★ ★   ' + sub.slice(0, 22) + '   ★ ★ ★', W / 2, y3 + 20); g.fillRect(140, y3 + 70, W - 280, 3);
g.fillStyle = A2 === '#fbe08a' ? '#e9b64a' : accent; let fp = 96; g.font = F('900', fp); const ft = (freeTxt || 'all welcome').toUpperCase(); while (g.measureText(ft).width > W - 200 && fp > 50) { fp -= 6; g.font = F('900', fp); } g.fillText(ft, W / 2, y3 + 180); g.fillStyle = ink === '#fffdf6' ? '#fffdf6' : '#2b3a55'; g.font = F('600', 42); if (place) g.fillText(place, W / 2, y3 + 245); let wq = 76; g.font = F('900', wq); while (g.measureText(when.toUpperCase()).width > W - 200 && wq > 44) { wq -= 4; g.font = F('900', wq); } g.fillText(when.toUpperCase(), W / 2, y3 + 350);
g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, H - 170, W, 90); g.fillStyle = '#2b3a55'; g.font = F('600', 40); g.fillText('see you there • bring a friend', W / 2, H - 112); g.textAlign = 'left';
} else if (tpl === 'pattern') {
const top = H * 0.64; g.fillStyle = '#26232a'; g.fillRect(0, 0, W, top);
g.fillStyle = '#fbfaf7'; g.beginPath(); g.moveTo(0, top); for (let x = 0; x <= W; x += 60) g.quadraticCurveTo(x + 30, top + 34, x + 60, top); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
const word = (HU.split(/\s+/)[0] || 'GO').slice(0, 4); const oc = document.createElement('canvas'); oc.width = W; oc.height = Math.ceil(top); const o = oc.getContext('2d'); const cols = [accent, A2, '#fffdf6', '#f06ca5']; o.fillStyle = '#fffdf6'; o.fillRect(0, 0, W, top);
for (let i = 0; i < 160; i++) { o.fillStyle = cols[i % 4]; const x = rnd() * W, y = rnd() * top, s = 30 + rnd() * 110; const k = i % 4; if (k === 0) o.fillRect(x, y, s, s * 1.6); else if (k === 1) { o.beginPath(); o.arc(x, y, s / 2, 0, Math.PI * 2); o.fill(); } else if (k === 2) { o.beginPath(); o.moveTo(x, y); o.lineTo(x + s, y); o.lineTo(x + s / 2, y - s); o.fill(); } else { o.fillRect(x, y, s * 1.4, s * 0.3); } }
let px = 560; o.font = F('900', px); while (o.measureText(word).width > W - 120 && px > 160) { px -= 20; o.font = F('900', px); } o.globalCompositeOperation = 'destination-in'; o.fillStyle = '#000'; o.textAlign = 'center'; o.fillText(word, W / 2, top / 2 + px * 0.36); g.drawImage(oc, 0, 0);
g.fillStyle = '#fffdf6'; g.font = F('800', 30); g.textAlign = 'center'; g.fillText((sub + (freeTxt ? ' • ' + freeTxt : '')).toUpperCase().slice(0, 44), W / 2, 90); g.textAlign = 'left';
g.fillStyle = accent; g.font = F('800', 40); g.fillText(host.toUpperCase().slice(0, 22), 80, top + 140); g.fillStyle = '#2b2522'; let hp = 80; g.font = F('600', hp); while (g.measureText(HU).width > 600 && hp > 44) { hp -= 4; g.font = F('600', hp); } g.fillText(HU, 80, top + 140 + hp + 10);
g.fillRect(730, top + 100, 4, 220); g.font = F('800', 36); g.fillText(when.toUpperCase().slice(0, 14), 760, top + 160); g.fillStyle = accent; g.font = F('700', 32); if (place) wrap(place.toUpperCase(), 760, top + 210, 280, 38, 2);
} else if (tpl === 'dashes') {
g.strokeStyle = accent === '#c8878b' ? '#4a4fe0' : accent; g.lineWidth = 6; g.lineCap = 'round'; for (let x = 520; x < W - 40; x += 44) for (let y = 80; y < H - 80; y += 44) { const a = 0.9 + Math.sin(x / 160) * 0.5 + (y / H) * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 24, y + Math.sin(a) * 24); g.stroke(); }
g.fillStyle = accent === '#c8878b' ? '#4a4fe0' : accent; g.font = F('700', 70); g.fillText(sub.slice(0, 16), 90, 190); g.fillStyle = ink; let px = 120; g.font = F('800', px); while (wrapLines(head, 640).length > 3 && px > 64) { px -= 6; g.font = F('800', px); } const y4 = wrap(head, 90, 210 + px, 640, px * 1.02, 3);
g.font = F('600', 50); g.fillText('with ' + host, 90, y4 + 50); g.fillStyle = accent === '#c8878b' ? '#4a4fe0' : accent; g.font = F('700', 54); g.fillText(when, 90, y4 + 130); g.font = F('600', 38); if (place) wrap(place, 90, H - 260, 460, 46, 3); if (freeTxt) pill(freeTxt, 90, H - 170, accent === '#c8878b' ? '#4a4fe0' : accent, '#fffdf6', 38);
}
if (P.fx.grain) grain(3200, ink === '#fffdf6' ? '#ffffff' : '#3a2a20', 0.12);
if (P.fx.doodles) { doodle('star', 110, H * 0.32, 34, accent); doodle('spark', W - 120, H * 0.18, 30, ink); doodle('squig', W - 160, H * 0.62, 60, accent); doodle('heart', 140, H * 0.78, 26, A2); }
if (P.fx.scribble) { g.strokeStyle = accent; wob([[90, H * 0.47], [W * 0.3, H * 0.475], [W * 0.55, H * 0.468], [W * 0.7, H * 0.474]], false, 10, accent); }

// extras on top
if (P.fx.tape) { [[150, 40, -0.32], [W - 150, 40, 0.3]].forEach(([x, y, r]) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = 'rgba(255,253,246,0.72)'; g.fillRect(-110, -32, 220, 64); g.restore(); }); }
if (P.fx.duck) { const lg = img(LOGO); if (lg) { const sz = 250; const r = sz / Math.max(lg.width, lg.height); g.save(); g.translate(print ? 90 : W - 70 - lg.width * r, H - 40 - lg.height * r); g.rotate(print ? -0.05 : 0.06); g.drawImage(lg, 0, 0, lg.width * r, lg.height * r); g.restore(); } }
if (opts.bake) (P.boxes || []).forEach((b) => { if (b.kind === 'img') { const im = img(b.src); if (!im) return; const dw = b.w * W, dh = dw * im.height / im.width; g.save(); if (b.rad) { rr(b.x * W - dw / 2, b.y * H - dh / 2, dw, dh, b.rad === '50%' ? Math.min(dw, dh) / 2 : 24); g.clip(); } g.drawImage(im, b.x * W - dw / 2, b.y * H - dh / 2, dw, dh); g.restore(); return; }
const px = b.size * W; const fam = FAM[b.font || 'clean']; const wt = { clean: '800', hand: '700', serif: '700' }[b.font || 'clean']; g.font = wt + ' ' + px + 'px ' + fam; g.fillStyle = b.color || ink; const g2col = b.color2 || null; g.textAlign = b.align || 'center';
const lines = []; String(b.text || '').split('\n').forEach((ln) => { const ws = wrapLines(ln, W * 0.86); (ws.length ? ws : ['']).forEach((x) => lines.push(x)); }); const lh = px * 1.1; const top = b.y * H - (lines.length * lh) / 2;
lines.forEach((l, i) => { if (g2col) { const lw = g.measureText(l).width; const al1 = g.textAlign; const lx = al1 === 'center' ? b.x * W - lw / 2 : (al1 === 'right' ? b.x * W - lw : b.x * W); const gr = g.createLinearGradient(lx, 0, lx + lw, 0); gr.addColorStop(0, b.color || ink); gr.addColorStop(1, g2col); g.fillStyle = gr; } g.fillText(l, b.x * W, top + i * lh + px * 0.86); }); g.textAlign = 'left'; });
let url = ''; try { if (opts.thumb) { const tc = document.createElement('canvas'); tc.width = 270; tc.height = 338; tc.getContext('2d').drawImage(cv, 0, 0, 270, 338); url = tc.toDataURL('image/jpeg', 0.82); } else url = cv.toDataURL('image/png'); } catch (er) { url = ''; }
if (cb) cb(url); else if (url) { const hl = Object.keys(hits).map((k) => { const [a, b, c, d] = hits[k]; return { k, l: Math.max(0, a / W * 100 - 1), t: Math.max(0, b / H * 100 - 1), w: Math.min(100, (c - a) / W * 100 + 2), h: Math.min(100, (d - b) / H * 100 + 2) }; }); this.setState({ flyImg: url, flyHits: hl, flyColors: seen.slice(0, 10) }); }
} };
