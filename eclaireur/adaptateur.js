// L'ÉCLAIREUR — L'ADAPTATEUR DU MOTEUR DE BASE : MariaDB (et MySQL, que l'atelier sert sous le même nom). 13 décembre 2026, mandat W de
// Boss (« l'alimentation sort du moteur ») : « tout ce qui suppose MariaDB va dans un seul adaptateur : pilote, requêtes du catalogue,
// variables, droits, syntaxe, et une table qui traduit les codes d'erreur du moteur en états ». instructions.js ne parle plus qu'à lui.
//
// CE QU'IL PORTE, ET RIEN D'AUTRE : des noms, des formes et des requêtes. Il n'ouvre aucune connexion et ne charge aucun pilote — règle de
// Boss du 12 novembre 2026, tenue par gardes/garde-sans-secret.js : l'éclaireur ne touche ni au moteur de transport, ni au trousseau.
// LE PILOTE SE DÉCLARE ICI (« PILOTE ») : c'est le type que l'appelant — le rack, le passeur des étalons — donne à son moteur de transport
// (bibliotheque/moteur/moteur.js) pour ouvrir la connexion qu'il remet ensuite à l'éclaireur (« executer »).
//
// CE QU'IL NE SAIT PAS : le logiciel du client. Aucun nom de table, de colonne ou de réglage d'un logiciel ; ils arrivent par la carte.
// Chaque requête rendue ici est, mot pour mot, celle que instructions.js fabriquait avant le mandat W : eclaireur/banc-instructions.js
// les compare au texte près.

'use strict';

// LE MOTEUR QUE LES CARTES DÉCLARENT (« moteur.type ») ET QUE L'ATELIER SERT, ET LE PILOTE DE L'APPELANT
const NOM = 'mysql';
const PILOTE = 'mysql';

// LA TABLE DES ÉTATS — ce que le moteur répond quand il ne rend pas de lignes, mesuré le 12 novembre 2026 au soir, compte traql :
//   « fermé » ...... le droit refusé : ER_TABLEACCESS_DENIED_ERROR (mysql.user, sys.sys_config, performance_schema.threads, et une table
//                    qui n'existe pas dans une base que le compte ne lit pas) ;
//   « ouvert 0 » ... l'endroit absent : ER_NO_SUCH_TABLE (une table), ER_BAD_FIELD_ERROR (une colonne) — « ouvert », avec le compte de ce qui
//                    n'existe pas (10 décembre 2026).
// TOUT AUTRE CODE N'A PAS D'ÉTAT : instructions.js le dit « aucun des deux mots », et la carte s'arrête.
const ETATS = Object.freeze({ ER_TABLEACCESS_DENIED_ERROR: 'fermé', ER_NO_SUCH_TABLE: 'ouvert 0', ER_BAD_FIELD_ERROR: 'ouvert 0' });
const etatDuCode = (code) => (Object.prototype.hasOwnProperty.call(ETATS, code) ? ETATS[code] : null);

// LES FORMES PROPRES AU MOTEUR, que le jeu exporte pour le compositeur de l'atelier
const FORMES = {
  privilege: /^[A-Z]{1,20}( [A-Z]{1,20}){0,2}$/, // un privilège du moteur, d'un à trois mots — 26 novembre 2026 : le moteur en
                                                 // nomme un de trois mots, qui montre les procédures (mesuré : MariaDB 12.3.2)
  variable: /^[a-z_]{1,64}$/,                    // une variable du serveur
  code_table_absente: /^[A-Z_]{1,64}$/,          // le code que la carte déclare pour une table absente : le nom symbolique du pilote (mandat Z :
                                                 // il était écrit dans cartographe/composer-carte.js)
};
const PORTEES = ['global', 'session'];          // les deux portées d'une variable du serveur
const CHAMPS_SCHEMA = { jeu_de_caracteres: 'DEFAULT_CHARACTER_SET_NAME', collation: 'DEFAULT_COLLATION_NAME' };

