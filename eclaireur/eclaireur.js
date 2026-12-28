// L'ÉCLAIREUR — il lit une carte et coche ses cases. Toutes, sans en sauter une, sans interpréter,
// sans rien écrire d'autre. Une coche est un nombre ou une présence, et un endroit.
//
//   const { cocher } = require('<paquet>/eclaireur/eclaireur.js');
//   cocher(octetsDeLaCarte, { fichier, executer, racines }) -> { releve, fin, entete, comptes, ... }
//
// IL NE SAIT RIEN DU LOGICIEL : toute la connaissance est sur la carte. Il ne lit que le catalogue
// de la base, par la connexion qu'on lui remet, et le listing d'un dossier ; il n'ouvre aucun fichier du client, n'exécute aucun code du client ; il ne
// calcule qu'une empreinte, celle d'un fichier du paquet de l'éditeur que la carte porte signé (décision de Boss du 12 décembre 2026, instructions.js « empreintesAlterees »). Il ne
// compare rien et ne juge rien : c'est l'atelier qui compare.
//
// IL NE LIT AUCUN SECRET — règle de Boss du 12 novembre 2026. Il n'ouvre aucune connexion : le rack
// lit le mot de passe au trousseau, une fois, à son ouverture (cahier 05, l.3669), ouvre la connexion
// du compte de lecture, et remet ici la fonction qui exécute sur elle (« executer »). L'éclaireur ne
// charge ni le moteur, ni lire-secret, ni rien qui touche un trousseau.
//
// IL NE GARDE AUCUN CONTRÔLE — même règle : les cartes ne viennent que de l'atelier, qui les compose.
// Une case que la machine ne sait pas cocher n'est pas prévue ici ; ce qu'elle rendrait n'est pas un
// mot, et elle arrête la carte.
//
// IL DIT CE QUI A TOURNÉ. Il pose dans l'entête de son relevé, pour l'enveloppe :
//   - le numéro d'installation, lu dans le manifeste du paquet où il est arrivé (« ../paquet.json »), et, depuis le 12 décembre 2026, son passage (« lePassage », à la fin) ;
//   - l'empreinte de la carte qu'on lui a remise, et la SIENNE — ses quatre pièces, telles qu'elles sont
//     sur le disque d'où il tourne. LA FORMULE EST CELLE DE « recevoir.js » (l.22-29, l.170-181), JAMAIS
//     UNE AUTRE : l'empreinte d'un fichier est « empreinteStable » (bibliotheque/empreinte-stable, forme
//     « stable-1 ») ; l'empreinte d'un ensemble est le sha256, tronqué à 16, des « <chemin>:<empreinte> »
//     triés et joints par « | ».
//
// L'ORDRE : (1) la carte est lue ; (1 bis) si elle déclare le préfixe sous lequel elle écrit ses
// tables, celui de la base est trouvé par ses tables témoins (instructions.js, « prefixeDesTables ») —
// introuvable ou ambigu, l'éclaireur continue (28 novembre 2026) : la case du compte dit combien il en a
// trouvé, et chaque case qui s'adresse à une table de la carte rend « fermé », avec la raison de la carte ;
// (2) chaque case est cochée, dans l'ordre de la carte, par la connexion remise ; (3) le relevé est écrit,
// famille par famille (ecrire.js). CE QUI ARRÊTE ENCORE UNE CARTE, et une seule chose : une réponse qui
// n'est aucun des deux mots (« ouvert », « fermé » — décision de Boss du 10 décembre 2026, à la place des
// quatre) — celle du moteur (instructions.js, « reponse »), ou celle du système pendant le listing d'un
// dossier (« lister_racine », une erreur autre qu'un endroit qui n'existe pas ou un droit refusé). L'écrire
// comme l'un d'eux mentirait.

'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { INSTRUCTIONS, prefixeDesTables, tablesPresentes, PILOTE } = require('./instructions.js');
const { lireCarte, enBlocs } = require('./carte.js');
const { releve } = require('./ecrire.js');

// LES PIÈCES DE L'ÉCLAIREUR, celles qui tournent et que son empreinte couvre.
// ET LES DÉCLARATIONS DE MOTEUR À CÔTÉ — 15 décembre 2026, mandat AV de Boss (pose 4 du plan AR) : l'adaptateur lit les vues du catalogue dans
// sa déclaration (« moteurs/<moteur>.json »), qui voyage avec lui ; elle décide des requêtes, l'empreinte la couvre. Elles se lisent dans le
// dossier, jamais par leur nom : ce qui est là compte, et l'atelier fait le même compte de ce qu'il pose dans l'aller.
const DECLARATIONS = (() => { try { return fs.readdirSync(path.join(__dirname, 'moteurs')).filter((n) => n.endsWith('.json')).sort().map((n) => 'moteurs/' + n); } catch (e) { return []; } })();
// LA LISTE DE SES PIÈCES EST UNE DÉCLARATION À CÔTÉ DE LUI — 16 décembre 2026, mandat BB de Boss : « pieces.json », la même que l'atelier lit
// pour poser l'aller ; aucune des deux n'en recopie une, et elle se nomme elle-même. Sans elle, l'empreinte le dit et ne couvre rien.
const LISTE = (() => { try { const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'pieces.json'), 'utf8')); return Array.isArray(j.pieces) && j.pieces.length ? j.pieces.map(String) : null; } catch (e) { return null; } })();
const PIECES = LISTE ? [...LISTE, ...DECLARATIONS] : [];

