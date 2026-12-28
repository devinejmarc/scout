// CRÉER LES DEUX COMPTES DE LA BASE ÉTALON — À PARTIR DE RIEN. Mandat BM de Boss, 20 décembre 2026 (point 1).
//
//   node banc-de-gestes/construire/creer-les-comptes-etalon.js --declaration <json> [--hote <h>] [--port <n>]
//
// POURQUOI ELLE EXISTE. La recette de G9 (installer-la-base-etalon.js) SUPPOSAIT les comptes « banc » et « traql »
// présents. Sur le poste de fabrication ils l'étaient depuis novembre 2026 ; sur une machine neuve, G9 tombait
// (« la base a refusé la connexion »). Cette pièce les crée, avec EXACTEMENT les droits que la déclaration nomme,
// lus là et nulle part ailleurs (base-etalon-24.0.0.json, « comptes ») : le compte d'installation a tous les droits
// sur « test_traql_bac_% » et AUCUN droit global ; le compte de lecture a SELECT SEUL — aucun droit d'écriture.
//
// LES MOTS DE PASSE NE SONT PAS DANS UN FICHIER, NI DANS LE TROUSSEAU. Les trois (le compte d'administration qui crée,
// et les deux comptes créés) se donnent par VARIABLE D'ENVIRONNEMENT, que le tiers remplit par une saisie masquée
// (voir REJOUABLE-PAR-UN-TIERS.md). Cette pièce ne lit PAS le trousseau : un mot de passe qu'on POSE est celui que
// l'opérateur a choisi, pas celui qu'une machine garde déjà. Aucun mot de passe n'est imprimé, ni journalisé.
//
// ELLE NE DÉCIDE DE RIEN D'AUTRE. Elle crée, elle dote de droits, puis elle RELIT les droits par information_schema
// (jamais SHOW GRANTS, jamais l'empreinte d'un mot de passe) et refuse, en le nommant, si le compte de lecture porte
// le moindre droit d'écriture ou un droit global, ou si le compte d'installation porte un droit global.
'use strict';
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');   // posé par G6 (npm ci) à la racine du dépôt, comme pour installer-la-base-etalon.js
const { lireSecret } = require('../../bibliotheque/lire-secret/lire-secret.js');
const { gardeJournaux, gardeSqlMode } = require('../../bibliotheque/journaux-du-serveur/journaux-du-serveur.js');

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
// SÉCURITÉ — incident « l'éclaireur voit tout », 26 décembre 2026 : AUCUN mot de passe ne doit sortir, même dans une erreur
// du moteur. Un ER_PARSE_ERROR sur « CREATE/ALTER … IDENTIFIED BY '…' » renvoie le SQL ENTIER, mot de passe compris (payé :
// la DDL « CREATE OR REPLACE USER », de MariaDB, refusée par MySQL 8.4, a fait recracher la valeur de banc). On caviarde toute
// valeur secrète dans TOUT texte affiché ou journalisé. SECRETS se remplit dès que les mots de passe sont lus (plus bas) ;
// avant, il est vide et caviarder ne touche rien.
const SECRETS = [];
const caviarder = (m) => { let s = String(m == null ? '' : m); for (const v of SECRETS) if (v) s = s.split(v).join('***'); return s; };
function stop(m) { console.log(`\n  ARRÊT — ${caviarder(m)}\n`); process.exit(1); }

const DECL = arg('declaration');
if (!DECL) stop('usage : --declaration <json> [--hote <h>] [--port <n>]');
let D; try { D = JSON.parse(fs.readFileSync(DECL, 'utf8')); } catch (e) { stop(`la déclaration ne se lit pas : ${e.message}`); }
const K = D.comptes || {};
if (!K.sur || !Array.isArray(K.hotes) || !K.createur || !K.installation || !K.lecture) {
  stop('la déclaration ne porte pas « comptes.sur », « comptes.hotes », « comptes.createur », « comptes.installation » et « comptes.lecture »');
}
const HOTE = arg('hote') || (D.base && D.base.hote) || '127.0.0.1';
const PORT = Number(arg('port') || (D.base && D.base.port) || 3306);

