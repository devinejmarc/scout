// L'ÉCLAIREUR — LE JEU D'INSTRUCTIONS. Dix-sept instructions (la quinzième et la seizième, comparer_version_du_moteur et comparer_variables, depuis le
// 6 décembre 2026, P-94 lot 3c ; lire_variables, qui faisait sortir des valeurs, est retirée le même jour ; la dix-septième, lister_mots_de_variable, le 12 décembre 2026), et la machine n'en connaît pas d'autre.
//
// CE QUE CETTE PIÈCE SAIT : les instructions et le listing d'un dossier. CE QU'ELLE NE SAIT PAS : le logiciel du client — aucun nom de
// table, de colonne, de réglage ou de fichier d'un logiciel n'est écrit ici, ils arrivent par la carte ; ni, depuis le 13 décembre 2026
// (mandat W de Boss, « l'alimentation sort du moteur »), le moteur de base : son catalogue, ses variables, ses privilèges, sa syntaxe et ses
// codes d'erreur sont dans l'adaptateur (adaptateur.js), et cette pièce ne parle qu'à lui (« A »).
//
// CE QU'ELLE FAIT D'UNE INSTRUCTION : elle fabrique la requête, l'envoie au moteur, et rend un mot
// et des lignes. Elle ne compare qu'à sa carte, ne juge rien, n'interprète rien. Elle n'ouvre aucun fichier, SAUF UNE EXCEPTION (décision de Boss du 12 décembre 2026, voir « empreintesAlterees », à la fin) :
// un dossier se lit par son listing (nom, taille), jamais par son contenu ; un fichier du paquet dont la carte porte l'empreinte signée est lu pour la calculer, et rien n'en sort.
//
// LE CONTRÔLE DES CARTES EST À L'ATELIER — règle de Boss du 12 novembre 2026. L'éclaireur ne vérifie
// plus la forme d'une carte : c'est le compositeur de l'atelier qui ne peut composer une carte qu'avec
// ces quinze instructions et des paramètres bien formés. Ce que l'atelier doit savoir pour cela est le
// JEU, exporté plus bas EN DONNÉES (exporter-jeu.js l'écrit dans jeu-d-instructions.json) : il ne
// partage aucun code avec l'éclaireur. Ce qui reste ici, c'est ce qui rend une requête sûre quoi
// qu'on lui passe : un identifiant est toujours échappé, une valeur voyage toujours à côté.
//
// LES DEUX MOTS, ET IL N'Y EN A PAS D'AUTRE — décision de Boss du 10 décembre 2026 (elle remplace les quatre mots du 12 novembre 2026) :
//   ouvert ... il a pu lire, et il dit ce qu'il a compté, ZÉRO COMPRIS : « cherché, rien trouvé » est « ouvert », 0 — le nom cherché qui
//              n'est nulle part, la table, la colonne ou la racine qui manque (ce que l'éclaireur appelait « absent ») ;
//   fermé .... il n'a pas pu lire, avec sa raison : le droit que le moteur refuse (son code, que l'adaptateur dit « fermé »), un listing que
//              le système refuse (EACCES, EPERM), un privilège que le catalogue des privilèges ne donne pas au compte (la borne), le
//              chemin d'une racine que l'intégrateur n'a pas donné (ce que l'éclaireur appelait « demande d'accès »), le préfixe des
//              tables qui n'est pas seul, et ce que la carte déclare hors de portée par nature ;
//              OU il a lu, et il a trouvé au moins une chose HORS DE LA LISTE de sa carte : la raison est RAISON_HORS_LISTE, et les
//              lignes restent — le compte est dans la valeur (« hors liste : N »), le nom ne sort pas. Règle de Boss du 11 décembre 2026 :
//              cela ne vaut que pour une liste d'objets de l'éditeur (tables, colonnes, fichiers, déclencheurs, types, modules) ; une
//              liste VIDE masque des valeurs du client (le nom de la base), et son pli compte sans fermer.
// UN DROIT REFUSÉ N'EST JAMAIS UN « 0 » : une lecture du catalogue que le moteur filtre selon les droits du compte porte une borne, et
// sans le droit la case rend « fermé ». « absent », « demande d'accès », « inactif », « non migré » ne sont pas des mots de l'éclaireur. La
// chaîne qui suit (bibliotheque/qualifier-acces, conditions-d-observation, l'extracteur, la reconstruction) garde ses mots : elle ne suit pas.
//
// CE QUI EST AU LOGICIEL SE NOMME, CE QUI EST AU CLIENT SE COMPTE — règle de Boss du 26 novembre 2026. Quand une case doit
// distinguer les deux, c'est la carte qui porte la liste de ce qui est au logiciel (« listes ») : l'éclaireur nomme ce qui y
// est, et rend « hors liste : N » pour le reste, N étant le nombre de valeurs hors de la liste, et ses nombres la somme des
// leurs. Une zone entière propre au client (« zones ») se compte par dossier, sans un nom. L'éclaireur ne compare toujours à
// rien d'autre qu'à sa carte, et une valeur hors liste ne quitte pas la base : la base la replie elle-même (« replier »). DEPUIS LE
// 10 DÉCEMBRE 2026, une case qui replie au moins une valeur hors liste est « fermé » (voir plus haut) : ses lignes restent.

'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');       // pour hacher la définition d'une table : la valeur ne sort pas, seule l'empreinte (mandat « l'éclaireur voit tout », 25 décembre 2026)
const A = require('./adaptateur.js');   // le moteur de base, et lui seul (mandat W, 13 décembre 2026)

const OUVERT = 'ouvert', FERME = 'fermé';
const MOTS = [OUVERT, FERME];
const RAISON_HORS_LISTE = 'hors liste : au moins une chose hors de la liste de la carte ; son compte est dans les lignes, son nom ne sort pas';
const ferme = (raison) => ({ statut: FERME, raison });
// LA CASE QUI A LU : « ouvert », ses lignes ; « fermé », la raison du hors-liste et ses lignes, quand elle a replié au moins une valeur hors liste
const lu = (lignes, hors) => (hors ? { statut: FERME, raison: RAISON_HORS_LISTE, lignes } : { statut: OUVERT, lignes });

// ── LES FORMES DES PARAMÈTRES : le jeu que l'atelier contrôle. Elles ne sont pas contrôlées ici.
const FORMES = {
  identifiant: /^[A-Za-z0-9_]{1,64}$/,          // une table, une colonne
  nom: /^[A-Za-z0-9_]{1,180}$/,                  // un nom exact cherché dans une colonne
  morceau: /^[A-Za-z0-9_]{0,128}$/,              // le début ou la fin d'un motif ancré
  symbole: /^[a-z_]{1,32}$/,                     // une racine déclarée à l'appel
  // un privilège, une variable du serveur, le code d'une table absente : ces formes sont propres au moteur, et chaque adaptateur déclare
  // les siennes (« FORMES » de l'adaptateur, exportées par « leJeuDuMoteur », plus bas) — mandat Z, 13 décembre 2026
  raison: /^[^\u0000-\u001f\u007f\\]{1,160}$/,   // une raison fixe : une ligne, sans antislash
  // un chemin relatif sous une racine : séparateur « / », ni « / » en tête, ni segment « . » ou « .. » — 26 novembre 2026
  chemin: /^(?!\/)(?!.*(^|\/)\.\.?(\/|$))[^\u0000-\u001f\u007f\\]{1,400}$/,
  prefixe: /^[A-Za-z0-9_]{1,32}$/,               // le préfixe sous lequel une carte écrit ses tables — 27 novembre 2026
};
const HORS_LISTE = (n) => `hors liste : ${n}`;
const CLASSES = ['A-Z', 'a-z', '0-9', '_'];      // les seules classes d'un motif
const SORTES = ['nombre', 'nom'];
// les portées d'une variable du serveur, les champs du catalogue des bases, les lectures du catalogue : propres au moteur, déclarés par son
// adaptateur, et exportés par moteur (« leJeuDuMoteur ») — mandat Z

// ── LE CATALOGUE : les huit lectures de l'adaptateur, et pas une de plus. Chacune dit ce qu'elle compte et par quoi.
const CATALOGUE = A.CATALOGUE;

// UN IDENTIFIANT EST TOUJOURS ÉCHAPPÉ, ET « EXACT » VEUT DIRE OCTET POUR OCTET : les deux gestes de l'adaptateur. Une carte qui n'est pas
// passée par le compositeur ne peut donc pas faire sortir une requête de son identifiant.
const q = A.q;
const BIN = A.exact;
const aLui = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const REFUS_DU_SYSTEME = ['EACCES', 'EPERM'];   // le système refuse le listing : un droit manque
const RACINE_ABSENTE = 'le chemin donné n\'existe pas', RACINE_PAS_UN_DOSSIER = 'le chemin donné n\'est pas un dossier';   // 12 décembre 2026, mandats H et I de Boss : une racine donnée absente du disque ; une racine qui existe sans être un dossier

