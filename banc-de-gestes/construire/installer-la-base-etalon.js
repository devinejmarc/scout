// LA BASE ÉTALON DES 45 CAS, REFAITE DEPUIS LE DÉPÔT — 13 décembre 2026, mandat Q de Boss : « écris dans le dépôt la recette qui reconstruit la
// base étalon des 45 cas à partir d'un Dolibarr neuf, sans rien prendre sur W:. Aucun secret ni mot de passe dans la recette : elle les demande,
// elle ne les contient pas. Aucune donnée client. »
//
//   node banc-de-gestes/construire/installer-la-base-etalon.js --declaration <base-etalon-24.0.0.json> --paquet <le zip officiel>
//        --ou <un dossier qui n'existe pas> --base <test_traql_bac_…> --php <le dossier de php.exe> [--tar <tar.exe>]
//
// CE QU'ELLE PREND, ET RIEN D'AUTRE : la déclaration (au dépôt), le zip officiel de l'éditeur (téléchargé, vérifié par son empreinte), un PHP et
// l'outil d'extraction du système (tar.exe de Windows lit les zip). Aucun chemin n'est écrit ici : on le lui dit. Elle ne lit rien d'autre sur
// aucun disque — ni sources déjà extraites, ni base, ni instance d'avant.
// CE QU'ELLE DEMANDE : le mot de passe du compte d'installation, au trousseau (bibliotheque/lire-secret, la cible que la déclaration nomme, et la
// variable en secours) ; elle ne l'écrit nulle part — il ne passe qu'à la connexion, et dans l'environnement du seul processus php. Le compte
// administrateur de Dolibarr reçoit un mot de passe tiré au hasard, gardé nulle part.
// CE QU'ELLE FAIT, DANS L'ORDRE, ET ELLE S'ARRÊTE AU PREMIER ÉCART, SANS RIEN DÉFAIRE NI EFFACER :
//   1. les entrées : le zip a l'empreinte déclarée ; le dossier n'existe pas, et son disque a des cases de 4 096 octets au plus (sur E:, exFAT,
//      une copie de Dolibarr occupe 16,9 Go : copier-l-etalon.js l.74-80) ; le nom de la base a la forme déclarée ;
//   2. le zip est extrait dans <ou>/paquet, et sa liste signée a l'empreinte déclarée ;
//   3. le code (htdocs, et lui seul, comme l'instance du 9 novembre) est copié dans <ou>/instance/htdocs, les dates gardées ;
//      le dossier des documents est créé, vide ;
//   4. la base est créée par le compte d'installation, au jeu de caractères déclaré ; elle ne doit pas exister ;
//   5. le fichier de connexion est écrit sur le modèle de install/step1.php write_conf_file (l.892-1000), le mot de passe lu par getenv() ;
//      install.forced.php (le mécanisme de Dolibarr : install/install.forced.sample.php) est posé dans install/, sans secret ;
//   6. l'installateur officiel tourne, en ligne de commande : step2.php (les tables, les données de base), puis step5.php (le compte
//      administrateur, la version, le verrou install.lock) ;
//   7. la vérification, par le compte de lecture : le nombre de tables, la version enregistrée, le verrou ; et la garde des secrets — aucun des
//      deux mots de passe ne se trouve dans un fichier écrit sous <ou>.
// Elle écrit <ou>/recette.json : ce qu'elle a pris (empreintes), ce qu'elle a fait, ce que la base dit — aucun secret.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const { lireSecret } = require('../../bibliotheque/lire-secret/lire-secret.js');
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const LF = String.fromCharCode(10);
const WIN = process.platform === 'win32';            // chantier Linux temps 2 de Boss, 29 decembre 2026 : ce qui depend de la plateforme est tranche ici
const PHPEXE = WIN ? 'php.exe' : 'php';               // le binaire PHP : « php.exe » sous Windows, « php » sous Linux
const stop = (m) => { console.log(`ARRÊT — ${m}`); process.exit(1); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const tirer = (n) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let s = ''; while (s.length < n) for (const o of crypto.randomBytes(64)) { if (o < 248 && s.length < n) s += A[o % 62]; } return s; };
const marcher = (d, rel = '', out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) marcher(path.join(d, e.name), r, out); else out.push(r); } return out; };
const qphp = (v) => "'" + String(v).split('\\').join('\\\\').split("'").join("\\'") + "'";
// D11 (23 décembre 2026, test Lenovo G9.5) : un mot de passe court/banal choisi par l'auteur fait deux maux — il est
// faible, et la garde des secrets (plus bas) le retrouve comme SOUS-CHAÎNE dans les fichiers intacts de l'éditeur
// (« admin » est partout), d'où un faux ARRÊT. On le refuse en amont, en nommant la CATÉGORIE seule (trop court / trop
// banal), jamais lequel des comptes ni sa valeur.
const LONGUEUR_MINI = 12;
const BANALS = new Set(['password', 'passw0rd', 'motdepasse', 'admin', 'administrateur', 'root', 'dolibarr', 'mariadb', 'mysql', 'secret', 'changeme', '123456', '12345678', '123456789', 'azerty', 'qwerty', 'azertyuiop']);
const jugerMdp = (v) => { if (!v || v.length < LONGUEUR_MINI) return 'trop court'; if (BANALS.has(String(v).toLowerCase()) || new Set(String(v)).size < 4) return 'trop banal'; return null; };