// L'ADMINISTRATION SE DONNE PAR LA VARIABLE — c'est le SEUL mot de passe tapé par un humain (G3), en saisie masquée.
// banc ET traql, eux, se LISENT AU TROUSSEAU — 23 décembre 2026, décision de Boss : un geste (poser-les-secrets-etalon.js)
// les a fabriqués et rangés, sans qu'un humain ne les choisisse ni ne les tape ; la variable reste en secours. lireSecret
// lit le trousseau d'abord, la variable ensuite. (Avant ce jour, les trois venaient de la variable.)
function duEnv(variable, quoi) {
  const v = process.env[variable];
  if (v === undefined || v === '') stop(`le mot de passe ${quoi} n'est pas donné : remplissez la variable ${variable} (saisie masquée — voir REJOUABLE-PAR-UN-TIERS.md)`);
  return v;
}
function duTrousseauOuVariable(cpt, quoi) {
  const r = lireSecret(cpt.cible, cpt.variable);
  if (!r || !r.valeur) stop(`le mot de passe ${quoi} ne se lit ni au trousseau (cible « ${cpt.cible} ») ni à la variable ${cpt.variable} : posez-le d'abord avec « node banc-de-gestes/construire/poser-les-secrets-etalon.js »`);
  return r.valeur;
}
// D11 (23 décembre 2026) : banc et traql servent ici POUR LA PREMIÈRE FOIS (CREATE OR REPLACE). Un mot de passe trop court
// ou trop banal est refusé AVANT toute création — catégorie seule, jamais le compte ni la valeur. Même règle, même liste
// qu'installer-la-base-etalon.js. Le geste tire 32 caractères aléatoires : il passe.
const LONGUEUR_MINI = 12;
const BANALS = new Set(['password', 'passw0rd', 'motdepasse', 'admin', 'administrateur', 'root', 'dolibarr', 'mariadb', 'mysql', 'secret', 'changeme', '123456', '12345678', '123456789', 'azerty', 'qwerty', 'azertyuiop']);
const jugerMdp = (v) => { if (!v || v.length < LONGUEUR_MINI) return 'trop court'; if (BANALS.has(String(v).toLowerCase()) || new Set(String(v)).size < 4) return 'trop banal'; return null; };
const MDP_RACINE = duEnv(K.createur.variable, `du compte d'administration « ${K.createur.compte} »`);
const COMPTES = [
  { role: 'installation', compte: K.installation.compte, mdp: duTrousseauOuVariable(K.installation, `du compte « ${K.installation.compte} »`), droits: K.installation.droits, globalInterdit: true, ecritureInterdite: false },
  { role: 'lecture', compte: K.lecture.compte, mdp: duTrousseauOuVariable(K.lecture, `du compte « ${K.lecture.compte} »`), droits: K.lecture.droits, globalInterdit: true, ecritureInterdite: true },
];
SECRETS.push(MDP_RACINE, ...COMPTES.map(c => c.mdp));   // dès lors, toute erreur affichée est caviardée

const ECRITURE = ['INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'INDEX', 'CREATE TEMPORARY TABLES',
  'LOCK TABLES', 'CREATE VIEW', 'CREATE ROUTINE', 'ALTER ROUTINE', 'EXECUTE', 'EVENT', 'TRIGGER', 'REFERENCES',
  'CREATE TABLESPACE', 'GRANT OPTION'];

