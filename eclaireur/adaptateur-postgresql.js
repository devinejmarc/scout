// L'ÉCLAIREUR — L'ADAPTATEUR DU MOTEUR DE BASE : PostgreSQL. 13 décembre 2026, mandat X de Boss : « un moteur de base de plus = un adaptateur
// de plus, rien d'autre ». MÊME FORME QUE adaptateur.js (MariaDB), MÊMES NOMS EXPORTÉS : instructions.js le charge sous le nom « adaptateur.js »,
// et c'est l'atelier qui pose dans le paquet l'adaptateur du moteur du client. Aucune autre pièce ne change.
//
// CE QU'IL PORTE, ET RIEN D'AUTRE : des noms, des formes et des requêtes. Il n'ouvre aucune connexion et ne charge aucun pilote (règle de Boss du
// 12 novembre 2026). LE PILOTE SE DÉCLARE ICI (« PILOTE ») : « postgres », le type que bibliotheque/moteur/moteur.js ouvre par « pg » depuis
// août 2026 ; l'appelant le lui donne.
//
// CE QU'IL NE SAIT PAS : le logiciel du client. Aucun nom de table, de colonne ou de réglage d'un logiciel ; ils arrivent par la carte.
// Son banc : eclaireur/banc-adaptateur-postgresql.js, sur un PostgreSQL jetable posé dans un bac, jamais sur une base d'un client.
//
// CE QUI DIFFÈRE DE MARIADB, ET C'EST TOUT CE QUI EST ÉCRIT ICI :
//   · le schéma de la connexion est « current_schema() » (MariaDB : la base, « DATABASE() ») ;
//   · le catalogue ne montre une table qu'à un compte qui y a un droit, comme MariaDB ; les index se lisent dans pg_catalog.pg_indexes
//     (information_schema n'en porte pas) ;
//   · AUCUN « ÉVÉNEMENT » : PostgreSQL n'a pas d'ordonnanceur d'événements dans son cœur (MariaDB : information_schema.EVENTS). La lecture
//     « evenements:base » n'est pas ici : une carte qui la porte n'est pas servie par cet adaptateur. Celui d'une extension (pg_cron) est une
//     branche que l'atelier n'a pas observée ;
//   · les variables du serveur sont les réglages de pg_catalog.pg_settings, au nom insensible à la casse ; la portée « global » lit la valeur
//     que la session prend au départ (« reset_val »), la portée « session » la valeur courante (« setting ») ;
//   · les droits sont ceux du compte ET DE SES RÔLES (pg_has_role) ;
//   · un identifiant s'écrit entre guillemets doubles ; « exact » est une comparaison sous la collation « C », octet pour octet.

'use strict';

// LE MOTEUR QUE LES CARTES DÉCLARENT (« moteur.type ») ET QUE L'ATELIER SERT, ET LE PILOTE DE L'APPELANT
const NOM = 'postgresql';
const PILOTE = 'postgres';

// LA TABLE DES ÉTATS — ce que le moteur répond quand il ne rend pas de lignes : son SQLSTATE, que le pilote pg rend dans « code ».
// LA SOURCE : « PostgreSQL Error Codes », Appendix A, Table A.1, https://www.postgresql.org/docs/17/errcodes-appendix.html (lue le
// 13 décembre 2026 ; la page dit les codes de PostgreSQL 17.12), Class 42 — Syntax Error or Access Rule Violation ; et le fichier d'où
// l'annexe est tirée, installé avec le serveur 17.10 : share/errcodes.txt, l.335 (42501), l.368 (42P01), l.362 (42703), sha256 bb532799…
// UNE ENTRÉE PAR LIGNE, ET CHACUNE A SON ROUGE AU BANC : retirée seule, son cas cesse de rendre son mot (« le rouge de la ligne … »). La
// mutation (cartographe/mutation-cibles.json, « eclaireur-adaptateur-postgresql ») retire la table entière, jamais une entrée seule : mesuré
// le 13 décembre 2026, une seule mutation pour ces trois lignes.
const ETATS = Object.freeze({
  '42501': 'fermé',      // insufficient_privilege : le droit refusé
  '42P01': 'ouvert 0',   // undefined_table : la relation absente
  '42703': 'ouvert 0',   // undefined_column : la colonne absente
});
const etatDuCode = (code) => (Object.prototype.hasOwnProperty.call(ETATS, code) ? ETATS[code] : null);

// LES FORMES PROPRES AU MOTEUR, que le jeu exporte pour le compositeur de l'atelier
const FORMES = {
  privilege: /^[A-Z]{1,20}$/,                    // un privilège du moteur, d'un mot (SELECT, TRIGGER, EXECUTE, USAGE, CREATE…)
  code_table_absente: /^[0-9A-Z]{5}$/,           // le code que la carte déclare pour une table absente : un SQLSTATE, cinq caractères (mandat Z)
  variable: /^[a-z_][a-z0-9_.]{0,62}$/,          // un réglage du serveur, en minuscules (le catalogue l'écrit parfois en casse mêlée)
};
const PORTEES = ['global', 'session'];
const CHAMPS_SCHEMA = { jeu_de_caracteres: 'pg_catalog.pg_encoding_to_char(d.encoding)', collation: 'd.datcollate' };

