// LE DOMAINE ATTESTE — mandat de Boss, 27 decembre 2026. passer et rejouer REFUSENT, en le nommant, hors du domaine eprouve :
// une version de Dolibarr autre que celle dont l'etalon est etabli, ou un systeme qui n'a pas ete rejoue de bout en bout.
// PAS DANS LE GEL : l'eclaireur ne juge rien ; c'est le passeur (passer-l-eclaireur, rejouer) qui pose la frontiere du domaine.
// Ce qui est atteste est une DONNEE DECLAREE (construire/domaine-atteste.json), jamais code en dur ici (CLAUDE.md §0, regle 2).
'use strict';
const fs = require('fs'), path = require('path');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'construire', 'domaine-atteste.json'), 'utf8'));

// LE SYSTEME : process.platform doit figurer dans la liste attestee, sinon refus (un releve sur un systeme non eprouve n'est pas garanti identique).
// La declaration est un parametre (defaut : celle du depot), pour que le banc eprouve le REFUS sans changer le systeme reel.
function verifierSysteme(d = D) {
  const sys = process.platform;
  if (!d || !Array.isArray(d.systemes) || !d.systemes.includes(sys))
    return { ok: false, motif: `systeme « ${sys} » hors domaine : la chaine n'est attestee que sur ${ (d && d.systemes || []).join(', ') } (refus : un releve sur un systeme non eprouve n'est pas garanti identique a l'octet)` };
  return { ok: true };
}
// LA VERSION DE DOLIBARR : lue par le passeur (SELECT MAIN_VERSION_LAST_INSTALL), hors du gel. Absente/illisible : refus (domaine incertain).
function verifierVersion(v, d = D) {
  if (v == null || v === '')
    return { ok: false, motif: `version de Dolibarr non lisible (llx_const absente, prefixe non standard, ou valeur vide) : refus, le domaine ne peut pas etre atteste` };
  if (!d || !Array.isArray(d.versions) || !d.versions.includes(String(v)))
    return { ok: false, motif: `version de Dolibarr « ${v} » hors domaine : l'etalon n'est etabli que pour ${ (d && d.versions || []).join(', ') } (refus : une autre version rend un autre releve)` };
  return { ok: true };
}
module.exports = { verifierSysteme, verifierVersion, DOMAINE: D };
