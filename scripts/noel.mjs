// npm run noel : chiffre le morceau de piano (photos-src/audio/) et sa carte (photos-src/noel.json)
// vers public/noel/, avec un mot de passe à lui. Ne touche jamais aux photos de public/data/.
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { sansPonctuation } from '../src/motdepasse.js';
import { demander, deriverCle, chiffrer, ITERATIONS } from './commun.mjs';

const AUDIO = 'photos-src/audio';
const OUT = 'public/noel';
const SONS = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac' };
const extension = (f) => f.slice(f.lastIndexOf('.')).toLowerCase();

const { titre, dedicace, notes } = JSON.parse(await readFile('photos-src/noel.json', 'utf8'));
if (!titre || !Array.isArray(notes)) { console.log('photos-src/noel.json doit contenir « titre », « dedicace » et « notes ».'); process.exit(1); }
const son = (await readdir(AUDIO)).find((f) => SONS[extension(f)]);
if (!son) { console.log(`Aucun morceau dans ${AUDIO}/ (MP3 ou M4A).`); process.exit(1); }

const mdp = sansPonctuation(await demander('Mot de passe du morceau : '));
if (mdp.length < 3) { console.log('Mot de passe trop court.'); process.exit(1); }
if (sansPonctuation(await demander('Encore une fois : ')) !== mdp) { console.log("Les deux mots de passe sont différents. Rien n'a été changé."); process.exit(1); }

const sel = randomBytes(16);
const cle = await deriverCle(mdp, sel);
const carte = { type: SONS[extension(son)], nom: `${titre.replace(/[\\/:*?"<>|]/g, '').trim() || 'piano'}${extension(son)}`, titre, dedicace, notes };
await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/carte.bin`, await chiffrer(cle, Buffer.from(JSON.stringify(carte))));
await writeFile(`${OUT}/son.bin`, await chiffrer(cle, await readFile(`${AUDIO}/${son}`)));
await writeFile(`${OUT}/meta.json`, JSON.stringify({ iterations: ITERATIONS, salt: sel.toString('base64') }, null, 2) + '\n');
console.log(`C'est fait : « ${titre} », ${notes.length} notes.`);
process.stdin.isTTY || process.exit(0);
