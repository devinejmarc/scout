// LE DOLIBARR D'ESSAI 24.0.0 — CE QUE LES PIÈCES PARTAGENT. Mandat de Boss du 18 novembre 2026 : « un Dolibarr d'essai qui
// tourne vraiment, à nous, pour que le scan ait autre chose à trouver que ce que l'éditeur publie ». Sur le modèle de
// essais/ref-24000/commun.js. Des DÉCLARATIONS et des gestes bêtes ; rien ne s'exécute au chargement de ce fichier.
//
// LE MONTAGE EST UNE DONNÉE DONNÉE PAR L'APPELANT (CLAUDE.md §0, règle 1) : chaque pièce prend en premier argument le chemin
// d'un montage-*.json, et il est obligatoire. Aucune pièce ne sait s'il y en a plusieurs.
//
// LES SECRETS NE SORTENT PAR AUCUNE PORTE : ils passent à une connexion, ou à l'environnement d'un seul processus enfant
// (MYSQL_PWD pour le client MariaDB, la variable du serveur pour PHP). Ni valeur, ni empreinte, ni longueur ne sont imprimées
// ni écrites. Rien n'est jamais effacé (CLAUDE.md §0 bis) : une pièce qui trouve sa place occupée s'arrête et le dit.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const NL = String.fromCharCode(10), CR = String.fromCharCode(13), TAB = String.fromCharCode(9);

