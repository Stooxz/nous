// Partagé par le site et par scripts/encrypt.mjs : les deux doivent transformer le mot de passe pareil.
// Pour qu'il soit facile à deviner au téléphone : sans majuscules, sans accents, sans espaces autour.
/** @param {string} s */
export const normaliser = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Pour le mot de passe de Noël : barres, tirets et espaces ne comptent pas (31/01/2000 = 31-01-2000 = 31012000).
/** @param {string} s */
export const sansPonctuation = (s) => normaliser(s).replace(/[^a-z0-9]/g, '');
