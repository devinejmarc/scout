// CRÉER LE COMPTE DE LECTURE D'UN DOLIBARR EXISTANT — À PARTIR DE RIEN, SELECT SEUL. Mandat de Boss, 27 décembre 2026 (étape 5,
// « la recette du compte de lecture »). C'est le compte que passer-sur-mon-dolibarr.js lit (SELECT seul) sur la base du client.
//
//   node banc-de-gestes/construire/creer-compte-lecture.js --base <nom> --compte <compte> \
//        [--hote <h>] [--port <n>] [--cible <cible-trousseau>] [--variable <VARIABLE_ENV>] [--admin-variable <VARIABLE_ENV>] [--dire]
//
// UN SEUL VERBE (§0, règle 4) : elle crée UN compte, de LECTURE, SELECT seul sur la base nommée — aucun droit d'écriture, aucun
// droit global. Elle NE décide d'aucune portée métier : la base et le compte sont donnés. Famille MySQL/MariaDB (pilote mysql2,
// posé par npm ci), comme la recette étalon. PostgreSQL : voir la ligne équivalente dans la marche à suivre (GRANT SELECT par schéma).
//
// LES MOTS DE PASSE NE SORTENT JAMAIS, ET LE COMPTE DE LECTURE N'EST CHOISI PAR PERSONNE — mandat de Boss du 28 décembre 2026, après
// le test Lenovo. L'administration se donne par variable (saisie masquée). Le mot de passe du compte de lecture est TIRÉ AU HASARD
// (32 caractères alphanumériques) et RANGÉ au trousseau (CredWrite, valeur par STDIN) ; passer-sur-mon-dolibarr le relit par CredRead,
// sans qu'il soit tapé ni affiché. Repli : si la variable est remplie (intégration continue, banc), on l'emploie. Aucun mot de passe
// n'est imprimé ni journalisé : toute erreur du moteur (qui peut porter le SQL, donc le mot de passe) est CAVIARDÉE avant affichage.
// Les gardes du journal et du sql_mode sont les mêmes que la recette étalon.
'use strict';
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { lireSecret } = require('../../bibliotheque/lire-secret/lire-secret.js');
const { gardeJournaux, gardeSqlMode } = require('../../bibliotheque/journaux-du-serveur/journaux-du-serveur.js');

// LES FORMES D'ÉCRITURE (identique à creer-les-comptes-etalon.js) : un compte de lecture n'en porte AUCUNE.
const ECRITURE = ['INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'INDEX', 'CREATE TEMPORARY TABLES',
  'LOCK TABLES', 'CREATE VIEW', 'CREATE ROUTINE', 'ALTER ROUTINE', 'EXECUTE', 'EVENT', 'TRIGGER', 'REFERENCES',
  'CREATE TABLESPACE', 'GRANT OPTION'];

// ── LE PLAN SQL, fonction pure (testée par le banc) : DROP puis CREATE puis GRANT SELECT sur `base`.* — jamais « ON *.* ».
function planSQL(escape, { compte, base, hotes }) {
  const out = [];
  for (const h of hotes) {
    out.push(`DROP USER IF EXISTS '${compte}'@'${h}'`);
    out.push(`CREATE USER '${compte}'@'${h}' IDENTIFIED BY ${escape()}`);
    out.push('GRANT SELECT ON `' + base + '`.* TO ' + `'${compte}'@'${h}'`);
  }
  return out;
}
// ── LE VERDICT DES DROITS, fonction pure (testée par le banc) : refuse tout droit global (hors USAGE), toute écriture, et exige SELECT seul.
function verdictDroits(globaux, schema) {
  const msgs = []; let faux = 0;
  const glob = (globaux || []).filter(p => p !== 'USAGE');
  if (glob.length) { msgs.push(`porte un droit GLOBAL : ${glob.join(', ')}`); faux++; }
  const ecr = (schema || []).filter(p => ECRITURE.includes(p));
  if (ecr.length) { msgs.push(`porte un droit d'ÉCRITURE : ${ecr.join(', ')}`); faux++; }
  if (!(schema || []).includes('SELECT')) { msgs.push('n\'a pas le droit SELECT'); faux++; }
  if ((schema || []).some(p => p !== 'SELECT')) { msgs.push(`porte autre chose que SELECT sur la portée : ${(schema || []).join(', ')}`); faux++; }
  return { faux, msgs };
}

module.exports = { planSQL, verdictDroits, ECRITURE };