// ── LA BORNE : le compte a-t-il, au catalogue des privilèges, l'un des privilèges qui montrent ces
// objets, en portée globale ou sur la base de la connexion ? Une liste vide n'est jamais tenue.
// CE QUE LE COMPTE NE VOIT PAS — mandats AC et AD de Boss, 14 décembre 2026 : « pas le droit = fermé, jamais un nombre, sur toute lecture du
// catalogue ». L'adaptateur dont le catalogue ne montre que ce que le compte peut lire déclare, pour chaque lecture, combien d'objets du catalogue
// complet le compte ne voit pas (« sans_droit » : { objet, sql, valeurs }). S'il en manque : « fermé », « <objet> sans droit : N », leur nombre,
// jamais leurs noms. Sans déclaration (l'adaptateur MariaDB : sa borne suffit, mesuré au mandat AC), rien n'est lu. Rend « fermé », ou null.
async function sansDroit(sd, ctx) {
  if (!sd) return null;
  const s = await ctx.executer(sd.sql, sd.valeurs || []);
  if (!s.ok) return reponse(s, ctx);
  const n = Number(s.lignes[0].n);
  return n > 0 ? ferme(`${sd.objet} sans droit : ${n}`) : null;
}
async function borneTenue(b, ctx) {
  if (b.privileges.length === 0) return { tenue: false };
  const x = A.borne(b.privileges);
  const r = await ctx.executer(x.sql, x.valeurs);
  if (!r.ok) return { erreur: r };
  return { tenue: Number(r.lignes[0].n) > 0 };
}

// ── LE PRÉFIXE DES TABLES — 27 novembre 2026, décision de Boss. Une carte écrit ses tables sous un préfixe (« ecrit »), celui que
// l'installeur du logiciel pose par défaut ; le client en a peut-être choisi un autre. L'éclaireur le trouve dans la base, pour les
// cases de cette carte seulement, par les tables témoins qu'elle déclare : une seule requête au catalogue cherche les préfixes P
// sous lesquels CHAQUE témoin existe (P suivi de ce qui suit le préfixe écrit, octet pour octet). Elle ne rend que leur nombre, et
// P seulement s'il est seul : un candidat ne sort pas de la base. P ne s'écrit pas au relevé et n'est transmis à personne.
//   un préfixe et un seul ... les cases s'adressent à « P + reste », et le relevé garde les noms tels que la carte les écrit ;
//   aucun, ou plusieurs ...... l'éclaireur continue — 28 novembre 2026, décision de Boss (« l'éclaireur n'a rien à refuser », 12 novembre) :
//                              la case du compte (« compter_prefixes ») rend combien il en a trouvé, et chaque case qui s'adresse à
//                              une table de la carte rend « fermé », avec la raison que la carte déclare (« raison »). Il ne choisit
//                              pas, il ne devine pas : aucune de ces cases n'est cochée au hasard ;
//   la borne n'est pas tenue . le catalogue ne montrerait pas les tables : chaque case qui en lit une rend « fermé », avec la raison de
//                              la borne (« demande d'accès » jusqu'au 10 décembre 2026).
const SANS_PREFIXE = { vers: (n) => n, depuis: (n) => n };
async function prefixeDesTables(d, ctx) {
  const b = await borneTenue(d.borne, ctx);
  if (b.erreur) return { demande: reponse(b.erreur, ctx).raison || d.borne.raison };
  if (!b.tenue) return { demande: d.borne.raison };
  const restes = d.temoins.map(t => String(t).slice(d.ecrit.length));
  const x = A.prefixe(restes);   // la requête au catalogue des tables : celle de l'adaptateur
  const r = await ctx.executer(x.sql, x.valeurs);
  if (!r.ok) return { demande: reponse(r, ctx).raison || d.borne.raison };
  const n = Number(r.lignes[0].n);
  if (n !== 1) return { n, ferme: d.raison };
  const P = String(r.lignes[0].p);
  // « ecrit » et « prefixe » exposés pour les cases qui lisent un contenu où le préfixe réel paraît (l'empreinte de la définition, 25 décembre 2026) :
  // le ramener au préfixe écrit rend l'empreinte invariante au préfixe du client. vers/depuis restent la traduction d'un NOM.
  return { n, ecrit: d.ecrit, prefixe: P,
           vers: (x) => String(x).startsWith(d.ecrit) ? P + String(x).slice(d.ecrit.length) : x,
           depuis: (x) => typeof x === 'string' && x.startsWith(P) ? d.ecrit + x.slice(P.length) : x };
}
// LE NOM D'UNE TABLE DE LA CARTE, TEL QUE LA BASE LE PORTE, échappé ; null quand la borne du préfixe n'est pas tenue, ou quand le
// préfixe n'est pas seul : la case rend alors « fermé », avec la raison de l'un ou de l'autre (« demande », « ferme » : les deux causes que
// prefixeDesTables distingue, et que la case ne distingue plus depuis le 10 décembre 2026).
const laTable = (nom, ctx) => { const T = ctx.tables || SANS_PREFIXE; return T.demande || T.ferme ? null : q(T.vers(nom)); };
const sansTable = (ctx) => ferme(ctx.tables.demande || ctx.tables.ferme);

// CE QUE LE MOTEUR A RÉPONDU QUAND IL N'A PAS RENDU DE LIGNES — son code, que la table des états de l'adaptateur traduit (« etatDuCode ») :
//   « fermé » ...... le droit refusé : « fermé », avec le code ;
//   « ouvert 0 » ... l'endroit absent, et le code que la carte déclare pour une table absente : « ouvert », avec le compte de ce qui
//                    n'existe pas — « vide », que la case donne : sa ligne à zéro quand elle n'a pas de groupe, aucune ligne sinon (10 décembre 2026).
// TOUT AUTRE RÉPONSE N'EST AUCUN DES DEUX MOTS : elle n'est pas écrite comme si elle en était un, et elle arrête la carte.
const ETAT_FERME = FERME, ETAT_OUVERT_ZERO = OUVERT + ' 0';   // les deux états de la table de l'adaptateur
function reponse(r, ctx, vide = []) {
  const etat = A.etatDuCode(r.code);
  if (etat === ETAT_FERME) return ferme(r.code);
  if (r.code === ctx.codeTableAbsente || etat === ETAT_OUVERT_ZERO) return { statut: OUVERT, lignes: vide };
  throw Object.assign(new Error(`le moteur a répondu « ${r.code || String(r.raison || '').split(String.fromCharCode(10))[0]} », qui n'est aucun des deux mots`), { code: r.code || 'SANS_CODE' });
}
// LE COMPTE À ZÉRO D'UNE CASE SANS GROUPE : une ligne, un zéro par nombre ; avec un groupe, aucune ligne.
const zero = (groupes, nombres) => (groupes.length ? [] : [nombres.map(() => 0)]);
const versLignes = (rows, nbGroupes, avecNombres) => rows.map(x => {
  const l = [];
  for (let i = 1; i <= nbGroupes; i++) l.push(x['g' + i]);
  for (const k of avecNombres) l.push(x[k]);
  return l;
});
// LES COMPTES D'UNE CASE QUI COMPTE PAR NOM OU PAR MOTIF — 10 décembre 2026 : par groupe, un groupe à 0 ne se rend pas (aucune ligne : zéro
// groupe) ; sans groupe, la ligne se rend toujours, 0 compris.
const compteParGroupe = (rows, groupes) => versLignes(rows, groupes.length, ['n']).filter(l => !groupes.length || Number(l[l.length - 1]) > 0);
const groupesSql = (g) => g.map((x, i) => `${q(x[0])} AS g${i + 1}`);
const groupBy = (g) => g.length ? ' GROUP BY ' + g.map(x => q(x[0])).join(', ') : '';

