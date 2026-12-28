// L'ÉCLAIREUR — L'ADAPTATEUR DU MOTEUR DE BASE : MySQL (le vrai, 8.x). 25 décembre 2026, mandat « l'éclaireur voit tout » de Boss : « MySQL est
// dans le périmètre ; une famille à part ». MÊME FORME QUE adaptateur.js (MariaDB) et adaptateur-postgresql.js, MÊMES NOMS EXPORTÉS :
// instructions.js le charge sous le nom « adaptateur.js », et c'est l'atelier qui pose dans le paquet l'adaptateur du moteur du client.
// Aucune autre pièce ne change (mandat X, 13 décembre 2026 : « un moteur de base de plus = un adaptateur de plus, rien d'autre »).
//
// CE QU'IL PORTE, ET RIEN D'AUTRE : des noms, des formes et des requêtes. Il n'ouvre aucune connexion et ne charge aucun pilote (règle de Boss du
// 12 novembre 2026). LE PILOTE SE DÉCLARE ICI (« PILOTE ») : « mysql », le type que bibliotheque/moteur/moteur.js ouvre par mysql2 ; l'appelant
// le lui donne. Les vues du catalogue sont écrites en ligne (comme adaptateur-postgresql.js), chacune sourcée en commentaire (dev.mysql.com).
//
// CE QUI DIFFÈRE DE MARIADB, ET C'EST TOUT CE QUI EST MESURÉ ET ÉCRIT ICI (MySQL 8.4.13, 25 décembre 2026) :
//   · les variables du serveur ne sont plus dans information_schema : MySQL 8.0 les a déplacées dans performance_schema.global_variables et
//     .session_variables (dev.mysql.com/doc/refman/8.4/en/performance-schema-variable-tables.html) ; information_schema.GLOBAL_VARIABLES rend
//     ER_UNKNOWN_TABLE (mesuré). Mêmes colonnes VARIABLE_NAME / VARIABLE_VALUE, nom insensible à la casse.
//   · un motif ancré se compare en castant LES DEUX CÔTÉS en binaire : CAST(expr AS BINARY) REGEXP CAST(? AS BINARY) ; MySQL refuse une
//     colonne binaire comparée à un motif utf8mb4 (ER_CHARACTER_SET_MISMATCH, mesuré), là où MariaDB tolère un seul côté casté.
//   · tout le reste est identique à MariaDB : information_schema.TABLES, COLUMNS, STATISTICS, TRIGGERS, ROUTINES, EVENTS, SCHEMATA,
//     USER_PRIVILEGES, SCHEMA_PRIVILEGES, TABLE_PRIVILEGES, COLUMN_PRIVILEGES, ENABLED_ROLES (tous présents sous MySQL 8, mesuré), les codes
//     d'erreur ER_* (mysql2 les rend sous les mêmes noms), SHOW CREATE TABLE. Le RENDU de SHOW CREATE diffère (largeur d'affichage des entiers,
//     COLLATE par colonne, défauts entre quotes, current_timestamp) : c'est l'étalon de famille MySQL qui le porte, pas ce code.

'use strict';

// LE MOTEUR QUE LES CARTES DÉCLARENT (« moteur.type ») ET QUE L'ATELIER SERT, ET LE PILOTE DE L'APPELANT
const NOM = 'mysql8';
const PILOTE = 'mysql';

// LA TABLE DES ÉTATS — ce que le moteur répond quand il ne rend pas de lignes, mesuré sous MySQL 8.4.13 : les mêmes noms symboliques que MariaDB,
// que mysql2 rend dans « code » : ER_TABLEACCESS_DENIED_ERROR (droit refusé), ER_NO_SUCH_TABLE / ER_BAD_FIELD_ERROR (endroit absent).
const ETATS = Object.freeze({ ER_TABLEACCESS_DENIED_ERROR: 'fermé', ER_NO_SUCH_TABLE: 'ouvert 0', ER_BAD_FIELD_ERROR: 'ouvert 0' });
const etatDuCode = (code) => (Object.prototype.hasOwnProperty.call(ETATS, code) ? ETATS[code] : null);

