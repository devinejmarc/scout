// PASSER L'ÉCLAIREUR SUR UN DOLIBARR EXISTANT, ET DIRE CE QU'IL A COMPTÉ — un seul verbe (CLAUDE.md §0, règle 4).
// Mandat de Boss, 27 décembre 2026 (étape 5 de « l'éclaireur voit tout ») : l'usage réel, « passer l'éclaireur sur MON
// Dolibarr », en une commande, compte de lecture compris. Elle NE TOUCHE PAS AU GEL : elle réutilise passer-l-eclaireur.js
// avec son option --moteur, en lui construisant un lieu et un montage à partir de ce que l'intégrateur donne. Elle n'écrit
// que dans le dossier de sortie qu'on lui donne (jamais dans le htdocs du client) ; la base est lue en SELECT seul.
//
//   node banc-de-gestes/mesurer/passer-sur-mon-dolibarr.js \
//        --moteur <mysql|mysql8|postgresql> --base <nom> --compte <compte_de_lecture> --htdocs <dossier htdocs de Dolibarr> \
//        [--scripts <dossier scripts>] [--hote <h>] [--port <n>] [--fuseau <tz>] [--sortie <dossier neuf>] \
//        [--cible <cible-trousseau>] [--variable <VARIABLE_ENV>]
//
// LE COMPTE EST DÉTERMINISTE, ET IL N'INVENTE RIEN. TraQL est l'outil déterministe d'un LLM (décision de Boss, 27 déc. 2026) :
// chaque ligne du compte est un TÉMOIN — elle renvoie à sa carte et à sa case (le K-code et le numéro), et sa valeur est celle
// que l'éclaireur a écrite dans le relevé. Aucun fait n'est ajouté ; la mise en forme humaine, s'il en faut une, est le rôle du
// LLM AILLEURS, et lui non plus n'ajoute aucun fait. Mêmes entrées, mêmes octets.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const NL = String.fromCharCode(10), CR = String.fromCharCode(13), TAB = String.fromCharCode(9);
const DEPOT = path.join(__dirname, '..', '..');   // la racine du dépôt / du kit (ce fichier est sous banc-de-gestes/mesurer/)

// ── LA LECTURE D'UN RELEVÉ, ET LA MISE EN COMPTE : fonctions pures, testées par le banc sans serveur (déterminisme, zéro invention).
function lireReleve(texte) {
  const out = { familles: [], cases: {} }; let cur = null;
  for (const brut of String(texte).split(NL)) {
    const l = brut.split(CR).join(''); if (!l) continue;
    if (l.startsWith('#')) { out.familles.push(l.split(TAB)); cur = null; continue; }
    const t = l.split(TAB);
    if (/^[0-9]{3}$/.test(t[0])) { cur = t[0]; out.cases[cur] = { etat: t[2] || '', lignes: [] }; continue; }
    if (l.startsWith(TAB) && cur) out.cases[cur].lignes.push(l.slice(1));
  }
  return out;
}
// l'étiquette d'une case, lue dans la définition de la carte (objet, K-code « ancien », famille) ; jamais inventée.
function etiquettes(def) {
  const label = {};
  for (const c of (def && def.cases || [])) { const p = c.parametres || {}; label[c.numero] = { objet: p.objet || c.instruction || '', k: c.ancien || '', fam: c.famille || '' }; }
  return label;
}
// une ligne de compte par case PRÉSENTE DANS LE RELEVÉ (aucune case absente n'est inventée) ; la valeur vient du relevé, la citation de la carte.
function lignesDeCompte(releve, label, suffixe) {
  const R = lireReleve(releve); const lignes = [];
  for (const num of Object.keys(R.cases).sort()) {
    const c = R.cases[num], lab = label[num] || { objet: '', k: '', fam: '' };
    const val = c.lignes.length === 0 ? '(aucune valeur)'
      : (c.lignes.length === 1 ? c.lignes[0].split(TAB).join(' ') : `${c.lignes.length} ligne(s)`);
    const marque = c.etat === 'fermé' ? ' [FERMÉ]' : '';
    lignes.push(`    ${num} (${lab.k}) ${lab.objet}${marque} : ${val}   [carte ${suffixe.slice(0, 3)}, case ${num}]`);
  }
  return lignes;
}

const CARTES = [
  ['100-fichiers', 'fichiers'], ['200-structure', 'structure de la base'],
  ['300-reglages-modules', 'réglages et modules'], ['400-environnement-droits', 'environnement et droits'],
];