// LES VUES DU CATALOGUE NE S'ÉCRIVENT PLUS ICI — 15 décembre 2026, mandat AV de Boss, pose 4 du plan AR : « ce qui appartient au moteur de base
// vit dans la déclaration du moteur, sourcée par son rayon de l'entrepôt ; l'adaptateur la lit au lieu de l'écrire ». Chaque vue — son nom
// dans le catalogue, sa source, son étiquette, sa preuve — est dans moteurs/mysql.json, à côté de cette pièce, qui voyage avec elle ; son
// numéro, un savoir de la perfo, n'y est plus depuis le mandat AZ (16 décembre 2026) ; ici, une vue se nomme par sa clé (« vue('tables') »). Chaque requête est, octet pour octet, celle d'avant : relevé avant et
// après par le mandat AV. Une clé que la déclaration ne porte pas arrête l'éclaireur : au chargement pour le catalogue et les
// privilèges, que cette pièce compose en se chargeant ; à l'appel pour les autres.
const DECLARATION = require('./moteurs/mysql.json');
const VUES = Object.freeze(Object.fromEntries(DECLARATION.vues.map((v) => [v.cle, `${DECLARATION.schema}.${v.nom}`])));
const vue = (cle) => { if (!Object.prototype.hasOwnProperty.call(VUES, cle)) throw new Error(`la vue « ${cle} » n'est pas dans la déclaration du moteur (moteurs/mysql.json)`); return VUES[cle]; };