// LES FORMES PROPRES AU MOTEUR, que le jeu exporte pour le compositeur de l'atelier
const FORMES = {
  privilege: /^[A-Z]{1,20}( [A-Z]{1,20}){0,2}$/, // un privilège du moteur, d'un à trois mots
  variable: /^[a-z_]{1,64}$/,                    // une variable du serveur
  code_table_absente: /^[A-Z_]{1,64}$/,          // le code que la carte déclare pour une table absente : le nom symbolique du pilote
};
const PORTEES = ['global', 'session'];
const CHAMPS_SCHEMA = { jeu_de_caracteres: 'DEFAULT_CHARACTER_SET_NAME', collation: 'DEFAULT_COLLATION_NAME' };

// LES VUES DU CATALOGUE, EN LIGNE (comme adaptateur-postgresql.js) : clé → table du catalogue. Les variables sont dans performance_schema sous
// MySQL 8 ; tout le reste dans information_schema. Une clé inconnue arrête l'éclaireur.
const VUES = Object.freeze({
  privileges_globaux: 'information_schema.USER_PRIVILEGES',
  privileges_de_base: 'information_schema.SCHEMA_PRIVILEGES',
  privileges_de_table: 'information_schema.TABLE_PRIVILEGES',
  privileges_de_colonne: 'information_schema.COLUMN_PRIVILEGES',
  roles_actifs: 'information_schema.ENABLED_ROLES',
  tables: 'information_schema.TABLES',
  vues: 'information_schema.VIEWS',
  colonnes: 'information_schema.COLUMNS',
  index: 'information_schema.STATISTICS',
  declencheurs: 'information_schema.TRIGGERS',
  routines: 'information_schema.ROUTINES',
  evenements: 'information_schema.EVENTS',
  bases: 'information_schema.SCHEMATA',
  variables_globales: 'performance_schema.global_variables',
  variables_de_session: 'performance_schema.session_variables',
});
const vue = (cle) => { if (!Object.prototype.hasOwnProperty.call(VUES, cle)) throw new Error(`la vue « ${cle} » n'est pas connue de l'adaptateur MySQL`); return VUES[cle]; };