// LE LIBELLÉ À L'ÉCRAN NE PORTE JAMAIS DE VALEUR DU CLIENT — règle de Boss (29 décembre 2026) : « ce qui ne part jamais : l'hôte, le
// port, le nom de la base, le compte ». Le décompte est ce que l'intégrateur colle et nous envoie (CONTRIBUTING §2, MON-DOLIBARR) ; son
// en-tête et sa ligne de passage ne reçoivent QUE le moteur, et la base est dite par un libellé neutre. Fonctions pures, éprouvées sans
// serveur (banc-passer-sur-mon-dolibarr.js, cas 6bis).
function enTeteDuCompte(moteur) { return `\n==================== CE QUE L'ÉCLAIREUR A COMPTÉ SUR LA BASE INDIQUÉE (${moteur}) ====================`; }
function ligneDuPassage(moteur) { return `\n  passage de l'éclaireur sur la base indiquée (${moteur}) — lecture seule...\n`; }

module.exports = { lireReleve, etiquettes, lignesDeCompte, CARTES, enTeteDuCompte, ligneDuPassage };

// ── LA LIGNE DE COMMANDE (ne s'exécute pas quand le banc charge ce fichier) ──────────────────────────────────
if (require.main === module) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null; };
  function stop(m) { console.log(`\n  ARRÊT — ${m}\n`); process.exit(2); }

  const MOTEUR = arg('moteur');
  const BASE = arg('base');
  const COMPTE = arg('compte');
  const HTDOCS = arg('htdocs');
  if (!MOTEUR || !BASE || !COMPTE || !HTDOCS) stop('usage : --moteur <mysql|mysql8|postgresql> --base <nom> --compte <compte> --htdocs <dossier> [--scripts <d>] [--hote <h>] [--port <n>] [--fuseau <tz>] [--sortie <d>] [--cible <c>] [--variable <V>]');
  const MOTEURS_CONNUS = ['mysql', 'mysql8', 'postgresql'];
  if (!MOTEURS_CONNUS.includes(MOTEUR)) stop(`moteur inconnu « ${MOTEUR} » : connus = ${MOTEURS_CONNUS.join(', ')}`);
  if (!fs.existsSync(path.join(HTDOCS, 'conf'))) console.log(`  (avis : le dossier htdocs indiqué ne contient pas de dossier « conf » — est-ce bien le htdocs de Dolibarr ? je continue)`);

  const SCRIPTS = arg('scripts') || path.join(path.dirname(HTDOCS), 'scripts');
  const HOTE = arg('hote') || '127.0.0.1';
  const PORT = Number(arg('port') || (MOTEUR === 'postgresql' ? 5432 : 3306));
  const FUSEAU = arg('fuseau') || 'Asia/Bangkok';
  const CIBLE = arg('cible') || 'TraQL-mon-dolibarr';
  const VARIABLE = arg('variable') || 'TRAQL_MDP_MON_DOLIBARR';
  const SORTIE = path.resolve(arg('sortie') || fs.mkdtempSync(path.join(os.tmpdir(), 'mon-dolibarr-')));
  if (fs.existsSync(path.join(SORTIE, 'releves'))) stop(`le dossier de sortie « ${SORTIE} » porte déjà des relevés : donnez un --sortie neuf (rien n'est écrasé)`);
  fs.mkdirSync(SORTIE, { recursive: true });

  // LE LIEU ET LE MONTAGE, CONSTRUITS ICI (l'appelant ne remplit pas de JSON à la main). Modelés sur eclaireur/lieu-du-tiers.json
  // et montage-du-tiers.json, mais « racines » est un OBJET qui vise le htdocs RÉEL (montage.js), sans la structure instance/ de
  // notre recette. L'éclaireur lit le code sous racines.code et racines.scripts ; la base sous base/compte/secret.
  const sl = (p) => p.split(path.sep).join('/');
  const lieu = { _: 'lieu construit par passer-sur-mon-dolibarr.js', DEPOT: sl(DEPOT), SOURCES: null, CODE_DOLIBARR: {}, PHP_DIR: null, PHP_BIN: null, PHP_ARGS_INI: null, MARIADB: null, MARIADB_SESSION: 'decalage', MYSQL2: null, FUSEAU, DUMP: null, CLONE: null, REMONTER: null, RECUEIL: null, ECLAIREUR: null, MOTEUR: null, CARTES: null, ECARTS: null, COMMUN_BANC: null, TRAVAIL: null, CONNEXION_DU_LIEU: [] };
  const montage = {
    _: 'montage construit par passer-sur-mon-dolibarr.js pour un Dolibarr existant',
    nom: 'mon_dolibarr', base: BASE, compte: COMPTE,
    secret: { cible: CIBLE, variable: VARIABLE },
    racine: sl(SORTIE), racines: { code: sl(HTDOCS), scripts: sl(SCRIPTS) },
    port_web: 8080, port_base: PORT, hote: HOTE, variable_du_serveur: 'MOKA_VAR',
    lecture: { compte: COMPTE, secret: { cible: CIBLE, variable: VARIABLE } }, fuseau: FUSEAU,
  };
  // LE LIEU ET LE MONTAGE SONT DE L'ÉCHAFAUDAGE, PAS UN RELEVÉ — ils portent la base, le compte, l'hôte et le port pour que la chaîne se
  // connecte ; on les écrit DANS UN DOSSIER TEMPORAIRE, HORS de --sortie, pour que le dossier que l'intégrateur pourrait nous envoyer ne
  // porte AUCUNE valeur du client (règle de Boss, 29 décembre 2026). montage.js tire « racine » du CHAMP du montage, pas du lieu du
  // fichier (montage.js:87,105) : les relevés et le journal restent sous --sortie, à leur place.
  const SCAF = fs.mkdtempSync(path.join(os.tmpdir(), 'mon-dolibarr-echafaudage-'));
  const fLieu = path.join(SCAF, 'lieu.json'), fMontage = path.join(SCAF, 'montage.json');
  fs.writeFileSync(fLieu, JSON.stringify(lieu, null, 1));
  fs.writeFileSync(fMontage, JSON.stringify(montage, null, 1));

  // LE NOM DU PASSAGE DOIT COMMENCER PAR « <chiffre>- » : passer-l-eclaireur.js:53 l'exige (/^[0-9]-[a-z0-9-]+$/), sinon il imprime
  // son usage et sort code 2. Défaut relevé sur le Lenovo le 27 décembre 2026 : le nom « mon-dolibarr » (sans chiffre de tête) était
  // refusé, « geste 4 » échouait code 2. Le 4 est l'étape 4 (« passer l'éclaireur »). UN SEUL endroit le porte, réutilisé plus bas.
  const PASSAGE = '4-mon-dolibarr';

  // LE PASSAGE : on relance passer-l-eclaireur.js (le GEL reste intact ; --moteur choisit l'adaptateur déclaré au gel).
  console.log(ligneDuPassage(MOTEUR));
  const passeur = path.join(DEPOT, 'banc-de-gestes', 'mesurer', 'passer-l-eclaireur.js');
  const r = spawnSync(process.execPath, [passeur, fMontage, '--moteur', MOTEUR, PASSAGE], {
    cwd: DEPOT, env: Object.assign({}, process.env, { TRAQL_LIEU: fLieu }), encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'],
  });
  if (r.status !== 0) stop(`le passage de l'éclaireur a échoué (code ${r.status}) — voir le message ci-dessus`);

  // ── LE COMPTE DÉTERMINISTE, LU DANS LES RELEVÉS. Chaque ligne renvoie à sa case (carte + numéro + K-code).
  const DOSS = path.join(SORTIE, 'releves', PASSAGE);
  console.log(enTeteDuCompte(MOTEUR));
  console.log(`  (déterministe : chaque ligne renvoie à un témoin — carte, case, K-code ; aucune valeur inventée)\n`);
  for (const [suffixe, titre] of CARTES) {
    const rel = path.join(DOSS, `carte-eclaireur-dolibarr-${suffixe}.releve.txt`);
    if (!fs.existsSync(rel)) { console.log(`  carte ${suffixe} : relevé absent`); continue; }
    const def = require(path.join(DEPOT, 'cartographe', 'reperage', 'cartes', `carte-eclaireur-dolibarr-${suffixe}.json`));
    console.log(`  CARTE ${suffixe.toUpperCase()} — ${titre}`);
    for (const l of lignesDeCompte(fs.readFileSync(rel, 'utf8'), etiquettes(def), suffixe)) console.log(l);
    console.log('');
  }
  console.log(`  relevés complets (témoins, octet à octet) : ${sl(DOSS)}`);
  console.log(`  (pour une lettre en langue humaine, un LLM assemble ces témoins SANS y ajouter de fait — chaque fait garde sa case.)\n`);
  process.exit(0);
}