// ── LE CATALOGUE : huit lectures, et pas une de plus. Chacune dit ce qu'elle compte et par quoi.
const CATALOGUE = {
  'tables:aucun': { ligne: [], sql: `SELECT COUNT(*) AS n FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'` },
  'vues:aucun': { ligne: [], sql: `SELECT COUNT(*) AS n FROM ${vue('vues')} WHERE TABLE_SCHEMA = DATABASE()` },
  'colonnes:table': { ligne: [['table', 'nom']], sql: `SELECT TABLE_NAME AS g1, COUNT(*) AS n FROM ${vue('colonnes')} WHERE TABLE_SCHEMA = DATABASE() GROUP BY TABLE_NAME` },
  // les colonnes comptées PAR TYPE, par table — 12 novembre 2026 au soir : le nom du type que le catalogue donne
  // (DATA_TYPE), jamais celui d'une colonne
  'colonnes:table_et_type': { ligne: [['table', 'nom'], ['type', 'nom']], sql: `SELECT TABLE_NAME AS g1, DATA_TYPE AS g2, COUNT(*) AS n FROM ${vue('colonnes')} WHERE TABLE_SCHEMA = DATABASE() GROUP BY TABLE_NAME, DATA_TYPE` },
  // un index par table, POUR TOUTES LES TABLES : une table sans index rend 0, pas l'absence de ligne
  'index:table': { ligne: [['table', 'nom']], sql: `SELECT t.TABLE_NAME AS g1, COUNT(DISTINCT s.INDEX_NAME) AS n FROM ${vue('tables')} t LEFT JOIN ${vue('index')} s ON s.TABLE_SCHEMA = t.TABLE_SCHEMA AND s.TABLE_NAME = t.TABLE_NAME WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE' GROUP BY t.TABLE_NAME` },
  'triggers:table': { ligne: [['table', 'nom']], sql: `SELECT EVENT_OBJECT_TABLE AS g1, COUNT(*) AS n FROM ${vue('declencheurs')} WHERE TRIGGER_SCHEMA = DATABASE() GROUP BY EVENT_OBJECT_TABLE` },
  'routines:sorte': { ligne: [['sorte', 'nom']], sql: `SELECT ROUTINE_TYPE AS g1, COUNT(*) AS n FROM ${vue('routines')} WHERE ROUTINE_SCHEMA = DATABASE() GROUP BY ROUTINE_TYPE` },
  'evenements:base': { ligne: [['base', 'nom']], sql: `SELECT DATABASE() AS g1, COUNT(*) AS n FROM ${vue('evenements')} WHERE EVENT_SCHEMA = DATABASE()` },
  // LES OBJETS DU CATALOGUE PAR SORTE — 25 décembre 2026 (liste fermée). Chez MariaDB (depuis 10.3) le seul objet non-table de ce lot est la
  // SÉQUENCE (information_schema.TABLES, TABLE_TYPE='SEQUENCE') ; les autres sortes du lot pg (vue matérialisée, règle, RLS, opérateur, CAST…)
  // n'existent pas chez MariaDB. COMPTE seulement, jamais une valeur ; une sorte à 0 ne rend aucune ligne (GROUP BY).
  'objets_du_moteur:sorte': { ligne: [['sorte', 'nom']], sql: `SELECT LOWER(TABLE_TYPE) AS g1, COUNT(*) AS n FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'SEQUENCE' GROUP BY TABLE_TYPE` },
  // LES OBJETS DU CATALOGUE PAR SCHÉMA — 25 décembre 2026 (liste fermée). Chez MariaDB un « schéma » EST une base (CREATE SCHEMA = synonyme de CREATE
  // DATABASE) : DANS une base il n'y a qu'un seul schéma, elle-même. La case compte les schémas HORS DÉFAUT à L'INTÉRIEUR de la base — chez pg ce sont
  // les schémas autres que public ; chez MariaDB il n'y en a JAMAIS (un seul schéma par base), et on le MESURE : COUNT(DISTINCT TABLE_SCHEMA) sur la base
  // courante vaut 1, donc 0 hors défaut, 0 ligne. On ne nomme JAMAIS la base (décision de Boss du 25 décembre) et on ne compte PAS les autres bases du
  // serveur : elles sont hors du périmètre « structure de la base » et dépendent de l'environnement (le droit du compte des droits : zone 230).
  'objets_du_moteur:schema': { ligne: [['schema', 'nom']], sql: `SELECT g1, n FROM (SELECT 'schemas_hors_defaut' AS g1, (COUNT(DISTINCT TABLE_SCHEMA) - 1) AS n FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE()) r WHERE n > 0` },
  // LES RÉGLAGES POSÉS SUR LA BASE OU SUR UN RÔLE — 25 décembre 2026 (liste fermée). Chez MariaDB il n'existe AUCUN réglage persistant posé PAR BASE ni
  // PAR RÔLE (pas d'équivalent d'ALTER DATABASE/ROLE … SET pour une variable serveur : les variables se posent globalement ou par session). La case rend
  // donc 0, concept absent — des comptes, jamais une valeur, jamais un nom de rôle ; symétrique de pg (« reglage_sur_base » / « reglage_sur_role »).
  'reglages:portee': { ligne: [['portee', 'nom']], sql: `SELECT g1, n FROM (SELECT 'reglage_sur_base' AS g1, 0 AS n UNION ALL SELECT 'reglage_sur_role' AS g1, 0 AS n) x WHERE n > 0` },
  // LES RÉGLAGES DU SERVEUR QUI PEUVENT CHANGER UN CALCUL — 25 décembre 2026 (liste fermée, 17e AUCUNE pg). Chez MariaDB, les variables du serveur qui
  // peuvent changer un chiffre sont DÉJÀ lues par les cases 413-416 (character_set_server, collation_server, time_zone, system_time_zone, sql_mode,
  // lower_case_table_names, lower_case_file_system). Cette case est le pendant pg (réglages de pg_settings) : chez MariaDB elle ne lit RIEN de plus —
  // 0 ligne, « rien de plus que ce que MariaDB lit déjà pour ses propres variables » (décision de Boss du 25 décembre 2026). Symétrique de « reglages:portee ».
  'reglages:serveur': { ligne: [['reglage', 'nom'], ['empreinte', 'nom']], sql: `SELECT g1, g2, n FROM (SELECT 'serveur' AS g1, '' AS g2, 0 AS n) x WHERE n > 0` },
};

// ── LA SYNTAXE
// UN IDENTIFIANT EST TOUJOURS ÉCHAPPÉ : l'accent grave se double, comme le moteur le veut. Une carte qui n'est pas passée
// par le compositeur ne peut donc pas faire sortir une requête de son identifiant.
const q = (id) => '`' + String(id).split('`').join('``') + '`';
const exact = (expr) => `CAST(${expr} AS BINARY)`;   // « exact » veut dire : octet pour octet
const suitLeMotif = (expr) => `${exact(expr)} REGEXP ?`;   // l'expression que la machine écrit, passée à côté
const entierSigne = (expr) => `CAST(${expr} AS SIGNED)`;
// « non vide » et « vide » : ni nul, ni la chaîne vide — mandat Y, 13 décembre 2026 : la comparaison sort de instructions.js ; le moteur compare
// la chaîne vide à toute colonne, quel que soit son type
const nonVide = (expr) => `${expr} IS NOT NULL AND ${expr} <> ''`;
const vide = (expr) => `${expr} IS NULL OR ${expr} = ''`;
// le compte de la connexion, écrit comme le catalogue des privilèges l'écrit : 'compte'@'hôte'
const MOI = "CONCAT('''', REPLACE(CURRENT_USER(), '@', '''@'''), '''')";