// ── REPLIER CE QUI N'EST PAS SUR LA LISTE — 26 novembre 2026. La requête de la case (« interne ») rend une ligne par groupe
// (g1…gk) et ses nombres. Si la carte porte une liste pour l'un de ses champs, la base elle-même la relit : une valeur de la
// liste garde son nom ; les autres se replient en une seule ligne par groupe restant, qui dit combien elles sont (« d ») et la
// somme de leurs nombres. LE NOM D'UNE VALEUR HORS LISTE NE SORT PAS DE LA BASE : la requête extérieure ne le rend jamais.
// La comparaison est octet pour octet. Le regroupement se fait par POSITION : dans un GROUP BY, le moteur cherche un nom parmi
// les colonnes de la sous-requête avant les alias, et un alias homonyme regrouperait par la valeur d'origine.
// champs : les noms des champs de la ligne, dans l'ordre (g1…gk) ; nombres : les clés de ses nombres. T — 27 novembre 2026 : une liste
// de tables se compare sous le préfixe trouvé, et un nom de la liste se rend tel que la carte l'écrit (voir « prefixeDesTables »).
function replier(interne, valeurs, champs, nombres, listes, T = SANS_PREFIXE) {
  const cle = listes && typeof listes === 'object' ? Object.keys(listes)[0] : undefined;
  const k = cle === undefined ? -1 : champs.indexOf(cle);
  if (k < 0) return { sql: interne, valeurs, lignes: (rows) => rows, hors: () => false };
  const connus = (Array.isArray(listes[cle]) ? listes[cle] : []).map(T.vers);   // les noms tels que la base les porte
  const test = connus.length ? `${BIN('x.g' + (k + 1))} IN (${connus.map(() => BIN('?')).join(', ')})` : '0 = 1';
  const choisis = [`CASE WHEN ${test} THEN 1 ELSE 0 END AS connu`,
    ...champs.map((c, i) => i === k ? `CASE WHEN ${test} THEN x.g${i + 1} END AS o${i + 1}` : `x.g${i + 1} AS o${i + 1}`),
    'COUNT(*) AS d', ...nombres.map(n => `${A.entierSigne(`SUM(x.${n})`)} AS ${n}`)];
  const sql = `SELECT ${choisis.join(', ')} FROM (${interne}) x GROUP BY ${champs.map((c, i) => i + 2).concat([1]).join(', ')}`;
  return {
    sql, valeurs: [...connus, ...connus, ...valeurs],   // dans l'ordre des marques : les deux tests, puis la sous-requête
    lignes: (rows) => rows.map(r => {
      const o = {};
      champs.forEach((c, i) => { o['g' + (i + 1)] = i === k ? (Number(r.connu) !== 1 ? HORS_LISTE(r.d) : T.depuis(r['o' + (i + 1)])) : r['o' + (i + 1)]; });
      for (const n of nombres) o[n] = r[n];
      return o;
    }),
    // au moins une ligne repliée hors liste : la case sera « fermé » (10 décembre 2026) — SEULEMENT pour une liste d'objets de l'éditeur, règle
    // de Boss du 11 décembre 2026 : une liste VIDE déclare que rien n'est à l'éditeur, elle masque des valeurs du client (le nom de la base), et
    // son pli compte sans fermer
    hors: (rows) => connus.length > 0 && rows.some(r => Number(r.connu) !== 1),
  };
}

// ── LE LISTING, REPLIÉ — 26 novembre 2026. Un chemin de la liste garde son nom et sa taille. Un chemin hors liste dans une zone
// propre au client se compte dans le dossier de premier niveau de sa zone, qui ne se nomme pas : une ligne par zone (ses
// dossiers, et ses fichiers hors dossier), puis une ligne par dossier (ses fichiers, sa taille). Les autres chemins hors liste
// se replient en une ligne : « hors liste : N » et la somme de leurs tailles. Une zone « . » est la racine entière.
// Il rend les lignes et le nombre de chemins hors liste (« hors ») : au moins un, la case est « fermé » (10 décembre 2026). Un chemin
// d'une zone propre au client n'est pas hors liste : la carte déclare la zone, et il s'y compte.
function replierListing(lignes, listes, zones, alteres = new Set()) {   // alteres : les chemins de la liste dont l'empreinte diffère (12 décembre 2026)
  const avecListe = listes && typeof listes === 'object' && Array.isArray(listes.chemin);
  const lesZones = Array.isArray(zones) ? zones : [];
  if (!avecListe && !lesZones.length) return { lignes, hors: 0 };
  const connus = new Set((avecListe ? listes.chemin : []).filter(r => !alteres.has(r)));   // un fichier altéré n'est plus celui de la liste : il sort hors liste
  const somme = (a, t) => (t === null || t === undefined ? a : a + Number(t));
  const parZone = new Map(lesZones.map(z => [z, { dossiers: new Map(), seuls: 0, taille: 0 }]));
  const dans = (z, r) => z === '.' ? r : (r.startsWith(z + '/') ? r.slice(z.length + 1) : null);
  const gardees = [];
  let hors = 0, tailleHors = 0;
  for (const [r, t] of lignes) {
    if (connus.has(r)) { gardees.push([r, t]); continue; }
    const z = lesZones.find(x => dans(x, r) !== null);
    if (z === undefined) { hors++; tailleHors = somme(tailleHors, t); continue; }
    const reste = dans(z, r), i = reste.indexOf('/'), Z = parZone.get(z);
    Z.taille = somme(Z.taille, t);
    if (i < 0) { Z.seuls++; continue; }
    const d = Z.dossiers.get(reste.slice(0, i)) || { fichiers: 0, taille: 0 };
    d.fichiers++; d.taille = somme(d.taille, t);
    Z.dossiers.set(reste.slice(0, i), d);
  }
  if (hors) gardees.push([HORS_LISTE(hors), tailleHors]);
  for (const [z, Z] of parZone) {
    gardees.push([`zone ${z}/ : ${Z.dossiers.size} dossier(s), ${Z.seuls} fichier(s) hors dossier`, Z.taille]);
    for (const d of Z.dossiers.values()) gardees.push([`zone ${z}/ · un dossier : ${d.fichiers} fichier(s)`, d.taille]);
  }
  return { lignes: gardees, hors: avecListe && listes.chemin.length > 0 ? hors : 0 };   // une liste vide ne ferme pas (règle de Boss du 11 décembre 2026)
}

