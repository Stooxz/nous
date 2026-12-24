import type { Porte } from './accueil';
import config from './config.json';
import { morceau, noel, ouvrirNoel } from './data';
import { nuit } from './nuit';
import { $, esc, enregistrerFichier } from './outils';

// Minuit le 25 décembre 2026, heure de Paris (UTC+1 en hiver). L'horloge de l'appareil fait foi.
const OUVERTURE = Date.parse('2026-12-25T00:00:00+01:00');

// Test en développement seulement : ?simuler=2026-12-25 (ce bloc disparaît du site publié).
let decalage = 0;
if (import.meta.env.DEV) {
  const sim = new URLSearchParams(location.search).get('simuler');
  if (sim) decalage = Date.parse(`${sim}T00:00:00+01:00`) - Date.now() || 0;
}
const maintenant = () => Date.now() + decalage;

export const PORTE_NOEL: Porte = { titre: config.noelTitre, sousTitre: config.noelSousTitre, indice: config.noelIndice, ouvrir: ouvrirNoel, nuit: true };
/** Avant le 25 : compte à rebours pour tout le monde. Ensuite : le mot de passe, puis le piano. */
export const noelVerrouille = () => maintenant() >= OUVERTURE && !noel;

const LIRE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';

const TELECHARGER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4h2v8.2l3.1-3.1 1.4 1.4L12 16l-5.5-5.5 1.4-1.4 3.1 3.1zM5 18h14v2H5z"/></svg>';

const deux = (n: number) => String(n).padStart(2, '0');
const minutes = (s: number) => `${Math.floor(s / 60)}:${deux(Math.floor(s % 60))}`;

export function afficherNoel(el: HTMLElement) {
  if (maintenant() >= OUVERTURE) return afficherPiano(el);
  el.innerHTML = `
    <section class="noel">
      <canvas class="nuit" aria-hidden="true"></canvas>
      <div class="carte">
        <h1 class="manuscrit">Le 25 décembre</h1>
        <p class="attente">${esc(config.noelAttente)}</p>
        <div class="rebours" role="timer" aria-label="Temps restant avant le 25 décembre">
          ${['jours', 'heures', 'minutes', 'secondes'].map((u) => `<div><span data-u="${u}">00</span><small>${u}</small></div>`).join('')}
        </div>
      </div>
    </section>`;
  nuit($<HTMLCanvasElement>('.nuit', el));
  const cases = [...el.querySelectorAll<HTMLElement>('[data-u]')];
  const tic = () => {
    const reste = OUVERTURE - maintenant();
    if (!el.isConnected || reste <= 0) {
      clearInterval(minuteur);
      if (el.isConnected) dispatchEvent(new Event('hashchange')); // minuit : la page affiche la porte
      return;
    }
    const s = Math.floor(reste / 1000);
    [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].forEach((v, i) => (cases[i].textContent = deux(v)));
  };
  const minuteur = setInterval(tic, 1000);
  tic();
}

function afficherPiano(el: HTMLElement) {
  const cadeau = noel!;
  el.innerHTML = `
    <section class="noel">
      <canvas class="nuit" aria-hidden="true"></canvas>
      <div class="carte">
        <h1 class="manuscrit">${esc(cadeau.titre)}</h1>
        <p class="attente">${esc(cadeau.dedicace)}</p>
        <div class="actions">
          <button class="bouton ecouter" type="button" disabled>${LIRE}<span>Écouter</span></button>
          <button class="telecharger" type="button" disabled>${TELECHARGER}Télécharger le morceau</button>
        </div>
        <p class="statut-noel" role="status">Le morceau se prépare…</p>
      </div>
      <div class="touches"></div>
      <div class="pupitre">
        <button class="lire" type="button" aria-label="Lecture" disabled>${LIRE}</button>
        <span class="temps">0:00</span>
        <input class="progres" type="range" min="0" max="0" step="0.1" value="0" aria-label="Position dans le morceau" disabled>
        <span class="temps">0:00</span>
      </div>
      <audio preload="auto"></audio>
    </section>`;

  const scene = $('.noel', el);
  const audio = $<HTMLAudioElement>('audio', el);
  const ecouter = $<HTMLButtonElement>('.ecouter', el);
  const lire = $<HTMLButtonElement>('.lire', el);
  const progres = $<HTMLInputElement>('.progres', el);
  const [ecoule, duree] = [...el.querySelectorAll('.temps')];
  const statut = $('.statut-noel', el);
  const telecharger = $<HTMLButtonElement>('.telecharger', el);

  // audio.currentTime avance par à-coups sur certains téléphones : on lisse pour que les notes glissent.
  let estime = 0, dernier = performance.now();
  const temps = () => {
    const t = performance.now(), ecart = audio.currentTime - estime;
    if (audio.paused || Math.abs(ecart) > 0.15) estime = audio.currentTime;
    else estime += (t - dernier) / 1000 + ecart * 0.08;
    dernier = t;
    return estime;
  };
  nuit($<HTMLCanvasElement>('.nuit', el), { notes: cadeau.notes, temps, touches: $('.touches', el) });

  let fichier: Blob;
  morceau(cadeau).then(
    (b) => {
      fichier = b;
      audio.src = URL.createObjectURL(b);
      ecouter.disabled = lire.disabled = progres.disabled = telecharger.disabled = false;
      statut.textContent = '';
    },
    () => (statut.textContent = "Le morceau n'a pas pu se charger. Vérifie ta connexion, puis reviens sur cette page."),
  );

  // Garde l'écran allumé pendant le morceau, là où le navigateur sait le faire.
  let verrou: WakeLockSentinel | undefined;
  const veiller = async () => {
    verrou?.release();
    verrou = audio.paused ? undefined : await navigator.wakeLock?.request('screen').catch(() => undefined);
  };
  // Un <audio> retiré de la page continue de jouer : on l'arrête quand elle change de page.
  addEventListener('hashchange', () => audio.pause(), { once: true });

  audio.onloadedmetadata = audio.ondurationchange = () => {
    if (!Number.isFinite(audio.duration)) return;
    progres.max = String(audio.duration);
    duree.textContent = minutes(audio.duration);
  };
  audio.ontimeupdate = () => {
    progres.value = String(audio.currentTime);
    ecoule.textContent = minutes(audio.currentTime);
  };
  audio.onplay = audio.onpause = () => {
    const joue = !audio.paused;
    if (joue) scene.classList.add('en-cours');
    lire.innerHTML = joue ? PAUSE : LIRE;
    lire.setAttribute('aria-label', joue ? 'Pause' : 'Lecture');
    veiller();
  };
  audio.onended = () => {
    scene.classList.remove('en-cours');
    scene.classList.add('finie'); // le lien de téléchargement devient un vrai bouton
    $('span', ecouter).textContent = 'Réécouter';
  };
  const basculer = () => (audio.paused ? audio.play().catch(() => (statut.textContent = 'Touche encore une fois le bouton pour lancer le morceau.')) : audio.pause());
  ecouter.onclick = () => {
    basculer();
    lire.focus({ preventScroll: true }); // la carte disparaît : le clavier garde un bouton sous la main
  };
  lire.onclick = basculer;
  progres.oninput = () => (audio.currentTime = Number(progres.value));
  telecharger.onclick = () => enregistrerFichier(fichier, cadeau.nom);
}
