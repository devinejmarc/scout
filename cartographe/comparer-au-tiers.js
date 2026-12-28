#!/usr/bin/env node
'use strict';
// COMPARER AU TIERS — mandat BM de Boss, 19 décembre 2026 : la preuve du tiers, côté comparaison (G11 de eclaireur/REJOUABLE-PAR-UN-TIERS.md).
// Un tiers a refait la base étalon depuis le zip de l'éditeur et passé l'éclaireur (G9-G10) ; cette pièce compare ses relevés aux étalons
// du dépôt (cartographe/reperage/etalons/), À L'OCTET, avec UNE SEULE exception, nommée : la ligne « hors liste : N » du relevé 100-fichiers.
//
//   node cartographe/comparer-au-tiers.js <dossier des relevés du tiers> [<dossier des étalons>]
//   code 0 : tous les relevés concordent (avec l'exception nommée) · 1 : au moins un écart non toléré · 2 : ne conclut pas (un dossier manque, aucun étalon)
//
// POURQUOI ICI, ET PAS DANS L'ÉCLAIREUR — décision de Boss du 19 décembre 2026 : « on ne touche pas à l'éclaireur. La ligne hors liste est ce
// qu'il doit voir chez un client (modules ajoutés, fichiers modifiés) ; pas de dégel. La comparaison du tiers change, pas l'éclaireur. »
// LES DEUX EXCEPTIONS NOMMÉES, ET RIEN D'AUTRE :
//   · le relevé 100-fichiers est identique à l'octet SAUF sa ligne « hors liste : N<TAB>taille » ; pour cette ligne, le compte N du tiers doit
//     égaler LE COMPTE DE LA RÉFÉRENCE (la ligne « hors liste » de l'étalon 100 lui-même — mandat BM, 20 décembre 2026, point 2 : plus de nombre
//     écrit en dur ; l'étalon canonique porte 2), et la TAILLE n'est pas comparée.
//   · le relevé 400-environnement-droits est identique à l'octet SAUF les empreintes de la CASE 418 (les réglages du serveur pg) : chaque ligne
//     « <TAB>réglage<TAB>empreinte » de cette case porte une empreinte sha256 de la VALEUR du réglage (fuseau, locale…), qui dépend de la MACHINE
//     (décision de Boss du 25 décembre 2026 : « déclare-le comme exception propre à chaque machine, comme la taille de conf.php »). Le NOM du réglage
//     doit concorder, l'empreinte non. Toute autre ligne du 400 (comptes de privilèges, présences, versions) reste comparée à l'octet.
//   · le relevé 200-structure et le relevé 300-reglages-modules sont identiques à l'octet, sans aucune exception.
//   Pourquoi : ces valeurs portent des chemins et des réglages propres à chaque installation (voir REJOUABLE-PAR-UN-TIERS.md, G11). Les NOMS de
//   fichier ne sortent pas du relevé 100 (eclaireur/instructions.js : « son nom ne sort pas ») et les VALEURS des réglages ne sortent pas du relevé
//   400 (seules leurs empreintes) : cette pièce ne nomme donc QUE les lignes tolérées, jamais un fichier ni une valeur.
//   Témoins : un fichier ajouté à la main dans htdocs fait passer N à 3 ≠ 2 → tombe ; un réglage serveur au même fuseau a la même empreinte → concorde,
//   un autre fuseau a une autre empreinte → concorde aussi (propre à la machine), mais un compte de privilège qui change → tombe. Banc : cartographe/banc-comparer-au-tiers.js.
const fs = require('fs'), path = require('path');
const TAB = String.fromCharCode(9), LF = String.fromCharCode(10);
let COMPTE_REFERENCE = null;                                                // lu dans la référence (étalon 100), jamais écrit en dur — mandat BM, 20 déc. 2026 (point 2)
const CENT = 'carte-eclaireur-dolibarr-100-fichiers.releve.txt';
const QUATRE_CENT = 'carte-eclaireur-dolibarr-400-environnement-droits.releve.txt';
const estHorsListe = (l) => /^\thors liste : (\d+)\t(\d+)$/.exec(l);        // « <TAB>hors liste : N<TAB>taille »
const estEmpreinte418 = (l) => /^\t([^\t]+)\t([0-9a-f]{64})$/.exec(l);     // une ligne de la case 418 : « <TAB>réglage<TAB>empreinte (64 hex) »