// ── LES QUATORZE INSTRUCTIONS.
const INSTRUCTIONS = {

  // 1. Dire si un nom exact est présent dans une colonne d'une table, et à quels groupes. Sans groupe, son compte : 1 s'il est
  //    présent, 0 sinon — 10 décembre 2026 : « ouvert » dit ce qu'il a compté, zéro compris ; avec un groupe, aucune ligne dit zéro groupe.
  presence_par_nom: {
    parametres: { table: 'identifiant', colonne_nom: 'identifiant', nom: 'nom', groupes: 'groupes' },
    ligne: (p) => p.groupes.length ? p.groupes.map(g => [g[0], g[1]]) : [['nombre', 'nombre']],
    tri: (p) => p.groupes.length ? 'champs' : 'aucun',
    async executer(p, ctx) {
      const choisis = p.groupes.length ? groupesSql(p.groupes).join(', ') : '1 AS g0';
      const table = laTable(p.table, ctx);
      if (table === null) return sansTable(ctx);
      const sql = `SELECT DISTINCT ${choisis} FROM ${table} WHERE ${BIN(q(p.colonne_nom))} = ${BIN('?')}`;
      const r = await ctx.executer(sql, [p.nom]);
      if (!r.ok) return reponse(r, ctx, zero(p.groupes, [0]));
      return { statut: OUVERT, lignes: p.groupes.length ? versLignes(r.lignes, p.groupes.length, []) : [[r.lignes.length ? 1 : 0]] };
    },
  },

  // 2. Compter, par groupe, les noms d'une colonne qui suivent un motif ancré : un début, une ou
  //    plusieurs classes, une fin. La machine écrit l'expression ; la carte n'en donne que les morceaux.
  compter_par_motif: {
    parametres: { table: 'identifiant', colonne_nom: 'identifiant', motif: 'motif', groupes: 'groupes' },
    ligne: (p) => [...p.groupes.map(g => [g[0], g[1]]), ['nombre', 'nombre']],
    tri: (p) => p.groupes.length ? 'champs' : 'aucun',
    async executer(p, ctx) {
      const expr = '^' + p.motif.prefixe + '[' + p.motif.classes.join('') + ']+' + p.motif.suffixe + '$';
      const table = laTable(p.table, ctx);
      if (table === null) return sansTable(ctx);
      const sql = `SELECT ${[...groupesSql(p.groupes), 'COUNT(*) AS n'].join(', ')} FROM ${table} WHERE ${A.suitLeMotif(q(p.colonne_nom))}${groupBy(p.groupes)}`;
      const r = await ctx.executer(sql, [expr]);
      if (!r.ok) return reponse(r, ctx, zero(p.groupes, ['n']));
      return { statut: OUVERT, lignes: compteParGroupe(r.lignes, p.groupes) };
    },
  },

  // 3. Compter, par groupe, les lignes qui portent un nom exact.
  compter_par_nom: {
    parametres: { table: 'identifiant', colonne_nom: 'identifiant', nom: 'nom', groupes: 'groupes' },
    ligne: (p) => [...p.groupes.map(g => [g[0], g[1]]), ['nombre', 'nombre']],
    tri: (p) => p.groupes.length ? 'champs' : 'aucun',
    async executer(p, ctx) {
      const table = laTable(p.table, ctx);
      if (table === null) return sansTable(ctx);
      const sql = `SELECT ${[...groupesSql(p.groupes), 'COUNT(*) AS n'].join(', ')} FROM ${table} WHERE ${BIN(q(p.colonne_nom))} = ${BIN('?')}${groupBy(p.groupes)}`;
      const r = await ctx.executer(sql, [p.nom]);
      if (!r.ok) return reponse(r, ctx, zero(p.groupes, ['n']));
      return { statut: OUVERT, lignes: compteParGroupe(r.lignes, p.groupes) };
    },
  },

  // 4. Compter les lignes d'une table, par groupe ; et, si la carte le demande, combien ont une
  //    colonne non vide — sans jamais lire ce qu'elle contient. Une table qui peut manquer rend
  //    « ouvert » et son compte à zéro quand le moteur rend le code déclaré sur la carte pour une table absente (10 décembre 2026).
  //    ET SI LA CARTE NOMME LA COLONNE DU NOM DES OBJETS COMPTÉS (« colonne_du_nom ») — 12 novembre 2026 au soir : combien
  //    portent un nom, et combien n'en portent pas (nul, ou vide). LE NOM N'EST JAMAIS LU : la base compte, et rien d'autre
  //    ne sort. La carte ne la nomme que pour des objets qui peuvent ne pas en avoir.
  //    ET SI LA CARTE PORTE UNE LISTE POUR UN DE SES GROUPES (« listes ») — 26 novembre 2026 : les valeurs de la liste se
  //    nomment, les autres se replient en « hors liste : N » (voir « replier »).
  compter_lignes: {
    parametres: { table: 'identifiant', groupes: 'groupes', colonne_non_vide: 'identifiant?', colonne_du_nom: 'identifiant?', table_peut_manquer: 'booleen', listes: 'listes?' },
    contraintes: ['liste_sur_un_champ'],
    ligne: (p) => [...p.groupes.map(g => [g[0], g[1]]), ['nombre', 'nombre'], ...(p.colonne_non_vide ? [['non_vide', 'nombre']] : []),
                   ...(p.colonne_du_nom ? [['avec_nom', 'nombre'], ['sans_nom', 'nombre']] : [])],
    tri: (p) => p.groupes.length ? 'champs' : 'aucun',
    async executer(p, ctx) {
      const table = laTable(p.table, ctx);
      if (table === null) return sansTable(ctx);
      const comptes = ['COUNT(*) AS n'], cles = ['n'];
      if (p.colonne_non_vide) { comptes.push(`COUNT(CASE WHEN ${A.nonVide(q(p.colonne_non_vide))} THEN 1 END) AS m`); cles.push('m'); }   // « non vide » : la comparaison de l'adaptateur (mandat Y)
      if (p.colonne_du_nom) {
        comptes.push(`COUNT(CASE WHEN ${A.nonVide(q(p.colonne_du_nom))} THEN 1 END) AS a`,
                     `COUNT(CASE WHEN ${A.vide(q(p.colonne_du_nom))} THEN 1 END) AS s`);
        cles.push('a', 's');
      }
      const sql = `SELECT ${[...groupesSql(p.groupes), ...comptes].join(', ')} FROM ${table}${groupBy(p.groupes)}`;
      const x = replier(sql, [], p.groupes.map(g => g[0]), cles, p.listes);
      const r = await ctx.executer(x.sql, x.valeurs);
      if (!r.ok) return reponse(r, ctx, zero(p.groupes, cles));
      return lu(versLignes(x.lignes(r.lignes), p.groupes.length, cles), x.hors(r.lignes));
    },
  },

  // 5. Compter des objets du catalogue de la base de la connexion. Le catalogue filtre selon les
  //    droits : la borne est obligatoire, et sans le droit, la case rend « fermé », avec la raison de la borne.
  //    Une liste (« listes ») porte sur l'un des champs que la lecture rend : ce qui n'y est pas se replie (voir « replier »), et la case
  //    est alors « fermé » (10 décembre 2026).
  compter_catalogue: {
    parametres: { objet: 'objet_catalogue', par: 'par_catalogue', borne: 'borne', listes: 'listes?' },
    contraintes: ['lecture_au_catalogue', 'liste_sur_un_champ'],
    ligne: (p) => { const c = CATALOGUE[p.objet + ':' + p.par]; return c ? [...c.ligne, ['nombre', 'nombre']] : []; },
    tri: (p) => p.par === 'aucun' ? 'aucun' : 'champs',
    async executer(p, ctx) {
      const b = await borneTenue(p.borne, ctx);
      if (b.erreur) return reponse(b.erreur, ctx);
      if (!b.tenue) return ferme(p.borne.raison);
      const c = CATALOGUE[p.objet + ':' + p.par];
      // UNE LISTE DE TABLES (le champ « table » du catalogue) se compare sous le préfixe trouvé — 27 novembre 2026
      const T = p.listes && aLui(p.listes, 'table') ? (ctx.tables || SANS_PREFIXE) : SANS_PREFIXE;
      if (T.demande || T.ferme) return sansTable(ctx);
      // CE QUE LE COMPTE NE VOIT PAS — 14 décembre 2026, mandat AC de Boss : « aucun compte incomplet ne sort en ouvert ; pas le droit = fermé,
      // jamais un nombre ». L'adaptateur dont le catalogue ne montre que ce que le compte peut lire déclare, pour cette lecture, combien d'objets
      // du catalogue complet le compte ne voit pas (« sans_droit ») : s'il en manque, « fermé », avec leur nombre, jamais leurs noms.
      const sd = await sansDroit(c.sans_droit, ctx); if (sd) return sd;
      const x = replier(c.sql, [], c.ligne.map(l => l[0]), ['n'], p.listes, T);
      const r = await ctx.executer(x.sql, x.valeurs);
      if (!r.ok) return reponse(r, ctx, p.par === 'aucun' ? [[0]] : []);
      return lu(versLignes(x.lignes(r.lignes), c.ligne.length, ['n']), x.hors(r.lignes));
    },
  },

  // 6. Compter les tables et vues du catalogue qui portent une colonne de ce nom exact.
  compter_tables_portant_colonne: {
    parametres: { colonne: 'identifiant', borne: 'borne' },
    ligne: () => [['nombre', 'nombre']],
    tri: () => 'aucun',
    async executer(p, ctx) {
      const b = await borneTenue(p.borne, ctx);
      if (b.erreur) return reponse(b.erreur, ctx);
      if (!b.tenue) return ferme(p.borne.raison);
      const x = A.tablesPortantColonne(p.colonne), sd = await sansDroit(x.sans_droit, ctx); if (sd) return sd;   // mandat AD : ce que le compte ne voit pas
      const r = await ctx.executer(x.sql, x.valeurs);
      if (!r.ok) return reponse(r, ctx, [[0]]);
      return { statut: OUVERT, lignes: [[r.lignes[0].n]] };
    },
  },

  // 7. Dire si des variables du serveur sont présentes au catalogue des variables. Leur valeur n'est
  //    jamais lue : la requête ne prend que leur nom. La case a lu : « ouvert », même quand aucune n'est présente — « present » et
  //    « absent » sont les marques de sa ligne, une par variable, pas le mot de la case (10 décembre 2026).
  presence_variables: {
    parametres: { variables: 'variables' },
    ligne: (p) => p.variables.map(v => [v[0] + '.' + v[1], 'presence']),
    tri: () => 'aucun',
    async executer(p, ctx) {
      const l = [];
      for (const [portee, nom] of p.variables) {
        const x = A.variablePresente(portee, nom);
        const r = await ctx.executer(x.sql, x.valeurs);
        if (!r.ok) return reponse(r, ctx);
        l.push(Number(r.lignes[0].n) > 0 ? 'present' : 'absent');
      }
      return { statut: OUVERT, lignes: [l] };
    },
  },

  // 8. Dire si le jeu de caractères et la collation de la base de la connexion sont posés au
  //    catalogue des bases. Leur nom n'est jamais lu. Comme la septième : « ouvert », et une marque par champ.
  presence_schema: {
    parametres: { champs: 'champs_schema', borne: 'borne' },
    ligne: (p) => p.champs.map(c => [c, 'presence']),
    tri: () => 'aucun',
    async executer(p, ctx) {
      const b = await borneTenue(p.borne, ctx);
      if (b.erreur) return reponse(b.erreur, ctx);
      if (!b.tenue) return ferme(p.borne.raison);
      const x = A.schema(p.champs);
      const r = await ctx.executer(x.sql, x.valeurs);
      if (!r.ok) return reponse(r, ctx);
      const l = p.champs.map((c, i) => (r.lignes.length && Number(r.lignes[0]['p' + i]) === 1) ? 'present' : 'absent');
      return { statut: OUVERT, lignes: [l] };
    },
  },

  // 9. Compter les privilèges du compte de la connexion, par portée, et ses rôles actifs. Aucun nom
  //    de privilège ni de rôle ne sort. L'ordre des lignes est fixe.
  compter_privileges: {
    parametres: {},
    ligne: () => [['portee', 'nom'], ['nombre', 'nombre']],
    tri: () => 'fixe',
    async executer(p, ctx) {
      const l = [];
      for (const [nom, sql] of A.PRIVILEGES.portees) {   // les portées et leurs requêtes, dans l'ordre de l'adaptateur
        const r = await ctx.executer(sql, []);
        if (!r.ok) return reponse(r, ctx);
        l.push([nom, r.lignes[0].n]);
      }
      const r = await ctx.executer(A.PRIVILEGES.roles, []);
      if (!r.ok) return reponse(r, ctx);
      l.push(['roles', r.lignes[0].n]);
      return { statut: OUVERT, lignes: l };
    },
  },

  // 10. Lister, sous une racine déclarée à l'appel, chaque fichier : son chemin relatif (séparateur
  //     « / ») et sa taille, telle que le listing la donne. Aucun fichier n'est ouvert, aucune date
  //     n'est relevée, aucun lien n'est suivi : un lien s'écrit sans taille (null).
  //     UNE RACINE DONT L'INTÉGRATEUR N'A PAS DONNÉ LE CHEMIN rend « fermé » : il y a quelque chose, et le chemin manque
  //     pour le voir. Une racine donnée qui n'existe pas, ou qui n'est pas un dossier, rend « fermé », sa raison (12 décembre 2026, mandats H et I). Un dossier à
  //     exclure dont le chemin n'est pas donné ne peut pas être écarté : il n'est pas reconnu, et la racine se liste sans lui.
  //     Un listing que le système refuse (EACCES, EPERM) rend « fermé », avec son code : pas de listing à moitié.
  //     ET SI LA CARTE PORTE LA LISTE DES CHEMINS DU LOGICIEL (« listes », champ « chemin ») ET SES ZONES — 26 novembre 2026 :
  //     un chemin de la liste se nomme ; les autres se comptent, sans un nom (voir « replierListing ») ; un seul chemin hors liste,
  //     et la case est « fermé », ses lignes gardées (10 décembre 2026). ET SI ELLE PORTE LES EMPREINTES SIGNÉES (« empreintes ») — 12 décembre 2026 : un fichier de la liste dont l'empreinte diffère sort hors liste (« empreintesAlterees »). ET LES DOSSIERS SE COMPTENT, VIDES COMPRIS — 13 décembre 2026, mandat U : une ligne de plus, pareille dans chaque case (« ligneDesDossiers »).
  lister_racine: {
    sansBase: true,
    parametres: { racine: 'symbole', exclure: 'symboles', listes: 'listes?', zones: 'zones?', empreintes: 'empreintes?' },
    contraintes: ['racine_hors_des_exclus', 'liste_sur_un_champ', 'empreintes_dans_la_liste'],
    ligne: () => [['chemin', 'nom'], ['taille', 'nombre']],
    tri: () => 'champs',
    async executer(p, ctx) {
      if (!aLui(ctx.racines, p.racine)) return ferme(`le chemin de la racine « ${p.racine} » n'a pas été donné par l'intégrateur`);
      const racine = ctx.racines[p.racine];
      const exclus = [];
      for (const s of p.exclure || []) if (aLui(ctx.racines, s)) exclus.push(path.relative(racine, ctx.racines[s]).split(path.sep).join('/'));
      const pareil = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
      let st;
      try { st = fs.lstatSync(racine); } catch (e) {
        // UNE RACINE DONNÉE QUI N'EXISTE PAS, OU QUI N'EST PAS UN DOSSIER, N'EST PAS UN DOSSIER VIDE — 12 décembre 2026, mandats H et I de Boss :
        // « fermé », avec sa raison. Jusque-là « ouvert », sans ligne : un chemin mal tapé, ou un fichier, passait pour un dossier vide.
        if (e.code === 'ENOENT') return ferme(RACINE_ABSENTE);
        if (REFUS_DU_SYSTEME.includes(e.code)) return ferme(e.code);
        throw e;
      }
      if (!st.isDirectory()) return ferme(RACINE_PAS_UN_DOSSIER);
      const lignes = [], dossiers = [];   // dossiers : chaque dossier parcouru sous la racine, vides compris (13 décembre 2026, mandat U, « ligneDesDossiers »)
      const pile = [''];
      try {
        while (pile.length) {
          const rel = pile.pop();
          const entrees = fs.readdirSync(rel ? path.join(racine, rel) : racine);
          for (const e of entrees) {
            const r = rel ? rel + '/' + e : e;
            const s = fs.lstatSync(path.join(racine, r));
            if (s.isSymbolicLink()) lignes.push([r, null]);
            else if (s.isDirectory()) { if (!exclus.some(x => pareil(x, r))) { pile.push(r); dossiers.push(r); } }
            else if (s.isFile()) lignes.push([r, s.size]);
            else lignes.push([r, null]);
          }
        }
      } catch (e) { if (REFUS_DU_SYSTEME.includes(e.code)) return ferme(e.code); throw e; }
      const a = empreintesAlterees(racine, lignes, p.empreintes); if (a.ferme) return a.ferme; const x = replierListing(lignes, p.listes, p.zones, a.alteres);
      return lu([...x.lignes, ligneDesDossiers(dossiers)], x.hors > 0);
    },
  },

  // 11. Ne pas regarder, parce que c'est hors de portée par nature, et le dire avec une raison fixe.
  non_collecte: {
    sansBase: true,
    parametres: { raison: 'raison' },
    ligne: () => [],
    tri: () => 'aucun',
    async executer(p) { return { statut: FERME, raison: p.raison }; },
  },

  // 12. Dire combien de préfixes portent les tables témoins de la carte — 28 novembre 2026, décision de Boss. Le nombre est trouvé une
  //     fois, avant la première case (« prefixeDesTables ») ; la case le rend, et jamais le préfixe. Sans la borne du préfixe, « fermé ».
  //     Une carte qui ne déclare pas de préfixe n'a rien à compter : « fermé », avec sa raison — rien n'a été cherché, ce n'est pas un
  //     zéro (10 décembre 2026) ; cela ne devrait pas arriver, puisque le compositeur de l'atelier refuse une telle carte.
  compter_prefixes: {
    parametres: {},
    ligne: () => [['nombre', 'nombre']],
    tri: () => 'aucun',
    async executer(p, ctx) {
      const T = ctx.tables;
      if (!T) return ferme('la carte ne déclare pas le préfixe de ses tables : rien à compter');
      if (T.demande) return ferme(T.demande);
      return { statut: OUVERT, lignes: [[T.n]] };
    },
  },

  // 13. Compter, sous une racine déclarée à l'appel, les fichiers du logiciel plus récents que son paquet — 28 novembre 2026, décision
  //     de Boss (« le signal A ») : un fichier de la liste touché après l'installation garde son nom et sa taille, et sa date de
  //     modification devient plus récente que la plus récente du paquet, que la carte déclare (« apres », un instant UTC). Un « lstat »
  //     par chemin de la liste, et rien d'autre : aucun fichier n'est ouvert, aucune empreinte n'est calculée, AUCUNE DATE NE SORT — la
  //     date du client est comparée ici, et seul le compte s'écrit. Une ligne par dossier de premier niveau de la liste (« . » pour la
  //     racine elle-même) : combien de ses fichiers sont examinés, combien sont plus récents. Un chemin absent, un lien, ou ce qui n'est
  //     pas un fichier n'est pas examiné. Une racine non donnée rend « fermé » ; une racine absente, « fermé » aussi (12 décembre 2026) ; un refus
  //     du système, « fermé », avec son code ; un instant illisible arrête la carte, comme une réponse qui n'est aucun des mots.
  //     UNE INSTALLATION QUI N'A PAS GARDÉ LES DATES DU PAQUET (un envoi par FTP, un clone, une copie sans les dates) rend autant de
  //     plus récents que d'examinés : la case ne juge pas, l'atelier le lit.
  compter_plus_recents: {
    sansBase: true,
    parametres: { racine: 'symbole', exclure: 'symboles', listes: 'listes', apres: 'instant' },
    contraintes: ['racine_hors_des_exclus', 'liste_sur_un_champ'],
    ligne: () => [['dossier', 'nom'], ['examines', 'nombre'], ['plus_recents', 'nombre']],
    tri: () => 'champs',
    async executer(p, ctx) {
      if (!aLui(ctx.racines, p.racine)) return ferme(`le chemin de la racine « ${p.racine} » n'a pas été donné par l'intégrateur`);
      const racine = ctx.racines[p.racine];
      const apres = Date.parse(String(p.apres));
      if (!Number.isFinite(apres)) throw Object.assign(new Error(`l'instant « ${String(p.apres).slice(0, 40)} » ne se lit pas`), { code: 'INSTANT_ILLISIBLE' });
      const exclus = [];
      for (const s of p.exclure || []) if (aLui(ctx.racines, s)) exclus.push(path.relative(racine, ctx.racines[s]).split(path.sep).join('/'));
      const pareil = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
      const sousUnExclu = (r) => exclus.some(x => pareil(r.slice(0, x.length), x) && (r.length === x.length || r[x.length] === '/'));
      let st;
      try { st = fs.lstatSync(racine); } catch (e) {
        if (e.code === 'ENOENT') return ferme(RACINE_ABSENTE);   // 12 décembre 2026, mandat H : voir lister_racine
        if (REFUS_DU_SYSTEME.includes(e.code)) return ferme(e.code);
        throw e;
      }
      if (!st.isDirectory()) return ferme(RACINE_PAS_UN_DOSSIER);
      const parDossier = new Map();
      for (const r of (p.listes && Array.isArray(p.listes.chemin) ? p.listes.chemin : [])) {
        if (sousUnExclu(r)) continue;
        let s;
        try { s = fs.lstatSync(path.join(racine, r)); } catch (e) {
          if (e.code === 'ENOENT' || e.code === 'ENOTDIR') continue;
          if (REFUS_DU_SYSTEME.includes(e.code)) return ferme(e.code);
          throw e;
        }
        if (!s.isFile()) continue;
        const i = r.indexOf('/'), d = i < 0 ? '.' : r.slice(0, i);
        const x = parDossier.get(d) || [0, 0];
        x[0]++;
        if (s.mtimeMs > apres) x[1]++;
        parDossier.set(d, x);
      }
      return { statut: OUVERT, lignes: [...parDossier].map(([d, x]) => [d, x[0], x[1]]) };
    },
  },

  // 14. Comparer une version qu'une table de réglages enregistre à celle que la carte déclare — 28 novembre 2026, décision de Boss
  //     (« le gag 11 ») : l'éclaireur signale quand la version enregistrée en base n'est pas celle que déclare la carte. LE GESTE : la
  //     version comparée est celle du premier des noms de la carte (« noms », dans son ordre) qui porte une valeur ; une valeur vide ne
  //     porte rien. LA RÈGLE N'EST PLUS ICI — 13 décembre 2026, mandat W de Boss (« la carrosserie sort du moteur ») : quel nom passe avant
  //     lequel est la règle du logiciel, et c'est la carte qui la porte, par l'ordre de ses noms ; sa déclaration dit d'où elle vient. (Elle
  //     était écrite ici : « nom » d'abord, « repli » sinon.) LA BASE COMPARE ELLE-MÊME, octet pour octet : la requête ne rend que 1 ou 0, et
  //     AUCUNE VALEUR NE SORT — ni la lue, ni l'attendue. Une ligne par groupe : ses champs, puis « conforme » ou « différente ». Aucun nom
  //     porteur d'une valeur : « ouvert », aucune ligne (« absent » jusqu'au 10 décembre 2026). (Du lot 3b au lot 3c de P-94, le 6 décembre 2026, elle a rendu aussi la version lue ; décision de
  //     Boss, lot 3c : « aucune valeur ne sort de l'éclaireur ». Elle rend de nouveau la seule comparaison.)
  comparer_version: {
    parametres: { table: 'identifiant', colonne_nom: 'identifiant', colonne_valeur: 'identifiant', noms: 'noms', attendu: 'version', groupes: 'groupes' },
    ligne: (p) => [...p.groupes.map(g => [g[0], g[1]]), ['version', 'nom']],
    tri: (p) => p.groupes.length ? 'champs' : 'aucun',
    async executer(p, ctx) {
      const table = laTable(p.table, ctx);
      if (table === null) return sansTable(ctx);
      const N = BIN(q(p.colonne_nom)), V = BIN(q(p.colonne_valeur)), X = BIN('?'), noms = p.noms.map(String);
      // les marques, dans l'ordre : pour chaque nom sauf le dernier, porte-t-il une valeur, et la sienne est-elle « attendu » ; puis celle du
      // dernier ; puis les noms cherchés. HAVING : sans groupe, une agrégation rend une ligne même sur zéro ligne, et elle dirait « différente ».
      const egal = `MIN(CASE WHEN ${N} = ${X} THEN CASE WHEN ${V} = ${X} THEN 1 ELSE 0 END END)`;
      const choix = noms.length === 1 ? `${egal} AS egal` : `CASE ${noms.slice(0, -1).map(() => `WHEN MAX(CASE WHEN ${N} = ${X} THEN 1 ELSE 0 END) = 1 THEN ${egal} `).join('')}ELSE ${egal} END AS egal`;
      const sql = `SELECT ${[...groupesSql(p.groupes), choix].join(', ')} FROM ${table} WHERE ${N} IN (${noms.map(() => X).join(', ')}) AND ${A.nonVide(q(p.colonne_valeur))}${groupBy(p.groupes)} HAVING COUNT(*) > 0`;
      const r = await ctx.executer(sql, [...noms.slice(0, -1).flatMap(n => [n, n, p.attendu]), noms[noms.length - 1], p.attendu, ...noms]);
      if (!r.ok) return reponse(r, ctx);
      if (r.lignes.length === 0) return { statut: OUVERT, lignes: [] };
      return { statut: OUVERT, lignes: r.lignes.map(x => [...versLignes([x], p.groupes.length, [])[0], Number(x.egal) === 1 ? 'conforme' : 'différente']) };
    },
  },
};