if (require.main === module) {
  const mysql = require('mysql2/promise');
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null; };
  const SECRETS = [];
  const caviarder = (m) => { let s = String(m == null ? '' : m); for (const v of SECRETS) if (v) s = s.split(v).join('***'); return s; };
  function stop(m) { console.log(`\n  ARRÊT — ${caviarder(m)}\n`); process.exit(1); }

  const BASE = arg('base'), COMPTE = arg('compte');
  if (!BASE || !COMPTE) stop('usage : --base <nom> --compte <compte> [--hote <h>] [--port <n>] [--cible <c>] [--variable <V>] [--admin-variable <V>] [--dire]');
  const HOTE = arg('hote') || '127.0.0.1';
  const PORT = Number(arg('port') || 3306);
  const CIBLE = arg('cible') || 'TraQL-mon-dolibarr';
  const VARIABLE = arg('variable') || 'TRAQL_MDP_MON_DOLIBARR';
  const ADMIN_VAR = arg('admin-variable') || 'TRAQL_MDP_ADMIN';
  const HOTES = ['localhost', '127.0.0.1'];   // le compte est créé pour les deux chemins locaux (Dolibarr se connecte tantôt par l'un, tantôt par l'autre)

  // --dire : le plan SQL, sans connexion, sans secret (mot de passe « **** »). Prouve que le mot de passe n'apparaît jamais nu.
  if (process.argv.indexOf('--dire') > 0) {
    console.log(`\n  « --dire » : ce que creer-compte-lecture.js POSERAIT sur ${HOTE}:${PORT} pour « ${COMPTE} » sur « ${BASE} » (rien n'est posé) —\n`);
    for (const s of planSQL(() => "'****'", { compte: COMPTE, base: BASE, hotes: HOTES })) console.log(`    ${s};`);
    console.log(`\n  puis FLUSH PRIVILEGES, puis relecture par information_schema : « ${COMPTE} » doit n'avoir que SELECT (aucune de ${ECRITURE.length} formes d'écriture) et aucun droit global.\n`);
    process.exit(0);
  }

  // LE MOT DE PASSE DU COMPTE DE LECTURE N'EST PLUS CHOISI PAR PERSONNE — mandat de Boss du 28 décembre 2026, après le test Lenovo :
  // un humain choisit des mots, et un mot de passe fait de mots peut apparaître dans un chemin de fichier de htdocs (69 chemins mesurés
  // le 28 décembre), que la garde de passer-l-eclaireur refuse À BON DROIT. On le TIRE AU HASARD, 32 caractères alphanumériques (comme
  // poser-les-secrets-etalon), et on le RANGE au trousseau (CredWrite, valeur par STDIN, jamais en argument) ; passer-sur-mon-dolibarr le
  // relit par CredRead sans qu'il soit tapé ni affiché. REPLI : si la variable est remplie (intégration continue, banc), on l'emploie —
  // mais la marche à suivre du tiers ne la remplit plus (le geste 2 a disparu).
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';   // ni ' " \ : rien que l'échappement SQL traite (parade K3)
  const tirer = (n) => { let s = ''; while (s.length < n) for (const o of crypto.randomBytes(64)) { if (o < 248 && s.length < n) s += ALPHABET[o % 62]; } return s; };
  // CredWrite, VALEUR PAR STDIN (jamais en argument), cible/compte par variable d'environnement — miroir de poser-les-secrets-etalon.js.
  const PS_RANGER = `
$c = @"
using System;using System.Runtime.InteropServices;
public class W{[DllImport("advapi32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern bool CredWrite(ref C c,uint f);
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]public struct C{public uint F;public uint T2;public string TN;public string CM;public long LW;public uint BS;public IntPtr B;public uint P;public uint AC;public IntPtr A;public string TA;public string UN;}
public static bool E(string t,string u,string v){C c=new C();c.T2=1;c.TN=t;c.UN=u;c.P=2;byte[] b=System.Text.Encoding.Unicode.GetBytes(v);c.BS=(uint)b.Length;c.B=Marshal.AllocCoTaskMem(b.Length);Marshal.Copy(b,0,c.B,b.Length);bool ok=CredWrite(ref c,0);Marshal.FreeCoTaskMem(c.B);return ok;}}
"@
Add-Type -TypeDefinition $c -Language CSharp
$v = [Console]::In.ReadToEnd()
if([W]::E($env:TRAQL_RANGER_CIBLE,$env:TRAQL_RANGER_USER,$v)){ Write-Output 'OK' } else { Write-Output 'ECHEC' }`;
  const ranger = (cible, compte, valeur) => {
    if (process.platform !== 'win32') return { ok: false, horsWindows: true, ou: `ce geste a besoin de Windows (CredWrite) pour ranger le mot de passe tiré au hasard. Hors de Windows, donnez-le par la variable ${VARIABLE} (ce que lireSecret lit alors), ou jouez ce geste sur Windows.` };
    try { const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', PS_RANGER], { input: valeur, encoding: 'utf8', env: { ...process.env, TRAQL_RANGER_CIBLE: String(cible), TRAQL_RANGER_USER: String(compte) } }).trim(); return { ok: out === 'OK', ou: out }; }
    catch (e) { return { ok: false, ou: (e.code || '') + ' ' + String(e.message).slice(0, 120) }; }
  };

  const admin = process.env[ADMIN_VAR];
  if (admin === undefined || admin === '') stop(`le mot de passe d'administration n'est pas donné : remplissez la variable ${ADMIN_VAR} (saisie masquée — voir la marche à suivre)`);
  const envPw = process.env[VARIABLE];
  const MDP_TIRE = !(envPw !== undefined && envPw !== '');
  const MDP = MDP_TIRE ? tirer(32) : envPw;
  SECRETS.push(admin, MDP);

  (async () => {
    let c;
    try { c = await mysql.createConnection({ host: HOTE, port: PORT, user: 'root', password: admin, multipleStatements: false }); }
    catch (e) {
      if (e.code === 'AUTH_SWITCH_PLUGIN_ERROR') { const plug = (String(e.message || '').match(/unknown plugin ([^\s.]+)/) || [])[1]; stop(`le compte d'administration : mot de passe probablement faux, ou méthode d'identification non prise en charge${plug ? ` (${plug})` : ''} — sur l'hôte/le port indiqués`); }
      stop(`le compte d'administration ne joint pas le serveur (hôte/port indiqués) : ${e.code || e.message}`);
    }
    const gj = await gardeJournaux(c); if (!gj.ok) { console.log(gj.message); await c.end(); process.exit(1); }
    const sm = await gardeSqlMode(c); if (!sm.ok) { console.log(sm.message); await c.end(); process.exit(1); }

    for (const s of planSQL(() => c.escape(MDP), { compte: COMPTE, base: BASE, hotes: HOTES })) {
      try { await c.query(s); } catch (e) { await c.end().catch(() => {}); stop(`le moteur a refusé une instruction (${caviarder(e.code || '')}) : ${caviarder(e.sqlMessage || e.message)}`); }
    }
    await c.query('FLUSH PRIVILEGES');

    let faux = 0;
    for (const h of HOTES) {
      const grantee = `'${COMPTE}'@'${h}'`;
      const [glob] = await c.query('SELECT PRIVILEGE_TYPE AS p FROM information_schema.USER_PRIVILEGES WHERE GRANTEE = ?', [grantee]);
      const [sch] = await c.query('SELECT DISTINCT PRIVILEGE_TYPE AS p FROM information_schema.SCHEMA_PRIVILEGES WHERE GRANTEE = ?', [grantee]);
      const v = verdictDroits(glob.map(r => r.p), sch.map(r => r.p));
      for (const m of v.msgs) console.log(`  ROUGE : le compte de lecture ${m}`);
      faux += v.faux;
    }
    await c.end();
    if (faux) { console.log(`\n  ARRÊT — ${faux} droit(s) en écart : le compte n'est pas un compte de lecture pur.\n`); process.exit(1); }
    // RANGER LE MOT DE PASSE TIRÉ — jamais affiché, jamais en argument (CredWrite, valeur par STDIN). passer-sur-mon-dolibarr le
    // relira par bibliotheque/lire-secret (CredRead). Repli variable : rien à ranger, passer lira la variable (lireSecret).
    let ouMdp;
    if (MDP_TIRE) {
      const r = ranger(CIBLE, COMPTE, MDP);
      if (!r.ok) { console.log(`\n  ARRÊT — le mot de passe tiré pour le compte de lecture n'a pas pu être rangé au trousseau (cible « ${CIBLE} ») : ${caviarder(r.ou)}\n`); process.exit(1); }
      const relu = lireSecret(CIBLE, null);
      if (!relu.valeur) { console.log(`\n  ARRÊT — le mot de passe du compte de lecture a été rangé mais ne se relit pas (cible « ${CIBLE} ») : rien n'est sûr\n`); process.exit(1); }
      ouMdp = `tiré au hasard (32 caractères) et rangé au trousseau (cible « ${CIBLE} »), jamais tapé ni affiché`;
    } else {
      ouMdp = `lu de la variable ${VARIABLE} (repli : intégration continue / banc)`;
    }
    console.log(`\n  VERT — le compte de lecture est créé, à partir de rien :`);
    console.log(`    · SELECT seul sur la base indiquée, pour les deux chemins locaux ; AUCUN droit d'écriture, AUCUN droit global (relu par information_schema).`);
    console.log(`    · mot de passe : ${ouMdp}.\n`);
    process.exit(0);
  })().catch(e => { console.log(`\n  ARRÊT — ${caviarder((e.code || '') + ' ' + String(e.message)).slice(0, 300)}\n`); process.exit(1); });
}