// ── LA SYNTAXE
// UN IDENTIFIANT EST TOUJOURS ÉCHAPPÉ : le guillemet double se double, comme le moteur le veut.
const q = (id) => '"' + String(id).split('"').join('""') + '"';
const exact = (expr) => `CAST(${expr} AS TEXT) COLLATE "C"`;   // « exact » veut dire : octet pour octet
const suitLeMotif = (expr) => `CAST(${expr} AS TEXT) ~ CAST(? AS TEXT)`;   // l'expression que la machine écrit, passée à côté
const entierSigne = (expr) => `CAST(${expr} AS BIGINT)`;
// « non vide » et « vide » : ni nul, ni la chaîne vide — mandat Y, 13 décembre 2026 : la comparaison sort de instructions.js. PostgreSQL refuse de
// comparer la chaîne vide à une colonne qui n'est pas du texte (« invalid input syntax », 22P02) : la colonne est lue comme du texte
const nonVide = (expr) => `${expr} IS NOT NULL AND CAST(${expr} AS TEXT) <> ''`;
const vide = (expr) => `${expr} IS NULL OR CAST(${expr} AS TEXT) = ''`;
// les rôles du compte de la connexion : lui-même, et ceux dont il hérite
const MES_ROLES = 'SELECT rolname FROM pg_catalog.pg_roles WHERE pg_catalog.pg_has_role(current_user, oid, \'USAGE\')';

