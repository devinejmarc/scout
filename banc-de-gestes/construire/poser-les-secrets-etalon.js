#!/usr/bin/env node
'use strict';
// POSER LES SECRETS DE banc ET traql — À PARTIR DE RIEN, SANS QU'UN HUMAIN NE LES CHOISISSE NI NE LES TAPE.
// Mandat de Boss du 23 décembre 2026, tour 2 « correction après le test Lenovo » : comme sur le poste de Boss, un geste
// fabrique les mots de passe de banc et traql, les range au trousseau, et ne les affiche jamais. Le tiers ne tape que le
// mot de passe d'ADMINISTRATION de MariaDB (G3), en saisie masquée (un seul Read-Host).
//
//   node banc-de-gestes/construire/poser-les-secrets-etalon.js --declaration <json> [--hote <h>] [--port <n>]
//
// CE QU'IL FAIT, POUR banc ET traql :
//   1. GARDE DES JOURNAUX (bibliotheque/garde-journaux) : si general_log, log_bin, slow_query_log ou un module d'audit
//      est allumé, il REFUSE et dit comment l'éteindre — MESURÉ : MariaDB 12.3.2 écrit le mot de passe EN CLAIR dans
//      chacun (il ne touche aucun réglage du serveur).
//   2. tire un mot de passe LONG et ALÉATOIRE (32 caractères, > la longueur que jugerMdp exige) ;
//   3. le RANGE au trousseau par l'API de Windows (CredWrite), la VALEUR passée par STDIN : jamais une ligne de commande,
//      jamais un fichier, jamais une sortie. Hors de Windows : la variable de secours, nommée (CredWrite n'existe pas) ;
//   4. le RELIT par bibliotheque/lire-secret (CredRead) pour confirmer qu'il est rangé — sans l'afficher ;
//   5. REPRISE : si le compte existe déjà (le Lenovo, mots de passe courts), ALTER USER par le compte d'administration
//      le met au nouveau mot de passe — par un échappement du pilote, jamais dans une chaîne écrite ni affichée.
// LE MOT DE PASSE ne sort NULLE PART : ni sa valeur, ni sa longueur, ni son empreinte. Seuls sortent les comptes et « rangé ».
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const mysql = require('mysql2/promise');
const { lireSecret } = require('../../bibliotheque/lire-secret/lire-secret.js');
const { gardeJournaux, gardeSqlMode } = require('../../bibliotheque/journaux-du-serveur/journaux-du-serveur.js');