// ── LE CATALOGUE : huit lectures, et pas une de plus. Chacune dit ce qu'elle compte et par quoi. (Identique à MariaDB.)
const CATALOGUE = {
  'tables:aucun': { ligne: [], sql: `SELECT COUNT(*) AS n FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'` },
  'vues:aucun': { ligne: [], sql: `SELECT COUNT(*) AS n FROM ${vue('vues')} WHERE TABLE_SCHEMA = DATABASE()` },
  'colonnes:table': { ligne: [['table', 'nom']], sql: `SELECT TABLE_NAME AS g1, COUNT(*) AS n FROM ${vue('colonnes')} WHERE TABLE_SCHEMA = DATABASE() GROUP BY TABLE_NAME` },
  'colonnes:table_et_type': { ligne: [['table', 'nom'], ['type', 'nom']], sql: `SELECT TABLE_NAME AS g1, DATA_TYPE AS g2, COUNT(*) AS n FROM ${vue('colonnes')} WHERE TABLE_SCHEMA = DATABASE() GROUP BY TABLE_NAME, DATA_TYPE` },
  'index:table': { ligne: [['table', 'nom']], sql: `SELECT t.TABLE_NAME AS g1, COUNT(DISTINCT s.INDEX_NAME) AS n FROM ${vue('tables')} t LEFT JOIN ${vue('index')} s ON s.TABLE_SCHEMA = t.TABLE_SCHEMA AND s.TABLE_NAME = t.TABLE_NAME WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE' GROUP BY t.TABLE_NAME` },
  'triggers:table': { ligne: [['table', 'nom']], sql: `SELECT EVENT_OBJECT_TABLE AS g1, COUNT(*) AS n FROM ${vue('declencheurs')} WHERE TRIGGER_SCHEMA = DATABASE() GROUP BY EVENT_OBJECT_TABLE` },
  'routines:sorte': { ligne: [['sorte', 'nom']], sql: `SELECT ROUTINE_TYPE AS g1, COUNT(*) AS n FROM ${vue('routines')} WHERE ROUTINE_SCHEMA = DATABASE() GROUP BY ROUTINE_TYPE` },
  'evenements:base': { ligne: [['base', 'nom']], sql: `SELECT DATABASE() AS g1, COUNT(*) AS n FROM ${vue('evenements')} WHERE EVENT_SCHEMA = DATABASE()` },
  // LES OBJETS DU CATALOGUE PAR SORTE — 25 décembre 2026 (liste fermée). MySQL 8 n'a PAS de séquence (aucune instruction CREATE SEQUENCE) ni
  // les autres sortes du lot pg : la lecture rend toujours 0 ligne. Même requête que MariaDB (TABLE_TYPE='SEQUENCE' n'y existe pas) : aucune ligne.
  'objets_du_moteur:sorte': { ligne: [['sorte', 'nom']], sql: `SELECT LOWER(TABLE_TYPE) AS g1, COUNT(*) AS n FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'SEQUENCE' GROUP BY TABLE_TYPE` },
  // LES OBJETS DU CATALOGUE PAR SCHÉMA — 25 décembre 2026 (liste fermée). Chez MySQL un « schéma » EST une base (CREATE SCHEMA = synonyme de CREATE
  // DATABASE) : DANS une base il n'y a qu'un seul schéma, elle-même. La case compte les schémas HORS DÉFAUT à L'INTÉRIEUR de la base — chez pg ce sont
  // les schémas autres que public ; chez MySQL il n'y en a JAMAIS, et on le MESURE : COUNT(DISTINCT TABLE_SCHEMA) sur la base courante vaut 1, donc 0 hors
  // défaut, 0 ligne. On ne nomme JAMAIS la base (décision de Boss du 25 décembre) et on ne compte PAS les autres bases du serveur (hors périmètre, zone 230).
  'objets_du_moteur:schema': { ligne: [['schema', 'nom']], sql: `SELECT g1, n FROM (SELECT 'schemas_hors_defaut' AS g1, (COUNT(DISTINCT TABLE_SCHEMA) - 1) AS n FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE()) r WHERE n > 0` },
  // LES RÉGLAGES POSÉS SUR LA BASE OU SUR UN RÔLE — 25 décembre 2026 (liste fermée). Chez MySQL 8 il n'existe AUCUN réglage persistant posé PAR BASE ni
  // PAR RÔLE (SET PERSIST est GLOBAL, jamais par base ni par rôle). La case rend donc 0, concept absent — des comptes, jamais une valeur, jamais un nom
  // de rôle ; symétrique de pg (« reglage_sur_base » / « reglage_sur_role »).
  'reglages:portee': { ligne: [['portee', 'nom']], sql: `SELECT g1, n FROM (SELECT 'reglage_sur_base' AS g1, 0 AS n UNION ALL SELECT 'reglage_sur_role' AS g1, 0 AS n) x WHERE n > 0` },
  // LES RÉGLAGES DU SERVEUR QUI PEUVENT CHANGER UN CALCUL — 25 décembre 2026 (liste fermée, 17e AUCUNE pg). Chez MySQL 8, les variables du serveur qui
  // peuvent changer un chiffre sont DÉJÀ lues par les cases 413-416 (character_set_server, collation_server, time_zone, system_time_zone, sql_mode,
  // lower_case_table_names, lower_case_file_system). Cette case est le pendant pg (réglages de pg_settings) : chez MySQL elle ne lit RIEN de plus — 0 ligne,
  // « rien de plus que ce que MariaDB lit déjà pour ses propres variables » (décision de Boss du 25 décembre 2026). Symétrique de « reglages:portee ».
  'reglages:serveur': { ligne: [['reglage', 'nom'], ['empreinte', 'nom']], sql: `SELECT g1, g2, n FROM (SELECT 'serveur' AS g1, '' AS g2, 0 AS n) x WHERE n > 0` },
};

// ── LA SYNTAXE
const q = (id) => '`' + String(id).split('`').join('``') + '`';
const exact = (expr) => `CAST(${expr} AS BINARY)`;   // « exact » veut dire : octet pour octet
// LE MOTIF, SÛR EN CHARSET SOUS MySQL : les DEUX côtés castés en binaire (MariaDB n'en castait qu'un ; MySQL le refuse, ER_CHARACTER_SET_MISMATCH)
const suitLeMotif = (expr) => `${exact(expr)} REGEXP ${exact('?')}`;
const entierSigne = (expr) => `CAST(${expr} AS SIGNED)`;
const nonVide = (expr) => `${expr} IS NOT NULL AND ${expr} <> ''`;
const vide = (expr) => `${expr} IS NULL OR ${expr} = ''`;
const MOI = "CONCAT('''', REPLACE(CURRENT_USER(), '@', '''@'''), '''')";

