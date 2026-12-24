// Le décor du 25 décembre : nuit étoilée, neige, sapin, et le piano sur lequel tombent les notes.
// Le paysage est une scène 3D rendue une fois pour toutes ; le reste bouge et se dessine ici.
import type { Note } from './data';
import positions from './decor/positions.json';
import urlCiel from './decor/ciel.webp';
import urlGuirlande from './decor/guirlande.webp';
import urlLune from './decor/lune.webp';
import urlPaysage from './decor/paysage.webp';

type Piano = { notes: Note[]; temps: () => number; touches: HTMLElement };

const CHUTE = 3.2; // secondes entre l'apparition d'une note et son arrivée sur la touche
const OR = '255,200,105';
const GIVRE = '190,216,255';
const AMPOULES = ['255,176,84', '255,92,78', '112,236,140', '122,176,255']; // même ordre que dans positions.json
const PROPORTION = 3.2; // largeur / hauteur du paysage
const NOIRES = new Set([1, 3, 6, 8, 10]);
const estNoire = (m: number) => NOIRES.has(m % 12);

let images: Record<'ciel' | 'lune' | 'paysage' | 'guirlande', HTMLImageElement> | undefined;
function charger() {
  const image = (src: string) => Object.assign(new Image(), { src });
  return (images ??= { ciel: image(urlCiel), lune: image(urlLune), paysage: image(urlPaysage), guirlande: image(urlGuirlande) });
}
const prete = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;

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