// ── LE CATALOGUE : les lectures de MariaDB, sauf « evenements:base » (plus haut). Chacune dit ce qu'elle compte et par quoi.
const SCHEMA = 'current_schema()';
// CE QUE LE COMPTE NE VOIT PAS, LECTURE PAR LECTURE — mandats AC et AD de Boss, 14 décembre 2026 : « pas le droit = fermé, jamais un nombre, sur
// TOUTE lecture du catalogue ». Chaque vue d'information_schema ne montre que ce sur quoi le compte a un droit ; chacune se compare au catalogue
// complet (pg_catalog), pris avec les conditions mêmes de la vue, moins celle des droits (share/information_schema.sql de PostgreSQL 17 :
// tables l.2012-2019, views l.2683-2690, columns l.788-805, triggers l.2193-2208, routines l.1645-1653). Chacune rend combien il en manque, et
// sous quel nom d'objet le dire (« objet ») ; jamais un nom de la base.
const TABLES_SANS_DROIT = { objet: 'tables', sql: `SELECT (SELECT COUNT(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND c.relkind IN ('r', 'p')) - (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ${SCHEMA} AND table_type = 'BASE TABLE') AS n` };
const VUES_SANS_DROIT = { objet: 'vues', sql: `SELECT (SELECT COUNT(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND c.relkind = 'v') - (SELECT COUNT(*) FROM information_schema.views WHERE table_schema = ${SCHEMA}) AS n` };
const COLONNES_SANS_DROIT = { objet: 'colonnes', sql: `SELECT (SELECT COUNT(*) FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND c.relkind IN ('r', 'v', 'f', 'p') AND a.attnum > 0 AND NOT a.attisdropped) - (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = ${SCHEMA}) AS n` };
const DECLENCHEURS_SANS_DROIT = { objet: 'triggers', sql: `SELECT (SELECT COUNT(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND NOT t.tgisinternal) - (SELECT COUNT(*) FROM (SELECT DISTINCT event_object_table, trigger_name FROM information_schema.triggers WHERE trigger_schema = ${SCHEMA}) x) AS n` };
const ROUTINES_SANS_DROIT = { objet: 'routines', sql: `SELECT (SELECT COUNT(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = ${SCHEMA}) - (SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema = ${SCHEMA}) AS n` };
const CATALOGUE = {
  // CE QUE LE COMPTE NE VOIT PAS — 14 décembre 2026, mandat AC de Boss : « aucun compte incomplet ne sort en ouvert ». information_schema.tables
  // ne montre que les tables où le compte a un droit ; pg_catalog.pg_class les porte toutes. « sans_droit » rend combien de tables du schéma le
  // compte ne voit pas — leur nombre, jamais leurs noms —, et la case rend « fermé » s'il y en a (eclaireur/instructions.js, compter_catalogue).
  // Mesuré le 14 décembre 2026 sur odoodemo, compte traql_lecture : 467 tables au catalogue complet, 466 visibles (res_users, sans droit).
  'tables:aucun': { ligne: [], sql: `SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ${SCHEMA} AND table_type = 'BASE TABLE'`, sans_droit: TABLES_SANS_DROIT },
  'vues:aucun': { ligne: [], sql: `SELECT COUNT(*) AS n FROM information_schema.views WHERE table_schema = ${SCHEMA}`, sans_droit: VUES_SANS_DROIT },
  'colonnes:table': { ligne: [['table', 'nom']], sql: `SELECT CAST(table_name AS TEXT) AS g1, COUNT(*) AS n FROM information_schema.columns WHERE table_schema = ${SCHEMA} GROUP BY table_name`, sans_droit: COLONNES_SANS_DROIT },
  'colonnes:table_et_type': { ligne: [['table', 'nom'], ['type', 'nom']], sql: `SELECT CAST(table_name AS TEXT) AS g1, CAST(data_type AS TEXT) AS g2, COUNT(*) AS n FROM information_schema.columns WHERE table_schema = ${SCHEMA} GROUP BY table_name, data_type`, sans_droit: COLONNES_SANS_DROIT },
  // un index par table, POUR TOUTES LES TABLES : une table sans index rend 0, pas l'absence de ligne
  'index:table': { ligne: [['table', 'nom']], sql: `SELECT CAST(t.table_name AS TEXT) AS g1, COUNT(DISTINCT i.indexname) AS n FROM information_schema.tables t LEFT JOIN pg_catalog.pg_indexes i ON i.schemaname = t.table_schema AND i.tablename = t.table_name WHERE t.table_schema = ${SCHEMA} AND t.table_type = 'BASE TABLE' GROUP BY t.table_name`, sans_droit: TABLES_SANS_DROIT },   // les index d'une table que le compte ne voit pas manquent avec elle
  // un déclencheur par nom : le catalogue en porte une ligne par événement (INSERT, UPDATE…), MariaDB une par déclencheur
  'triggers:table': { ligne: [['table', 'nom']], sql: `SELECT CAST(event_object_table AS TEXT) AS g1, COUNT(DISTINCT trigger_name) AS n FROM information_schema.triggers WHERE trigger_schema = ${SCHEMA} GROUP BY event_object_table`, sans_droit: DECLENCHEURS_SANS_DROIT },
  'routines:sorte': { ligne: [['sorte', 'nom']], sql: `SELECT CAST(routine_type AS TEXT) AS g1, COUNT(*) AS n FROM information_schema.routines WHERE routine_schema = ${SCHEMA} GROUP BY routine_type`, sans_droit: ROUTINES_SANS_DROIT },
  // LES OBJETS DU CATALOGUE PAR SORTE — 25 décembre 2026 (liste fermée pg) : compter l'existence, par sorte, des objets propres à PostgreSQL que
  // les autres cases ne couvraient pas. Objets UTILISATEUR seulement (schéma courant pour ceux qui ont un schéma ; oid >= 16384, le seuil des objets
  // non-système, pour les CAST qui n'ont pas de schéma). COMPTE seulement, jamais une valeur ; pg_catalog est lisible sous SELECT, aucun sans_droit.
  'objets_du_moteur:sorte': { ligne: [['sorte', 'nom']], sql: `SELECT sorte AS g1, COUNT(*) AS n FROM (`
    + ` SELECT CASE c.relkind WHEN 'S' THEN 'sequence' WHEN 'm' THEN 'vue_materialisee' WHEN 'f' THEN 'table_etrangere' END AS sorte`
    + ` FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND c.relkind IN ('S','m','f')`
    + ` UNION ALL SELECT 'declencheur_evenement' FROM pg_catalog.pg_event_trigger`
    + ` UNION ALL SELECT 'regle' FROM pg_catalog.pg_rewrite r JOIN pg_catalog.pg_class c ON c.oid = r.ev_class JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND r.rulename <> '_RETURN'`
    + ` UNION ALL SELECT 'politique_rls' FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c ON c.oid = p.polrelid JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA}`
    + ` UNION ALL SELECT CASE t.typtype WHEN 'd' THEN 'domaine' WHEN 'e' THEN 'enum' WHEN 'r' THEN 'type_intervalle' ELSE 'type_compose' END FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace s ON s.oid = t.typnamespace WHERE s.nspname = ${SCHEMA} AND (t.typtype IN ('d','e','r') OR (t.typtype = 'c' AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class k WHERE k.reltype = t.oid AND k.relkind <> 'c')))`
    + ` UNION ALL SELECT 'operateur' FROM pg_catalog.pg_operator o JOIN pg_catalog.pg_namespace s ON s.oid = o.oprnamespace WHERE s.nspname = ${SCHEMA}`
    + ` UNION ALL SELECT 'cast' FROM pg_catalog.pg_cast WHERE oid >= 16384`
    + ` UNION ALL SELECT 'collation' FROM pg_catalog.pg_collation co JOIN pg_catalog.pg_namespace s ON s.oid = co.collnamespace WHERE s.nspname = ${SCHEMA}`
    + ` UNION ALL SELECT 'statistiques' FROM pg_catalog.pg_statistic_ext e JOIN pg_catalog.pg_namespace s ON s.oid = e.stxnamespace WHERE s.nspname = ${SCHEMA}`
    + ` UNION ALL SELECT 'publication' FROM pg_catalog.pg_publication`
    + ` ) z WHERE sorte IS NOT NULL GROUP BY sorte` },
  // LES OBJETS DU CATALOGUE PAR SCHÉMA — 25 décembre 2026 (liste fermée pg). La case « par sorte » (217) ne regarde que le schéma courant (public) ;
  // celle-ci VOIT un objet posé dans un AUTRE schéma. DES COMPTES, JAMAIS UN NOM (décision de Boss du 25 décembre 2026) : « public », le schéma PAR DÉFAUT
  // de PostgreSQL (le même sur toute base, jamais choisi par l'utilisateur), peut se nommer ; tout autre schéma se compte, sans se nommer. On rend donc :
  // « public » (objets du schéma public), « hors_public » (objets de TOUS les autres schémas, agrégés), « schemas_hors_public » (combien de schémas hors
  // public) — aucun nom de schéma de l'utilisateur. Objets UTILISATEUR (oid >= 16384), hors schémas système. pg_catalog lisible sous SELECT, aucun sans_droit.
  'objets_du_moteur:schema': { ligne: [['schema', 'nom']], sql: `WITH o AS (SELECT s.nspname AS nsp FROM (`
    + ` SELECT c.relnamespace AS ns FROM pg_catalog.pg_class c WHERE c.oid >= 16384 AND c.relkind IN ('r','p','v','m','f','S')`
    + ` UNION ALL SELECT t.typnamespace FROM pg_catalog.pg_type t WHERE t.oid >= 16384 AND t.typtype IN ('d','e')`
    + ` UNION ALL SELECT t.typnamespace FROM pg_catalog.pg_type t WHERE t.oid >= 16384 AND t.typtype = 'c' AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class k WHERE k.reltype = t.oid AND k.relkind <> 'c')`
    + ` UNION ALL SELECT p.pronamespace FROM pg_catalog.pg_proc p WHERE p.oid >= 16384`
    + ` UNION ALL SELECT o.oprnamespace FROM pg_catalog.pg_operator o WHERE o.oid >= 16384`
    + ` UNION ALL SELECT co.collnamespace FROM pg_catalog.pg_collation co WHERE co.oid >= 16384`
    + ` UNION ALL SELECT e.stxnamespace FROM pg_catalog.pg_statistic_ext e WHERE e.oid >= 16384`
    + ` ) z JOIN pg_catalog.pg_namespace s ON s.oid = z.ns`
    + ` WHERE s.nspname NOT IN ('pg_catalog','information_schema') AND s.nspname NOT LIKE 'pg_toast%' AND s.nspname NOT LIKE 'pg_temp%')`
    + ` SELECT g1, n FROM (`
    + ` SELECT CASE WHEN nsp = 'public' THEN 'public' ELSE 'hors_public' END AS g1, COUNT(*) AS n FROM o GROUP BY 1`
    + ` UNION ALL SELECT 'schemas_hors_public' AS g1, COUNT(DISTINCT nsp) AS n FROM o WHERE nsp <> 'public'`
    + ` ) r WHERE n > 0` },
  // LES RÉGLAGES POSÉS SUR LA BASE OU SUR UN RÔLE — 25 décembre 2026 (liste fermée pg). Un réglage posé par ALTER DATABASE … SET ou ALTER ROLE … SET
  // (fuseau, search_path…) peut CHANGER un calcul. DES COMPTES, JAMAIS UNE VALEUR, JAMAIS UN NOM DE RÔLE (décision de Boss du 25 décembre 2026) : le
  // relevé dit seulement combien de réglages sont posés sur la base (« reglage_sur_base », setrole=0) et combien sur un rôle (« reglage_sur_role »,
  // setrole<>0). On ne sort QUE le compte de pg_db_role_setting.setconfig — ni le nom=valeur, ni le rôle qui le porte. 0 sur une installation neuve.
  // pg_db_role_setting est lisible sous SELECT (aucun droit de plus).
  'reglages:portee': { ligne: [['portee', 'nom']], sql: `SELECT g1, n FROM (`
    + ` SELECT 'reglage_sur_base' AS g1, COUNT(*) AS n FROM (SELECT unnest(setconfig) FROM pg_catalog.pg_db_role_setting WHERE setrole = 0 AND setdatabase = (SELECT oid FROM pg_catalog.pg_database WHERE datname = current_database())) b`
    + ` UNION ALL SELECT 'reglage_sur_role' AS g1, COUNT(*) AS n FROM (SELECT unnest(setconfig) FROM pg_catalog.pg_db_role_setting WHERE setrole <> 0 AND (setdatabase = 0 OR setdatabase = (SELECT oid FROM pg_catalog.pg_database WHERE datname = current_database()))) r`
    + ` ) x WHERE n > 0` },
  // LES RÉGLAGES DU SERVEUR QUI PEUVENT CHANGER UN CALCUL — 25 décembre 2026 (liste fermée pg, 17e AUCUNE : « réglage pg »). Les cases 413-416 lisent
  // des NOMS MariaDB (character_set_server, time_zone, sql_mode…) qui n'existent pas dans pg_settings : sous pg, elles ne lisent rien du serveur pg. Cette
  // case lit les réglages de pg_catalog.pg_settings (lisible par tout compte, aucun droit de plus) qui PEUVENT changer un chiffre, liste sourcée de la doc
  // PostgreSQL 17 (voir la déclaration, case 418) : TimeZone (affichage/interprétation des timestamps), DateStyle (interprétation d'une date ambiguë),
  // IntervalStyle (affichage des intervalles), lc_numeric/lc_monetary (séparateurs dans to_char/to_number), search_path (QUEL schéma résout un objet non
  // qualifié — donc quelle table une requête atteint), standard_conforming_strings (antislash dans les littéraux), extra_float_digits (précision du texte
  // d'un flottant). POUR CHAQUE RÉGLAGE, SON NOM ET UNE EMPREINTE DE SA VALEUR, JAMAIS LA VALEUR — comme la case 216 (décision de Boss du 25 décembre 2026 :
  // « rends pour chaque réglage listé une empreinte de sa valeur, jamais la valeur »). Le nom seul ne suffisait pas : datestyle, lc_numeric, lc_monetary et
  // timezone sont posés par initdb sur TOUTE machine, donc toujours présents ; rendre « le nom quand la valeur diffère du défaut » ne bougeait pas quand on
  // changeait la VALEUR d'un réglage déjà là (un fuseau pour un autre). L'empreinte sha256 de « nom=valeur » se calcule DANS LA BASE : la valeur ne sort
  // jamais, pas même vers le processus ; changer une valeur change l'empreinte, donc le relevé bouge. L'empreinte DÉPEND DE LA MACHINE (fuseau, locale) :
  // à la comparaison au tiers (G11, cartographe/comparer-au-tiers.js), la case 418 est une exception propre à chaque machine, comme la taille d'un fichier d'installation ;
  // la comparaison LOCALE à l'étalon (même cluster) reste stricte. La première colonne de pg_settings porte un nom qu'un logiciel déclare aussi : elle est
  // renommée dans la requête (« AS s(reglage) »), comme pour les variables (mandat Y).
  'reglages:serveur': { ligne: [['reglage', 'nom'], ['empreinte', 'nom']], sql: `SELECT lower(s.reglage) AS g1,`
    + ` encode(sha256(convert_to(lower(s.reglage) || '=' || s.setting, 'UTF8')), 'hex') AS g2, 1 AS n`
    + ` FROM pg_catalog.pg_settings AS s(reglage)`
    + ` WHERE lower(s.reglage) IN ('timezone', 'datestyle', 'intervalstyle', 'lc_numeric', 'lc_monetary', 'search_path', 'standard_conforming_strings', 'extra_float_digits')` },
};

