// NOTE : EMPREINTE-STABLE — une empreinte qui ne bouge que si ce qu'elle résume a changé.
//
//   sansHorodatage(valeur, { trier })  -> la valeur JSON sans ses horodatages
//   empreinteStable(octets, nom)       -> sha256 tronqué à 16, sur le contenu, pas sur ses dates ni ses fins de ligne
//   FORME                              -> le nom de cette forme, écrit dans le manifeste qui l'emploie
//
// UNE CLÉ, DEUX VERBES QUI N'EN FONT QU'UN : RETIRER CE QUI NE DÉCIDE RIEN AVANT DE HACHER.
//
// D'OÙ VIENT « sansHorodatage » — ELLE N'EST PAS NEUVE. Elle est née dans « certifier.js » le
// 10 septembre 2026, pour l'empreinte du MONTAGE : Boss avait fait traverser la ligne deux fois sur
// le même montage, sur les 871 lignes du schéma CINQ changeaient, toutes des horodatages, et
// l'empreinte bougeait. Le 18 septembre 2026, le même défaut est mesuré sur l'empreinte du PAQUET :
// même base, deux scans à 32 minutes d'écart, et le paquet passe de « 40485db8ddfcdf26 » à
// « bf06eadc37cfcc44 » — trois fichiers diffèrent, et dans le seul qui est haché, le schéma, les
// huit lignes qui changent sont des dates. LA FONCTION A DÉMÉNAGÉ ICI POUR SERVIR AUX DEUX, et
// « certifier » la charge : UNE formule, pas deux copies qui finiraient par ne plus dire la même chose.
//
// CE QUI EST RETIRÉ, ET RIEN D'AUTRE :
//   · les clés qui SONT un horodatage : sonde_le, releve_le, etabli_le, mesure_le ;
//   · dans une chaîne, le fragment « sondé le <date> » ou « relevé le <date> » — jusqu'à la virgule
//     ou au tiret long qui suit : « exercice_source » garde sa SOURCE, qui décide, et perd sa DATE.
// CE QUI RESTE, ET C'EST VOULU : toute date qui est une MESURE. Le mois de début d'exercice est un
// nombre (« exercice_mois_debut »), un réglage garde sa valeur, la version garde « 24.0.0 » : aucun
// ne porte l'un de ces quatre noms ni la forme « sondé le ». Une date écrite autrement, n'importe où,
// reste hachée.
//
// « trier » : l'empreinte du montage TRIE les clés (certifier, depuis le 10 septembre) — l'ordre
// d'écriture d'un objet n'y dit rien. L'empreinte d'un fichier livré NE LES TRIE PAS : dans un
// fichier que le lecteur parcourt, l'ordre peut décider, et une empreinte qui l'ignorerait serait
// aveugle à un vrai changement. Défaut : trier, pour que certifier rende ce qu'il rendait.
//
// LES FINS DE LIGNE, ET POURQUOI ELLES SONT RAMENÉES À LF AVANT DE HACHER. Le dépôt est en
// « core.autocrlf=true » avec « * text=auto » : le même fichier est sur un disque en CRLF, sur un
// autre en LF. Mesuré le 18 septembre 2026 : le même commit, le même relevé, assemblés depuis une copie
// extraite par git et depuis l'arbre de travail, donnaient « 29593363c01f56a7 » et
// « bf06eadc37cfcc44 » — 23 fichiers différant par leurs seules fins de ligne. « assembler » écrit
// désormais le paquet en LF ; l'empreinte les ramène aussi à LF, pour qu'un paquet recopié par un
// outil qui les change ne se dise pas altéré.
//
// CE QUI N'EST PAS DU TEXTE EST HACHÉ OCTET POUR OCTET : un fichier qui porte un octet nul, ou qui
// n'est pas de l'UTF-8 valide, n'est ni converti ni relu. Aucun fichier livré n'en est, mesuré le
// 18 septembre 2026 sur les paquets des trois montages — mais la règle est écrite pour le jour où.
//
// UN JSON ILLISIBLE NE SE HACHE PAS EN SILENCE COMME UN AUTRE : il est haché comme du texte, fins de
// ligne ramenées à LF, et rien n'en est retiré.

const crypto = require('crypto');

const FORME = 'stable-1';
const HORODATAGES = ['sonde_le', 'releve_le', 'etabli_le', 'mesure_le'];

function sansHorodatage(v, o) {
  const trier = !(o && o.trier === false);
  if (Array.isArray(v)) return v.map(x => sansHorodatage(x, o));
  if (v && typeof v === 'object') {
    const r = {};
    const cles = trier ? Object.keys(v).sort() : Object.keys(v);
    for (const k of cles) {
      if (HORODATAGES.includes(k)) continue;
      r[k] = sansHorodatage(v[k], o);
    }
    return r;
  }
  if (typeof v === 'string')
    return v.replace(/,?\s*(sond[ée]|relev[ée])\s+le\s+\d{4}-\d{2}-\d{2}[^,—]*/gi, '').trim();
  return v;
}

const hacher = (x) => crypto.createHash('sha256').update(x).digest('hex').slice(0, 16);

// DU TEXTE ? Pas d'octet nul, et de l'UTF-8 qui se relit à l'identique.
function estDuTexte(octets) {
  if (octets.includes(0)) return false;
  return Buffer.from(octets.toString('utf8'), 'utf8').equals(octets);
}

function empreinteStable(octets, nom) {
  const b = Buffer.isBuffer(octets) ? octets : Buffer.from(String(octets), 'utf8');
  if (!estDuTexte(b)) return hacher(b);
  const texte = b.toString('utf8').replace(/\r\n/g, '\n');
  if (/\.json$/i.test(String(nom || ''))) {
    try { return hacher(JSON.stringify(sansHorodatage(JSON.parse(texte.replace(/^﻿/, '')), { trier: false }))); }
    catch (e) { /* illisible : haché comme du texte, plus bas */ }
  }
  return hacher(texte);
}

module.exports = { FORME, HORODATAGES, sansHorodatage, empreinteStable, estDuTexte };