const C = {
  ICI: path.join(__dirname, '..'),   // la racine du banc de gestes
  EXTENSIONS: ['mysqli', 'mbstring', 'intl', 'gd', 'curl', 'fileinfo', 'openssl', 'zip'],   // celles de ref-24000/2-installer.js l.74
  // LE JEU DE DÉMO OFFICIEL. Vérifié par DEUX empreintes : son blob git doit être celui du fichier officiel dans le clone de
  // l'éditeur (lu par « git rev-parse HEAD:chemin », sans arbre de travail), et son SHA-256 celui mesuré le 18 novembre 2026.
  DUMP_SHA256: 'bf57fd1263cd946ead91ed4ecc7d74265650a31bdf7f329b3002536c2a855db9',
  CLONE_HEAD: 'd61fb44e2ba6298c32869a72cb3055a0261dde76',
  CHEMIN_OFFICIEL: 'dev/initdemo/mysqldump_dolibarr_24.0.0.sql',
  DUMP_TABLES: 440,
  // LA CLÉ D'INSTALLATION AVEC LAQUELLE LE JEU DE DÉMO A ÉTÉ CHIFFRÉ, donnée par le code de l'éditeur lui-même :
  // blockedlog/class/blockedlog.class.php:2048-2051, l'exemple donné pour l'ancienne base de démonstration — la même chaîne dolcrypt que
  // BLOCKEDLOG_HMAC_KEY du dump, et instance_unique_id=11f3c81e86fc9e3b3fd11d81c9a31bd0. Avec une clé tirée au hasard (avant le
  // 18 novembre 2026, 12:00), le déclencheur de BlockedLog ne déchiffre pas sa clé et ANNULE toute validation de facture (mesuré).
  DEMO_INSTANCE_UNIQUE_ID: '11f3c81e86fc9e3b3fd11d81c9a31bd0',
  // LES ONZE PIÈGES DE JUILLET, COPIÉS PAR LA MACHINE de remonter-tout.sh (le bloc entre ces deux lignes), jamais retapés.
  PIEGES_DEBUT: "cat > /tmp/pieges.sql << 'EOF'",
  PIEGES_FIN: 'EOF',
  PIEGES_SHA256: '8fd88f2043b75eeb0037aa4c6c94814b8c4e28723cb086562f0831b8113a6edf',   // 22 lignes, 2 534 o, mesuré le 18 novembre
  PIEGES_REFS: ['AV2606-0001', '(PROV123)', 'FA2506-9999', 'FA-ENT2-001', 'FA-USD-001', 'SIT2503-0001', 'SIT2505-0002', 'SIT2507-0003', 'ACO2504-0001', 'PRO2508-0001'],
  // LES ÉCARTS DU BANC : leurs déclarations, lues telles quelles. Leur générateur de modules lit le gabarit sous C.HTDOCS de
  // banc-ecarts--commun.js ; la pose de l'essai fixe C.BANC à la racine de l'essai DANS SON SEUL PROCESSUS, pour qu'il lise la
  // copie de l'essai et non celle du banc. Aucun fichier du banc n'est touché.
  get PREDICTION() { return path.join(this.TRAVAIL, 'prediction'); },
  get SCEAUX() { return path.join(this.TRAVAIL, 'prediction', 'sceaux.txt'); },
};
// LE LIEU : tout ce qui diffère d'une machine à l'autre est une DONNÉE DÉCLARÉE (CLAUDE.md §0, règle 2), dans le fichier que nomme la variable TRAQL_LIEU.
// Aucun chemin n'a de valeur par défaut : une clé absente arrête la pièce. Le gabarit est lieu-gabarit.json.
const { exiger } = require('./lieu.js');
Object.assign(C, exiger('DEPOT', 'SOURCES', 'PHP_DIR', 'MARIADB', 'MYSQL2', 'DUMP', 'CLONE', 'REMONTER', 'ECARTS', 'COMMUN_BANC', 'RECUEIL', 'ECLAIREUR', 'MOTEUR', 'CARTES', 'TRAVAIL'));
// LE LIEU DU TIERS — mandat BM de Boss, 19 décembre 2026. Un tiers non développeur ne remplit pas quinze clés : eclaireur/lieu-du-tiers.json
// déclare tout (null quand ça ne sert pas) et il n'écrit QUE DEPOT, le dossier du dépôt extrait de l'archive. Les trois pièces que l'éclaireur
// lit (lui-même, le moteur, les cartes) s'en déduisent quand le lieu les laisse à null. UNE CLÉ À REMPLIR LAISSÉE VIDE (chaîne vide) FAIT
// REFUSER, EN LA NOMMANT : ni valeur devinée, ni démarrage à moitié. exiger() a déjà vérifié qu'aucune n'est absente ; null est permis.
{
  const CLES = ['DEPOT', 'SOURCES', 'PHP_DIR', 'MARIADB', 'MYSQL2', 'DUMP', 'CLONE', 'REMONTER', 'ECARTS', 'COMMUN_BANC', 'RECUEIL', 'ECLAIREUR', 'MOTEUR', 'CARTES', 'TRAVAIL'];
  const vides = CLES.filter(k => C[k] === '');
  if (vides.length) throw new Error(`REFUS : le lieu laisse vide(s), à remplir : ${vides.map(k => '« ' + k + ' »').join(', ')} — voir REJOUABLE-PAR-UN-TIERS.md, le geste du lieu`);
  const SOUS_DEPOT = { ECLAIREUR: 'eclaireur/eclaireur.js', MOTEUR: 'bibliotheque/moteur/moteur.js', CARTES: 'cartographe/reperage/cartes' };
  if (C.DEPOT) for (const [k, rel] of Object.entries(SOUS_DEPOT)) if (C[k] === null || C[k] === undefined) C[k] = path.join(C.DEPOT, rel);
}
// UN LIEU DONT « TRAVAIL » EST SUR UN VOLUME REFUSÉ NE SE CHARGE PAS — 22 novembre 2026, tour de fermeture de Boss. Mesuré ce jour :
// mesurer/sceller.js crée TRAVAIL/prediction et y écrit (l.8-11) sans passer par bibliotheque/ou-ecrire, et le lieu du PC portait
// TRAVAIL sur E:. Les volumes refusés sont ceux que déclare la clé ou-ecrire (C:, E:) ; un chemin sans lettre de volume (la machine
// traql-copies) n'en porte aucun. Son banc : bancs/banc-montage.js.
{
  const { REFUSES } = require('../../bibliotheque/ou-ecrire/ou-ecrire.js');
  const v = /^([A-Za-z]:)/.exec(String(C.TRAVAIL || ''));
  if (v && REFUSES.includes(v[1].toUpperCase())) throw new Error(`REFUS : le lieu met TRAVAIL sur ${v[1].toUpperCase()} (${C.TRAVAIL}) : un sceau, une prédiction ou une passe ne s'écrit ni sur ${REFUSES.join(' ni sur ')}. Mettre TRAVAIL sous W:.`);
}
// LE PHP, PAR PLATEFORME — chantier Linux temps 2 de Boss, 29 décembre 2026. Windows : « php.exe », PHP propre (« -n ») + extension_dir + extensions
// chargées explicitement. Linux : « php » du système, qui charge ses extensions par son ini (« -n » les retirerait) → PHP_ARGS_INI vide.
if (!C.PHP_BIN && C.PHP_DIR) C.PHP_BIN = path.join(C.PHP_DIR, process.platform === 'win32' ? 'php.exe' : 'php');   // PHP_DIR peut être null (lieu du tiers : l'éclaireur ne sert pas de PHP)
if (!C.PHP_ARGS_INI && C.PHP_DIR) C.PHP_ARGS_INI = process.platform === 'win32' ? ['-n', '-d', `extension_dir=${C.PHP_DIR}/ext`, ...C.EXTENSIONS.flatMap(e => ['-d', `extension=${e}`])] : [];
const { lireSecret } = require('../../bibliotheque/lire-secret/lire-secret.js');