// ── LES DROITS, PAR RÔLES
// LA BORNE : le compte, ou l'un de ses rôles, a-t-il l'un de ces privilèges sur une table du schéma de la connexion ? Un superutilisateur
// les a tous. Les valeurs : les privilèges, une fois.
function borne(privileges) {
  const marques = privileges.map(() => 'CAST(? AS TEXT)').join(', ');
  return { sql: `SELECT COUNT(*) AS n FROM (SELECT CAST(privilege_type AS TEXT) AS p FROM information_schema.role_table_grants WHERE table_schema = ${SCHEMA}`
    + ` AND CAST(grantee AS TEXT) IN (${MES_ROLES}) AND CAST(privilege_type AS TEXT) IN (${marques})`
    + ' UNION ALL SELECT \'SUPERUSER\' FROM pg_catalog.pg_roles WHERE rolname = current_user AND rolsuper) x',
    valeurs: [...privileges] };
}
// LES PRIVILÈGES DU COMPTE, PAR PORTÉE, ET SES RÔLES — l'ordre est fixe ; aucun nom de privilège ni de rôle ne sort
const attribut = (a) => `CASE WHEN r.${a} THEN 1 ELSE 0 END`;
const surLaBase = (p) => `CASE WHEN pg_catalog.has_database_privilege(current_database(), '${p}') THEN 1 ELSE 0 END`;
const PRIVILEGES = {
  portees: [
    ['globale', `SELECT ${['rolsuper', 'rolcreaterole', 'rolcreatedb', 'rolreplication', 'rolbypassrls'].map(attribut).join(' + ')} AS n FROM pg_catalog.pg_roles r WHERE r.rolname = current_user`],
    ['base', `SELECT ${['CREATE', 'CONNECT', 'TEMPORARY'].map(surLaBase).join(' + ')} AS n`],
    ['table', `SELECT COUNT(*) AS n FROM information_schema.role_table_grants WHERE CAST(grantee AS TEXT) IN (${MES_ROLES})`],
    // LES DROITS POSÉS SUR UNE COLONNE, ET EUX SEULS, comme MariaDB les compte : la vue information_schema.role_column_grants de PostgreSQL
    // y déplie aussi chaque droit de table, colonne par colonne (mesuré le 13 décembre 2026 : 5 « droits de colonne » pour 2 droits de table,
    // et aucun posé sur une colonne). Ils se lisent dans la liste des droits de chaque colonne (pg_attribute.attacl).
    ['colonne', `SELECT COUNT(*) AS n FROM pg_catalog.pg_attribute a, LATERAL pg_catalog.aclexplode(a.attacl) x WHERE a.attacl IS NOT NULL AND x.grantee IN (SELECT oid FROM pg_catalog.pg_roles WHERE pg_catalog.pg_has_role(current_user, oid, 'USAGE'))`],
  ],
  roles: 'SELECT COUNT(*) AS n FROM pg_catalog.pg_roles WHERE pg_catalog.pg_has_role(current_user, oid, \'USAGE\') AND rolname <> current_user',
};