// ── LES DROITS (identique à MariaDB)
function borne(privileges) {
  const marques = privileges.map(() => '?').join(', ');
  return { sql: `SELECT COUNT(*) AS n FROM (SELECT PRIVILEGE_TYPE FROM ${vue('privileges_globaux')} WHERE GRANTEE = ${MOI} AND PRIVILEGE_TYPE IN (${marques})`
    + ` UNION ALL SELECT PRIVILEGE_TYPE FROM ${vue('privileges_de_base')} WHERE GRANTEE = ${MOI} AND ${exact('DATABASE()')} LIKE ${exact('TABLE_SCHEMA')} AND PRIVILEGE_TYPE IN (${marques})) x`,
    valeurs: [...privileges, ...privileges] };
}
const PRIVILEGES = {
  portees: [['globale', vue('privileges_globaux')], ['base', vue('privileges_de_base')], ['table', vue('privileges_de_table')], ['colonne', vue('privileges_de_colonne')]]
    .map(([nom, v]) => [nom, `SELECT COUNT(*) AS n FROM ${v} WHERE GRANTEE = ${MOI}`]),
  roles: `SELECT COUNT(ROLE_NAME) AS n FROM ${vue('roles_actifs')}`,
};

// ── LES TABLES DU CATALOGUE (identique à MariaDB)
function prefixe(restes) {
  return { sql: `SELECT COUNT(*) AS n, CASE WHEN COUNT(*) = 1 THEN CAST(MIN(c.p) AS CHAR CHARACTER SET utf8mb4) END AS p FROM (`
    + `SELECT DISTINCT CAST(LEFT(TABLE_NAME, CHAR_LENGTH(TABLE_NAME) - CHAR_LENGTH(?)) AS BINARY) AS p FROM ${vue('tables')}`
    + ` WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND CHAR_LENGTH(TABLE_NAME) >= CHAR_LENGTH(?) AND ${exact('RIGHT(TABLE_NAME, CHAR_LENGTH(?))')} = ${exact('?')}) c`
    + ` WHERE (SELECT COUNT(*) FROM ${vue('tables')} t WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE'`
    + ` AND ${exact('t.TABLE_NAME')} IN (${restes.map(() => exact('CONCAT(c.p, ?)')).join(', ')})) = ${restes.length}`,
    valeurs: [restes[0], restes[0], restes[0], restes[0], ...restes] };
}
const tablesPortantColonne = (colonne) => ({ sql: `SELECT COUNT(DISTINCT TABLE_NAME) AS n FROM ${vue('colonnes')} WHERE TABLE_SCHEMA = DATABASE() AND ${exact('COLUMN_NAME')} = ${exact('?')}`, valeurs: [colonne] });
function schema(champs) {
  const choisis = champs.filter(c => Object.prototype.hasOwnProperty.call(CHAMPS_SCHEMA, c)).map((c, i) => `${CHAMPS_SCHEMA[c]} IS NOT NULL AS p${i}`).join(', ') || '0 AS p0';
  return { sql: `SELECT ${choisis} FROM ${vue('bases')} WHERE SCHEMA_NAME = DATABASE()`, valeurs: [] };
}