// LA FORME D'UN INSTANT — 28 novembre 2026 : la date de référence qu'une carte déclare (« apres » de « compter_plus_recents »), en UTC,
// à la seconde. Elle est posée ici, après les instructions, pour qu'aucune ligne citée plus haut ne bouge.
FORMES.instant = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/;
// LA FORME D'UNE VERSION — 28 novembre 2026, « le gag 11 » : la version du logiciel qu'une carte déclare (« attendu » de
// « comparer_version »), de deux à quatre nombres séparés par des points (« 24.0.0 »).
FORMES.version = /^[0-9]{1,4}([.][0-9]{1,4}){1,3}$/;
// COMPARER, JAMAIS RELEVER — P-94, lot 3c, décision de Boss du 6 décembre 2026 : « aucune valeur ne sort de l'éclaireur » ; il tourne avant
// l'accord. Les lots 3a et 3b, le même jour, lui avaient fait sortir la version du moteur, ses fuseaux et la version du logiciel (« lire_variables »,
// alors la quinzième instruction, retirée ici, et la version lue par « comparer_version », retirée aussi) : aucune n'était nécessaire. LA CARTE
// PORTE LE SEUIL QUE L'ATELIER EMPLOIE, ET LA BASE COMPARE ELLE-MÊME : la requête ne rend qu'un nombre, et aucune valeur ne sort. Posées ici, après
// les instructions, pour qu'aucune ligne citée plus haut ne bouge. Chaque exécution est une fonction nommée, que la mutation vise par son nom
// (cartographe/mutation-cibles.json, « eclaireur-comparaisons ») ; leur banc est eclaireur/banc-instructions.js.
//
// 15. Comparer la version du moteur à un seuil que la carte déclare : « moteur », le nom que la version doit porter (celui de la carte) ; « au_moins »,
//     la version du seuil, dont la comparaison prend les deux premiers nombres (« 11.3 » : le droit qui ne fait que lire les routines existe-t-il).
//     Une ligne : « atteint », « en dessous », ou « autre moteur » quand la version ne porte pas le nom. Rien au catalogue : « ouvert »,
//     aucune ligne (10 décembre 2026).
INSTRUCTIONS.comparer_version_du_moteur = {
  parametres: { moteur: 'nom', au_moins: 'version' },
  ligne: () => [['version_du_moteur', 'nom']],
  tri: () => 'aucun',
  executer: comparerVersionDuMoteur,
};
async function comparerVersionDuMoteur(p, ctx) {
  const [majeur, mineur] = String(p.au_moins).split('.').map(Number);
  const x = A.versionDuMoteur(p.moteur, majeur, mineur);   // la requête : celle de l'adaptateur, qui rend 2, 1 ou 0
  const r = await ctx.executer(x.sql, x.valeurs);
  if (!r.ok) return reponse(r, ctx);
  if (!r.lignes.length) return { statut: OUVERT, lignes: [] };
  const dit = ['en dessous', 'atteint', 'autre moteur'][Number(r.lignes[0].c)];
  if (!dit) throw Object.assign(new Error(`la base a rendu « ${String(r.lignes[0].c).slice(0, 20)} », qui n'est aucune des trois comparaisons`), { code: 'COMPARAISON_ILLISIBLE' });
  return { statut: OUVERT, lignes: [[dit]] };
}
// 16. Comparer deux variables du serveur que la carte nomme (« variables », exactement deux), octet pour octet : la première est-elle la même que
//     la seconde, ou porte-t-elle le nom que la carte déclare pour dire qu'elle la suit (« ou_nom » : « SYSTEM », pour un fuseau qui suit celui
//     du système) ? Une ligne : « le même » ou « un autre ». L'une des deux absente du catalogue : « ouvert », aucune ligne. Deux variables, ni plus ni moins :
//     sinon la carte s'arrête. LA LIMITE, DITE : c'est la déclaration qui se compare, pas le décalage — un fuseau écrit « +07:00 » contre un
//     système « Asia/Bangkok » se dit « un autre », même si l'heure est la même aujourd'hui.
INSTRUCTIONS.comparer_variables = {
  parametres: { variables: 'variables', ou_nom: 'nom' },
  ligne: () => [['comparaison', 'nom']],
  tri: () => 'aucun',
  executer: comparerVariables,
};
async function comparerVariables(p, ctx) {
  if (!Array.isArray(p.variables) || p.variables.length !== 2) throw Object.assign(new Error('comparer_variables compare exactement deux variables'), { code: 'CARTE_MAL_FORMEE' });
  const x = A.deuxVariables(p.variables, p.ou_nom);   // la requête et ses paramètres dans l'ordre de leurs « ? » : ceux de l'adaptateur
  const r = await ctx.executer(x.sql, x.valeurs);
  if (!r.ok) return reponse(r, ctx);
  if (!r.lignes.length || r.lignes[0].c === null || r.lignes[0].c === undefined) return { statut: OUVERT, lignes: [] };
  return { statut: OUVERT, lignes: [[Number(r.lignes[0].c) === 1 ? 'le même' : 'un autre']] };
}