// ── LES TABLES DU CATALOGUE
// LE PRÉFIXE DES TABLES : les préfixes P sous lesquels CHAQUE témoin existe (P suivi de ce qui suit le préfixe écrit, octet pour octet) ;
// leur nombre, et P seulement s'il est seul. « restes » : ce qui suit le préfixe écrit, témoin par témoin.
function prefixe(restes) {
  const nom = 'CAST(table_name AS TEXT)', R = 'CAST(? AS TEXT)';
  return { sql: 'SELECT COUNT(*) AS n, CASE WHEN COUNT(*) = 1 THEN MIN(c.p) END AS p FROM ('
    + `SELECT DISTINCT LEFT(${nom}, char_length(${nom}) - char_length(${R})) COLLATE "C" AS p FROM information_schema.tables`
    + ` WHERE table_schema = ${SCHEMA} AND table_type = 'BASE TABLE' AND char_length(${nom}) >= char_length(${R}) AND ${exact(`RIGHT(${nom}, char_length(${R}))`)} = ${exact('?')}) c`
    + ` WHERE (SELECT COUNT(*) FROM information_schema.tables t WHERE t.table_schema = ${SCHEMA} AND t.table_type = 'BASE TABLE'`
    + ` AND ${exact('t.table_name')} IN (${restes.map(() => exact(`CONCAT(c.p, ${R})`)).join(', ')})) = ${restes.length}`,
    valeurs: [restes[0], restes[0], restes[0], restes[0], ...restes] };
}
// COMBIEN DE CES TABLES SONT AU CATALOGUE COMPLET DU SCHÉMA — mandat AD, 14 décembre 2026 : la partie « base » de l'aller se vérifie par les tables que
// la carte nomme. pg_catalog.pg_class, et non information_schema : une table que le compte ne peut pas lire est là quand même. Un nom de table, un
// nom exact (octet pour octet) ; aucun nom ne sort, seul leur nombre.
const tablesPresentes = (noms) => ({ sql: `SELECT COUNT(*) AS n FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND c.relkind IN ('r', 'p', 'v', 'f') AND ${exact('c.relname')} IN (${noms.map(() => exact('?')).join(', ')})`, valeurs: [...noms] });
// LES TABLES ET VUES QUI PORTENT UNE COLONNE DE CE NOM EXACT
// et, depuis le mandat AD, combien de tables et vues portant cette colonne le compte ne voit pas (le catalogue complet, mêmes conditions que information_schema.columns)
const tablesPortantColonne = (colonne) => ({ sql: `SELECT COUNT(DISTINCT table_name) AS n FROM information_schema.columns WHERE table_schema = ${SCHEMA} AND ${exact('column_name')} = ${exact('?')}`, valeurs: [colonne],
  sans_droit: { objet: 'tables', valeurs: [colonne, colonne], sql: `SELECT (SELECT COUNT(DISTINCT c.oid) FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid JOIN pg_catalog.pg_namespace s ON s.oid = c.relnamespace WHERE s.nspname = ${SCHEMA} AND c.relkind IN ('r', 'v', 'f', 'p') AND a.attnum > 0 AND NOT a.attisdropped AND ${exact('a.attname')} = ${exact('?')}) - (SELECT COUNT(DISTINCT table_name) FROM information_schema.columns WHERE table_schema = ${SCHEMA} AND ${exact('column_name')} = ${exact('?')}) AS n` } });