// ── LES VARIABLES DU SERVEUR — performance_schema sous MySQL 8 ; leur nom en capitales, insensible à la casse ; leur valeur ne sort jamais
const vueDe = (portee) => (portee === 'global' ? vue('variables_globales') : vue('variables_de_session'));
const nomDe = (nom) => String(nom).toUpperCase();
const variablePresente = (portee, nom) => ({ sql: `SELECT COUNT(*) AS n FROM ${vueDe(portee)} WHERE VARIABLE_NAME = ?`, valeurs: [nomDe(nom)] });
function versionDuMoteur(moteur, majeur, mineur) {
  const nombre = (k) => `CAST(SUBSTRING_INDEX(SUBSTRING_INDEX(VARIABLE_VALUE, '.', ${k}), '.', -1) AS UNSIGNED)`;
  return { sql: `SELECT CASE WHEN VARIABLE_VALUE NOT LIKE CONCAT('%', ?, '%') THEN 2 WHEN ${nombre(1)} > ? OR (${nombre(1)} = ? AND ${nombre(2)} >= ?) THEN 1 ELSE 0 END AS c FROM ${vue('variables_globales')} WHERE VARIABLE_NAME = 'VERSION'`,
    valeurs: [moteur, majeur, majeur, mineur] };
}
function deuxVariables(variables, ouNom) {
  const laVariable = (k) => `(SELECT ${exact('VARIABLE_VALUE')} FROM ${vueDe(variables[k][0])} WHERE VARIABLE_NAME = ?)`;
  return { sql: `SELECT CASE WHEN a IS NULL OR b IS NULL THEN NULL WHEN a = b OR a = ${exact('?')} THEN 1 ELSE 0 END AS c FROM (SELECT ${laVariable(0)} AS a, ${laVariable(1)} AS b) AS t`,
    valeurs: [ouNom, nomDe(variables[0][1]), nomDe(variables[1][1])] };
}
function motsDeVariable(variable, mots) {
  const [portee, nom] = variable;
  const n = "CASE WHEN v IS NULL THEN NULL WHEN v = '' THEN 0 ELSE CHAR_LENGTH(v) - CHAR_LENGTH(REPLACE(v, ',', '')) + 1 END AS n";
  return { sql: `SELECT ${[n, ...mots.map((w, i) => `FIND_IN_SET(CAST(? AS BINARY), v) > 0 AS p${i}`)].join(', ')} FROM (SELECT (SELECT ${exact('VARIABLE_VALUE')} FROM ${vueDe(portee)} WHERE VARIABLE_NAME = ?) AS v) AS t`,
    valeurs: [...mots, nomDe(nom)] };
}

// ── L'EMPREINTE DE LA DÉFINITION DE CHAQUE TABLE — SHOW CREATE TABLE, que le compte SELECT lit (mesuré sous MySQL 8.4). Le RENDU diffère de
// MariaDB (largeur d'affichage, COLLATE par colonne, défauts entre quotes, current_timestamp) ; c'est l'étalon de famille qui le porte. La
// valeur ne sort pas : instructions.js hache la définition normalisée (préfixe ramené), seule l'empreinte sort.
const listeDesTables = () => ({ sql: `SELECT TABLE_NAME AS g1 FROM ${vue('tables')} WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME`, valeurs: [] });
const definitionDeTable = (nom) => ({ sql: `SHOW CREATE TABLE ${q(nom)}`, valeurs: [] });
const definitionDepuisLigne = (ligne) => (ligne && ligne['Create Table'] != null ? String(ligne['Create Table']) : null);
// LE PRÉFIXE : 25 décembre 2026, décision de Boss (ISSUE 1) — « la façon d'écrire les noms est l'affaire de l'adaptateur ». MySQL 8 écrit ses
// identifiants entre accents graves comme MariaDB : on ramène « `<prefixe> » au préfixe écrit de la carte, pour une empreinte invariante au
// préfixe du client. T (le préfixe) vient de l'instruction, qui ne connaît plus la forme d'écriture d'aucun moteur.
const normaliserDefinition = (ddl, T) => {
  const s = String(ddl).replace(/ AUTO_INCREMENT=\d+/g, '');
  return (T && T.prefixe && T.ecrit && T.prefixe !== T.ecrit) ? s.split('`' + T.prefixe).join('`' + T.ecrit) : s;
};

// ── CE QUE LIT CHAQUE LECTURE, PAR LA CLÉ DE SES VUES (mêmes clés logiques que MariaDB)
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
  empreinte_de_definition: ['tables'],
});

module.exports = { NOM, PILOTE, ETATS, etatDuCode, FORMES, PORTEES, CHAMPS_SCHEMA, CATALOGUE, q, exact, suitLeMotif, entierSigne, nonVide, vide,
  borne, PRIVILEGES, prefixe, tablesPortantColonne, schema, variablePresente, versionDuMoteur, deuxVariables, motsDeVariable,
  listeDesTables, definitionDeTable, definitionDepuisLigne, normaliserDefinition, LECTURES };