// ── LES DROITS
// LA BORNE : le compte a-t-il, au catalogue des privilèges, l'un des privilèges qui montrent ces objets, en portée globale ou sur la base
// de la connexion ? Les valeurs : les privilèges, deux fois.
function borne(privileges) {
  const marques = privileges.map(() => '?').join(', ');
  return { sql: `SELECT COUNT(*) AS n FROM (SELECT PRIVILEGE_TYPE FROM ${vue('privileges_globaux')} WHERE GRANTEE = ${MOI} AND PRIVILEGE_TYPE IN (${marques})`
    + ` UNION ALL SELECT PRIVILEGE_TYPE FROM ${vue('privileges_de_base')} WHERE GRANTEE = ${MOI} AND ${exact('DATABASE()')} LIKE ${exact('TABLE_SCHEMA')} AND PRIVILEGE_TYPE IN (${marques})) x`,
    valeurs: [...privileges, ...privileges] };
}
// LES PRIVILÈGES DU COMPTE, PAR PORTÉE, ET SES RÔLES ACTIFS — l'ordre est fixe ; aucun nom de privilège ni de rôle ne sort
const PRIVILEGES = {
  portees: [['globale', vue('privileges_globaux')], ['base', vue('privileges_de_base')], ['table', vue('privileges_de_table')], ['colonne', vue('privileges_de_colonne')]]
    .map(([nom, v]) => [nom, `SELECT COUNT(*) AS n FROM ${v} WHERE GRANTEE = ${MOI}`]),
  roles: `SELECT COUNT(ROLE_NAME) AS n FROM ${vue('roles_actifs')}`,
};

// ── LES TABLES DU CATALOGUE
// LE PRÉFIXE DES TABLES : les préfixes P sous lesquels CHAQUE témoin existe (P suivi de ce qui suit le préfixe écrit, octet pour octet) ;
// leur nombre, et P seulement s'il est seul. « restes » : ce qui suit le préfixe écrit, témoin par témoin.
function prefixe(restes) {
  return { sql: `SELECT COUNT(*) AS n, CASE WHEN COUNT(*) = 1 THEN CAST(MIN(c.p) AS CHAR CHARACTER SET utf8mb4) END AS p FROM (`
    + `SELECT DISTINCT CAST(LEFT(TABLE_NAME, CHAR_LENGTH(TABLE_NAME) - CHAR_LENGTH(?)) AS BINARY) AS p FROM ${vue('tables')}`
    + ` WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND CHAR_LENGTH(TABLE_NAME) >= CHAR_LENGTH(?) AND ${exact('RIGHT(TABLE_NAME, CHAR_LENGTH(?))')} = ${exact('?')}) c`
    + ` WHERE (SELECT COUNT(*) FROM ${vue('tables')} t WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE'`
    + ` AND ${exact('t.TABLE_NAME')} IN (${restes.map(() => exact('CONCAT(c.p, ?)')).join(', ')})) = ${restes.length}`,
    valeurs: [restes[0], restes[0], restes[0], restes[0], ...restes] };
}
// LES TABLES ET VUES QUI PORTENT UNE COLONNE DE CE NOM EXACT
const tablesPortantColonne = (colonne) => ({ sql: `SELECT COUNT(DISTINCT TABLE_NAME) AS n FROM ${vue('colonnes')} WHERE TABLE_SCHEMA = DATABASE() AND ${exact('COLUMN_NAME')} = ${exact('?')}`, valeurs: [colonne] });
// LE JEU DE CARACTÈRES ET LA COLLATION DE LA BASE DE LA CONNEXION : posés ou non ; leur nom n'est jamais lu
function schema(champs) {
  const choisis = champs.filter(c => Object.prototype.hasOwnProperty.call(CHAMPS_SCHEMA, c)).map((c, i) => `${CHAMPS_SCHEMA[c]} IS NOT NULL AS p${i}`).join(', ') || '0 AS p0';
  return { sql: `SELECT ${choisis} FROM ${vue('bases')} WHERE SCHEMA_NAME = DATABASE()`, valeurs: [] };
}