// LE PLAN SQL — construit une fois, joué par la connexion, ou imprimé par « --dire » (sans rien poser, le mot de passe
// masqué) : c'est ce que le banc éprouve, et ce que l'opérateur peut relire avant de créer. « ON *.* » n'y figure jamais.
function planSQL(escape) {
  const out = [];
  for (const cpt of COMPTES) for (const h of K.hotes) {
    // D13 (« l'éclaireur voit tout », 26 décembre 2026) : « CREATE OR REPLACE USER » est de MariaDB ; MySQL 8.4 le refuse (ER_PARSE_ERROR).
    // La paire « DROP USER IF EXISTS » puis « CREATE USER » a le même sens (à partir de rien, même si un essai a laissé le compte) et vaut
    // pour les deux moteurs. Le DROP ne porte aucun mot de passe (sûr au journal) ; le CREATE en porte un, et la garde du journal (plus bas) le couvre.
    out.push({ sql: `DROP USER IF EXISTS '${cpt.compte}'@'${h}'`, compte: cpt.compte, hote: h });
    out.push({ sql: `CREATE USER '${cpt.compte}'@'${h}' IDENTIFIED BY ${escape(cpt.mdp)}`, compte: cpt.compte, hote: h });
    out.push({ sql: `GRANT ${cpt.droits} ON \`${K.sur}\`.* TO '${cpt.compte}'@'${h}'`, compte: cpt.compte, hote: h });
  }
  return out;
}

if (process.argv.indexOf('--dire') > 0) {
  // SANS CONNEXION, SANS SECRET : le mot de passe est remplacé par « **** ». Prouve aussi que la pièce lit les mots de
  // passe par la variable (ils sont exigés ci-dessus) et jamais par le trousseau.
  console.log(`\n  « --dire » : ce que creer-les-comptes-etalon.js POSERAIT sur ${HOTE}:${PORT} (rien n'est posé) —\n`);
  for (const s of planSQL(() => "'****'")) console.log(`    ${s.sql};`);
  console.log(`\n  puis FLUSH PRIVILEGES, puis relecture par information_schema : « ${K.lecture.compte} » doit n'avoir que SELECT (aucune de ${ECRITURE.length} formes d'écriture) et aucun droit global ; « ${K.installation.compte} » aucun droit global.\n`);
  process.exit(0);
}