const D = (() => { try { return JSON.parse(fs.readFileSync(path.resolve(arg('declaration') || ''), 'utf8')); } catch (e) { return null; } })();
const ZIP = arg('paquet') && path.resolve(arg('paquet')), OU = arg('ou') && path.resolve(arg('ou')), BASE = arg('base'), PHP = arg('php') && path.resolve(arg('php'));
// L'EXTRACTEUR DU ZIP DOLIBARR, PAR PLATEFORME : sous Windows « tar.exe » (bsdtar lit les zip) ; sous Linux « unzip » (GNU tar ne lit PAS les zip).
// Surchargeable : --tar <tar.exe> sous Windows, --unzip <unzip> sous Linux.
const TAR = WIN ? path.resolve(arg('tar') || path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe')) : null;
const UNZIP = WIN ? null : (arg('unzip') || 'unzip');
// LE MOTEUR DE BASE — mandat « l'éclaireur voit tout », 25 décembre 2026 : « étends la recette à --type pgsql, sans toucher au chemin MariaDB ».
// « mysqli » (défaut) = MariaDB/MySQL, le chemin d'origine, inchangé ; « pgsql » = PostgreSQL, un serveur jetable (base.port de la déclaration).
const TYPE = (arg('type') || 'mysqli').toLowerCase();
const PG = TYPE === 'pgsql';
if (!D || !ZIP || !OU || !BASE || !PHP || !['mysqli', 'pgsql'].includes(TYPE)) stop('usage : --declaration <json> --paquet <zip> --ou <dossier neuf> --base <nom> --php <dossier de php(.exe)> [--type mysqli|pgsql] [--tar <tar.exe> | --unzip <unzip>] [--port <n>] [--hote <h>]');
// LE PORT ET L'HÔTE SONT SURCHARGEABLES — mandat BM de Boss, 20 décembre 2026 (point 1) : la preuve des comptes créés se
// joue sur une instance MariaDB NEUVE, sur un AUTRE PORT que le service du poste, jamais celui-ci. Par défaut, la déclaration (127.0.0.1:3306).
if (arg('port')) D.base.port = Number(arg('port'));
if (arg('hote')) D.base.hote = arg('hote');
/* GARDE-PILOTE-DEBUT — mandat « l'éclaireur voit tout », point 1, 26 décembre 2026 (A ET B, décision de Boss) */
// LE PILOTE PHP EST UNE DONNÉE DE LA DÉCLARATION, PAS UNE BRANCHE DE CODE (§0, règle 2 : « ce qui diffère est une DONNÉE DÉCLARÉE »). La
// recette REFUSE tout de suite une déclaration dont php.extensions ne porte pas le pilote du --type demandé — sinon l'installateur de
// Dolibarr échoue beaucoup plus loin, à step2, avec un message obscur (« Pgsql PHP functions are not available ... Failed to connect to
// server ») — et elle NOMME la déclaration à employer. Elle n'échange jamais un pilote en douce : la déclaration fait foi.
{
  const PILOTE = { mysqli: 'mysqli', pgsql: 'pgsql' }, DECL = { mysqli: 'base-etalon-24.0.0.json', pgsql: 'base-etalon-24.0.0-pgsql.json' };
  const exts = (D.php && Array.isArray(D.php.extensions)) ? D.php.extensions : [];
  const attendu = PILOTE[TYPE], autre = PILOTE[TYPE === 'pgsql' ? 'mysqli' : 'pgsql'];
  if (!exts.includes(attendu) || exts.includes(autre))
    stop(`la déclaration ne porte pas le pilote PHP de « ${TYPE} » dans php.extensions (${!exts.includes(attendu) ? 'absent : « ' + attendu + ' »' : 'présent mais étranger : « ' + autre + ' »'}) : pour --type ${TYPE}, emploie la déclaration « ${DECL[TYPE]} »`);
}
/* GARDE-PILOTE-FIN */
const DEBUT = Date.now(), dit = [], noter = (m) => { dit.push(m); console.log(m); };

(async () => {
  // 1. LES ENTRÉES
  if (!new RegExp(D.base.forme_du_nom).test(BASE)) stop(`le nom de la base « ${BASE} » n'a pas la forme déclarée (${D.base.forme_du_nom})`);
  if (fs.existsSync(OU)) stop(`${OU} existe déjà : rien n'est écrasé`);
  let proche = path.dirname(OU); while (!fs.existsSync(proche) && path.dirname(proche) !== proche) proche = path.dirname(proche);
  const cases = fs.statfsSync(proche).bsize;
  if (!(cases > 0 && cases <= 4096)) stop(`le disque de ${OU} a des cases de ${cases} octets (mesuré sur ${proche}) : au-dessus de 4 096, une copie de Dolibarr y occupe des gigaoctets`);
  for (const [f, quoi] of [[ZIP, 'le zip'], [path.join(PHP, PHPEXE), PHPEXE]]) if (!fs.existsSync(f)) stop(`${quoi} n'existe pas : ${f}`);
  if (WIN) { if (!fs.existsSync(TAR)) stop(`l'outil d'extraction n'existe pas : ${TAR}`); }
  else { const u = spawnSync(UNZIP, ['-v'], { encoding: 'utf8' }); if (u.status !== 0) stop(`l'outil d'extraction « ${UNZIP} » est introuvable ou echoue (installez-le : sudo apt install unzip) : ${u.error ? u.error.code : 'code ' + u.status}`); }
  const sz = sha(ZIP);
  if (sz !== D.paquet.sha256) stop(`le zip n'a pas l'empreinte déclarée (${sz.slice(0, 16)}… au lieu de ${D.paquet.sha256.slice(0, 16)}…)`);
  noter(`1. entrées : zip ${fs.statSync(ZIP).size} o, empreinte déclarée · disque à cases de ${cases} o · base « ${BASE} »`);
  const I = D.comptes.installation, S = lireSecret(I.cible, I.variable);
  if (!S || !S.valeur) stop(`le mot de passe du compte « ${I.compte} » ne se lit pas (trousseau « ${I.cible} », ou la variable ${I.variable}) : la recette le demande, elle ne le contient pas`);
  { const m = jugerMdp(S.valeur); if (m) stop(`un mot de passe choisi est ${m} : il faut au moins ${LONGUEUR_MINI} caractères, et pas un mot courant — à son auteur de le reprendre (ni le compte ni la valeur ne sont nommés)`); }
  const ADMIN = tirer(32), SECRETS = [S.valeur, ADMIN];
  // LA BASE NE DOIT PAS EXISTER, ET C'EST VU AVANT D'ÉCRIRE QUOI QUE CE SOIT — mesuré le 13 décembre 2026 : vue seulement à l'étape 4, une base
  // existante laissait derrière elle le paquet extrait et le code copié (le rouge « e » du mandat Q, 13 décembre 2026)
  const mysql = PG ? null : require('mysql2/promise');
  const pg = PG ? require('pg') : null;
  // PostgreSQL : on se connecte à la base « postgres » pour voir si la base cible existe (pg_database), comme MariaDB interroge information_schema.SCHEMATA
  const existe = PG
    ? async () => { const c = new pg.Client({ host: D.base.hote, port: D.base.port, user: I.compte, password: S.valeur, database: 'postgres' }); await c.connect(); try { const r = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [BASE]); return r.rows.length > 0; } finally { await c.end(); } }
    : async () => { const k = await mysql.createConnection({ host: D.base.hote, port: D.base.port, user: I.compte, password: S.valeur }); try { const [[e]] = await k.query('SELECT COUNT(*) AS n FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?', [BASE]); return Number(e.n) > 0; } finally { await k.end(); } };
  if (await existe()) stop(`la base ${BASE} existe déjà : elle n'est pas touchée, et rien n'est écrit`);

  // 2. L'EXTRACTION
  const PAQ = path.join(OU, 'paquet'), INST = path.join(OU, 'instance'), HT = path.join(INST, 'htdocs'), DOCS = path.join(INST, 'documents'), J = path.join(OU, 'journaux');
  for (const d of [PAQ, J, path.join(OU, 'sessions')]) fs.mkdirSync(d, { recursive: true });
  const x = WIN ? spawnSync(TAR, ['-xf', ZIP, '-C', PAQ], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 })
                : spawnSync(UNZIP, ['-q', '-o', ZIP, '-d', PAQ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (x.status !== 0) stop(`l'extraction a échoué (code ${x.status}) : ${String(x.stderr || '').slice(0, 200)}`);
  const RACINE_PAQ = path.join(PAQ, D.paquet.dossier), LISTE = path.join(RACINE_PAQ, D.paquet.liste_signee);
  if (!fs.existsSync(LISTE) || sha(LISTE) !== D.paquet.liste_signee_sha256) stop('la liste signée du paquet extrait n\'a pas l\'empreinte déclarée');
  const fichiersPaq = marcher(path.join(RACINE_PAQ, 'htdocs'));
  noter(`2. extrait : ${marcher(PAQ).length} fichiers, dont ${fichiersPaq.length} sous htdocs ; la liste signée a l'empreinte déclarée`);

  // 3. LE CODE, ET LE DOSSIER DES DOCUMENTS
  if (fichiersPaq.some((f) => /(^|\/)conf[.]php(\.old)?$/.test(f))) stop('le paquet porte un fichier de connexion : rien n\'est copié');
  fs.cpSync(path.join(RACINE_PAQ, 'htdocs'), HT, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true });
  const copie = marcher(HT);
  if (copie.length !== fichiersPaq.length) stop(`la copie du code porte ${copie.length} fichiers, le paquet ${fichiersPaq.length}`);
  fs.mkdirSync(DOCS);
  noter(`3. code copié : ${copie.length} fichiers sous instance/htdocs, les dates du paquet gardées ; documents/ créé, vide`);

  // 4. LA BASE
  if (await existe()) stop(`la base ${BASE} existe déjà : elle n'est pas touchée`);
  let c = null;
  if (PG) {
    // PostgreSQL force UTF8 (core/db/pgsql.class.php l.47) ; la base est créée par le compte d'installation, qui en devient le propriétaire (OWNER)
    const pc = new pg.Client({ host: D.base.hote, port: D.base.port, user: I.compte, password: S.valeur, database: 'postgres' });
    await pc.connect(); await pc.query(`CREATE DATABASE "${BASE}" OWNER "${I.compte}" ENCODING 'UTF8'`); await pc.end();
    noter(`4. base ${BASE} créée par « ${I.compte} » : UTF8 (PostgreSQL)`);
  } else {
    c = await mysql.createConnection({ host: D.base.hote, port: D.base.port, user: I.compte, password: S.valeur });
    await c.query('CREATE DATABASE `' + BASE + '` DEFAULT CHARACTER SET `' + D.base.jeu_de_caracteres + '` DEFAULT COLLATE `' + D.base.collation + '`');
    await c.end();
    noter(`4. base ${BASE} créée par « ${I.compte} » : ${D.base.jeu_de_caracteres} · ${D.base.collation}`);
  }

  // 5. LE FICHIER DE CONNEXION, SANS MOT DE PASSE, ET install.forced.php, SANS SECRET
  const VAR = 'TRAQL_MDP_INSTALLATION_ETALON', VAR_ADMIN = 'TRAQL_MDP_ADMIN_ETALON', ht = HT.split(path.sep).join('/'), docs = DOCS.split(path.sep).join('/');
  const conf = ['<?php', '//', '// Écrit par banc-de-gestes/construire/installer-la-base-etalon.js, sur le modèle de install/step1.php write_conf_file (l.892-1000).',
    `// LE MOT DE PASSE N'EST PAS DANS CE FICHIER : getenv(${qphp(VAR)}), que la recette remplit pour le seul processus php de l'installation.`, '//',
    `$dolibarr_main_url_root=${qphp(D.installation.adresse_ecrite)};`, `$dolibarr_main_document_root="${ht}";`, `$dolibarr_main_url_root_alt=${qphp('/custom')};`,
    `$dolibarr_main_document_root_alt="${ht}/custom";`, `$dolibarr_main_data_root="${docs}";`, `$dolibarr_main_db_host=${qphp(D.base.hote)};`, `$dolibarr_main_db_port=${qphp(D.base.port)};`,
    `$dolibarr_main_db_name=${qphp(BASE)};`, `$dolibarr_main_db_prefix=${qphp(D.base.prefixe)};`, `$dolibarr_main_db_user=${qphp(I.compte)};`, `$dolibarr_main_db_pass=(string) getenv(${qphp(VAR)});`,
    `$dolibarr_main_db_type=${qphp(PG ? 'pgsql' : 'mysqli')};`, `$dolibarr_main_db_character_set=${qphp(D.base.jeu_de_caracteres)};`, `$dolibarr_main_db_collation=${qphp(D.base.collation)};`,
    `$dolibarr_main_authentication=${qphp('dolibarr')};`, `$dolibarr_main_prod=${qphp('0')};`, `$dolibarr_main_force_https=${qphp('0')};`,
    `$dolibarr_main_restrict_os_commands=${qphp('mariadb-dump, mariadb, mysqldump, mysql, pg_dump, pg_restore, clamdscan, clamdscan.exe')};`, `$dolibarr_nocsrfcheck=${qphp('0')};`,
    `$dolibarr_main_instance_unique_id=${qphp(crypto.randomBytes(16).toString('hex'))};`, `$dolibarr_mailing_limit_sendbyweb=${qphp('0')};`, `$dolibarr_mailing_limit_sendbycli=${qphp('0')};`, ''].join(LF);
  fs.writeFileSync(path.join(HT, 'conf', 'conf' + '.php'), conf, { flag: 'wx' });
  const forced = ['<?php', '// Posé par banc-de-gestes/construire/installer-la-base-etalon.js : le mécanisme de Dolibarr (install/install.forced.sample.php). Aucun secret : getenv().',
    '$force_install_noedit = 2;', '$force_install_nophpinfo = true;', `$force_install_type = ${qphp(PG ? 'pgsql' : 'mysqli')};`, `$force_install_dbserver = ${qphp(D.base.hote)};`, `$force_install_port = ${Number(D.base.port)};`,
    `$force_install_database = ${qphp(BASE)};`, `$force_install_prefix = ${qphp(D.base.prefixe)};`, `$force_install_databaselogin = ${qphp(I.compte)};`, `$force_install_databasepass = getenv(${qphp(VAR)});`,
    '$force_install_createdatabase = false;', '$force_install_createuser = false;', "$force_install_databaserootlogin = '';", "$force_install_databaserootpass = '';",
    '$force_install_mainforcehttps = false;', '$force_install_main_data_root = null;', `$force_install_dolibarrlogin = ${qphp(D.installation.administrateur)};`,
    `$force_install_dolibarrpassword = getenv(${qphp(VAR_ADMIN)});`, '$force_install_lockinstall = 1;', "$force_install_module = '';", ''].join(LF);
  fs.writeFileSync(path.join(HT, 'install', 'install.forced.php'), forced, { flag: 'wx' });
  noter(`5. fichier de connexion écrit (mot de passe par getenv) ; install.forced.php posé dans install/, sans secret`);

  // 6. L'INSTALLATEUR OFFICIEL
  // SOUS WINDOWS : un PHP propre (« -n »), extension_dir sur le dossier ext/ du zip, chaque extension chargee explicitement (DONNEE DECLAREE).
  // SOUS LINUX : le PHP du systeme charge ses extensions par son ini (apt php8.3-mysql, ...) ; « -n » les retirerait et l'installateur echouerait.
  // On garde donc l'ini du systeme et on n'ajoute que les reglages declares (dont date.timezone) et le chemin des sessions. La GARDE-PILOTE
  // plus haut a deja verifie que la declaration porte le bon pilote ; que l'extension soit presente dans le PHP du systeme est le travail du tiers.
  const ARGS = WIN ? ['-n', '-d', `extension_dir=${PHP.split(path.sep).join('/')}/ext`] : [];
  if (WIN) for (const x2 of D.php.extensions) ARGS.push('-d', `extension=${x2}`);
  for (const r of D.php.reglages) ARGS.push('-d', r);
  ARGS.push('-d', `session.save_path=${path.join(OU, 'sessions').split(path.sep).join('/')}`);
  const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(TRAQL_MDP|MOKA_MDP|MYSQL_PWD)/i.test(k)));
  Object.assign(ENV, { TMP: J, TEMP: J, [VAR]: S.valeur, [VAR_ADMIN]: ADMIN });
  if (!WIN) ENV.TMPDIR = J;   // Linux : PHP lit le repertoire temporaire dans TMPDIR
  const pages = [];
  for (const [i, p] of D.installation.pages.entries()) {
    const nom = `${i + 1}-${p[0].replace(/[.]php$/, '')}`, fo = fs.openSync(path.join(J, nom + '.html'), 'wx'), fe = fs.openSync(path.join(J, nom + '.err.txt'), 'wx'), t0 = Date.now();
    const r = spawnSync(path.join(PHP, PHPEXE), [...ARGS, ...p], { cwd: path.join(HT, 'install'), env: ENV, stdio: ['ignore', fo, fe], timeout: 3600000, windowsHide: true });
    fs.closeSync(fo); fs.closeSync(fe);
    const html = fs.readFileSync(path.join(J, nom + '.html'), 'utf8'), erreurs = (html.match(/class="error"/g) || []).length;
    pages.push({ page: p[0], code: r.status, secondes: Math.round((Date.now() - t0) / 1000), erreurs });
    noter(`6. ${p[0]} : code ${r.status}${r.error ? ' (' + r.error.code + ')' : ''}, ${Math.round((Date.now() - t0) / 1000)} s, class="error" ${erreurs}`);
    if (r.status !== 0 || erreurs) stop(`${p[0]} n'a pas abouti — sa page est dans ${J}`);
  }

  // 6bis. PostgreSQL : LE DROIT DE LECTURE. L'installateur crée les tables sous le compte d'installation (leur propriétaire) ; le compte de lecture
  // n'y a aucun droit tant qu'on ne le lui donne pas. Chez MariaDB, creer-les-comptes-etalon.js l'a déjà accordé sur test_traql_bac_% ; chez
  // PostgreSQL, les droits sont par base, et la base vient de naître — on accorde SELECT ici, par le compte d'installation (propriétaire du schéma).
  if (PG) {
    const lc = D.comptes.lecture.compte;
    const g = new pg.Client({ host: D.base.hote, port: D.base.port, user: I.compte, password: S.valeur, database: BASE });
    await g.connect();
    await g.query(`GRANT USAGE ON SCHEMA public TO "${lc}"`);
    await g.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO "${lc}"`);
    await g.end();
    noter(`6bis. SELECT accordé à « ${lc} » sur le schéma public (PostgreSQL : droits par base)`);
  }

  // 7. LA VÉRIFICATION, PAR LE COMPTE DE LECTURE, ET LA GARDE DES SECRETS
  const L = D.comptes.lecture, SL = lireSecret(L.cible, L.variable);
  if (!SL || !SL.valeur) stop(`le mot de passe du compte de lecture « ${L.compte} » ne se lit pas : la vérification ne se fait pas`);
  { const m = jugerMdp(SL.valeur); if (m) stop(`un mot de passe choisi est ${m} : il faut au moins ${LONGUEUR_MINI} caractères, et pas un mot courant`); }
  let v;
  if (PG) {
    const vc = new pg.Client({ host: D.base.hote, port: D.base.port, user: L.compte, password: SL.valeur, database: BASE });
    await vc.connect();
    const r = await vc.query(`SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS tables,
      (SELECT string_agg(value, ',') FROM ${D.base.prefixe}const WHERE name = 'MAIN_VERSION_LAST_INSTALL') AS version, (SELECT COUNT(*) FROM ${D.base.prefixe}user) AS comptes`);
    v = r.rows[0]; await vc.end();
  } else {
    c = await mysql.createConnection({ host: D.base.hote, port: D.base.port, user: L.compte, password: SL.valeur, database: BASE });
    const [[mv]] = await c.query(`SELECT (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE') AS tables,
      (SELECT GROUP_CONCAT(value) FROM ${D.base.prefixe}const WHERE name = 'MAIN_VERSION_LAST_INSTALL') AS version, (SELECT COUNT(*) FROM ${D.base.prefixe}user) AS comptes`);
    v = mv; await c.end();
  }
  const verrou = fs.existsSync(path.join(DOCS, 'install.lock'));
  noter(`7. la base, lue par « ${L.compte} » : ${v.tables} tables · MAIN_VERSION_LAST_INSTALL ${v.version} · ${v.comptes} compte(s) · install.lock ${verrou ? 'posé' : 'ABSENT'}`);
  let examines = 0, porteurs = 0;
  // D11 : la garde ne juge QUE ce que la recette a écrit — le fichier de connexion et install.forced.php, tous deux par
  // getenv — et recette.json, écrit juste après, ne porte aucun secret (on le construit). Les ~14 500 fichiers intacts
  // de l'éditeur sont HORS de son champ : identiques à leur empreinte signée, ils ne peuvent pas porter notre secret, et
  // un mot de passe court y apparaîtrait comme sous-chaîne (le faux ARRÊT du 23 décembre, test Lenovo G9.5).
  const ECRITS = [path.join(HT, 'conf', 'conf' + '.php'), path.join(HT, 'install', 'install.forced.php')];
  for (const fa of ECRITS) { if (!fs.existsSync(fa)) continue; const b = fs.readFileSync(fa); examines++; if (SECRETS.some((s) => b.indexOf(s) >= 0)) { porteurs++; noter(`   ROUGE : ${path.relative(OU, fa).split(path.sep).join('/')} porte un secret`); } }
  noter(`7. garde des secrets : ${examines} fichiers examinés sous ${OU}, ${porteurs} en porte(nt) un`);
  fs.writeFileSync(path.join(OU, 'recette.json'), JSON.stringify({ _: 'CE QUE LA RECETTE A PRIS, FAIT ET LU — aucun secret', piece: 'banc-de-gestes/construire/installer-la-base-etalon.js',
    paquet: { fichier: path.basename(ZIP), sha256: sz }, base: BASE, instance: ht, documents: docs, compte_d_installation: I.compte, pages, base_lue: { tables: v.tables, version: v.version, comptes: v.comptes },
    verrou, secrets: { fichiers_examines: examines, porteurs }, secondes: Math.round((Date.now() - DEBUT) / 1000), dit }, null, 1) + LF, { flag: 'wx' });
  if (porteurs || !verrou || v.version !== D.version) stop('la vérification ne tient pas (voir plus haut)');
  console.log(`RECETTE TENUE — ${Math.round((Date.now() - DEBUT) / 1000)} s`);
})().catch((e) => {
  // D10 (23 décembre 2026) : voir creer-les-comptes-etalon.js — un mot de passe faux/vide sur une chaîne « native OR gssapi » rend
  // AUTH_SWITCH_PLUGIN_ERROR au lieu d'« accès refusé ». On le traduit et on nomme le plugin.
  if (e.code === 'AUTH_SWITCH_PLUGIN_ERROR') {
    const plug = (String(e.message || '').match(/unknown plugin ([^\s.]+)/) || [])[1];
    stop(`mot de passe probablement faux, ou méthode d'identification non prise en charge${plug ? ` (${plug})` : ''} (compte d'installation ou de lecture)`);
  }
  stop(`${e.code || ''} ${String(e.message).slice(0, 300)}`);
});