// L'HEURE DE LA MACHINE, avec son décalage — jamais une date déduite (CLAUDE.md §10).
function heure(d = new Date()) {
  const z = -d.getTimezoneOffset(), s = z >= 0 ? '+' : '-', p = n => String(Math.abs(n)).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${s}${p(Math.trunc(z / 60))}:${p(z % 60)}`;
}
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
const empreinte = f => sha256(fs.readFileSync(f));

// LE MONTAGE : ce que l'appelant désigne. Les chemins dérivés sont calculés ici, une fois.
function montage(arg) {
  if (!arg) throw new Error('REFUS : aucun montage donné : le chemin du montage est le premier argument de la pièce');
  const f = path.resolve(arg);
  const m = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const k of ['nom', 'base', 'compte', 'secret', 'racine', 'port_web', 'lecture', 'variable_du_serveur'])
    if (m[k] === undefined) throw new Error(`montage ${f} : la clé « ${k} » manque`);
  if (!/^[a-z0-9_]+$/.test(m.base) || !/^[a-z0-9_]+$/.test(m.compte)) throw new Error(`montage ${f} : nom de base ou de compte hors [a-z0-9_]`);
  const r = m.racine.split(path.sep).join('/');
  // UN MONTAGE DU TIERS NON REMPLI SE REFUSE, EN LE NOMMANT — mandat BM de Boss, 19 décembre 2026. eclaireur/montage-du-tiers.json est prêt à
  // l'emploi : le tiers n'y remplit QUE « racine » (le dossier de sortie de G9). S'il oublie, la racine porte encore le jeton « A_REMPLIR »,
  // et rien ne démarre à moitié — comme une clé du lieu laissée vide. Son banc : bancs/banc-montage.js.
  if (/A_REMPLIR/.test(r)) throw new Error(`REFUS : le montage ${f} n'a pas été rempli : remplacez « A_REMPLIR_dossier_de_sortie_de_G9 » par le dossier de sortie de G9 (celui donné à l'option « ou ») — voir REJOUABLE-PAR-UN-TIERS.md, G10`);
  // UNE RACINE QUI PORTE « -- » NE SE SERT PAS — 22 novembre 2026. Dolibarr 24.0.0 change toute suite de deux tirets en « _ » dans le
  // chemin du modèle de document (core/lib/functions.lib.php:1994, appelé par core/class/commonobject.class.php:6203) : servie de là, une
  // copie rend une erreur 500 au paiement d'une facture. Mesuré le 21 novembre 2026 sur gamme-prouvee--2026-11-21. Son banc : bancs/banc-montage.js.
  if (/--/.test(r)) throw new Error(`REFUS : la racine du montage ${f} porte « -- » (${r}) : Dolibarr la change en « _ » dans le chemin de ses modèles (core/lib/functions.lib.php:1994) et ne trouve plus ses fichiers. Choisir une racine sans double tiret.`);
  Object.assign(m, {
    fichier: f, racine: r, hote: m.hote || '127.0.0.1', port_base: m.port_base || 3306,
    instance: r + '/instance', htdocs: r + '/instance/htdocs', scripts: r + '/instance/scripts', documents: r + '/instance/documents',
    // LES RACINES DE L'ÉCLAIREUR : l'objet que le montage déclare ; sinon celles de son instance. « code+scripts » (chaîne) — mandat BM de Boss,
    // 19 décembre 2026 : code et scripts SEULEMENT, sans « documents » (que l'installateur remplit différemment à chaque fois), pour que le montage
    // du tiers n'ait pas à écrire deux chemins de plus. Absent : les trois, comme avant (mandat W, 13 décembre 2026 : le passeur ne les écrit plus).
    racines: m.racines === 'code+scripts' ? { code: r + '/instance/htdocs', scripts: r + '/instance/scripts' }
      : m.racines !== undefined ? m.racines
        : { code: r + '/instance/htdocs', scripts: r + '/instance/scripts', documents: r + '/instance/documents' },
    releves: r + '/releves', journal: r + '/journal.log', etat: r + '/etat.json', sessions: r + '/sessions', tmp: r + '/tmp',
    url: 'http://127.0.0.1:' + m.port_web,
  });
  return m;
}

// LE JOURNAL DU MONTAGE : une ligne par geste, ajoutée, jamais réécrite. Aucun secret n'y passe.
function journal(m, piece, quoi) {
  const l = `${heure()}${TAB}${piece}${TAB}${quoi}`;
  if (fs.existsSync(m.racine)) fs.appendFileSync(m.journal, l + NL);
  console.log(l);
}
function lireEtat(m) { try { return JSON.parse(fs.readFileSync(m.etat, 'utf8')); } catch (e) { return {}; } }
function noterEtat(m, etape, quoi) { const e = lireEtat(m); e[etape] = Object.assign({ fait_le: heure() }, quoi); fs.writeFileSync(m.etat, JSON.stringify(e, null, 1) + NL); }

function secretDe(s) { const r = lireSecret(s.cible, s.variable || null); return r.valeur ? r : null; }
// LES VARIABLES SECRÈTES : la liste déclarée du dépôt, une seule pour toutes les pièces — 24 novembre 2026, point 171.
const SECRETES = (() => { const L = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'bibliotheque', 'lire-secret', 'variables-secretes.json'), 'utf8')); return new RegExp('^(' + L.prefixes.join('|') + ')', 'i'); })();
const ENV_PROPRE = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !SECRETES.test(k)));

// LE FUSEAU DÉCLARÉ — une ENTRÉE, sans valeur par défaut : la clé « fuseau » du montage et/ou la clé « FUSEAU » de lieu.json. Absent, vide,
// mal formé, inconnu de ce PHP, ou différent entre le montage et le lieu : refus. C'est lui, et jamais l'horloge de la machine, qui dit
// quel jour on est : PHP le reçoit (servir.js), nos requêtes le prennent (jourDans), la session MariaDB aussi (connexion, client).
const FUSEAUX_CONNUS = new Set();
function fuseauDeclare(m) {
  const donnes = [['le montage', m.fuseau], ['lieu.json', C.FUSEAU]].filter(([, v]) => v !== undefined && v !== null);
  if (!donnes.length) throw new Error(`REFUS : aucun fuseau déclaré pour le montage ${m.nom} (clé « fuseau » du montage ou « FUSEAU » de lieu.json) : le service ne démarre pas`);
  for (const [ou, v] of donnes) if (typeof v !== 'string' || !v.trim()) throw new Error(`REFUS : le fuseau de ${ou} est vide : le service ne démarre pas`);
  if (donnes.length === 2 && donnes[0][1] !== donnes[1][1]) throw new Error(`REFUS : le fuseau du montage (${donnes[0][1]}) et celui de lieu.json (${donnes[1][1]}) diffèrent : le service ne démarre pas`);
  const f = donnes[0][1];
  if (FUSEAUX_CONNUS.has(f)) return f;
  const r = /^[A-Za-z0-9_+\/-]+$/.test(f) ? spawnSync(C.PHP_BIN, [...C.PHP_ARGS_INI, '-d', `date.timezone=${f}`, '-d', 'display_errors=1', '-r', 'echo date_default_timezone_get();'], { encoding: 'utf8', windowsHide: true }) : { stdout: '' };
  if (String(r.stdout || '').trim() !== f) throw new Error(`REFUS : le fuseau « ${f} » déclaré par ${donnes[0][0]} est inconnu de ce PHP : le service ne démarre pas`);
  FUSEAUX_CONNUS.add(f);
  return f;
}
// LE JOUR DANS LE FUSEAU DÉCLARÉ, « AAAA-MM-JJ » : ce que rend date('Y-m-d', dol_now()) quand PHP a reçu ce fuseau (invoice.lib.php:431).
function jourDans(m, instant = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: fuseauDeclare(m), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
// UN JOUR PLUS OU MOINS n JOURS DE CALENDRIER, sans horloge ni fuseau : comme date_add et date_sub sur un jour (invoice.lib.php:438-441).
function decalerJour(J, n) { const [a, mo, d] = J.split('-').map(Number); return new Date(Date.UTC(a, mo - 1, d + n)).toISOString().slice(0, 10); }

// LA VALEUR DE SESSION DE MariaDB POUR LE FUSEAU DÉCLARÉ. Ce que le serveur sait faire est une DONNÉE DU LIEU, sans valeur par défaut : la clé
// « MARIADB_SESSION » de lieu.json vaut « nom » (le serveur a chargé les fuseaux nommés : machine traql-copies) ou « decalage » (il ne les a
// pas : le PC, mesuré le 19 novembre 2026, ER_UNKNOWN_TIME_ZONE ; la session prend alors le décalage du fuseau à cet instant, par exemple -11:00).
function sessionMariaDB(m, instant = new Date()) {
  const f = fuseauDeclare(m);
  if (C.MARIADB_SESSION === 'nom') return f;
  if (C.MARIADB_SESSION !== 'decalage') throw new Error(`REFUS : lieu.json ne déclare pas MARIADB_SESSION (« nom » ou « decalage ») : aucune session n'est ouverte`);
  const t = new Intl.DateTimeFormat('en-US', { timeZone: f, timeZoneName: 'longOffset' }).formatToParts(instant).find(x => x.type === 'timeZoneName').value;
  return t === 'GMT' ? '+00:00' : t.slice(3);
}