// L'EXCEPTION : LIRE UN FICHIER DU PAQUET, POUR SON EMPREINTE SEULEMENT — décision de Boss du 12 décembre 2026 (mandat L, étape 1) : « l'éclaireur
// peut lire les fichiers du paquet de l'éditeur, seulement pour en calculer l'empreinte et la comparer à la liste signée » ; un fichier du logiciel
// dont l'empreinte diffère sort « hors liste » (donc « fermé »), sans son contenu ; « il ne lit aucun autre fichier ». (La décision nomme le logiciel ; ici, on ne le nomme pas.) La liste signée est
// celle que l'éditeur livre dans son paquet (sa liste des fichiers, algorithme sha256 ; la notice dit laquelle) ; la carte en porte les empreintes, chemin par
// chemin (« empreintes » de lister_racine), et seulement pour des chemins de sa liste (contrainte « empreintes_dans_la_liste », tenue par
// l'atelier). CE QUI EST LU : un fichier que le listing a trouvé comme fichier (pas un lien, pas un dossier) ET dont la carte porte l'empreinte —
// rien d'autre ; il est lu en entier, son empreinte sha256 calculée ici, comparée octet pour octet, et le contenu est oublié : RIEN N'EN SORT, ni
// l'empreinte lue, ni l'attendue. Un fichier dont l'empreinte diffère n'est plus celui de la liste : replierListing le compte hors liste, avec
// sa taille, sans son nom. Une lecture que le système refuse rend « fermé », avec son code, comme le listing : pas de case à moitié.
// Posée ici, après les instructions, pour que les lignes citées plus haut ne bougent pas.
FORMES.empreinte = /^[0-9a-f]{64}$/;
function empreintesAlterees(racine, lignes, empreintes) {
  const alteres = new Set();
  if (!empreintes || typeof empreintes !== 'object') return { alteres };
  const crypto = require('crypto');
  for (const [r, t] of lignes) {
    if (t === null || t === undefined || !Object.prototype.hasOwnProperty.call(empreintes, r)) continue;
    let h;
    try { h = crypto.createHash('sha256').update(fs.readFileSync(path.join(racine, r))).digest('hex'); }
    catch (e) { if (REFUS_DU_SYSTEME.includes(e.code)) return { ferme: ferme(e.code) }; throw e; }
    if (h !== String(empreintes[r])) alteres.add(r);
  }
  return { alteres };
}