const TIERS = process.argv[2];
const ETALONS = process.argv[3] || path.join(__dirname, 'reperage', 'etalons');
const fin = (code, lignes) => { for (const l of lignes) console.log('  ' + l); process.exit(code); };
if (!TIERS) fin(2, ['usage : node cartographe/comparer-au-tiers.js <dossier des relevés du tiers> [<dossier des étalons>]']);
for (const [quoi, d] of [['relevés du tiers', TIERS], ['étalons', ETALONS]]) {
  let st; try { st = fs.statSync(d); } catch (e) { fin(2, [`NE CONCLUT PAS : le dossier des ${quoi} n'existe pas : ${d}`]); }
  if (!st.isDirectory()) fin(2, [`NE CONCLUT PAS : le chemin des ${quoi} n'est pas un dossier : ${d}`]);
}
const releves = fs.readdirSync(ETALONS).filter(n => n.endsWith('.releve.txt')).sort();
if (!releves.length) fin(2, [`NE CONCLUT PAS : aucun relevé étalon (*.releve.txt) dans ${ETALONS}`]);

// L'ÉTALON DOIT PORTER SA PROVENANCE PROPRE — mandat de Boss, 27 décembre 2026 (« refaire la chaîne de preuve de zéro »).
// Un étalon ne vaut que s'il a été ÉCRIT par rejouer.js sur un serveur JETABLE neuf avec des comptes NEUFS ; sinon il peut porter
// une pollution (le « base 5 » du 24-25 décembre venait d'un compte traql sali). rejouer.js grave cette provenance dans l'enveloppe
// de chaque relevé étalon. Sans provenance « jetable=oui, compte-neuf=oui », avec un commit et un moteur nommés, cette pièce
// NE CONCLUT PAS (code 2) : elle refuse de comparer à un étalon dont la propreté n'est pas prouvée. Banc : cartographe/banc-comparer-au-tiers.js.
for (const n of releves) {
  const env = path.join(ETALONS, n + '.enveloppe');
  if (!fs.existsSync(env)) fin(2, [`NE CONCLUT PAS : l'étalon ${n} n'a pas d'enveloppe : sa provenance est inconnue (un étalon s'écrit par rejouer.js, serveur jetable, comptes neufs)`]);
  const p = {};
  for (const l of fs.readFileSync(env, 'utf8').split(LF)) { const t = l.split(TAB); if (t[0] && t[0].startsWith('provenance-')) p[t[0]] = t[1]; }
  const manque = [];
  if (p['provenance-jetable'] !== 'oui') manque.push('jetable=oui');
  if (p['provenance-compte-neuf'] !== 'oui') manque.push('compte-neuf=oui');
  if (!p['provenance-commit'] || p['provenance-commit'] === 'inconnu') manque.push('commit');
  if (!p['provenance-moteur']) manque.push('moteur');
  if (manque.length) fin(2, [`NE CONCLUT PAS : l'étalon ${n} n'a pas de provenance propre (manque : ${manque.join(', ')}) : un étalon se refait par rejouer.js sur un serveur jetable neuf, comptes neufs — sinon il peut être sali (cf. « base 5 », 24-25 déc.). Régénérez-le : node banc-de-gestes/mesurer/rejouer.js --moteur <m> --mode etalon`]);
}

// LE COMPTE HORS-LISTE ATTENDU se lit dans la RÉFÉRENCE : la ligne « hors liste : N » de l'étalon 100 lui-même (point 2).
{
  const fe = path.join(ETALONS, CENT);
  if (!fs.existsSync(fe)) fin(2, [`NE CONCLUT PAS : l'étalon ${CENT} manque : on ne sait pas quel compte « hors liste » attendre`]);
  const h = fs.readFileSync(fe, 'utf8').split(LF).map(estHorsListe).find(Boolean);
  if (!h) fin(2, [`NE CONCLUT PAS : l'étalon ${CENT} ne porte pas de ligne « hors liste : N » : impossible de lire le compte attendu`]);
  COMPTE_REFERENCE = Number(h[1]);
}

// LA LIGNE « hors liste » du relevé 100-fichiers : identique à l'octet sauf elle ; son compte doit égaler celui de la recette, sa taille n'est pas comparée.
function comparerCent(se, st) {
  const A = se.split(LF), B = st.split(LF);
  if (A.length !== B.length) return { ok: false, motif: `nombre de lignes différent (étalon ${A.length}, tiers ${B.length})` };
  const iA = A.map((l, i) => estHorsListe(l) ? i : -1).filter(i => i >= 0);
  const iB = B.map((l, i) => estHorsListe(l) ? i : -1).filter(i => i >= 0);
  if (iA.length !== 1 || iB.length !== 1) return { ok: false, motif: `la ligne « hors liste : N » n'apparaît pas exactement une fois (étalon ${iA.length}, tiers ${iB.length})` };
  const iH = iA[0];
  if (iB[0] !== iH) return { ok: false, motif: `la ligne « hors liste » n'est pas à la même place (étalon ligne ${iH + 1}, tiers ligne ${iB[0] + 1})` };
  const autres = [];
  for (let i = 0; i < A.length; i++) if (i !== iH && A[i] !== B[i]) autres.push(i);
  const n = Number(estHorsListe(B[iH])[1]);
  if (autres.length) return { ok: false, motif: `${autres.length} ligne(s) hors de la ligne « hors liste » diffèrent de l'étalon (aucune exception sur elles)`, autres, A, B, n };
  if (n !== COMPTE_REFERENCE) return { ok: false, motif: `« hors liste : ${n} » ≠ le compte de la référence ${COMPTE_REFERENCE} (un fichier de trop ou de moins dans htdocs — modules ajoutés ou fichiers déposés à la main)`, n };
  return { ok: true, n };
}