// LA CONNEXION D'UN COMPTE DU MONTAGE (« ecriture » : le compte du montage ; « lecture » : le compte de l'éclaireur), À SA BASE
// ET À ELLE SEULE : le nom est vérifié par DATABASE() avant de rendre la main. SA SESSION EST AU FUSEAU DÉCLARÉ, et c'est vérifié.
async function connexion(m, qui = 'ecriture') {
  const session = sessionMariaDB(m);
  const compte = qui === 'lecture' ? m.lecture.compte : m.compte, sec = qui === 'lecture' ? m.lecture.secret : m.secret;
  const s = secretDe(sec);
  if (!s) throw new Error(`aucun secret pour le compte ${compte} (cible « ${sec.cible} ») : rien n'est fait`);
  const mysql = require(C.MYSQL2);
  const c = await mysql.createConnection({ host: m.hote, port: m.port_base, user: compte, password: s.valeur, database: m.base, multipleStatements: false });
  try { await c.query('SET time_zone = ?', [session]); }
  catch (e) { await c.end(); if (e.code === 'ER_UNKNOWN_TIME_ZONE') throw new Error(`REFUS : cette MariaDB n'accepte pas la session « ${session} » pour le fuseau ${fuseauDeclare(m)} : rien n'est fait`); throw e; }
  const [r] = await c.query('SELECT DATABASE() AS d, @@session.time_zone AS z');
  if (r[0].d !== m.base) { await c.end(); throw new Error(`la connexion ne vise pas ${m.base} : rien n'est fait`); }
  if (r[0].z !== session) { await c.end(); throw new Error(`la session est à ${r[0].z} et non à ${session} : rien n'est fait`); }
  return c;
}