// LE JEU DE CARACTÈRES ET LA COLLATION DE LA BASE DE LA CONNEXION : posés ou non ; leur nom n'est jamais lu
function schema(champs) {
  const choisis = champs.filter(c => Object.prototype.hasOwnProperty.call(CHAMPS_SCHEMA, c)).map((c, i) => `${CHAMPS_SCHEMA[c]} IS NOT NULL AS p${i}`).join(', ') || '0 AS p0';
  return { sql: `SELECT ${choisis} FROM pg_catalog.pg_database d WHERE d.datname = current_database()`, valeurs: [] };
}

// ── LES VARIABLES DU SERVEUR — les réglages de pg_settings, leur nom en minuscules ; leur valeur ne sort jamais
const colonneDe = (portee) => (portee === 'global' ? 'reset_val' : 'setting');
const nomDe = (nom) => String(nom).toLowerCase();
// LA PREMIÈRE COLONNE DE pg_settings EST RENOMMÉE DANS LA REQUÊTE (« AS s(reglage) », la liste des alias de colonnes de SQL) — 13 décembre 2026,
// mandat Y : son nom est aussi celui d'une colonne du logiciel que les cartes déclarent, et la garde des noms (gardes/garde-noms.js), qui fouille
// maintenant tous les adaptateurs, le refuse dans le code de l'éclaireur. Le banc vérifie la présence et la valeur des réglages.
const REGLAGES = 'pg_catalog.pg_settings AS s(reglage)';
const LE_REGLAGE = 'lower(s.reglage) = CAST(? AS TEXT)';
// une variable est-elle au catalogue ?
const variablePresente = (portee, nom) => ({ sql: `SELECT COUNT(*) AS n FROM ${REGLAGES} WHERE ${LE_REGLAGE}`, valeurs: [nomDe(nom)] });
// la version du moteur porte-t-elle ce nom, et atteint-elle le seuil (ses deux premiers nombres) ? 2 : un autre moteur ; 1 : atteint ; 0 : en dessous
function versionDuMoteur(moteur, majeur, mineur) {
  const nombre = (k) => `COALESCE(CAST(NULLIF(split_part(substring(current_setting('server_version') from '^[0-9.]+'), '.', ${k}), '') AS INTEGER), 0)`;
  return { sql: `SELECT CASE WHEN version() NOT LIKE CONCAT('%', CAST(? AS TEXT), '%') THEN 2 WHEN ${nombre(1)} > CAST(? AS INTEGER) OR (${nombre(1)} = CAST(? AS INTEGER) AND ${nombre(2)} >= CAST(? AS INTEGER)) THEN 1 ELSE 0 END AS c`,
    valeurs: [moteur, majeur, majeur, mineur] };
}
// deux variables : la première est-elle la même que la seconde, ou porte-t-elle le nom qui dit qu'elle la suit ? 1, 0, ou null si l'une manque
function deuxVariables(variables, ouNom) {
  const laVariable = (k) => `(SELECT ${exact(colonneDe(variables[k][0]))} FROM ${REGLAGES} WHERE ${LE_REGLAGE})`;
  // les paramètres dans l'ordre de leurs « ? » : le nom de la carte (dans le CASE), puis les deux variables (dans la table dérivée)
  return { sql: `SELECT CASE WHEN a IS NULL OR b IS NULL THEN NULL WHEN a = b OR a = ${exact('?')} THEN 1 ELSE 0 END AS c FROM (SELECT ${laVariable(0)} AS a, ${laVariable(1)} AS b) AS t`,
    valeurs: [ouNom, nomDe(variables[0][1]), nomDe(variables[1][1])] };
}
// une variable dont la valeur est une liste de mots séparés par « , » (et des espaces, que le catalogue de PostgreSQL y met) : combien de
// mots, et chaque mot de la liste y est-il (octet pour octet) ?
function motsDeVariable(variable, mots) {
  const [portee, nom] = variable;
  const MOTS = "regexp_split_to_array(v, '\\s*,\\s*')";
  const n = `CASE WHEN v IS NULL THEN NULL WHEN v = '' THEN 0 ELSE array_length(${MOTS}, 1) END AS n`;
  return { sql: `SELECT ${[n, ...mots.map((w, i) => `(CAST(? AS TEXT) COLLATE "C" = ANY(${MOTS})) AS p${i}`)].join(', ')} FROM (SELECT (SELECT ${colonneDe(portee)} FROM ${REGLAGES} WHERE ${LE_REGLAGE}) AS v) AS t`,
    valeurs: [...mots, nomDe(nom)] };
}

