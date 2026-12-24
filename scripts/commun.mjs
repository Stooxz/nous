// Partagé par encrypt.mjs (photos) et noel.mjs (morceau de piano).
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';
import { normaliser } from '../src/motdepasse.js';

export const ITERATIONS = 600_000;
const { subtle } = globalThis.crypto;

// --- saisie du mot de passe (masquée dans un vrai terminal, ligne par ligne sinon) ---
const lignes = process.stdin.isTTY ? null : readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();

export function demander(question, masque = true) {
  process.stdout.write(question);
  if (lignes) return lignes.next().then(({ value }) => (process.stdout.write('\n'), value ?? ''));
  return new Promise((resolve) => {
    const stdin = process.stdin;
    let s = '';
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    const surTouche = (texte) => {
      for (const c of texte) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', surTouche);
          process.stdout.write('\n');
          return resolve(s);
        }
        if (c === '\u0003') process.exit(130); // Ctrl+C
        if (c === '\u007f' || c === '\b') {
          if (s) { s = [...s].slice(0, -1).join(''); process.stdout.write('\b \b'); }
        } else if (c >= ' ') {
          s += c;
          process.stdout.write(masque ? '•' : c);
        }
      }
    };
    stdin.on('data', surTouche);
  });
}

// --- crypto : même format que src/data.ts (IV 12 octets + texte chiffré AES-GCM) ---
export async function deriverCle(motDePasse, sel, iterations = ITERATIONS) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(normaliser(motDePasse)), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt: sel, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function chiffrer(cle, donnees) {
  const iv = randomBytes(12); // IV unique par fichier
  return Buffer.concat([iv, Buffer.from(await subtle.encrypt({ name: 'AES-GCM', iv }, cle, donnees))]);
}
export async function dechiffrer(cle, buf) {
  return Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, cle, buf.subarray(12)));
}