// ── LES VARIABLES DU SERVEUR — leur nom, en capitales, comme le catalogue l'écrit ; leur valeur ne sort jamais
const vueDe = (portee) => (portee === 'global' ? vue('variables_globales') : vue('variables_de_session'));
const nomDe = (nom) => String(nom).toUpperCase();
// une variable est-elle au catalogue ?
const variablePresente = (portee, nom) => ({ sql: `SELECT COUNT(*) AS n FROM ${vueDe(portee)} WHERE VARIABLE_NAME = ?`, valeurs: [nomDe(nom)] });
// la version du moteur porte-t-elle ce nom, et atteint-elle le seuil (ses deux premiers nombres) ? 2 : un autre moteur ; 1 : atteint ; 0 : en dessous
function versionDuMoteur(moteur, majeur, mineur) {
  const nombre = (k) => `CAST(SUBSTRING_INDEX(SUBSTRING_INDEX(VARIABLE_VALUE, '.', ${k}), '.', -1) AS UNSIGNED)`;
  return { sql: `SELECT CASE WHEN VARIABLE_VALUE NOT LIKE CONCAT('%', ?, '%') THEN 2 WHEN ${nombre(1)} > ? OR (${nombre(1)} = ? AND ${nombre(2)} >= ?) THEN 1 ELSE 0 END AS c FROM ${vue('variables_globales')} WHERE VARIABLE_NAME = 'VERSION'`,
    valeurs: [moteur, majeur, majeur, mineur] };
}
// deux variables : la première est-elle la même que la seconde, ou porte-t-elle le nom qui dit qu'elle la suit ? 1, 0, ou null si l'une manque
function deuxVariables(variables, ouNom) {
  const laVariable = (k) => `(SELECT ${exact('VARIABLE_VALUE')} FROM ${vueDe(variables[k][0])} WHERE VARIABLE_NAME = ?)`;
  // les paramètres dans l'ordre de leurs « ? » : le nom de la carte (dans le CASE), puis les deux variables (dans la table dérivée)
  return { sql: `SELECT CASE WHEN a IS NULL OR b IS NULL THEN NULL WHEN a = b OR a = ${exact('?')} THEN 1 ELSE 0 END AS c FROM (SELECT ${laVariable(0)} AS a, ${laVariable(1)} AS b) AS t`,
    valeurs: [ouNom, nomDe(variables[0][1]), nomDe(variables[1][1])] };
}
// une variable dont la valeur est une liste de mots séparés par « , » : combien de mots, et chaque mot de la liste y est-il (octet pour octet) ?
function motsDeVariable(variable, mots) {
  const [portee, nom] = variable;
  const n = "CASE WHEN v IS NULL THEN NULL WHEN v = '' THEN 0 ELSE CHAR_LENGTH(v) - CHAR_LENGTH(REPLACE(v, ',', '')) + 1 END AS n";
  return { sql: `SELECT ${[n, ...mots.map((w, i) => `FIND_IN_SET(CAST(? AS BINARY), v) > 0 AS p${i}`)].join(', ')} FROM (SELECT (SELECT ${exact('VARIABLE_VALUE')} FROM ${vueDe(portee)} WHERE VARIABLE_NAME = ?) AS v) AS t`,
    valeurs: [...mots, nomDe(nom)] };
}