// LE CLIENT MariaDB DU COMPTE DU MONTAGE : le SQL par l'entrée, le secret par MYSQL_PWD dans le seul processus du client.
// Il s'arrête à la première erreur (pas de --force) ; la ligne d'avertissement « --ssl-verify-server-cert » n'est pas une erreur.
function client(m, texte) {
  const s = secretDe(m.secret);
  if (!s) throw new Error(`aucun secret pour le compte ${m.compte} (cible « ${m.secret.cible} ») : rien n'est fait`);
  const r = spawnSync(C.MARIADB, ['--host', m.hote, '--port', String(m.port_base), '--user', m.compte, '--protocol', 'TCP', '--default-character-set=utf8', `--init-command=SET time_zone='${sessionMariaDB(m)}'`, m.base],
    { input: texte, env: { ...ENV_PROPRE(), MYSQL_PWD: s.valeur }, maxBuffer: 1e9, encoding: 'utf8', windowsHide: true });
  const erreur = String(r.stderr || '').split(NL).filter(l => l.trim() && !/ssl-verify-server-cert/.test(l)).join(NL);
  return { code: r.status, sortie: r.stdout || '', erreur: erreur.includes(s.valeur) ? '[sortie masquée : elle porte un secret]' : erreur };
}

// LE FICHIER DE CONNEXION DE DOLIBARR D'UN MONTAGE, en lignes — sur le modèle de install/step1.php write_conf_file (l.892-1000), mêmes
// variables, mêmes valeurs par défaut, AVEC UNE DIFFÉRENCE VOULUE : le mot de passe n'y est pas, il est lu par getenv() dans
// l'environnement du seul processus PHP. La clé d'instance est DONNÉE par l'appelant, avec la ligne qui dit d'où elle vient.
// Sortie de copier-le-code.js le 20 novembre 2026 (étape 3 du rack) pour servir aussi à la reconstruction depuis un colis.
function fichierDeConnexion(m, o) {
  const q = v => "'" + String(v).split("'").join("") + "'";
  return [
    '<?php',
    '//',
    `// Écrit par ${o.auteur} le ${heure()}, sur le modèle de install/step1.php write_conf_file (l.892-1000).`,
    '// LE MOT DE PASSE N\'EST PAS DANS CE FICHIER : il est lu dans l\'environnement du processus PHP, que le banc remplit',
    '// depuis le trousseau au lancement du serveur. Servi sur 127.0.0.1 seulement.',
    '//',
    `$dolibarr_main_url_root=${q(m.url)};`,
    `$dolibarr_main_document_root=${q(m.htdocs)};`,
    `$dolibarr_main_url_root_alt=${q('/custom')};`,
    `$dolibarr_main_document_root_alt=${q(m.htdocs + '/custom')};`,
    `$dolibarr_main_data_root=${q(m.documents)};`,
    `$dolibarr_main_db_host=${q(m.hote)};`,
    `$dolibarr_main_db_port=${q(m.port_base)};`,
    `$dolibarr_main_db_name=${q(m.base)};`,
    `$dolibarr_main_db_prefix=${q('llx_')};`,
    `$dolibarr_main_db_user=${q(m.compte)};`,
    `$dolibarr_main_db_pass=(string) getenv(${q(m.variable_du_serveur)});`,
    `$dolibarr_main_db_type=${q('mysqli')};`,
    `$dolibarr_main_db_character_set=${q('utf8')};`,
    `$dolibarr_main_db_collation=${q('utf8_unicode_ci')};`,
    '// Authentication settings',
    // LA FAÇON D'OUVRIR UNE SESSION EST UN RÉGLAGE DU LIEU : la clé CONNEXION_DU_LIEU porte ses lignes de PHP. Sans elle, l'authentification standard de Dolibarr.
    ...(C.CONNEXION_DU_LIEU && C.CONNEXION_DU_LIEU.length ? C.CONNEXION_DU_LIEU : [`$dolibarr_main_authentication=${q('dolibarr')};`]),
    '// Security settings',
    `$dolibarr_main_prod=${q('0')};`,
    `$dolibarr_main_force_https=${q('0')};`,
    `$dolibarr_main_restrict_os_commands=${q('mariadb-dump, mariadb, mysqldump, mysql, pg_dump, pg_restore, clamdscan, clamdscan.exe')};`,
    `$dolibarr_main_restrict_eval_methods=${q('getDolGlobalString, getDolGlobalInt, getDolCurrency, getDolEntity, getDolDBType, fetchNoCompute, hasRight, isAdmin, isModEnabled, isStringVarMatching, dolSort, abs, min, max, round, dol_now, preg_match')};`,
    `$dolibarr_nocsrfcheck=${q('0')};`,
    `// ${o.dOuVientLaCle}`,
    `$dolibarr_main_instance_unique_id=${q(o.cle)};`,
    `$dolibarr_mailing_limit_sendbyweb=${q('0')};`,
    `$dolibarr_mailing_limit_sendbycli=${q('0')};`,
  ];
}

