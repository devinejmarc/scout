// L'EMPREINTE DE L'ÉCLAIREUR, RECALCULÉE HORS DU RACK — mandat BM de Boss, 19 décembre 2026 : « un tiers recalcule l'empreinte de l'éclaireur ».
// UN VERBE : refaire, depuis le dépôt seul, l'empreinte entière d'un moteur du gel, et la comparer au gel. Aucune base, aucun réseau, aucun secret.
//
//   node cartographe/empreinte-de-l-eclaireur.js [--moteur mysql|postgresql] [--gel <GEL-ECLAIREUR.json>] [--racine <dépôt>] [--json]
//
// C'EST L'ÉTAGE 2 DE LA PREUVE DU TIERS (POINT-0-BIS du mandat BM). L'ÉTAGE 1, lui, ne passe par aucun programme à nous : le tiers vérifie, à
// « sha256sum » / « certutil » SEULS, que chaque fichier de l'aller est, à l'octet, celui que le gel publie (g.fichiers, ou photos_d_autres_registres
// pour la fiche de moteur). L'étage 2 recalcule ENSUITE l'empreinte entière par notre règle « stable-1 » (bibliotheque/empreinte-stable) : pour
// chaque fichier de l'aller, son empreinte stable (sha256 tronqué à 16, fins de ligne en LF ; un .json parsé, horodatages retirés, re-sérialisé) ;
// les lignes « chemin:emp16 » triées, jointes par « | », sha256 complet = l'empreinte entière, comparée à celle du gel.
//
// L'ALLER MAPPE UNE CLÉ (le nom sous lequel la pièce voyage, « eclaireur/adaptateur.js ») VERS SA SOURCE (le fichier du dépôt qui en porte le
// contenu : pour postgresql, « eclaireur/adaptateur-postgresql.js »). On hache le CONTENU de la source, étiqueté par la CLÉ (qui décide .json ou
// non) ; et à l'étage 1, le sha256 brut de la source se compare à l'entrée du gel de cette SOURCE.
//
// CE QU'IL REND : par fichier, son empreinte stable et son sha256 brut (celui de l'étage 1) ; puis « VERT » (code 0) si l'empreinte entière
// recalculée égale celle du gel, « ROUGE » (code 1) sinon ; « NE CONCLUT PAS » (code 2) si le gel ou un fichier ne se lit pas.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const JSON_SEUL = process.argv.includes('--json');
const RACINE = arg('racine') ? path.resolve(arg('racine')) : path.resolve(__dirname, '..');
const MOTEUR = arg('moteur') || 'mysql';
const OU_GEL = arg('gel') ? path.resolve(arg('gel')) : path.join(RACINE, 'cartographe', 'reperage', 'GEL-ECLAIREUR.json');
const stop = (m) => { if (JSON_SEUL) console.log(JSON.stringify({ conclut: false, raison: m }, null, 1)); else console.log(`\n  NE CONCLUT PAS — ${m}\n`); process.exit(2); };

let STABLE;
try { STABLE = require(path.join(RACINE, 'bibliotheque', 'empreinte-stable', 'empreinte-stable.js')); } catch (e) { stop(`la règle « stable-1 » ne se charge pas : ${e.code || e.message}`); }
let GEL;
try { GEL = JSON.parse(fs.readFileSync(OU_GEL, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { stop(`le gel ne se lit pas (${OU_GEL})`); }
const M = GEL.moteurs && GEL.moteurs[MOTEUR];
if (!M || !M.aller || typeof M.aller !== 'object') stop(`le gel ne porte pas le moteur « ${MOTEUR} » avec son aller`);
if (!/^[0-9a-f]{64}$/.test(String(M.empreinte_entiere || ''))) stop(`le moteur « ${MOTEUR} » n'a pas d'empreinte entière au gel`);

// le sha256 brut que le gel publie pour chaque fichier (g.fichiers ; la fiche de moteur est dans photos_d_autres_registres) — pour l'étage 1
const brutDuGel = {};
for (const e of [].concat(GEL.fichiers || [], GEL.photos_d_autres_registres || [])) if (e && e.chemin) brutDuGel[e.chemin] = e.sha256;

const cles = Object.keys(M.aller).sort();
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const lignes = [], par = [];
for (const cle of cles) {
  const source = M.aller[cle];
  let b; try { b = fs.readFileSync(path.join(RACINE, source)); } catch (e) { stop(`la source d'un fichier de l'aller ne se lit pas : ${source} (clé ${cle})`); }
  const emp = STABLE.empreinteStable(b, cle);
  const brut = sha256(b);
  lignes.push(`${cle}:${emp}`);
  par.push({ chemin: cle, source, stable: emp, sha256_brut: brut, egal_au_gel_brut: brutDuGel[source] ? (brut === brutDuGel[source]) : null });
}
lignes.sort();
const entiere = sha256(Buffer.from(lignes.join('|'), 'utf8'));
const vert = entiere === M.empreinte_entiere;

if (JSON_SEUL) {
  console.log(JSON.stringify({ conclut: true, moteur: MOTEUR, fichiers: par, empreinte_entiere: entiere, au_gel: M.empreinte_entiere, vert }, null, 1));
} else {
  console.log(`\n  L'EMPREINTE DE L'ÉCLAIREUR — moteur « ${MOTEUR} », ${cles.length} fichier(s) de l'aller`);
  for (const p of par) console.log(`     ${p.chemin}${p.source !== p.chemin ? ' ← ' + p.source : ''}  stable ${p.stable}  ·  sha256 brut ${p.sha256_brut.slice(0, 16)}…  ${p.egal_au_gel_brut === null ? '(pas au gel brut)' : p.egal_au_gel_brut ? '= gel' : '≠ GEL'}`);
  console.log(`  empreinte entière recalculée : ${entiere}`);
  console.log(`  empreinte entière au gel      : ${M.empreinte_entiere}`);
  console.log(vert ? `  VERT — l'éclaireur du dépôt a l'empreinte du gel.\n` : `  ROUGE — l'empreinte recalculée diffère du gel.\n`);
}
process.exit(vert ? 0 : 1);