// ── L'EMPREINTE DE LA DÉFINITION DE CHAQUE TABLE — mandat « l'éclaireur voit tout », décision de Boss du 24 décembre 2026 (dégel de la case
// « forme de la table »). La forme de chaque table se lit par SHOW CREATE TABLE, que le compte de production (SELECT seul) PEUT lire : il montre
// le moteur, le jeu de caractères, la collation, les colonnes, les index, les clés étrangères ET LEURS RÈGLES (ON UPDATE/DELETE), les CHECK,
// les partitions, les colonnes générées et les défauts. information_schema.REFERENTIAL_CONSTRAINTS, lui, est VIDE sous SELECT seul (mesuré le
// 25 décembre 2026) : un agrégat du catalogue y aurait manqué les règles des clés étrangères. Deux requêtes : la liste des tables, puis la
// définition de chacune. LA VALEUR NE SORT PAS : instructions.js hache la définition normalisée, et seule l'empreinte sort.
const listeDesTables = () => ({ sql: `SELECT TABLE_NAME AS g1 FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME`, valeurs: [] });
const definitionDeTable = (nom) => ({ sql: `SHOW CREATE TABLE ${q(nom)}`, valeurs: [] });
const definitionDepuisLigne = (ligne) => (ligne && ligne['Create Table'] != null ? String(ligne['Create Table']) : null);
// NORMALISATION : ôter le seul compteur de données — AUTO_INCREMENT=<n>, l'option de table (propre à l'installation et à l'instant ; il avance
// à chaque insertion). L'attribut de colonne AUTO_INCREMENT (sur la clé) reste. ROW_FORMAT reste (pas de source qu'il ne change jamais un
// résultat — mandat du 25 décembre 2026). Empreinte stable entre MariaDB 10.11.11 et 12.3.2 : 275/275 identiques (mesuré le 25 décembre 2026).
//   LE PRÉFIXE : 25 décembre 2026, décision de Boss (ISSUE 1) — « la façon d'écrire les noms est l'affaire de l'adaptateur ». Le préfixe réel
//   paraît dans le SHOW CREATE (nom de la table, références des clés étrangères) ; on le ramène au préfixe ÉCRIT de la carte, pour que l'empreinte
//   soit la même quel que soit le préfixe du client. Chez MariaDB/MySQL les identifiants sont entre accents graves : on substitue « `<prefixe> ».
//   Les colonnes ne portent pas le préfixe. T (le préfixe) vient de l'instruction, qui ne connaît plus la forme d'écriture d'aucun moteur.
const normaliserDefinition = (ddl, T) => {
  const s = String(ddl).replace(/ AUTO_INCREMENT=\d+/g, '');
  return (T && T.prefixe && T.ecrit && T.prefixe !== T.ecrit) ? s.split('`' + T.prefixe).join('`' + T.ecrit) : s;
};

// ── CE QUE LIT CHAQUE LECTURE, PAR LA CLÉ DE SES VUES — 15 décembre 2026, mandat AX de Boss, pose 5 du plan AR : « ce que la perfo lit ou ne
// lit pas se calcule côté perfo ». Chaque instruction dit quelle lecture elle fait (« lit », instructions.js) ; l'adaptateur dit, ici, quelles
// vues fait lire chacune de ses lectures, une donnée posée à côté des requêtes qui la font. Le jeu exporté la porte (« lectures », sous le
// moteur), et la liste des contenants la lit (cartographe/liste-des-contenants.js) ; eclaireur/banc-instructions.js vérifie qu'elle est
// celle des requêtes, vue pour vue. « catalogue » se lit par la clé de CATALOGUE ; « variables », par la portée de chaque variable.
const LECTURES = Object.freeze({
  borne: ['privileges_globaux', 'privileges_de_base'],
  catalogue: { 'tables:aucun': ['tables'], 'vues:aucun': ['vues'], 'colonnes:table': ['colonnes'], 'colonnes:table_et_type': ['colonnes'],
    'index:table': ['tables', 'index'], 'triggers:table': ['declencheurs'], 'routines:sorte': ['routines'], 'evenements:base': ['evenements'],
    'objets_du_moteur:sorte': ['tables'], 'objets_du_moteur:schema': ['tables'], 'reglages:portee': [], 'reglages:serveur': [] },
  privileges: ['privileges_globaux', 'privileges_de_base', 'privileges_de_table', 'privileges_de_colonne', 'roles_actifs'],
  prefixe: ['tables'],
  tables_portant_colonne: ['colonnes'],
  schema: ['bases'],
  variables: { global: ['variables_globales'], session: ['variables_de_session'] },
  version_du_moteur: ['variables_globales'],
  // SHOW CREATE TABLE n'est pas une vue du catalogue : seule la liste des tables en lit une (« tables »)
  empreinte_de_definition: ['tables'],
});

module.exports = { NOM, PILOTE, ETATS, etatDuCode, FORMES, PORTEES, CHAMPS_SCHEMA, CATALOGUE, q, exact, suitLeMotif, entierSigne, nonVide, vide,
  borne, PRIVILEGES, prefixe, tablesPortantColonne, schema, variablePresente, versionDuMoteur, deuxVariables, motsDeVariable,
  listeDesTables, definitionDeTable, definitionDepuisLigne, normaliserDefinition, LECTURES };