// UN RELEVÉ DE L'ÉCLAIREUR, LU : les lignes « # » de famille, et pour chaque case son en-tête et ses lignes (tabulation de tête ôtée).
function lireReleve(f) {
  const r = { familles: [], cases: {} }; let cur = null;
  for (const brut of fs.readFileSync(f, 'utf8').split(NL)) {
    const l = brut.split(CR).join('');
    if (!l) continue;
    if (l.startsWith('#')) { r.familles.push(l); cur = null; continue; }
    const t = l.split(TAB);
    if (/^[0-9]{3}$/.test(t[0])) { cur = t[0]; r.cases[cur] = { entete: l, lignes: [] }; continue; }
    if (l.startsWith(TAB) && cur) r.cases[cur].lignes.push(l.slice(1));
  }
  return r;
}

// LES CAS DOLIBARR DU RECUEIL, ET CEUX DONT LA SOURCE S'OUVRE. Les champs sont COPIÉS du fichier, jamais retapés. Une source
// « s'ouvre » quand elle commence par le chemin d'un fichier .php qui EXISTE dans le code 24.0.0 du paquet officiel.
function casDuRecueil() {
  const out = []; let cur = null;
  const champ = (t, nom) => t.slice(nom.length).replace(/^[ .]+/, '');
  for (const brut of fs.readFileSync(C.RECUEIL, 'utf8').split(NL)) {
    const l = brut.split(CR).join(''), t = l.trim();
    const h = /^## ([0-9]+) · (.*)$/.exec(l);
    if (h) { cur = { numero: Number(h[1]), titre: h[2], logiciel: null, source: null }; out.push(cur); continue; }
    if (!cur) continue;
    if (t.startsWith('LE LOGICIEL')) cur.logiciel = champ(t, 'LE LOGICIEL');
    if (t.startsWith('LA SOURCE')) cur.source = champ(t, 'LA SOURCE');
  }
  const dolibarr = out.filter(c => c.logiciel === 'dolibarr');
  for (const c of dolibarr) {
    const p = /^(([A-Za-z0-9_.-]+[/])*[A-Za-z0-9_.-]+[.]php)( |$)/.exec(c.source || '');
    c.fichier = p ? p[1] : null;
    c.ouvrable = !!(c.fichier && fs.existsSync(path.join(C.SOURCES, 'htdocs', c.fichier)));
  }
  return { tous: out.length, dolibarr };
}