(async () => {
  let c;
  try {
    c = await mysql.createConnection({ host: HOTE, port: PORT, user: K.createur.compte, password: MDP_RACINE, multipleStatements: false });
  } catch (e) {
    // D10 (23 décembre 2026) : un mot de passe faux/vide sur un compte à chaîne « mysql_native_password OR gssapi » (le défaut du
    // MSI MariaDB sous Windows) fait basculer le serveur vers gssapi ; mysql2 n'a pas ce plugin et rend AUTH_SWITCH_PLUGIN_ERROR
    // au lieu d'« accès refusé ». On le traduit, et on nomme le plugin que mysql2 tire de son message natif (« unknown plugin <nom> »).
    if (e.code === 'AUTH_SWITCH_PLUGIN_ERROR') {
      const plug = (String(e.message || '').match(/unknown plugin ([^\s.]+)/) || [])[1];
      stop(`le compte d'administration « ${K.createur.compte} » : mot de passe probablement faux, ou méthode d'identification non prise en charge${plug ? ` (${plug})` : ''} — sur ${HOTE}:${PORT}`);
    }
    stop(`le compte d'administration « ${K.createur.compte} » ne joint pas MariaDB sur ${HOTE}:${PORT} : ${e.code || e.message}`);
  }

  // D11 (23 décembre 2026) : avant toute requête qui porte un mot de passe (le CREATE OR REPLACE ci-dessous), aucun journal
  // de MariaDB ne doit l'écrire — sinon on refuse, on le nomme, on dit comment l'éteindre (mesuré : general_log, slow et
  // binaire écrivent la valeur en clair). Puis on refuse un mot de passe trop court/banal, catégorie seule, jamais la valeur.
  const gj = await gardeJournaux(c);
  if (!gj.ok) { console.log(gj.message); await c.end(); process.exit(1); }
  const sm = await gardeSqlMode(c);   // K3 (GHSA-f763-mv98-7rv9) : sous NO_BACKSLASH_ESCAPES l'échappement du CREATE/ALTER est faux — refus clair au lieu d'un ER_PARSE_ERROR obscur
  if (!sm.ok) { console.log(sm.message); await c.end(); process.exit(1); }
  for (const cpt of COMPTES) { const m = jugerMdp(cpt.mdp); if (m) { await c.end(); stop(`un mot de passe choisi est ${m} : il faut au moins ${LONGUEUR_MINI} caractères, et pas un mot courant`); } }

  // DROP USER IF EXISTS puis CREATE USER (à partir de rien, même si un essai a laissé le compte), puis GRANT sur la portée
  // déclarée SEULEMENT — jamais « ON *.* ». Le mot de passe est échappé (escape), jamais interpolé nu ; et si le moteur
  // refuse l'instruction, son message (qui porte le SQL) est caviardé avant d'être dit — aucune trace du secret.
  for (const s of planSQL((v) => c.escape(v))) {
    try { await c.query(s.sql); }
    catch (e) {
      await c.end().catch(() => {});
      // le message natif du moteur porte le SQL refusé, donc le mot de passe : caviardé AVANT tout affichage.
      stop(`le moteur a refusé une instruction de création de compte (${caviarder(e.code || '')}) : ${caviarder(e.sqlMessage || e.message)}`);
    }
  }
  const dit = COMPTES.map(cpt => `${cpt.compte} : créé pour ${K.hotes.join(', ')} ; ${cpt.droits} sur ${K.sur.replace(/\\/g, '')}`);
  await c.query('FLUSH PRIVILEGES');

  // ── RELECTURE DES DROITS, PAR information_schema. Un compte de lecture qui porterait un droit d'écriture, ou l'un
  // des deux un droit global autre que USAGE, fait tomber cette pièce : le geste est faux, on ne le dit pas réussi.
  let faux = 0;
  for (const cpt of COMPTES) {
    for (const h of K.hotes) {
      const grantee = `'${cpt.compte}'@'${h}'`;
      const [glob] = await c.query('SELECT PRIVILEGE_TYPE AS p FROM information_schema.USER_PRIVILEGES WHERE GRANTEE = ?', [grantee]);
      const globaux = glob.map(r => r.p).filter(p => p !== 'USAGE');
      if (cpt.globalInterdit && globaux.length) { console.log(`  ROUGE : ${grantee} porte un droit GLOBAL : ${globaux.join(', ')}`); faux++; }
      const [sch] = await c.query('SELECT DISTINCT PRIVILEGE_TYPE AS p FROM information_schema.SCHEMA_PRIVILEGES WHERE GRANTEE = ?', [grantee]);
      const schema = sch.map(r => r.p);
      if (cpt.ecritureInterdite) {
        const ecr = schema.filter(p => ECRITURE.includes(p));
        if (ecr.length) { console.log(`  ROUGE : ${grantee} porte un droit d'ÉCRITURE : ${ecr.join(', ')}`); faux++; }
        if (!schema.includes('SELECT')) { console.log(`  ROUGE : ${grantee} n'a pas le droit SELECT`); faux++; }
        if (schema.some(p => p !== 'SELECT')) { console.log(`  ROUGE : ${grantee} porte autre chose que SELECT sur la portée : ${schema.join(', ')}`); faux++; }
      } else {
        if (!schema.includes('CREATE') || !schema.includes('SELECT')) { console.log(`  ROUGE : ${grantee} n'a pas tous les droits attendus sur la portée : ${schema.join(', ')}`); faux++; }
      }
    }
  }
  await c.end();

  if (faux) { console.log(`\n  ARRÊT — ${faux} droit(s) en écart : les comptes ne sont pas ceux que la déclaration demande.\n`); process.exit(1); }
  console.log(`\n  VERT — les deux comptes de la base étalon sont créés, à partir de rien, sur ${HOTE}:${PORT} :`);
  for (const l of dit) console.log(`    · ${l}`);
  console.log(`    · ${K.lecture.compte} : AUCUN droit d'écriture, AUCUN droit global (relu par information_schema).`);
  console.log(`    · ${K.installation.compte} : AUCUN droit global (relu par information_schema).\n`);
  process.exit(0);
})().catch(e => { console.log(`\n  ARRÊT — ${caviarder((e.code || '') + ' ' + String(e.message)).slice(0, 300)}\n`); process.exit(1); });