// 17. Dire, mot par mot, la valeur d'UNE variable du serveur dont la valeur est une liste de mots séparés par « , » — 12 décembre 2026, mandat M de
//     Boss, étape 1 (le mode SQL) : « l'éclaireur rapporte la valeur GLOBALE du mode SQL, mot par mot. Ces mots sont le vocabulaire du moteur (règle
//     du 26 novembre : ce qui appartient à l'éditeur se nomme). Un mot qui n'est pas dans la liste des modes connus de cette version sort « hors
//     liste » (donc « fermé »), sans son nom. » « variables » : exactement une, [portée, nom] ; « listes » : { mot: [...] }, le vocabulaire que la
//     carte déclare. LA BASE COMPTE ELLE-MÊME : la requête rend combien de mots porte la valeur, et, pour chaque mot de la liste, s'il y est
//     (octet pour octet, par la requête de l'adaptateur) ; elle ne sélectionne aucune valeur, et un mot hors liste ne quitte pas la base. Une ligne par mot de la
//     liste présent, dans l'ordre de la liste ; s'il en reste, « hors liste : N », et la case est « fermé ». Une valeur vide, ou la variable
//     absente du catalogue : « ouvert », aucune ligne. Une variable, ni plus ni moins : sinon la carte s'arrête. Posée ici, après les
//     instructions, pour qu'aucune ligne citée plus haut ne bouge.
INSTRUCTIONS.lister_mots_de_variable = {
  parametres: { variables: 'variables', listes: 'listes' },
  contraintes: ['liste_sur_un_champ'],
  ligne: () => [['mot', 'nom']],
  tri: () => 'aucun',
  executer: listerMotsDeVariable,
};
async function listerMotsDeVariable(p, ctx) {
  if (!Array.isArray(p.variables) || p.variables.length !== 1) throw Object.assign(new Error('lister_mots_de_variable lit exactement une variable'), { code: 'CARTE_MAL_FORMEE' });
  const L = p.listes && Array.isArray(p.listes.mot) ? p.listes.mot.map(String) : [];
  const m = A.motsDeVariable(p.variables[0], L);   // la requête : celle de l'adaptateur — combien de mots, et chaque mot de la liste y est-il
  const r = await ctx.executer(m.sql, m.valeurs);
  if (!r.ok) return reponse(r, ctx);
  if (!r.lignes.length || r.lignes[0].n === null || r.lignes[0].n === undefined) return { statut: OUVERT, lignes: [] };
  const x = r.lignes[0], lignes = L.filter((w, i) => Number(x['p' + i]) === 1).map((w) => [w]);
  const hors = Number(x.n) - lignes.length;
  if (hors > 0) lignes.push([HORS_LISTE(hors)]);
  return lu(lignes, hors > 0);
}

// 18. L'EMPREINTE DE LA FORME DE CHAQUE TABLE — mandat « l'éclaireur voit tout », décision de Boss du 24 décembre 2026 (dégel de la case
//     « forme de la table »). Une empreinte SHA-256 de la définition normalisée (SHOW CREATE TABLE, AUTO_INCREMENT=<n> ôté) par table, rien
//     d'autre : la valeur ne sort pas, seule l'empreinte, et une table hors de la liste de la carte se compte sans que son nom sorte (comme
//     partout). Deux lectures de l'adaptateur : la liste des tables, puis la définition de chacune. Une empreinte NE SE SOMME PAS : le repli
//     hors liste est PAR COMPTE (pas par somme). Bornée par le droit SELECT, comme les autres lectures de structure (213-215).
INSTRUCTIONS.empreinte_de_definition = {
  parametres: { borne: 'borne', listes: 'listes?' },
  contraintes: ['liste_sur_un_champ'],
  ligne: () => [['table', 'nom'], ['empreinte', 'nom']],
  tri: () => 'champs',
  async executer(p, ctx) {
    const b = await borneTenue(p.borne, ctx);
    if (b.erreur) return reponse(b.erreur, ctx);
    if (!b.tenue) return ferme(p.borne.raison);
    const T = ctx.tables || SANS_PREFIXE;
    if (T.demande || T.ferme) return sansTable(ctx);
    const lx = A.listeDesTables();                         // la liste des tables, préfixe ou non — ORDER BY TABLE_NAME, déterministe
    const rl = await ctx.executer(lx.sql, lx.valeurs);
    if (!rl.ok) return reponse(rl, ctx, []);
    const avecListe = p.listes && aLui(p.listes, 'table') && (p.listes.table || []).length > 0;
    const connus = avecListe ? new Set((p.listes.table || []).map(T.vers)) : null;   // les noms tels que la base les porte
    const gardees = []; let hors = 0;
    for (const row of rl.lignes) {
      const nom = row.g1;
      const dx = A.definitionDeTable(nom);                 // SHOW CREATE TABLE <nom échappé> — que le compte SELECT peut lire
      const rd = await ctx.executer(dx.sql, dx.valeurs);
      if (!rd.ok) return reponse(rd, ctx, []);
      const ddl = A.definitionDepuisLigne(rd.lignes[0]);
      if (ddl === null) throw Object.assign(new Error('SHOW CREATE n\'a pas rendu de définition'), { code: 'SANS_DEFINITION' });
      // LA NORMALISATION EST L'AFFAIRE DE L'ADAPTATEUR — 25 décembre 2026, décision de Boss (ISSUE 1) : « ajouter un moteur n'ajoute que des
      // pièces propres à ce moteur ; la façon d'écrire les noms est l'affaire de l'adaptateur ». L'instruction passe le préfixe (T) ; chaque
      // adaptateur ramène le préfixe réel au préfixe écrit DANS SA PROPRE FORME (accents graves chez MariaDB/MySQL, guillemets chez pg) avant
      // le hachage, pour que l'empreinte soit la même quel que soit le préfixe du client. L'instruction ne connaît plus la forme d'aucun moteur.
      const emp = crypto.createHash('sha256').update(A.normaliserDefinition(ddl, T), 'utf8').digest('hex');   // la valeur ne sort pas
      if (!avecListe || connus.has(nom)) gardees.push([T.depuis(nom), emp]);
      else hors++;
    }
    if (hors) gardees.push([HORS_LISTE(hors), String(hors)]);   // le nom ne sort pas : seulement le compte
    return lu(gardees, avecListe && hors > 0);
  },
};