// LE RELEVÉ 400 : identique à l'octet SAUF les empreintes de la case 418 (réglages du serveur pg), propres à la machine (fuseau, locale). Le nom du
// réglage doit concorder, l'empreinte non ; toute autre ligne est comparée à l'octet. L'exception ne couvre QUE les lignes « <TAB>réglage<TAB>empreinte ».
function comparerQuatreCent(se, st) {
  const A = se.split(LF), B = st.split(LF);
  if (A.length !== B.length) return { ok: false, motif: `nombre de lignes différent (étalon ${A.length}, tiers ${B.length})` };
  const autres = []; let tolerees = 0;
  for (let i = 0; i < A.length; i++) {
    if (A[i] === B[i]) continue;
    const a = estEmpreinte418(A[i]), b = estEmpreinte418(B[i]);
    if (a && b && a[1] === b[1]) { tolerees++; continue; }                 // même réglage, empreinte différente : propre à la machine
    autres.push(i);
  }
  if (autres.length) return { ok: false, motif: `${autres.length} ligne(s) hors des empreintes de la case 418 diffèrent de l'étalon (aucune exception sur elles)`, autres, A, B };
  return { ok: true, tolerees };
}

let defauts = 0, concordent = 0;
const dit = [];
for (const n of releves) {
  const fe = path.join(ETALONS, n), ft = path.join(TIERS, n);
  if (!fs.existsSync(ft)) { defauts++; dit.push(`MANQUE   ${n} : absent chez le tiers`); continue; }
  if (n === CENT) {
    const r = comparerCent(fs.readFileSync(fe, 'utf8'), fs.readFileSync(ft, 'utf8'));
    if (r.ok) { concordent++; dit.push(`CONCORDE ${n} : identique à l'octet, sauf la ligne « hors liste : ${r.n} » — compte attendu ${COMPTE_REFERENCE} (lu dans la référence), taille non comparée`); }
    else {
      defauts++; dit.push(`ÉCART    ${n} : ${r.motif}`);
      for (const i of (r.autres || []).slice(0, 6)) { dit.push(`           ligne ${i + 1} étalon : ${r.A[i]}`); dit.push(`           ligne ${i + 1} tiers  : ${r.B[i]}`); }
    }
  } else if (n === QUATRE_CENT) {
    const r = comparerQuatreCent(fs.readFileSync(fe, 'utf8'), fs.readFileSync(ft, 'utf8'));
    if (r.ok) { concordent++; dit.push(`CONCORDE ${n} : identique à l'octet, sauf ${r.tolerees} empreinte(s) de la case 418 (propres à la machine : fuseau, locale ; le nom du réglage concorde, pas l'empreinte)`); }
    else {
      defauts++; dit.push(`ÉCART    ${n} : ${r.motif}`);
      for (const i of (r.autres || []).slice(0, 6)) { dit.push(`           ligne ${i + 1} étalon : ${r.A[i]}`); dit.push(`           ligne ${i + 1} tiers  : ${r.B[i]}`); }
    }
  } else {
    if (fs.readFileSync(fe).equals(fs.readFileSync(ft))) { concordent++; dit.push(`CONCORDE ${n} : identique à l'octet`); }
    else { defauts++; dit.push(`ÉCART    ${n} : diffère de l'étalon (aucune exception n'est tolérée sur ce relevé)`); }
  }
}
dit.push(`COMPARAISON AU TIERS — RELEVÉS CONCORDANTS = ${concordent} sur ${releves.length} · ÉCARTS = ${defauts} · EXCEPTIONS = la ligne « hors liste » du relevé 100 (compte attendu ${COMPTE_REFERENCE}, taille non comparée) et les empreintes de la case 418 du relevé 400 (propres à la machine : fuseau, locale)`);
fin(defauts ? 1 : 0, dit);
