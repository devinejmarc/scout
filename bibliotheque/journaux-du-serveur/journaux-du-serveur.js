'use strict';
// GARDE DES JOURNAUX — mandat de Boss du 23 décembre 2026, tour 2 du mandat « correction après le test Lenovo ».
//
// AVANT TOUTE REQUÊTE QUI PORTE UN MOT DE PASSE (CREATE/ALTER USER), on vérifie qu'aucun journal de MariaDB ne l'écrirait
// en clair sur le disque. MESURÉ le 23 décembre 2026 sur MariaDB 12.3.2 (instance montée à part, valeur d'essai) :
// general_log, slow_query_log ET le journal binaire écrivent TOUS la valeur EN CLAIR — aucun ne la masque. Donc si l'un
// est allumé, on REFUSE, on le NOMME, et on dit COMMENT l'éteindre — on ne l'éteint pas soi-même (ce geste ne touche
// aucun réglage du serveur). Le défaut du MSI de MariaDB est « tous éteints » (mesuré : general_log=0, log_bin=0,
// slow_query_log=0, aucun module d'audit) : la reprise d'un poste neuf passe.
//
// NE LIT NI N'ÉCRIT AUCUN SECRET : elle ne lit que l'état des journaux, par une connexion mysql2 déjà ouverte (en admin).
// PREND la connexion, REND { ok, allumes:[{nom, eteindre}], message }.
async function gardeJournaux(connexion) {
  const [[v]] = await connexion.query('SELECT @@global.general_log AS gl, @@global.log_bin AS lb, @@global.slow_query_log AS sl');
  const [au] = await connexion.query("SELECT plugin_name AS n FROM information_schema.plugins WHERE plugin_name LIKE '%audit%' AND plugin_status = 'ACTIVE'");
  const allumes = [];
  if (Number(v.gl)) allumes.push({ nom: 'general_log', eteindre: 'SET GLOBAL general_log = OFF; (à chaud)' });
  if (Number(v.sl)) allumes.push({ nom: 'slow_query_log', eteindre: 'SET GLOBAL slow_query_log = OFF; (à chaud)' });
  if (Number(v.lb)) allumes.push({ nom: 'log_bin (journal binaire)', eteindre: "redémarrer MariaDB sans « --log-bin » (ou avec « skip-log-bin » dans my.ini) — il ne s'éteint pas à chaud" });
  for (const a of au) allumes.push({ nom: `module d'audit « ${a.n} »`, eteindre: 'le configurer pour exclure les mots de passe, ou le décharger — selon sa documentation' });
  if (!allumes.length) return { ok: true, allumes: [] };
  const message = 'REFUS — un journal de MariaDB écrirait le mot de passe EN CLAIR sur le disque (mesuré, MariaDB 12.3.2). '
    + 'Éteignez-le(s), puis relancez :\n' + allumes.map(a => `  · ${a.nom} est allumé → ${a.eteindre}`).join('\n')
    + '\n  (ce geste ne touche aucun réglage du serveur.)';
  return { ok: false, allumes, message };
}

// GARDE DU sql_mode — mandat de Boss du 23 décembre 2026, tour 2 (K3, GHSA-f763-mv98-7rv9). Sous le mode NO_BACKSLASH_ESCAPES,
// l'échappement de mysql2 (<= 3.24.6) est FAUX : pour une valeur à apostrophe il produit « \' », que ce mode N'interprète PAS
// comme une apostrophe échappée — la valeur sort du littéral. C'est EXACTEMENT là que CREATE/ALTER USER met le mot de passe.
// MESURÉ le 23 décembre 2026 (instance 12.3.2 de test, valeurs d'essai) : avec NO_BACKSLASH_ESCAPES, creer-les-comptes tombe
// en ER_PARSE_ERROR (« 'banc\'@\'localhost\'' »). Notre parade (a) : l'alphabet du mot de passe généré EXCLUT ' " \, donc
// l'injection ne peut pas naître chez nous. Parade (b), ici : si le mode est posé, on REFUSE et on le NOMME, au lieu de laisser
// une erreur obscure. On ne change AUCUN réglage du serveur. PREND la connexion, REND { ok, message }.
async function gardeSqlMode(connexion) {
  const [[v]] = await connexion.query('SELECT @@session.sql_mode AS s, @@global.sql_mode AS g');
  const ou = [];
  if (/NO_BACKSLASH_ESCAPES/i.test(v.s || '')) ou.push('la session');
  if (/NO_BACKSLASH_ESCAPES/i.test(v.g || '')) ou.push('le serveur (@@global.sql_mode)');
  if (!ou.length) return { ok: true };
  const message = 'REFUS — NO_BACKSLASH_ESCAPES est actif sur ' + ou.join(' et ') + '. Sous ce mode, l\'échappement du pilote '
    + 'mysql2 (<= 3.24.6) est faux là où le mot de passe entre dans CREATE/ALTER USER (GHSA-f763-mv98-7rv9). '
    + 'Retirez NO_BACKSLASH_ESCAPES du sql_mode (SET GLOBAL sql_mode = ... sans lui, ou corrigez my.ini), puis relancez. '
    + '(ce geste ne touche aucun réglage du serveur.)';
  return { ok: false, message };
}
module.exports = { gardeJournaux, gardeSqlMode };