// LE BLOC DES ONZE PIÈGES, copié de remonter-tout.sh par la machine. Refusé si son empreinte n'est pas celle déclarée.
function blocDesPieges() {
  const t = fs.readFileSync(C.REMONTER, 'utf8').split(NL), i = t.indexOf(C.PIEGES_DEBUT), j = t.indexOf(C.PIEGES_FIN, i + 1);
  if (i < 0 || j < 0) return { ok: false, raison: `les deux lignes qui bornent les pièges ne sont pas dans ${C.REMONTER}` };
  const texte = t.slice(i + 1, j).join(NL) + NL;
  return { ok: sha256(texte) === C.PIEGES_SHA256, texte, de: i + 2, a: j, octets: Buffer.byteLength(texte), sha: sha256(texte),
    raison: sha256(texte) === C.PIEGES_SHA256 ? null : `le bloc des pièges n'a pas l'empreinte déclarée (${sha256(texte)})` };
}

module.exports = { C, NL, CR, TAB, heure, sha256, empreinte, montage, journal, lireEtat, noterEtat, secretDe, ENV_PROPRE, fuseauDeclare, jourDans, decalerJour, sessionMariaDB, connexion, client, fichierDeConnexion, lireReleve, casDuRecueil, blocDesPieges, fs, path, crypto };
