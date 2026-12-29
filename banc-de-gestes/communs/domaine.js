// LE DOMAINE ATTESTE — mandat de Boss, 27 decembre 2026. passer et rejouer REFUSENT, en le nommant, hors du domaine eprouve :
// une version de Dolibarr autre que celle dont l'etalon est etabli, ou un systeme qui n'a pas ete rejoue de bout en bout.
// PAS DANS LE GEL : l'eclaireur ne juge rien ; c'est le passeur (passer-l-eclaireur, rejouer) qui pose la frontiere du domaine.
// Ce qui est atteste est une DONNEE DECLAREE (construire/domaine-atteste.json), jamais code en dur ici (CLAUDE.md §0, regle 2).
'use strict';
const fs = require('fs'), path = require('path');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'construire', 'domaine-atteste.json'), 'utf8'));

// LE DOMAINE EST ATTESTE PAR (SYSTEME, MOTEUR) — decision de Boss du 29 decembre 2026 (chantier Linux temps 2) : « linux » n'est prouve que pour la
// famille MariaDB (« mysql » ; mysql8 et postgresql NON rejoues sous Linux), donc attester « linux » tout court ouvrirait un moteur non eprouve a
// passer-l-eclaireur. verifierDomaine exige le systeme dans « systemes » ET le moteur dans « moteurs_par_systeme[systeme] ». SANS AUCUN REPLI : si
// « moteurs_par_systeme » est absent, ou si le systeme n'y figure pas, c'est un REFUS (ferme = ferme), JAMAIS un controle par systeme seul. Le refus
// nomme le systeme ET le moteur. Le systeme ET la declaration sont des parametres (defaut : le systeme reel et la declaration du depot), pour que le
// banc eprouve « linux + X » sans changer le systeme reel.
function verifierDomaine(sys, moteur, d = D) {
  if (!d || !Array.isArray(d.systemes) || !d.systemes.includes(sys))
    return { ok: false, motif: `systeme « ${sys} » hors domaine : la chaine n'est attestee que sur ${ (d && d.systemes || []).join(', ') } (refus : un releve sur un systeme non eprouve n'est pas garanti identique a l'octet)` };
  const mps = d && d.moteurs_par_systeme;
  if (!mps || typeof mps !== 'object' || !Array.isArray(mps[sys]))
    return { ok: false, motif: `systeme « ${sys} » sans liste de moteurs attestes (« moteurs_par_systeme » absent, ou sans ce systeme) : refus du moteur « ${moteur} » — ferme = ferme, aucun repli sur le controle par systeme seul` };
  if (!mps[sys].includes(moteur))
    return { ok: false, motif: `moteur « ${moteur} » hors domaine pour le systeme « ${sys} » : atteste pour ${ mps[sys].join(', ') } seulement (refus : ce moteur n'a pas ete rejoue de bout en bout sur ce systeme)` };
  return { ok: true };
}
// verifierSysteme(moteur, d) : le domaine pour le SYSTEME REEL (process.platform) et le moteur demande. Les appelants passent le moteur (rejouer : M.moteur_passage ; passer-l-eclaireur : --moteur, defaut « mysql »).
function verifierSysteme(moteur, d = D) { return verifierDomaine(process.platform, moteur, d); }
// LA VERSION DE DOLIBARR : lue par le passeur (SELECT MAIN_VERSION_LAST_INSTALL), hors du gel. Absente/illisible : refus (domaine incertain).
function verifierVersion(v, d = D) {
  if (v == null || v === '')
    return { ok: false, motif: `version de Dolibarr non lisible (llx_const absente, prefixe non standard, ou valeur vide) : refus, le domaine ne peut pas etre atteste` };
  if (!d || !Array.isArray(d.versions) || !d.versions.includes(String(v)))
    return { ok: false, motif: `version de Dolibarr « ${v} » hors domaine : l'etalon n'est etabli que pour ${ (d && d.versions || []).join(', ') } (refus : une autre version rend un autre releve)` };
  return { ok: true };
}
module.exports = { verifierSysteme, verifierVersion, verifierDomaine, DOMAINE: D };