export function nuit(canvas: HTMLCanvasElement, piano?: Piano) {
  const x = canvas.getContext('2d')!;
  const img = charger();
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let L = 0, H = 0, dpr = 1, sol = 0, hTouches = 0, joue = 0, lb = 0, premiere = 72, nBlanches = 14;
  let decor: HTMLCanvasElement, clavier: HTMLCanvasElement, noires: HTMLCanvasElement;
  let scintillantes: { x: number; y: number; r: number; p: number; c: string }[] = [];
  let flocons: { x: number; y: number; r: number; v: number; a: number; p: number }[] = [];
  let terre = { x: 0, y: 0, l: 0, h: 0 }; // où le paysage est posé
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
    // Le chalet et le sapin sont au centre de l'image : un écran étroit rogne les côtés, jamais eux.
    const h = Math.max(L / PROPORTION, Math.min(sol * 0.66, L * 0.86));
    const trop = Math.max(0, h * 0.78 - sol); // écran très bas : on sacrifie un peu de neige pour garder l'étoile
    terre = { x: L / 2 - (h * PROPORTION) / 2, y: sol - h + Math.min(h * 0.09, trop), l: h * PROPORTION, h };

    d.fillStyle = '#0c1636';
    d.fillRect(0, 0, L, H);
    const hCiel = terre.y + h * 0.5;
    if (prete(img.ciel)) {
      const e = Math.max(L / img.ciel.width, hCiel / img.ciel.height), l = img.ciel.width * e;
      d.drawImage(img.ciel, (L - l) / 2, hCiel - img.ciel.height * e, l, img.ciel.height * e);
    }
    // Beaucoup d'étoiles faibles, très peu de brillantes, plus serrées le long de la voie lactée.
    scintillantes = [];
    d.globalCompositeOperation = 'lighter';
    for (let i = 0; i < Math.min(2600, 260 + (L * hCiel) / 260); i++) {
      const u = r(), v = r(), bande = Math.exp(-((((u - 0.5) * 0.8 + v - 0.36) / 0.17) ** 2));
      if (r() > 0.4 + 0.6 * bande) continue;
      const eclat = Math.min(1, 0.09 / r() ** 0.55) * (1 - v * 0.55), teinte = r();
      const e = { x: u * L, y: v * hCiel, r: 1.5 + eclat * 4.5, p: r() * 6.28, c: teinte < 0.18 ? '255,214,170' : teinte < 0.55 ? '255,250,240' : '196,214,255' };
      if (eclat > 0.42 && e.y < terre.y + h * 0.12) scintillantes.push(e);
      d.globalAlpha = eclat;
      if (eclat > 0.3) eclairer(d, e.c, e.x, e.y, e.r);
      d.fillStyle = `rgb(${e.c})`;
      d.beginPath();
      d.arc(e.x, e.y, 0.35 + eclat * 0.5, 0, 7);
      d.fill();
    }
    const lr = Math.min(24, 15 + L * 0.008), lx = L * 0.15 + lr * 0.3, ly = Math.max(lr * 2.1, hCiel * 0.13);
    d.globalAlpha = 0.4;
    eclairer(d, '150,180,255', lx, ly, lr * 8);
    d.globalAlpha = 0.55;
    eclairer(d, '225,230,255', lx, ly, lr * 3);
    d.globalAlpha = 1;
    d.globalCompositeOperation = 'source-over';
    if (prete(img.lune)) d.drawImage(img.lune, lx - lr, ly - lr, lr * 2, lr * 2);
    if (prete(img.paysage)) d.drawImage(img.paysage, terre.x, terre.y, terre.l, terre.h);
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
    flocons = Array.from({ length: Math.round(Math.min(420, 90 + (L * H) / 3400)) }, (_, i) => {
      const flou = i % 22 === 0, z = r() ** 2.2;
      return { x: r() * L, y: r() * H, p: r() * 6.28, r: flou ? 13 + r() * 16 : 1.6 + z * 4.2, v: flou ? 70 + r() * 45 : 13 + z * 42, a: flou ? 0.1 + r() * 0.1 : 0.55 + z * 0.4 };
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
    const allumees = piano ? attaques.filter((a) => a <= t).length : positions.ampoules.length;
    const { x: ox, y: oy, l, h } = terre;
    // la fumée du chalet
    if (!calme) {
      for (let i = 0; i < 9; i++) {
        const u = (s * 0.075 + i / 9) % 1, k = h / 316;
        x.globalAlpha = 0.13 * Math.min(1, u * 7) * (1 - u) ** 1.3;
        eclairer(x, '186,198,232', ox + positions.cheminee[0] * l + (u * 34 + Math.sin(u * 5 + s * 0.3 + i) * 6 * u) * k, oy + positions.cheminee[1] * h - u * 92 * k, (5 + 30 * u) * k);
      }
    }
    x.globalCompositeOperation = 'lighter';
    // la lueur de la guirlande sur les branches et la neige
    if (allumees && prete(img.guirlande)) {
      x.globalAlpha = Math.min(1, allumees / positions.ampoules.length);
      x.drawImage(img.guirlande, ox, oy, l, h);
    }
    positions.ampoules.slice(0, allumees).forEach(([u, v, c], i) => {
      const eclat = piano ? Math.exp(-(t - attaques[i]) * 2.2) : 0;
      const px = ox + u * l, py = oy + v * h;
      x.globalAlpha = calme ? 0.8 : 0.66 + 0.24 * Math.sin(s * 1.1 + i * 2.4);
      eclairer(x, AMPOULES[c], px, py, h * (0.021 + 0.11 * eclat));
      x.globalAlpha = 1;
      eclairer(x, '255,240,214', px, py, h * 0.0075);
    });
    if (!piano || t >= fin) {
      const px = ox + positions.etoile[0] * l, py = oy + positions.etoile[1] * h;
      x.globalAlpha = 0.5;
      eclairer(x, OR, px, py, h * 0.24);
      x.globalAlpha = 1;
      eclairer(x, '255,226,160', px, py, h * 0.06);
    }
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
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
      x.globalCompositeOperation = 'lighter';
      for (const e of scintillantes) {
        x.globalAlpha = 0.35 + 0.35 * Math.sin(s * 1.6 + e.p * 4);
        eclairer(x, e.c, e.x, e.y, e.r * 1.7);
      }
      x.globalAlpha = 1;
      x.globalCompositeOperation = 'source-over';
    }
    const t = piano ? piano.temps() : 0;
    dessinerSapin(t, s);
    if (piano) dessinerNotes(t);
    if (piano) dessinerTouches(t, dt, t > tAvant);
    tAvant = t;
    // neige : fine au loin, floue tout près ; elle s'arrête sur le piano
    const vent = Math.sin(s * 0.23) * 9 + Math.sin(s * 0.61) * 4;
    x.save();
    x.beginPath();
    x.rect(0, 0, L, sol - 8);
    x.clip();
    for (const f of flocons) {
      if (!calme) {
        f.y += f.v * dt;
        f.x += (vent * (0.4 + f.v / 60) + Math.sin(s * 0.8 + f.p) * 9) * dt;
        if (f.y > sol + f.r) { f.y = -f.r; f.x = Math.random() * L; }
        if (f.x > L + f.r) f.x = -f.r;
        if (f.x < -f.r) f.x = L + f.r;
      }
      x.globalAlpha = f.a;
      eclairer(x, '236,242,255', f.x, f.y, f.r);
    }
    x.restore();
    x.globalAlpha = 1;
  }

  const observateur = new ResizeObserver(mesurer);
  observateur.observe(canvas);
  for (const i of Object.values(img)) if (!i.complete) i.addEventListener('load', mesurer, { once: true });
  mesurer();
  requestAnimationFrame(image);
}
