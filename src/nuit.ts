// Le décor du 25 décembre : nuit étoilée, neige, sapin, et le piano sur lequel tombent les notes.
import type { Note } from './data';

type Piano = { notes: Note[]; temps: () => number; touches: HTMLElement };

const CHUTE = 3.2; // secondes entre l'apparition d'une note et son arrivée sur la touche
const OR = '255,200,105';
const GIVRE = '190,216,255';
const AMPOULES = [OR, '255,96,104', '120,224,160', GIVRE];
const NOIRES = new Set([1, 3, 6, 8, 10]);
const estNoire = (m: number) => NOIRES.has(m % 12);

/** Hasard reproductible : le décor reste le même d'une visite à l'autre. */
function hasard(graine: number) {
  return () => {
    graine = (graine + 0x6d2b79f5) | 0;
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function calque(l: number, h: number, dpr: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(l * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  return { c, x };
}

const lueurs = new Map<string, HTMLCanvasElement>();
function lueur(rgb: string) {
  let c = lueurs.get(rgb);
  if (!c) {
    const k = calque(64, 64, 1);
    const g = k.x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.18, `rgba(${rgb},.55)`);
    g.addColorStop(0.5, `rgba(${rgb},.14)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    k.x.fillStyle = g;
    k.x.fillRect(0, 0, 64, 64);
    lueurs.set(rgb, (c = k.c));
  }
  return c;
}
const eclairer = (x: CanvasRenderingContext2D, rgb: string, cx: number, cy: number, r: number) => x.drawImage(lueur(rgb), cx - r, cy - r, 2 * r, 2 * r);

function etoile(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, branches = 5, creux = 0.45) {
  x.beginPath();
  for (let i = 0; i < branches * 2; i++) {
    const a = (i * Math.PI) / branches - Math.PI / 2;
    const d = i % 2 ? r * creux : r;
    x.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
  }
  x.closePath();
}

function bois(x: CanvasRenderingContext2D, gx: number, gy: number, l: number, h: number, graine: number) {
  const g = x.createLinearGradient(0, gy, 0, gy + h);
  g.addColorStop(0, '#4b2816');
  g.addColorStop(0.35, '#371b0e');
  g.addColorStop(1, '#1f0e07');
  x.save();
  x.beginPath();
  x.rect(gx, gy, l, h);
  x.clip();
  x.fillStyle = g;
  x.fillRect(gx, gy, l, h);
  const r = hasard(graine);
  for (let i = 0; i < Math.max(6, h * 0.9); i++) {
    const y = gy + r() * h, a = 0.6 + r() * 2.2, p = r() * 6, f = 0.004 + r() * 0.01;
    x.strokeStyle = r() < 0.6 ? `rgba(12,4,1,${0.1 + r() * 0.3})` : `rgba(150,88,48,${0.05 + r() * 0.16})`;
    x.lineWidth = 0.4 + r() * 1.1;
    x.beginPath();
    for (let u = 0; u <= l + 12; u += 12) x.lineTo(gx + u, y + Math.sin(u * f + p) * a + Math.sin(u * f * 3.1 + p * 2) * a * 0.3);
    x.stroke();
  }
  x.restore();
}

function sapin(x: CanvasRenderingContext2D, cx: number, base: number, h: number, couleur: string, neige: string) {
  x.fillStyle = '#1a100c';
  x.fillRect(cx - h * 0.025, base - h * 0.08, h * 0.05, h * 0.1);
  for (let i = 4; i >= 0; i--) {
    const bas = base - h * 0.06 - (4 - i) * h * 0.165, haut = bas - h * 0.29, l = h * (0.075 + i * 0.052);
    x.fillStyle = couleur;
    x.beginPath();
    x.moveTo(cx, haut);
    x.quadraticCurveTo(cx + l * 0.35, bas - h * 0.08, cx + l, bas);
    x.quadraticCurveTo(cx, bas + h * 0.05, cx - l, bas);
    x.quadraticCurveTo(cx - l * 0.35, bas - h * 0.08, cx, haut);
    x.fill();
    // la neige posée au bord des branches
    x.strokeStyle = neige;
    x.lineWidth = Math.max(0.8, h * 0.014);
    x.lineCap = 'round';
    x.beginPath();
    for (const [de, a] of [[-0.97, -0.62], [-0.42, -0.08], [0.18, 0.5], [0.7, 0.96]]) {
      const sur = (u: number) => bas + h * 0.025 * (1 - u * u) - h * 0.012;
      x.moveTo(cx + de * l, sur(de));
      x.quadraticCurveTo(cx + ((de + a) / 2) * l, sur((de + a) / 2) - h * 0.012, cx + a * l, sur(a));
    }
    x.stroke();
  }
}

export function nuit(canvas: HTMLCanvasElement, piano?: Piano) {
  const x = canvas.getContext('2d')!;
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let L = 0, H = 0, dpr = 1, sol = 0, hTouches = 0, joue = 0, lb = 0, premiere = 72, nBlanches = 14;
  let decor: HTMLCanvasElement, clavier: HTMLCanvasElement, noires: HTMLCanvasElement;
  let scintillantes: { x: number; y: number; r: number; p: number }[] = [];
  let flocons: { x: number; y: number; r: number; v: number; p: number }[] = [];
  let ampoules: { x: number; y: number; c: string }[] = [];
  let arbre = { x: 0, base: 0, h: 0 };
  let etincelles: { x: number; y: number; vx: number; vy: number; vie: number; c: string }[] = [];

  // Une ampoule du sapin par note jouée (les octaves comptent pour une).
  const attaques = piano ? [...new Set(piano.notes.map((n) => n[1]))] : [];
  const fin = piano ? Math.max(...piano.notes.map((n) => n[1] + n[2])) : 0;

  /** Bord gauche et largeur d'une touche. */
  function touche(m: number) {
    const o = Math.floor((m - premiere) / 12), d = (((m - premiere) % 12) + 12) % 12;
    const rang = o * 7 + [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6][d];
    return estNoire(m) ? { x: joue + rang * lb - lb * 0.29, l: lb * 0.58 } : { x: joue + rang * lb, l: lb };
  }

  function dessinerDecor() {
    const { c, x: d } = calque(L, H, dpr);
    const r = hasard(25);
    const ciel = d.createLinearGradient(0, 0, 0, sol);
    ciel.addColorStop(0, '#060b22');
    ciel.addColorStop(0.5, '#12204a');
    ciel.addColorStop(0.85, '#2b3f78');
    ciel.addColorStop(1, '#4a5c96');
    d.fillStyle = ciel;
    d.fillRect(0, 0, L, H);
    // voie lactée
    d.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const u = r();
      d.globalAlpha = 0.05 + r() * 0.05;
      eclairer(d, r() < 0.5 ? '120,140,230' : '170,130,200', u * L * 1.1, sol * (0.52 - u * 0.42) + (r() - 0.5) * sol * 0.16, 30 + r() * sol * 0.16);
    }
    scintillantes = [];
    const h = Math.min(sol * 0.42, 250); // hauteur du paysage
    const n = Math.round(Math.min(520, 90 + (L * sol) / 1500));
    for (let i = 0; i < n; i++) {
      const s = { x: r() * L, y: r() * sol * 0.86, r: 0.35 + r() ** 5 * 1.5, p: r() * 6.28 };
      if (s.r > 0.75 && s.y < sol - h * 1.12) scintillantes.push(s);
      d.globalAlpha = 0.25 + r() * 0.65;
      d.fillStyle = r() < 0.2 ? '#ffe3b8' : '#e9f0ff';
      d.beginPath();
      d.arc(s.x, s.y, s.r, 0, 7);
      d.fill();
    }
    d.globalAlpha = 1;
    // lune
    const lx = L * 0.16, ly = Math.max(58, sol * 0.13), lr = Math.min(26, 14 + L * 0.02);
    d.globalAlpha = 0.5;
    eclairer(d, '200,215,255', lx, ly, lr * 5);
    d.globalAlpha = 1;
    d.globalCompositeOperation = 'source-over';
    d.fillStyle = '#f5f1e2';
    d.beginPath();
    d.arc(lx, ly, lr, 0, 7);
    d.fill();
    d.fillStyle = 'rgba(170,170,190,.22)';
    for (const [a, b, q] of [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.16], [0.1, -0.42, 0.1], [-0.2, 0.42, 0.12]]) {
      d.beginPath();
      d.arc(lx + a * lr, ly + b * lr, q * lr, 0, 7);
      d.fill();
    }
    // collines enneigées, forêt, maison
    const colline = (y: number, a: number, f: number, p: number) => (u: number) => sol - y * h + Math.sin(u * f + p) * a * h;
    const remplir = (fn: (u: number) => number, haut: string, bas: string) => {
      const g = d.createLinearGradient(0, sol - h, 0, sol);
      g.addColorStop(0, haut);
      g.addColorStop(1, bas);
      d.fillStyle = g;
      d.beginPath();
      d.moveTo(0, H);
      for (let u = 0; u <= L + 8; u += 8) d.lineTo(u, fn(u));
      d.lineTo(L, H);
      d.fill();
    };
    remplir(colline(0.62, 0.12, 0.011, 1), '#3a4e88', '#26386c');
    const loin = colline(0.42, 0.07, 0.013, 3.2);
    for (let u = -6; u < L + 10; u += 7 + r() * 9) sapin(d, u, loin(u) + 4, h * (0.16 + r() * 0.17), '#14224a', 'rgba(170,190,235,.3)');
    remplir(loin, '#5a6fae', '#2f437c');
    const pres = colline(0.2, 0.05, 0.009, 5);
    for (let u = 4; u < L; u += 16 + r() * 34) if (Math.abs(u - L * 0.8) > h * 0.3 && Math.abs(u - L * 0.24) > h * 0.2) sapin(d, u, pres(u) + 5, h * (0.24 + r() * 0.2), '#0e1a38', 'rgba(190,208,245,.42)');
    remplir(pres, '#7488c4', '#2c3f77');
    const t = h * 0.2, mx = L * 0.24, my = pres(L * 0.24) + t * 0.22;
    d.globalCompositeOperation = 'lighter';
    d.globalAlpha = 0.5;
    eclairer(d, OR, mx, my - t * 0.3, t * 1.9);
    d.globalAlpha = 1;
    d.globalCompositeOperation = 'source-over';
    d.fillStyle = '#2a1710';
    d.fillRect(mx - t * 0.6, my - t * 0.62, t * 1.2, t * 0.62);
    d.fillRect(mx + t * 0.26, my - t * 1.24, t * 0.16, t * 0.4);
    d.fillStyle = '#dfe8ff';
    d.beginPath();
    d.moveTo(mx - t * 0.78, my - t * 0.56);
    d.lineTo(mx, my - t * 1.18);
    d.lineTo(mx + t * 0.78, my - t * 0.56);
    d.quadraticCurveTo(mx, my - t * 0.68, mx - t * 0.78, my - t * 0.56);
    d.fill();
    d.fillStyle = '#ffd27d';
    for (const u of [-0.4, 0.14]) d.fillRect(mx + u * t, my - t * 0.44, t * 0.26, t * 0.24);
    // le grand sapin, que la musique allume
    arbre = { x: L * 0.8, base: pres(L * 0.8) + h * 0.12, h: h * 1.02 };
    sapin(d, arbre.x, arbre.base, arbre.h, '#0f3230', 'rgba(222,234,255,.75)');
    const q = hasard(7);
    const total = piano ? attaques.length : 60;
    ampoules = Array.from({ length: total }, () => {
      const v = Math.sqrt(0.02 + q() * 0.98);
      return { x: arbre.x + (q() * 2 - 1) * v * arbre.h * 0.225, y: arbre.base - arbre.h * (0.95 - v * 0.86), c: AMPOULES[Math.floor(q() * 4)] };
    }).sort((a, b) => b.y - a.y);
    decor = c;
  }

  function dessinerPiano() {
    const b = calque(L, H - sol + 14, dpr), n = calque(L, hTouches, dpr);
    const y0 = 14; // le calque commence 14 px au-dessus des touches
    const d = b.x;
    bois(d, 0, y0 + hTouches, L, H - sol - hTouches, 3);
    d.fillStyle = 'rgba(255,205,150,.2)';
    d.fillRect(0, y0 + hTouches, L, 1);
    for (let i = 0; i < nBlanches; i++) {
      const u = joue + i * lb;
      const g = d.createLinearGradient(0, y0, 0, y0 + hTouches);
      g.addColorStop(0, '#8d8a95');
      g.addColorStop(0.12, '#d8d3cf');
      g.addColorStop(0.9, '#f6efe3');
      g.addColorStop(1, '#b9aea0');
      d.fillStyle = '#120804';
      d.fillRect(u, y0, lb, hTouches);
      d.fillStyle = g;
      d.beginPath();
      d.roundRect(u + 0.6, y0, lb - 1.2, hTouches - 3, [0, 0, 4, 4]);
      d.fill();
    }
    bois(d, 0, y0 - 7, joue, hTouches + 7, 11);
    bois(d, L - joue, y0 - 7, joue, hTouches + 7, 12);
    // la barre de bois et son feutre rouge, là où arrivent les notes
    bois(d, 0, y0 - 9, L, 9, 5);
    d.fillStyle = 'rgba(255,214,165,.35)';
    d.fillRect(0, y0 - 9, L, 1);
    d.fillStyle = '#8e1f2f';
    d.fillRect(joue, y0 - 1, L - 2 * joue, 2.5);
    const ombre = d.createLinearGradient(0, y0 + 1, 0, y0 + 14);
    ombre.addColorStop(0, 'rgba(0,0,0,.5)');
    ombre.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = ombre;
    d.fillRect(joue, y0 + 1, L - 2 * joue, 13);
    for (let m = premiere; m < premiere + (nBlanches / 7) * 12; m++) {
      if (!estNoire(m)) continue;
      const k = touche(m), hn = hTouches * 0.62;
      n.x.fillStyle = 'rgba(0,0,0,.35)';
      n.x.fillRect(k.x + 2, 1, k.l, hn + 3);
      n.x.fillStyle = '#0b0709';
      n.x.beginPath();
      n.x.roundRect(k.x, 1, k.l, hn, [0, 0, 3, 3]);
      n.x.fill();
      const g = n.x.createLinearGradient(k.x, 0, k.x + k.l, 0);
      g.addColorStop(0, '#4a3f44');
      g.addColorStop(0.25, '#241c20');
      g.addColorStop(1, '#130d10');
      n.x.fillStyle = g;
      n.x.beginPath();
      n.x.roundRect(k.x + k.l * 0.13, 1, k.l * 0.74, hn - 6, [0, 0, 3, 3]);
      n.x.fill();
    }
    clavier = b.c;
    noires = n.c;
  }

  function mesurer() {
    L = canvas.clientWidth;
    H = canvas.clientHeight;
    if (!L || !H) return;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(L * dpr);
    canvas.height = Math.round(H * dpr);
    sol = H;
    if (piano) {
      sol = piano.touches.offsetTop;
      hTouches = piano.touches.offsetHeight;
      joue = Math.min(28, Math.max(8, L * 0.025));
      const octaves = Math.min(5, Math.max(2, Math.ceil((L - 2 * joue) / 52 / 7)));
      nBlanches = octaves * 7;
      premiere = 72 - 12 * Math.ceil((octaves - 2) / 2);
      lb = (L - 2 * joue) / nBlanches;
      dessinerPiano();
    }
    dessinerDecor();
    const r = hasard(12);
    flocons = Array.from({ length: Math.round(Math.min(260, 60 + (L * H) / 5200)) }, () => {
      const pres = r() ** 2;
      return { x: r() * L, y: r() * H, r: 0.7 + pres * 2.3, v: 16 + pres * 46, p: r() * 6.28 };
    });
  }

  function dessinerNotes(t: number) {
    const v = sol / CHUTE;
    for (const [m, debut, duree] of piano!.notes) {
      if (debut - t > CHUTE || debut + duree < t) continue;
      const k = touche(m), noire = estNoire(m), rgb = noire ? OR : GIVRE;
      const l = noire ? k.l : k.l * 0.66, cx = k.x + k.l / 2;
      const bas = Math.min(sol, sol - (debut - t) * v), haut = sol - (debut + duree - t) * v;
      x.globalCompositeOperation = 'lighter';
      x.globalAlpha = 0.5;
      x.drawImage(lueur(rgb), cx - l * 1.7, haut - l, l * 3.4, bas - haut + l * 2);
      x.globalCompositeOperation = 'source-over';
      x.globalAlpha = 1;
      const g = x.createLinearGradient(0, haut, 0, bas);
      g.addColorStop(0, `rgba(${rgb},.2)`);
      g.addColorStop(1, `rgba(${rgb},.96)`);
      x.fillStyle = g;
      x.strokeStyle = 'rgba(255,255,255,.75)';
      x.lineWidth = 1;
      x.beginPath();
      x.roundRect(cx - l / 2, haut, l, bas - haut, Math.min(6, l / 2));
      x.fill();
      x.stroke();
      if (debut > t) {
        // l'étoile qui ouvre la note
        x.globalCompositeOperation = 'lighter';
        eclairer(x, rgb, cx, bas - l * 0.3, l * 1.5);
        x.globalCompositeOperation = 'source-over';
        x.fillStyle = '#fffdf4';
        etoile(x, cx, bas - l * 0.45, l * 0.42);
        x.fill();
      }
    }
  }

  function dessinerTouches(t: number, dt: number, enLecture: boolean) {
    x.drawImage(clavier, 0, sol - 14, L, H - sol + 14);
    const actives = piano!.notes.filter((n) => n[1] <= t && n[1] + n[2] > t);
    const allumer = (m: number, noire: boolean) => {
      const k = touche(m), h = noire ? hTouches * 0.62 : hTouches - 1, rgb = noire ? OR : GIVRE;
      const g = x.createLinearGradient(0, sol, 0, sol + h);
      g.addColorStop(0, '#fffdf4');
      g.addColorStop(0.25, `rgb(${rgb})`);
      g.addColorStop(1, noire ? '#a8631c' : '#7fa4e6');
      x.fillStyle = g;
      x.beginPath();
      x.roundRect(k.x + 0.8, sol + 1, k.l - 1.6, h - (noire ? 0 : 1), [0, 0, 4, 4]); // enfoncée : elle descend un peu
      x.fill();
    };
    for (const n of actives) if (!estNoire(n[0])) allumer(n[0], false);
    x.drawImage(noires, 0, sol, L, hTouches);
    for (const n of actives) if (estNoire(n[0])) allumer(n[0], true);
    x.globalCompositeOperation = 'lighter';
    for (const [m, debut] of actives) {
      const k = touche(m), rgb = estNoire(m) ? OR : GIVRE, cx = k.x + k.l / 2, age = t - debut;
      x.globalAlpha = 0.55 + 0.45 * Math.exp(-age * 5);
      eclairer(x, rgb, cx, sol, lb * (1.5 + 1.6 * Math.exp(-age * 5)));
      if (enLecture && !calme && age < 0.07) {
        for (let i = 0; i < 3; i++) etincelles.push({ x: cx, y: sol - 2, vx: (Math.random() - 0.5) * 90, vy: -50 - Math.random() * 130, vie: 1, c: rgb });
      }
    }
    for (const e of etincelles) {
      e.vie -= dt * 1.1;
      e.vy += dt * 90;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.vie <= 0) continue;
      x.globalAlpha = e.vie;
      eclairer(x, e.c, e.x, e.y, 5);
    }
    etincelles = etincelles.filter((e) => e.vie > 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
  }

  function dessinerSapin(t: number, s: number) {
    const allumees = piano ? attaques.filter((a) => a <= t).length : ampoules.length;
    x.globalCompositeOperation = 'lighter';
    ampoules.slice(0, allumees).forEach((a, i) => {
      const eclat = piano ? Math.exp(-(t - attaques[i]) * 2.5) : 0;
      x.globalAlpha = calme ? 0.9 : 0.72 + 0.28 * Math.sin(s * 1.7 + i * 2.4);
      eclairer(x, a.c, a.x, a.y, arbre.h * (0.03 + 0.07 * eclat));
    });
    const sommet = arbre.base - arbre.h * 1.02;
    const pleine = !piano || t >= fin;
    if (pleine) {
      x.globalAlpha = 0.75;
      eclairer(x, OR, arbre.x, sommet, arbre.h * 0.42);
    }
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.fillStyle = pleine ? '#fff3cf' : '#75683f';
    etoile(x, arbre.x, sommet, arbre.h * 0.055);
    x.fill();
  }

  let avant = performance.now(), tAvant = 0;
  function image(maintenant: number) {
    if (!canvas.isConnected) return observateur.disconnect();
    requestAnimationFrame(image);
    if (!L || !H) return;
    const dt = Math.min(0.1, (maintenant - avant) / 1000), s = maintenant / 1000;
    avant = maintenant;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.drawImage(decor, 0, 0, L, H);
    if (!calme) {
      x.fillStyle = '#fff';
      for (const e of scintillantes) {
        x.globalAlpha = 0.5 + 0.5 * Math.sin(s * 1.3 + e.p * 4);
        etoile(x, e.x, e.y, e.r * 2.6, 4, 0.22);
        x.fill();
      }
      x.globalAlpha = 1;
    }
    const t = piano ? piano.temps() : 0;
    dessinerSapin(t, s);
    if (piano) dessinerNotes(t);
    if (piano) dessinerTouches(t, dt, t > tAvant);
    tAvant = t;
    // neige : elle s'arrête sur le piano
    x.fillStyle = '#fff';
    for (const f of flocons) {
      if (!calme) {
        f.y += f.v * dt;
        f.x += Math.sin(s * 0.7 + f.p) * dt * 9;
        if (f.y > sol - 8) { f.y = -4; f.x = Math.random() * L; }
      }
      if (f.y > sol - 8) continue;
      x.globalAlpha = 0.35 + f.r * 0.17;
      x.beginPath();
      x.arc(f.x, f.y, f.r, 0, 7);
      x.fill();
    }
    x.globalAlpha = 1;
  }

  const observateur = new ResizeObserver(mesurer);
  observateur.observe(canvas);
  mesurer();
  requestAnimationFrame(image);
}