// LA BIBLIOTHÈQUE DE L'EMPREINTE EST TOUJOURS À CÔTÉ : « ../bibliotheque/empreinte-stable », au dépôt comme dans le paquet
// (l'atelier l'y copie sous ce chemin). Aucun chemin absolu : un dépôt ne connaît pas l'arborescence de la machine du client.
function stable() {
  const p = path.join(__dirname, '..', 'bibliotheque', 'empreinte-stable', 'empreinte-stable.js');
  return fs.existsSync(p) ? require('../bibliotheque/empreinte-stable/empreinte-stable.js') : null;
}
const ensemble = (lignes) => crypto.createHash('sha256').update(lignes.sort().join('|')).digest('hex').slice(0, 16);

function empreintes(octetsDeCarte, fichier) {
  const S = stable();
  if (!S) return { carte: '(bibliothèque absente)', eclaireur: '(bibliothèque absente)' };
  if (!LISTE) return { carte: S.empreinteStable(octetsDeCarte, fichier || 'carte.json'), eclaireur: '(liste des pièces absente)', forme: S.FORME };
  const lignes = PIECES.map(p => `eclaireur/${p}:${S.empreinteStable(fs.readFileSync(path.join(__dirname, p)), p)}`);
  return { carte: S.empreinteStable(octetsDeCarte, fichier || 'carte.json'), eclaireur: ensemble(lignes), forme: S.FORME };
}

function installation() {
  try { const q = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'paquet.json'), 'utf8')); return String(q.numero_d_installation || '(aucune)'); }
  catch (e) { return '(aucune)'; }
}

async function cocher(octets, o) {
  const brut = Buffer.isBuffer(octets) ? octets : Buffer.from(String(octets), 'utf8');
  let carte = null;
  try { carte = JSON.parse(brut.toString('utf8')); } catch (e) { carte = null; }
  const v = lireCarte(carte);
  const ctx = { codeTableAbsente: v.entete.moteur.codeTableAbsente, racines: o.racines || {}, executer: o.executer };
  const P = await lePassage(o, ctx); if (v.prefixe && (!P || P.parties.has(P.laBase))) ctx.tables = await prefixeDesTables(v.prefixe, ctx);   // le passage : « lePassage », à la fin (12 décembre 2026)
  const cochees = new Map();
  const lesCases = P ? v.cases.filter(x => P.parties.has(partieDe(x.c, P))) : v.cases; for (const x of lesCases) {
    const ins = INSTRUCTIONS[x.c.instruction];
    const r = P && P.fermees.has(partieDe(x.c, P)) ? { statut: 'fermé', raison: P.fermees.get(partieDe(x.c, P)) } : await ins.executer(x.c.parametres, ctx);
    cochees.set(x, { numero: x.numero, ancien: x.ancien, statut: r.statut, raison: r.raison, lignes: r.lignes,
                     forme: ins.ligne(x.c.parametres), tri: ins.tri(x.c.parametres) });
  }
  const blocs = enBlocs(lesCases).map(b => ({ famille: b.famille, famille_numero: b.famille_numero, cochees: b.cases.map(x => cochees.get(x)) }));
  const texte = releve(blocs);
  const fin = process.hrtime.bigint();
  const comptes = {};
  for (const c of cochees.values()) comptes[c.statut] = (comptes[c.statut] || 0) + 1;
  const e = empreintes(brut, o.fichier);
  return { ok: true, releve: texte, fin, comptes, recues: v.cases.length, cochees: cochees.size, familles: blocs.length,
           entete: Object.assign({}, v.entete, { installation: installation(), empreinte_carte: e.carte, empreinte_eclaireur: e.eclaireur, passage: P ? { numero: P.numero, sur: P.sur } : null }) };
}