// ── LES DOSSIERS D'UNE RACINE, VIDES COMPRIS — 13 décembre 2026, mandat U de Boss : « le disque se compte pareil dans les 4 parties ». Jusque-là,
// lister_racine ne relevait que des fichiers (et des liens) : un dossier ne se voyait que par les chemins des fichiers qu'il porte, et la case 121
// ne comptait, par sa zone, que les dossiers de premier niveau qui portent un fichier. Mesuré le 13 décembre 2026 au mandat T, sur base-etalon-2 :
// 11 dossiers vides sous la racine de la case 121 n'avaient aucune trace au relevé (leurs noms sont dans le rapport du mandat T, pas ici : ce code
// ne nomme rien du logiciel). Chaque case qui liste une racine (111, 112, 121) rend désormais UNE LIGNE DE PLUS, la même :
// « dossiers : N », N étant le nombre de dossiers parcourus sous la racine, vides compris, la racine elle-même et les dossiers exclus non comptés ;
// sa taille est null, comme celle d'un lien. AUCUN NOM DE DOSSIER NE SORT : la ligne compte. Elle ne ferme pas la case : un dossier n'est pas un
// chemin de la liste, et la liste de l'éditeur ne porte que des fichiers. Un dossier que le système refuse de lister ferme la case, comme avant
// (EACCES, EPERM : pas de listing à moitié).
const DOSSIERS = (n) => `dossiers : ${n}`;
function ligneDesDossiers(dossiers) { return [DOSSIERS(dossiers.length), null]; }

// ── CE QUE LIT CHAQUE INSTRUCTION — 15 décembre 2026, mandat AX de Boss, pose 5 du plan AR : « ce que la perfo lit ou ne lit pas se calcule
// côté perfo ». Jusque-là, seul le code le disait, et la liste des contenants citait ses numéros de ligne, faux depuis 24ee5a7. Une donnée par
// instruction, que le jeu exporté porte (« lit ») et que la liste des contenants lit (cartographe/liste-des-contenants.js) : la racine ou la
// table que nomme un paramètre (« racine », « table » : le nom du paramètre), ou une lecture de l'adaptateur du moteur (« lecture » : son nom
// dans les « lectures » de l'adaptateur) — seulement si un paramètre est donné (« si »), choisie par la valeur de paramètres (« selon » : leurs
// valeurs jointes par « : »), ou par la portée de chaque variable d'un paramètre (« portees »). Aucun nom de vue ici : ils sont au moteur.
// Posée après les instructions, pour qu'aucune ligne citée plus haut ne bouge ; eclaireur/banc-instructions.js vérifie que chacune en a une.
const LIT = {
  presence_par_nom: [{ table: 'table' }], compter_par_motif: [{ table: 'table' }], compter_par_nom: [{ table: 'table' }],
  compter_lignes: [{ table: 'table' }], comparer_version: [{ table: 'table' }],
  compter_catalogue: [{ lecture: 'borne', si: 'borne' }, { lecture: 'catalogue', selon: ['objet', 'par'] }],
  compter_tables_portant_colonne: [{ lecture: 'borne', si: 'borne' }, { lecture: 'tables_portant_colonne' }],
  presence_schema: [{ lecture: 'borne', si: 'borne' }, { lecture: 'schema' }],
  presence_variables: [{ lecture: 'variables', portees: 'variables' }], comparer_variables: [{ lecture: 'variables', portees: 'variables' }],
  lister_mots_de_variable: [{ lecture: 'variables', portees: 'variables' }], comparer_version_du_moteur: [{ lecture: 'version_du_moteur' }],
  compter_privileges: [{ lecture: 'privileges' }], compter_prefixes: [{ lecture: 'prefixe' }],
  lister_racine: [{ racine: 'racine' }], compter_plus_recents: [{ racine: 'racine' }],
  empreinte_de_definition: [{ lecture: 'borne', si: 'borne' }, { lecture: 'empreinte_de_definition' }],
  non_collecte: [],
};
for (const [k, l] of Object.entries(LIT)) if (INSTRUCTIONS[k]) INSTRUCTIONS[k].lit = l;

// ── LE JEU, EN DONNÉES — ce que le compositeur de l'atelier lit pour ne composer que des cartes que la machine sait cocher.
// Des noms, des types, des formes (le texte des expressions), des listes ; aucune fonction.
const JEU = {
  _: "LE JEU D'INSTRUCTIONS DE L'ÉCLAIREUR, EN DONNÉES. Écrit par exporter-jeu.js depuis instructions.js ; le compositeur de l'atelier le lit et n'en lit pas le code.",
  instructions: Object.fromEntries(Object.entries(INSTRUCTIONS).map(([k, v]) => [k, { parametres: v.parametres, contraintes: v.contraintes || [], lit_la_base: !v.sansBase, lit: v.lit }])),
  types: ['identifiant', 'nom', 'symbole', 'raison', 'booleen', 'objet_catalogue', 'par_catalogue', 'groupes', 'motif', 'symboles', 'variables', 'champs_schema', 'borne', 'listes', 'zones', 'instant', 'version', 'empreintes', 'noms'],
  formes: Object.fromEntries(Object.entries(FORMES).map(([k, v]) => [k, v.source])),
  classes: CLASSES, sortes: SORTES,   // les portées, les champs du schéma et le catalogue : par moteur, « formes_des_moteurs » (mandat Z)
  // LES MOTEURS NE SONT PLUS ICI — 14 décembre 2026, mandat AB de Boss : « le jeu ne porte plus moteurs:["mysql"] ». Le jeu exporté les déclare
  // une seule fois, « formes_des_moteurs » (exporter-jeu.js), et l'atelier, l'exporteur, les gardes et les bancs les lisent là.
  // LE PRÉFIXE DES TABLES QU'UNE CARTE PEUT DÉCLARER DANS « moteur » — 27 novembre 2026 : ses clés, la forme du préfixe écrit, le
  // nombre de ses tables témoins (chacune de forme « identifiant », écrite sous ce préfixe), et sa borne ; et, depuis le 28 novembre
  // 2026, la raison que rend « fermé » chaque case qui s'adresse à une table quand le préfixe n'est pas seul, et la case qui en dit le
  // nombre (« compter_prefixes », une et une seule sur une carte qui déclare un préfixe).
  prefixe_des_tables: { cles: ['ecrit', 'temoins', 'borne', 'raison'], ecrit: 'prefixe', temoins: { forme: 'identifiant', au_moins: 2, au_plus: 8 }, borne: 'borne', raison: 'raison', compte: 'compter_prefixes' },
  mots: MOTS,
};

// LE JEU D'UN MOTEUR — mandat Z de Boss, 13 décembre 2026 : « les formes des privilèges, des variables et des lectures du catalogue viennent de
// l'adaptateur du moteur déclaré par la carte, et plus d'une liste écrite pour MariaDB ». Ce que le compositeur doit savoir d'un moteur, tiré de
// SON adaptateur, qu'on lui passe : ses formes propres, les portées de ses variables, les champs de son catalogue des bases, ses lectures du
// catalogue. Cette pièce ne sait pas combien il y en a : exporter-jeu.js lui passe chacun.
function leJeuDuMoteur(adaptateur) {
  return { formes: Object.fromEntries(Object.entries(adaptateur.FORMES).map(([k, v]) => [k, v.source])), portees: adaptateur.PORTEES,
           champs_schema: Object.keys(adaptateur.CHAMPS_SCHEMA), catalogue: Object.keys(adaptateur.CATALOGUE),
           // ce que lit chacune de ses lectures, par la clé de ses vues (mandat AX, 15 décembre 2026) — si l'adaptateur le déclare
           ...(adaptateur.LECTURES ? { lectures: adaptateur.LECTURES } : {}) };
}

// LES TABLES NOMMÉES, PRÉSENTES AU CATALOGUE COMPLET DE LA BASE — 14 décembre 2026, mandat AD de Boss : la partie « base » de l'aller se vérifie
// par les tables que la carte nomme, préfixe ou non (cartographe/reperage/parties.json, « tables_de_la_carte »). Combien des noms donnés sont au
// catalogue de la base, que le compte ait le droit de les lire ou non (« tablesPresentes » de l'adaptateur) ; aucun nom ne sort. null quand
// l'adaptateur ne déclare pas cette lecture, ou quand elle ne peut pas se faire : la vérification ne juge alors rien.
async function tablesPresentes(noms, ctx) {
  if (typeof A.tablesPresentes !== 'function') return null;
  const x = A.tablesPresentes(noms), r = await ctx.executer(x.sql, x.valeurs);
  return r.ok && r.lignes.length ? Number(r.lignes[0].n) : null;
}
module.exports = { INSTRUCTIONS, JEU, MOTS, OUVERT, FERME, RAISON_HORS_LISTE, prefixeDesTables, tablesPresentes, PILOTE: A.PILOTE, leJeuDuMoteur };