// SÉCURITÉ — incident « l'éclaireur voit tout », 26 décembre 2026 : aucune valeur (même tirée au hasard ici) ne doit sortir, pas
// même dans une erreur du moteur sur l'ALTER (son message natif porte le SQL). On caviarde tout secret avant le moindre affichage.
const SECRETS = [];
const caviarder = (m) => { let s = String(m == null ? '' : m); for (const v of SECRETS) if (v) s = s.split(v).join('***'); return s; };
const stop = (m) => { console.log(`ARRÊT — ${caviarder(m)}`); process.exit(1); };
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
// L'ALPHABET est ALPHANUMÉRIQUE PUR — aucun ' " \ ni aucun caractère que l'échappement SQL traite. PARADE (a) de K3
// (GHSA-f763-mv98-7rv9) : même sous NO_BACKSLASH_ESCAPES, un mot de passe tiré ici ne peut pas sortir de son littéral.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
if (/['"\\]/.test(ALPHABET)) { console.log("ARRÊT — l'alphabet du mot de passe contient un caractère dangereux pour l'échappement"); process.exit(1); }
const tirer = (n) => { const A = ALPHABET; let s = ''; while (s.length < n) for (const o of crypto.randomBytes(64)) { if (o < 248 && s.length < n) s += A[o % 62]; } return s; };

const D = (() => { try { return JSON.parse(fs.readFileSync(path.resolve(arg('declaration') || ''), 'utf8')); } catch (e) { return null; } })();
if (!D || !D.comptes) stop('usage : --declaration <json> [--hote <h>] [--port <n>] — la déclaration doit porter « comptes »');
const K = D.comptes;
const HOTE = arg('hote') || (D.base && D.base.hote) || '127.0.0.1';
const PORT = Number(arg('port') || (D.base && D.base.port) || 3306);
const MDP_ADMIN = process.env[K.createur.variable];
if (MDP_ADMIN === undefined || MDP_ADMIN === '') stop(`le mot de passe d'administration n'est pas donné : remplissez la variable ${K.createur.variable} (saisie masquée — un seul Read-Host, voir REJOUABLE-PAR-UN-TIERS.md)`);

// LE RANGEMENT AU TROUSSEAU PAR CredWrite — la VALEUR vient de STDIN, jamais d'un argument. Miroir de la lecture par
// CredRead de bibliotheque/lire-secret (même struct, même CharSet Unicode, même blob UTF-16). Cible et compte par
// variable d'environnement (ils ne sont pas des secrets), lus par PowerShell comme des données.
const PS_RANGER = `
$c = @"
using System;using System.Runtime.InteropServices;
public class W{[DllImport("advapi32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern bool CredWrite(ref C c,uint f);
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]public struct C{public uint F;public uint T2;public string TN;public string CM;public long LW;public uint BS;public IntPtr B;public uint P;public uint AC;public IntPtr A;public string TA;public string UN;}
public static bool E(string t,string u,string v){C c=new C();c.T2=1;c.TN=t;c.UN=u;c.P=2;byte[] b=System.Text.Encoding.Unicode.GetBytes(v);c.BS=(uint)b.Length;c.B=Marshal.AllocCoTaskMem(b.Length);Marshal.Copy(b,0,c.B,b.Length);bool ok=CredWrite(ref c,0);Marshal.FreeCoTaskMem(c.B);return ok;}}
"@
Add-Type -TypeDefinition $c -Language CSharp
$v = [Console]::In.ReadToEnd()
if([W]::E($env:TRAQL_POSER_CIBLE,$env:TRAQL_POSER_USER,$v)){ Write-Output 'OK' } else { Write-Output 'ECHEC' }`;

function ranger(cible, compte, valeur) {
  if (process.platform !== 'win32') {
    // CE GESTE EST POUR WINDOWS. CredWrite n'existe qu'ici. Hors de Windows, il ne range RIEN au trousseau, et il n'écrit NI
    // secret-tool (Linux) NI security (macOS) : ce n'est PAS implémenté, PAS mesuré — ne pas croire à un équivalent. Le
    // secret se donne alors par la VARIABLE, qui est ce que lireSecret lit hors de Windows (bibliotheque/lire-secret).
    const variable = cible === K.installation.cible ? K.installation.variable : K.lecture.variable;
    return { ok: false, horsWindows: true, ou: `CE GESTE EST POUR WINDOWS (CredWrite) : hors de Windows il ne range rien au trousseau et n'écrit ni secret-tool ni security. Donnez le secret de « ${compte} » par la variable ${variable} (ce que lireSecret lit hors de Windows), ou jouez ce geste sur Windows.` };
  }
  const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', PS_RANGER],
    { input: valeur, encoding: 'utf8', env: { ...process.env, TRAQL_POSER_CIBLE: String(cible), TRAQL_POSER_USER: String(compte) } }).trim();
  return { ok: out === 'OK', ou: out };
}

(async () => {
  let c;
  try { c = await mysql.createConnection({ host: HOTE, port: PORT, user: K.createur.compte, password: MDP_ADMIN, multipleStatements: false }); }
  catch (e) {
    if (e.code === 'AUTH_SWITCH_PLUGIN_ERROR') { const plug = (String(e.message || '').match(/unknown plugin ([^\s.]+)/) || [])[1]; stop(`le compte d'administration « ${K.createur.compte} » : mot de passe probablement faux, ou méthode d'identification non prise en charge${plug ? ` (${plug})` : ''} — sur ${HOTE}:${PORT}`); }
    stop(`le compte d'administration « ${K.createur.compte} » ne joint pas MariaDB sur ${HOTE}:${PORT} : ${e.code || e.message}`);
  }
  const g = await gardeJournaux(c);
  if (!g.ok) { console.log(g.message); await c.end(); process.exit(1); }
  const sm = await gardeSqlMode(c);   // K3 : NO_BACKSLASH_ESCAPES rend l'échappement de l'ALTER faux (GHSA-f763-mv98-7rv9)
  if (!sm.ok) { console.log(sm.message); await c.end(); process.exit(1); }

  const faits = [];
  for (const cpt of [K.installation, K.lecture]) {
    const valeur = tirer(32);
    SECRETS.push(valeur);   // dès lors, toute erreur affichée est caviardée (y compris celle de l'ALTER ci-dessous)
    const r = ranger(cpt.cible, cpt.compte, valeur);
    if (!r.ok) { await c.end(); stop(`le mot de passe de « ${cpt.compte} » n'a pas pu être rangé au trousseau (cible « ${cpt.cible} ») : ${r.ou}`); }
    const relu = lireSecret(cpt.cible, null);
    if (!relu.valeur) { await c.end(); stop(`le mot de passe de « ${cpt.compte} » a été rangé mais ne se relit pas (cible « ${cpt.cible} ») : rien n'est sûr`); }
    let ou = 'rangé au trousseau';
    for (const h of K.hotes) {
      const [[e]] = await c.query('SELECT COUNT(*) AS n FROM mysql.global_priv WHERE User = ? AND Host = ?', [cpt.compte, h]);
      if (Number(e.n) > 0) {
        try { await c.query(`ALTER USER '${cpt.compte}'@'${h}' IDENTIFIED BY ${c.escape(valeur)}`); }
        catch (err) { await c.end().catch(() => {}); stop(`le moteur a refusé l'ALTER du compte « ${cpt.compte} » : ${caviarder(err.sqlMessage || err.message)}`); }
        ou = 'rangé au trousseau, et le compte existant mis au nouveau mot de passe (ALTER USER)';
      }
    }
    faits.push(`${cpt.compte} : ${ou}`);
  }
  await c.end();
  console.log(`\n  VERT — les secrets de la base étalon sont posés sur ${HOTE}:${PORT}, sans qu'aucun ne soit tapé ni affiché :`);
  for (const f of faits) console.log(`    · ${f}`);
  console.log(`\n  Le seul mot de passe tapé par un humain est celui de l'administration (G3), masqué. « node banc-de-gestes/construire/creer-les-comptes-etalon.js » créera les comptes en lisant le trousseau.\n`);
})().catch((e) => stop(e && e.message ? e.message.split('\n')[0] : 'erreur'));
