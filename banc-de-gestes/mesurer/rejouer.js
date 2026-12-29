// REJOUER LA CHAINE DE PREUVE, DE ZERO, SUR UN SERVEUR JETABLE NEUF — mandat de Boss, 27 decembre 2026.
// LE SEUL CHEMIN, POUR NOUS COMME POUR LE TIERS. L'ECLAIREUR GELE N'EST PAS TOUCHE : rejouer le RELANCE (passer-l-eclaireur
// --moteur), il ne le modifie jamais. rejouer : telecharge et verifie le moteur (adresse + empreinte declarees dans
// moteurs-jetables.json), monte un serveur JETABLE neuf (datadir neuf, port donne, root/superuser jetable EN MEMOIRE jamais
// ecrit), cree des comptes NEUFS, lance la recette, passe l'eclaireur, puis :
//   --mode etalon : ECRIT les quatre releves comme etalon du depot, et grave leur PROVENANCE dans chaque enveloppe
//                   (jetable=oui, compte-neuf=oui, commit, moteur, version du serveur, date). C'est la SEULE facon d'ecrire un etalon.
//   --mode tiers  : COMPARE les releves a l'etalon (node comparer-au-tiers.js). comparer-au-tiers REFUSE un etalon sans provenance propre.
// Le serveur jetable est arrete a la fin. Aucun service du poste n'est touche.
//
//   node banc-de-gestes/mesurer/rejouer.js --moteur <mariadb|mysql8|postgresql> --mode <etalon|tiers>
//        [--depot <d>] [--cache <d>] [--bac <d>] [--paquet <dolibarr.zip>] [--php <dir>]
//   --paquet / --php sont OPTIONNELS : sans eux, rejouer TELECHARGE+VERIFIE PHP et Dolibarr par url+sha (declaration « outils »), comme les moteurs.
//   Les secrets banc/traql sont GENERES EN MEMOIRE (jamais ecrits ni affiches). Le runtime VC++ est DETECTE au depart (jamais installe).
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null; };
function stop(m, code = 2) { console.log(`\n  ARRET — ${m}\n`); process.exit(code); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sl = (p) => String(p).split(path.sep).join('/');
// LA PLATEFORME — chantier Linux temps 2 de Boss, 29 decembre 2026. Ce qui en depend (binaires, suffixe .exe, conversion des chemins,
// extraction) est tranche ICI, une fois. « bs » convertit en antislash SOUS WINDOWS SEULEMENT ; sous Linux il laisse les « / » (aucune conversion).
const PF = process.platform === 'win32' ? 'win32' : (process.platform === 'linux' ? 'linux' : process.platform);
const bs = PF === 'win32' ? (p) => String(p).split('/').join('\\') : (p) => String(p);

const MOTEUR = arg('moteur');
const MODE = arg('mode');
const DEPOT = sl(path.resolve(arg('depot') || path.join(__dirname, '..', '..')));
if (!MOTEUR || !['etalon', 'tiers'].includes(MODE)) stop('usage : --moteur <mariadb|mysql8|postgresql> --mode <etalon|tiers> [--depot d] [--cache d] [--bac d] [--paquet zip] [--php dir]');

const DECLS = JSON.parse(fs.readFileSync(path.join(DEPOT, 'banc-de-gestes', 'construire', 'moteurs-jetables.json'), 'utf8'));
const M = DECLS.moteurs[MOTEUR];
if (!M) stop(`moteur inconnu « ${MOTEUR} » : connus = ${Object.keys(DECLS.moteurs).join(', ')}`);
// CE QUI DIFFERE D'UNE PLATEFORME EST UNE DONNEE DECLAREE (moteurs-jetables.json, « plateformes ») : url, sha256, archive, dossier, bin.
// Une plateforme non declaree pour ce moteur est REFUSEE en la nommant, jamais devinee (chantier Linux temps 2, 29 decembre 2026).
const MP = M.plateformes && M.plateformes[PF];
if (!MP) stop(`le moteur « ${MOTEUR} » n'est pas declare pour la plateforme « ${PF} » : declaree(s) = ${Object.keys(M.plateformes || {}).join(', ') || '(aucune)'} (moteurs-jetables.json, « plateformes »)`);

const CACHE = sl(path.resolve(arg('cache') || path.join(os.tmpdir(), 'moteurs-cache')));
const BAC = sl(path.resolve(arg('bac') || fs.mkdtempSync(path.join(os.tmpdir(), `rejouer-${MOTEUR}-`))));
let PAQUET = arg('paquet');   // le zip Dolibarr 24.0.0 verifie ; SINON telecharge+verifie depuis la declaration (outils.dolibarr)
let PHP = arg('php');         // le dossier de php.exe ; SINON telecharge+verifie+extrait depuis la declaration (outils.php)
const DATADIR = BAC + '/data', OU = BAC + '/instance', SOCK = BAC + '/my.sock';
const MB = CACHE + '/' + MP.dossier, BIN = CACHE + '/' + MP.bin;
const DECL = DEPOT + '/banc-de-gestes/construire/' + M.declaration;
const ETALON_DIR = DEPOT + '/cartographe/reperage/' + M.etalon;
const EXT = PF === 'win32' ? '.exe' : '';   // les binaires du moteur : « .exe » sous Windows, sans suffixe sous Linux
// LE CHEMIN D'UN BINAIRE EST UNE DONNEE DECLAREE (moteurs-jetables.json, plateformes[PF].binaires) : certains ne sont pas dans « bin »
// (Linux : mariadb-install-db est dans « scripts »). On lit le sous-dossier declare, « bin » sinon (chantier Linux temps 2, 29 decembre 2026).
const exe = (n) => `${MP.binaires && MP.binaires[n] ? MB + '/' + MP.binaires[n] : BIN}/${n}${EXT}`;
const sha256f = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const mysql = require(DEPOT + '/node_modules/mysql2/promise');
const pg = require(DEPOT + '/node_modules/pg');
const { lireSecret } = require(DEPOT + '/bibliotheque/lire-secret/lire-secret.js');
const { verifierSysteme, verifierVersion } = require(DEPOT + '/banc-de-gestes/communs/domaine.js');

// LES SECRETS DES COMPTES JETABLES banc/traql -- GENERES EN MEMOIRE (comme le root jetable), injectes dans l'environnement du
// process pour creer-les-comptes-etalon.js ET passer-l-eclaireur.js (tous deux lisent par lire-secret -> repli variable). Jamais
// ecrits, jamais affiches : ni valeur, ni longueur, ni empreinte. Decision de Boss du 27 decembre 2026 (faire fondre le prerequis).
for (const v of ['TRAQL_MDP_DOLIBARR_BANC', 'TRAQL_MDP_DOLIBARR']) { if (!process.env[v]) process.env[v] = crypto.randomBytes(24).toString('hex'); }

// LE RUNTIME MICROSOFT VC++ -- rejouer le DETECTE ; il ne l'installe JAMAIS. Le PHP de windows.php.net ne demarre pas sans lui.
function verifierVcpp() {
  if (process.platform !== 'win32') return;
  const sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const manque = ['vcruntime140.dll', 'vcruntime140_1.dll'].filter((f) => !fs.existsSync(path.join(sys, f)));
  if (manque.length) stop(`le runtime Microsoft VC++ 2015-2022 (x64) manque (${manque.join(', ')}). INSTALLEZ-LE vous-meme : https://aka.ms/vs/17/release/vc_redist.x64.exe , puis relancez. rejouer ne l'installe jamais.`);
}

// PHP ET DOLIBARR -- fournis en option (--php, --paquet) ou TELECHARGES+VERIFIES par url+sha (declaration « outils », comme les moteurs).
async function resoudreOutils() {
  const O = DECLS.outils || {};
  fs.mkdirSync(CACHE, { recursive: true });
  if (!PHP) {
    const pdecl = O.php || {}; const d = pdecl.plateformes && pdecl.plateformes[PF];
    if (!d) stop(`ni --php ni declaration « outils.php.plateformes.${PF} » : impossible de resoudre PHP`);
    const binaire = d.binaire || (PF === 'win32' ? 'php.exe' : 'php');
    // SOUS LINUX, aucun binaire PHP 8.3.38 verifiable n'est publie (mesure du 29 decembre 2026, voir la declaration) : d.url est absent, et
    // rejouer EXIGE alors --php <dossier d'un php8.3 du systeme>. Il ne devine ni ne telecharge un PHP de version differente en douce.
    if (!d.url) stop(`PHP n'est pas telechargeable pour « ${PF} » (outils.php.plateformes.${PF} n'a pas d'url) : donne --php <dossier contenant « ${binaire} »>.${d._ ? '\n    ' + d._ : ''}`);
    const archive = CACHE + '/' + d.archive, dir = CACHE + '/' + d.dossier;
    if (!fs.existsSync(archive)) { console.log(`== telechargement ${d.archive} depuis ${d.url} ==`); await run('curl', ['-fsSL', '-o', bs(archive), d.url]); }
    const vu = sha256f(archive); if (vu !== d.sha256) stop(`empreinte PHP FAUSSE : mesure ${vu}, declaree ${d.sha256} — je n'extrais pas`);
    console.log(`  empreinte PHP verifiee : ${vu}`);
    if (!fs.existsSync(dir)) await extraire(archive, dir);
    if (!fs.existsSync(dir + '/' + binaire)) stop(`${binaire} introuvable apres extraction de PHP : ${dir}`);
    PHP = dir;
  }
  if (!PAQUET) {
    const d = O.dolibarr; if (!d) stop('ni --paquet ni declaration « outils.dolibarr » : impossible de resoudre le paquet Dolibarr');
    const zip = CACHE + '/' + d.zip;
    if (!fs.existsSync(zip)) { console.log(`== telechargement ${d.zip} depuis ${d.url} ==`); await run('curl', ['-fsSL', '-o', bs(zip), d.url]); }
    const vu = sha256f(zip); if (vu !== d.sha256) stop(`empreinte Dolibarr FAUSSE : mesure ${vu}, declaree ${d.sha256} — je n'installe pas`);
    console.log(`  empreinte Dolibarr verifiee : ${vu}`);
    PAQUET = zip;
  }
}

function run(cmd, args, opts = {}) { return new Promise((res, rej) => { const p = spawn(cmd, args, { stdio: 'inherit', ...opts }); p.on('error', rej); p.on('exit', (c) => c === 0 ? res() : rej(new Error(`${path.basename(String(cmd))} code ${c}`))); }); }
// L'EXTRACTION D'UNE ARCHIVE, PAR TYPE ET PAR PLATEFORME (mecanique d'un binaire, pas une regle metier) : un « .tar.gz/.tgz » par « tar »
// (Linux) ; un « .zip » par Expand-Archive (Windows) ou « unzip » (Linux : GNU tar ne lit pas les zip). Chantier Linux temps 2, 29 decembre 2026.
async function extraire(archive, dest) {
  fs.mkdirSync(dest, { recursive: true });
  if (/[.](tar[.]gz|tgz)$/i.test(archive)) { await run('tar', ['-xzf', archive, '-C', dest]); return; }
  if (PF === 'win32') { await run('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${bs(archive)}' -DestinationPath '${bs(dest)}' -Force`]); return; }
  await run('unzip', ['-q', '-o', archive, '-d', dest]);
}
function commitDuDepot() {
  const r = spawnSync('git', ['-C', bs(DEPOT), 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  const f = DEPOT + '/cartographe/reperage/COMMIT-DU-DEPOT.txt';
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split(/\s+/)[0] : 'inconnu';
}

// ---- 1. LE PAQUET DU MOTEUR : cache, sinon telechargement, puis EMPREINTE VERIFIEE, puis extraction ----
async function paquetDuMoteur() {
  const archive = CACHE + '/' + MP.archive;
  fs.mkdirSync(CACHE, { recursive: true });
  if (!fs.existsSync(archive)) {
    console.log(`== telechargement ${MP.archive} depuis ${MP.url} ==`);
    await run('curl', ['-fsSL', '-o', bs(archive), MP.url]);
  }
  const vu = sha256f(archive);
  if (vu !== MP.sha256) stop(`empreinte du moteur ${MOTEUR} (${PF}) FAUSSE : mesure ${vu}, declaree ${MP.sha256} — je n'extrais pas`);
  console.log(`  empreinte ${MOTEUR} verifiee : ${vu}`);
  if (!fs.existsSync(MB)) { console.log('== extraction =='); await extraire(archive, CACHE); }
  if (!fs.existsSync(BIN)) stop(`le bin du moteur est introuvable apres extraction : ${BIN}`);
}

// ---- 2. MONTAGE JETABLE + COMPTES NEUFS (par famille/moteur) ----
let serveur;
async function monter() {
  if (fs.existsSync(DATADIR)) stop(`le datadir existe deja, je ne reutilise rien : ${DATADIR}`);
  if (MOTEUR === 'mariadb') {
    if (PF === 'win32') {
      await run(exe('mariadb-install-db'), ['--datadir=' + bs(DATADIR), '--default-user', '--allow-remote-root-access']);
      serveur = spawn(exe('mariadbd'), ['--no-defaults', '--datadir=' + bs(DATADIR), '--port=' + M.port, '--bind-address=127.0.0.1', '--socket=' + bs(SOCK)], { stdio: ['ignore', 'inherit', 'inherit'] });
    } else {
      // Linux (tarball bintar-linux-systemd) : --basedir indique ou sont les fichiers de langue/support ; root SANS mot de passe (auth « normal »),
      // repris ensuite par poserRootMysql, exactement comme sous Windows. mariadbd tourne sous l'utilisateur courant (WSL : « utilisateur », non root).
      await run(exe('mariadb-install-db'), ['--no-defaults', '--datadir=' + DATADIR, '--basedir=' + MB, '--auth-root-authentication-method=normal', '--skip-test-db']);
      serveur = spawn(exe('mariadbd'), ['--no-defaults', '--datadir=' + DATADIR, '--basedir=' + MB, '--port=' + M.port, '--bind-address=127.0.0.1', '--socket=' + SOCK], { stdio: ['ignore', 'inherit', 'inherit'] });
    }
    await poserRootMysql();
  } else if (MOTEUR === 'mysql8') {
    fs.mkdirSync(DATADIR, { recursive: true });
    await run(exe('mysqld'), ['--initialize-insecure', '--datadir=' + bs(DATADIR), '--basedir=' + bs(path.dirname(BIN))]);
    const boot = BAC + '/bootstrap.sql';
    fs.writeFileSync(boot, "CREATE USER IF NOT EXISTS 'root'@'127.0.0.1' IDENTIFIED WITH mysql_native_password BY '';\nGRANT ALL PRIVILEGES ON *.* TO 'root'@'127.0.0.1' WITH GRANT OPTION;\nFLUSH PRIVILEGES;\n");
    serveur = spawn(exe('mysqld'), ['--datadir=' + bs(DATADIR), '--port=' + M.port, '--bind-address=127.0.0.1', '--socket=' + bs(SOCK), '--mysqlx=0', '--skip-log-bin', '--mysql-native-password=ON', '--authentication-policy=mysql_native_password', '--init-file=' + bs(boot)], { stdio: ['ignore', 'inherit', 'inherit'] });
    await poserRootMysql();
  } else { // postgresql
    const pwf = BAC + '/pgpw.tmp', SUP = crypto.randomBytes(18).toString('hex');
    fs.writeFileSync(pwf, SUP);
    await run(exe('initdb'), ['-D', bs(DATADIR), '-U', 'postgres', '-A', 'md5', '--pwfile=' + bs(pwf), '-E', 'UTF8']);
    fs.unlinkSync(pwf);
    await run(exe('pg_ctl'), ['-D', bs(DATADIR), '-o', `-p ${M.port} -h 127.0.0.1`, '-l', bs(BAC + '/pg.log'), 'start']);
    const bancPw = (lireSecret('TraQL-dolibarr-banc', 'TRAQL_MDP_DOLIBARR_BANC') || {}).valeur;
    const traqlPw = (lireSecret('TraQL-dolibarr', 'TRAQL_MDP_DOLIBARR') || {}).valeur;
    if (!bancPw || !traqlPw) stop('secrets banc/traql absents du trousseau');
    for (let i = 0; i < 40; i++) { try { const c = new pg.Client({ host: '127.0.0.1', port: M.port, user: 'postgres', password: SUP, database: 'postgres' }); await c.connect();
      await c.query('DROP ROLE IF EXISTS banc'); await c.query(`CREATE ROLE banc LOGIN CREATEDB PASSWORD '${bancPw}'`);
      await c.query('DROP ROLE IF EXISTS traql'); await c.query(`CREATE ROLE traql LOGIN PASSWORD '${traqlPw}'`); await c.end(); break;
    } catch (e) { if (i === 39) stop('roles pg : ' + e.message); await sleep(500); } }
    return; // pg : pas de creer-les-comptes (mysql2) ; le SELECT de traql est accorde par la recette
  }
  // mysql/maria : comptes neufs par creer-les-comptes du depot
  await run(process.execPath, [DEPOT + '/banc-de-gestes/construire/creer-les-comptes-etalon.js', '--declaration', DECL, '--hote', '127.0.0.1', '--port', String(M.port)], { cwd: DEPOT, env: Object.assign({}, process.env, { TRAQL_MDP_MARIADB_RACINE: ROOTPW }) });
}
let ROOTPW;
async function poserRootMysql() {
  ROOTPW = crypto.randomBytes(24).toString('hex');
  for (let i = 0; i < 60; i++) { await sleep(1000);
    try { const c = await mysql.createConnection({ host: '127.0.0.1', port: M.port, user: 'root', password: '' });
      const [rows] = await c.query("SELECT Host FROM mysql.user WHERE User='root'");
      for (const r of rows) await c.query(`ALTER USER 'root'@'${r.Host}' IDENTIFIED BY '${ROOTPW}'`);
      try { await c.query(`CREATE USER IF NOT EXISTS 'root'@'127.0.0.1' IDENTIFIED BY '${ROOTPW}'`); await c.query(`GRANT ALL PRIVILEGES ON *.* TO 'root'@'127.0.0.1' WITH GRANT OPTION`); } catch {}
      await c.query('FLUSH PRIVILEGES'); await c.end(); return;
    } catch (e) { if (i === 59) stop('root pas pret : ' + (e.code || e.message)); }
  }
}
async function arret() {
  try { if (M.famille === 'pg') spawnSync(exe('pg_ctl'), ['-D', bs(DATADIR), 'stop', '-m', 'fast'], { stdio: 'ignore' });
        else if (ROOTPW) spawnSync(exe(M.famille === 'mysql' && MOTEUR === 'mysql8' ? 'mysqladmin' : 'mariadb-admin'), ['--host=127.0.0.1', '--port=' + M.port, '--user=root', '--password=' + ROOTPW, 'shutdown'], { stdio: 'ignore' }); } catch {}
  try { if (serveur) serveur.kill(); } catch {}
}

// ---- 3. RECETTE + PASSAGE (relance de pieces, l'eclaireur gele intact) ----
async function recetteEtPassage() {
  await run(process.execPath, [DEPOT + '/banc-de-gestes/construire/installer-la-base-etalon.js', '--declaration', DECL, '--type', M.type, '--paquet', PAQUET, '--ou', OU, '--base', M.base, '--php', PHP, '--hote', '127.0.0.1', '--port', String(M.port)], { cwd: DEPOT, env: process.env });
  // L'ETALON DOIT CORRESPONDRE A LA VERSION REJOUEE (Boss, 27 dec. 2026) : la version attestee (domaine-atteste.json) EST celle de l'etalon ;
  // la base que la recette vient de monter doit la porter, sinon refus nomme. (L'eclaireur, lui, passe sur toute version : c'est ICI que la version compte.)
  { const vd = await versionDolibarr(); const dv = verifierVersion(vd); if (!dv.ok) throw new Error(`REFUS (base rejouee) : ${dv.motif}`); console.log(`  version Dolibarr rejouee : ${vd} (dans le domaine atteste de l'etalon)`); }
  const lieu = { _: 'lieu jetable rejouer', DEPOT, SOURCES: null, CODE_DOLIBARR: {}, PHP_DIR: null, PHP_BIN: null, PHP_ARGS_INI: null, MARIADB: null, MARIADB_SESSION: 'decalage', MYSQL2: null, FUSEAU: 'Asia/Bangkok', DUMP: null, CLONE: null, REMONTER: null, RECUEIL: null, ECLAIREUR: null, MOTEUR: null, CARTES: null, ECARTS: null, COMMUN_BANC: null, TRAVAIL: null, CONNEXION_DU_LIEU: [] };
  const montage = { nom: 'rejouer_' + MOTEUR, base: M.base, compte: 'traql', secret: { cible: 'TraQL-dolibarr', variable: 'TRAQL_MDP_DOLIBARR' }, racine: OU, racines: 'code+scripts', port_web: 8080, port_base: M.port, variable_du_serveur: 'MOKA_VAR', lecture: { compte: 'traql', secret: { cible: 'TraQL-dolibarr', variable: 'TRAQL_MDP_DOLIBARR' } }, fuseau: 'Asia/Bangkok' };
  fs.writeFileSync(BAC + '/lieu.json', JSON.stringify(lieu, null, 1));
  fs.writeFileSync(BAC + '/montage.json', JSON.stringify(montage, null, 1));
  await run(process.execPath, [DEPOT + '/banc-de-gestes/mesurer/passer-l-eclaireur.js', BAC + '/montage.json', '--moteur', M.moteur_passage, '1-rejouer'], { cwd: DEPOT, env: Object.assign({}, process.env, { TRAQL_LIEU: BAC + '/lieu.json' }) });
  return OU + '/releves/1-rejouer';
}

// ---- 4. ETALON (ecrit + provenance) ou TIERS (compare) ----
const PROV = ['provenance-jetable', 'provenance-compte-neuf', 'provenance-commit', 'provenance-moteur', 'provenance-version-serveur', 'provenance-date'];
// LA VERSION DE DOLIBARR REJOUEE (MAIN_VERSION_LAST_INSTALL) — rejouer EXIGE qu'elle corresponde a la version pour laquelle l'etalon est etabli
// (correction Boss du 27 dec. 2026 : l'eclaireur, lui, passe sur toute version ; c'est ICI, dans la chaine de preuve, que la version doit coller a l'etalon).
async function versionDolibarr() {
  const q = "SELECT value AS v FROM llx_const WHERE name = 'MAIN_VERSION_LAST_INSTALL'";
  if (M.famille === 'pg') { const c = new pg.Client({ host: '127.0.0.1', port: M.port, user: 'traql', password: (lireSecret('TraQL-dolibarr', 'TRAQL_MDP_DOLIBARR') || {}).valeur, database: M.base }); await c.connect(); try { const r = await c.query(q); return r.rows[0] && r.rows[0].v; } finally { await c.end(); } }
  const c = await mysql.createConnection({ host: '127.0.0.1', port: M.port, user: 'root', password: ROOTPW, database: M.base }); try { const [r] = await c.query(q); return r[0] && r[0].v; } finally { await c.end(); }
}
async function versionServeur() {
  try { if (M.famille === 'pg') { const c = new pg.Client({ host: '127.0.0.1', port: M.port, user: 'traql', password: (lireSecret('TraQL-dolibarr', 'TRAQL_MDP_DOLIBARR') || {}).valeur, database: M.base }); await c.connect(); const r = await c.query('SHOW server_version'); await c.end(); return r.rows[0].server_version; }
    const c = await mysql.createConnection({ host: '127.0.0.1', port: M.port, user: 'root', password: ROOTPW }); const [r] = await c.query('SELECT VERSION() AS v'); await c.end(); return r[0].v; } catch { return 'inconnue'; }
}
async function ecrireEtalon(releves) {
  const vs = await versionServeur();
  const commit = commitDuDepot();
  const date = new Date().toISOString().slice(0, 10);
  fs.mkdirSync(ETALON_DIR, { recursive: true });
  const fichiers = fs.readdirSync(releves).filter(n => n.endsWith('.releve.txt'));
  for (const n of fichiers) {
    fs.copyFileSync(path.join(releves, n), path.join(ETALON_DIR, n));
    const srcEnv = path.join(releves, n + '.enveloppe'), dstEnv = path.join(ETALON_DIR, n + '.enveloppe');
    let env = fs.existsSync(srcEnv) ? fs.readFileSync(srcEnv, 'utf8').replace(/\n+$/, '') : '';
    const lignes = env.split('\n').filter(l => !PROV.includes(l.split('\t')[0]));   // on ne duplique pas une provenance
    const vals = { 'provenance-jetable': 'oui', 'provenance-compte-neuf': 'oui', 'provenance-commit': commit, 'provenance-moteur': MOTEUR, 'provenance-version-serveur': vs, 'provenance-date': date };
    for (const k of PROV) lignes.push(k + '\t' + vals[k]);
    fs.writeFileSync(dstEnv, lignes.join('\n') + '\n');
  }
  console.log(`\n  ETALON ECRIT : ${sl(ETALON_DIR)} (${fichiers.length} releves) — provenance : jetable, compte neuf, commit ${commit.slice(0, 8)}, moteur ${MOTEUR}, serveur ${vs}, ${date}\n`);
}

(async () => {
  try {
    { const ds = verifierSysteme(M.moteur_passage); if (!ds.ok) stop(`REFUS DOMAINE : ${ds.motif}`); }   // (systeme, moteur) : moteur_passage (mysql|mysql8|postgresql) ; hors gel, la version 24.0.0 est garantie par la recette + verifiee par le passer relance
    verifierVcpp();
    fs.mkdirSync(BAC, { recursive: true });
    await resoudreOutils();
    await paquetDuMoteur();
    await monter();
    const releves = await recetteEtPassage();
    if (MODE === 'etalon') { await ecrireEtalon(releves); await arret(); process.exit(0); }
    // tiers
    console.log('\n== comparaison a l etalon (comparer-au-tiers) ==');
    const r = spawnSync(process.execPath, [DEPOT + '/cartographe/comparer-au-tiers.js', releves, ETALON_DIR], { encoding: 'utf8', cwd: DEPOT });
    process.stdout.write(r.stdout || ''); process.stdout.write(r.stderr || '');
    await arret();
    process.exit(r.status === 0 ? 0 : 1);
  } catch (e) { console.log('\n  ARRET — ' + (e.message || e)); await arret(); process.exit(1); }
})();