// LES PASSAGES — 12 décembre 2026, mandat N de Boss (décision du même jour : « la confiance n'exclut pas le contrôle ; l'intégrateur déclare
// toujours où est chaque partie, et l'éclaireur vérifie toujours »). L'aller (« ../paquet.json ») déclare ses passages, un par endroit distinct,
// chacun avec les parties qui sont chez lui ; l'appelant dit lequel tourne (« passage », un numéro ; sans lui, le seul de l'aller). UN PASSAGE NE
// COCHE QUE LES CASES DES PARTIES QUI SONT CHEZ LUI : une case regarde la base quand son instruction la lit, sinon la racine qu'elle nomme
// (« partieDe »). Un passage que l'aller ne déclare pas, ou non dit quand l'aller en a plusieurs, arrête la carte. HORS D'UN ALLER QUI DÉCLARE
// SES PASSAGES — les étalons, passés par banc-de-gestes/mesurer/passer-l-eclaireur.js —, toutes les cases, comme avant, sans vérification.
// CHAQUE PASSAGE VÉRIFIE LA PARTIE DÉCLARÉE, avant de cocher (« verification_des_parties » de l'aller) : la base, par les tables témoins du
// préfixe que l'aller déclare — aucun préfixe ne les porte toutes, et ce n'est pas elle ; la racine du code, par des fichiers de la liste signée
// de l'éditeur — aucun n'est là avec son empreinte, et ce n'est pas elle. Une partie qui ne passe pas : chacune de ses cases rend « fermé », avec
// la raison que l'aller déclare, sans être cochée. Une vérification qui ne peut pas se faire (la borne du préfixe non tenue, la racine non donnée)
// ne juge rien : les cases le disent elles-mêmes. Les seuls fichiers lus sont ces fichiers témoins : jamais le fichier de connexion.
// LES PARTIES ET LEUR VÉRIFICATION SONT CELLES DE L'ALLER — 13 décembre 2026, mandat W de Boss : aucun nom de partie n'est écrit ici ; l'aller
// dit laquelle est celle de la base (« partie_de_la_base ») et, pour chaque partie qu'il fait vérifier, le geste (« par ») — un geste inconnu
// arrête la carte. Les deux règles viennent de cartographe/reperage/parties.json, que l'atelier recopie dans l'aller.
const partieDe = (c, P) => (INSTRUCTIONS[c.instruction] && INSTRUCTIONS[c.instruction].sansBase) ? String((c.parametres || {}).racine) : P.laBase;
const GESTES = {
  prefixe_des_tables: async (v, ctx) => { const T = await prefixeDesTables(v.prefixe_des_tables, ctx); return !T.demande && T.n === 0; },
  // LES TABLES QUE LES CARTES NOMMENT, SANS PRÉFIXE — 14 décembre 2026, mandat AD de Boss : une seule absente du catalogue de la base, et ce n'est
  // pas elle ; une lecture qui ne peut pas se faire ne juge rien (« tablesPresentes » rend null)
  tables: async (v, ctx) => { const n = Array.isArray(v.tables) && v.tables.length ? await tablesPresentes(v.tables, ctx) : null; return n !== null && n < v.tables.length; },
  empreintes: async (v, ctx) => !!v.empreintes && !!ctx.racines && Object.prototype.hasOwnProperty.call(ctx.racines, v.racine) && !unFichierSigne(ctx.racines[v.racine], v.empreintes),
};
async function lePassage(o, ctx) {
  let q = null;
  try { q = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'paquet.json'), 'utf8')); } catch (e) { q = null; }
  if (!q || !Array.isArray(q.passages) || !q.passages.length) return null;
  const dit = o.passage === undefined || o.passage === null ? null : Number(o.passage);
  const n = dit === null ? (q.passages.length === 1 ? 1 : null) : dit;
  const p = q.passages.find(x => x.numero === n);
  if (!p) throw Object.assign(new Error(`le passage ${dit === null ? '(non dit)' : dit} n'est pas l'un des ${q.passages.length} passage(s) de l'aller`), { code: 'PASSAGE_INCONNU' });
  const V = q.verification_des_parties || {}, parties = new Set(p.parties), fermees = new Map();
  for (const [k, v] of Object.entries(V.parties || {})) {   // chaque partie que l'aller fait vérifier, chez ce passage, par son geste
    if (!parties.has(k) || !v) continue;
    if (!Object.prototype.hasOwnProperty.call(GESTES, v.par)) throw Object.assign(new Error(`la partie « ${k} » se vérifie par « ${v.par} », un geste que l'éclaireur ne connaît pas`), { code: 'GESTE_INCONNU' });
    if (await GESTES[v.par](v, ctx)) fermees.set(k, V.raison);   // la partie déclarée ne passe pas : ses cases rendent « fermé », la raison de l'aller
  }
  return { numero: p.numero, sur: q.passages.length, parties, fermees, laBase: V.partie_de_la_base };
}
// AU MOINS UN FICHIER TÉMOIN À SON CHEMIN, UN FICHIER (pas un lien), AVEC L'EMPREINTE QUE LA LISTE SIGNÉE LUI DONNE. Rien n'en sort.
function unFichierSigne(racine, empreintes) {
  for (const [r, h] of Object.entries(empreintes)) {
    let s; try { s = fs.lstatSync(path.join(racine, r)); } catch (e) { continue; }
    if (!s.isFile()) continue;
    try { if (crypto.createHash('sha256').update(fs.readFileSync(path.join(racine, r))).digest('hex') === String(h)) return true; } catch (e) { continue; }
  }
  return false;
}

// LE PILOTE QUE L'APPELANT OUVRE — 13 décembre 2026, mandat W de Boss : celui que déclare l'adaptateur. L'éclaireur ne l'ouvre pas (plus haut) ;
// le rack et le passeur des étalons le donnent à leur moteur de transport, au lieu de l'écrire.
module.exports = { cocher, PIECES, PILOTE };