// ── L'EMPREINTE DE LA FORME DE CHAQUE TABLE (case 216) — famille PostgreSQL, mandat « l'éclaireur voit tout », décision de Boss du 25 décembre 2026.
// PostgreSQL n'a pas de « SHOW CREATE TABLE » : la définition se RECONSTRUIT depuis pg_catalog, en UNE requête, un seul texte. Ce que la définition
// porte : les colonnes (nom, type, nullable, défaut), les contraintes PK/UNIQUE/FK (avec ON DELETE/UPDATE/MATCH) et CHECK, les index hors contrainte
// (unicité, méthode, colonnes). CE QU'ELLE NE PORTE PAS, ET POURQUOI :
//   · le NOM PROPRE de la table n'y est pas — c'est la clé du relevé (T.depuis), normalisée ailleurs ;
//   · les NOMS d'objet (contrainte, index) n'y sont pas — propres à l'installation, et PostgreSQL les écrit NUS (sans guillemets), donc non
//     normalisables par préfixe ; seule la STRUCTURE compte pour la case 216 ;
//   · un défaut par SÉQUENCE (nextval(...)) est ramené à « DEF <sequence> » — compteur propre à l'installation, comme AUTO_INCREMENT chez MariaDB.
// LE PRÉFIXE — ISSUE 1, décision de Boss du 25 décembre 2026 : la façon d'écrire les noms est l'affaire de l'adaptateur. La SEULE table que la
// définition nomme est la table RÉFÉRENCÉE par une clé étrangère ; on l'écrit ENTRE GUILLEMETS DOUBLES (« "<table>" »), la forme pg, pour que
// normaliserDefinition(ddl, T) ramène « "<prefixe> » au préfixe écrit — invariant au préfixe du client. Bornée par le droit SELECT (comme 213-215).
const SANS_AUTO = "'nextval(%'";
const listeDesTables = () => ({ sql: `SELECT CAST(c.relname AS TEXT) AS g1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ${SCHEMA} AND c.relkind IN ('r', 'p') ORDER BY c.relname`, valeurs: [] });
const definitionDeTable = (nom) => ({ valeurs: [nom], sql: `
WITH cible AS (
  SELECT c.oid AS oid FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = ${SCHEMA} AND ${exact('c.relname')} = ${exact('?')} AND c.relkind IN ('r', 'p')
)
SELECT 'T' || chr(10) ||
  -- LE PARTITIONNEMENT (25 décembre 2026) : une table partitionnée (relkind 'p') porte sa clé de partition ; une table ordinaire n'a pas cette ligne
  COALESCE((SELECT 'PART ' || pg_catalog.pg_get_partkeydef(k.oid) || chr(10) FROM pg_catalog.pg_class k WHERE k.oid = (SELECT oid FROM cible) AND k.relkind = 'p'), '') ||
  COALESCE((SELECT string_agg(
      'C ' || quote_ident(a.attname) || ' ' || pg_catalog.format_type(a.atttypid, a.atttypmod)
        || CASE WHEN a.attnotnull THEN ' NN' ELSE ' NU' END
        -- LA COLLATION (25 décembre 2026) : seulement si elle DIFFÈRE de celle par défaut du type (ty.typcollation) ; sinon on l'omet, pour que
        -- l'empreinte reste la même d'une machine à l'autre (la collation par défaut dépend de la locale du serveur). Une collation posée à la main se voit.
        || CASE WHEN a.attcollation <> 0 AND a.attcollation <> ty.typcollation
                THEN ' COLL ' || (SELECT quote_ident(cl.collname) FROM pg_catalog.pg_collation cl WHERE cl.oid = a.attcollation) ELSE '' END
        -- UNE COLONNE GÉNÉRÉE (attgenerated = 's', stockée) porte « GEN <expression> », jamais « DEF » : elle est calculée, pas défaillie
        || CASE WHEN a.attgenerated = 's' THEN ' GEN ' || COALESCE(pg_catalog.pg_get_expr(ad.adbin, ad.adrelid), '')
                WHEN ad.adbin IS NULL THEN ''
                WHEN pg_catalog.pg_get_expr(ad.adbin, ad.adrelid) LIKE ${SANS_AUTO} THEN ' DEF <sequence>'
                ELSE ' DEF ' || pg_catalog.pg_get_expr(ad.adbin, ad.adrelid) END,
      chr(10) ORDER BY a.attnum)
    FROM pg_catalog.pg_attribute a LEFT JOIN pg_catalog.pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
    JOIN pg_catalog.pg_type ty ON ty.oid = a.atttypid
    WHERE a.attrelid = (SELECT oid FROM cible) AND a.attnum > 0 AND NOT a.attisdropped), '') || chr(10) ||
  COALESCE((SELECT string_agg(ligne, chr(10) ORDER BY ligne) FROM (
      SELECT CASE k.contype
        WHEN 'p' THEN 'PK (' || (SELECT string_agg(quote_ident(att.attname), ',' ORDER BY u.ord) FROM unnest(k.conkey) WITH ORDINALITY u(num, ord) JOIN pg_catalog.pg_attribute att ON att.attrelid = k.conrelid AND att.attnum = u.num) || ')'
        WHEN 'u' THEN 'UQ (' || (SELECT string_agg(quote_ident(att.attname), ',' ORDER BY u.ord) FROM unnest(k.conkey) WITH ORDINALITY u(num, ord) JOIN pg_catalog.pg_attribute att ON att.attrelid = k.conrelid AND att.attnum = u.num) || ')'
        WHEN 'f' THEN 'FK (' || (SELECT string_agg(quote_ident(att.attname), ',' ORDER BY u.ord) FROM unnest(k.conkey) WITH ORDINALITY u(num, ord) JOIN pg_catalog.pg_attribute att ON att.attrelid = k.conrelid AND att.attnum = u.num) || ') REF '
          || ('"' || replace(rf.relname, '"', '""') || '"') || ' ('
          || (SELECT string_agg(quote_ident(att.attname), ',' ORDER BY u.ord) FROM unnest(k.confkey) WITH ORDINALITY u(num, ord) JOIN pg_catalog.pg_attribute att ON att.attrelid = k.confrelid AND att.attnum = u.num) || ') '
          || 'DEL ' || k.confdeltype::text || ' UPD ' || k.confupdtype::text || ' MATCH ' || k.confmatchtype::text
        WHEN 'c' THEN 'CK ' || pg_catalog.pg_get_constraintdef(k.oid)
      END AS ligne
      FROM pg_catalog.pg_constraint k LEFT JOIN pg_catalog.pg_class rf ON rf.oid = k.confrelid
      WHERE k.conrelid = (SELECT oid FROM cible) AND k.contype IN ('p', 'u', 'f', 'c')) z), '') || chr(10) ||
  COALESCE((SELECT string_agg(ligne, chr(10) ORDER BY ligne) FROM (
      SELECT 'IX ' || CASE WHEN ix.indisunique THEN 'U' ELSE 'N' END || ' ' || am.amname || ' ('
        || (SELECT string_agg(CASE WHEN u.num = 0 THEN '(expr)' ELSE quote_ident(att.attname) END, ',' ORDER BY u.ord) FROM unnest(ix.indkey) WITH ORDINALITY u(num, ord) LEFT JOIN pg_catalog.pg_attribute att ON att.attrelid = ix.indrelid AND att.attnum = u.num) || ')' AS ligne
      FROM pg_catalog.pg_index ix JOIN pg_catalog.pg_class ic ON ic.oid = ix.indexrelid JOIN pg_catalog.pg_am am ON am.oid = ic.relam
      WHERE ix.indrelid = (SELECT oid FROM cible) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint k WHERE k.conindid = ix.indexrelid)) z), '')
  AS def` });
const definitionDepuisLigne = (ligne) => (ligne && ligne.def != null ? String(ligne.def) : null);
// NORMALISATION : le défaut par séquence est déjà ramené dans la reconstruction ; il reste à ramener le préfixe dans la forme pg (guillemets doubles)
const normaliserDefinition = (ddl, T) => (T && T.prefixe && T.ecrit && T.prefixe !== T.ecrit) ? String(ddl).split('"' + T.prefixe).join('"' + T.ecrit) : String(ddl);

module.exports = { NOM, PILOTE, ETATS, etatDuCode, FORMES, PORTEES, CHAMPS_SCHEMA, CATALOGUE, q, exact, suitLeMotif, entierSigne, nonVide, vide,
  borne, PRIVILEGES, prefixe, tablesPresentes, tablesPortantColonne, schema, variablePresente, versionDuMoteur, deuxVariables, motsDeVariable,
  listeDesTables, definitionDeTable, definitionDepuisLigne, normaliserDefinition };
