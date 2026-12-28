#!/usr/bin/env node
'use strict';
// OU-ECRIRE — UNE CLÉ, UN VERBE : PLACER les écritures temporaires de l'atelier là où la déclaration le dit.
//
//   require('<chemin>/bibliotheque/ou-ecrire/ou-ecrire.js').placer();       en tête de tout OUTIL qui écrit un bac, un clone, un colis ou une copie
//   require('<chemin>/bibliotheque/ou-ecrire/ou-ecrire.js').lieu('clones')  le dossier d'un des lieux déclarés, pour qui doit le nommer
//                                                                          (« temoins » compris depuis le 24 novembre 2026, point 175)
//   node bibliotheque/ou-ecrire/ou-ecrire.js                              dit les quatre lieux, ou pourquoi il refuse
//
// UNE CLÉ, PAS UN OUTIL DE cartographe/ — déplacée le 21 novembre 2026, avant le premier commit. Posée dans cartographe/, elle
// faisait de chaque appelant hors de cartographe/ un couplage de même rang : cartographe/couplages.js en a compté 10, contre 0
// à 318aef5. Un OUTIL qui importe une CLÉ est permis ; une CLÉ qui importe une autre clé ne l'est pas, et un permis est une
// décision de Boss. LES BANCS DE CLÉS N'IMPORTENT DONC RIEN : ils REÇOIVENT le lieu de leurs bacs de qui les lance — placer()
// pose TRAQL_BACS à côté de TEMP, et le banc refuse en code 1 si TRAQL_BACS manque ou si os.tmpdir() n'est pas lui (CLAUDE.md
// §0, règle 1 : aucune pièce ne demande à une autre où travailler, on le lui dit).
//
// POSÉ LE 21 NOVEMBRE 2026, POINT 4 DU RANGEMENT DURABLE DE BOSS : « Repointe vers W: tous les outils du dépôt qui écrivent
// des clones, des bacs, des colis ou des copies. Rouge avant vert : un outil qui écrit encore sur E: ou C: pour ces
// quatre-là fait rougir son banc. »
//
// ── CE QU'IL FAIT, ET POURQUOI C'EST LA VARIABLE TEMP. Les 38 outils du dépôt qui écrivent un bac le font tous de la même
// façon, mesurée le 21 novembre 2026 sur 136 lignes : « fs.mkdtempSync(path.join(os.tmpdir(), 'préfixe-')) ». Sous Windows,
// os.tmpdir() rend la variable TEMP du processus, et TOUT processus lancé hérite de ses variables — les cas de l'épreuve
// qui tournent par « node -e », git, PHP. placer() pose TEMP, TMP et TMPDIR sur le lieu des bacs : l'outil, et tout ce qu'il
// lance, écrit là. AUCUN des 136 appels n'a eu à changer, et c'est voulu : une pièce qu'on corrige à 136 endroits se
// corrige mal à l'un d'eux.
//
// ── CE QU'IL REFUSE, ET IL REFUSE EN CODE 1 — un échec tu au code de sortie n'est pas un échec (CLAUDE.md §1) :
//   · une racine sur un volume déclaré refusé (C:, E:), qu'elle vienne de la déclaration ou de TRAQL_ATELIER ;
//   · un volume absent — W: pas monté. IL NE SE REPLIE PAS SUR C: : un repli silencieux est exactement ce qu'il remplace ;
//   · un os.tmpdir() qui, après la pose, ne rend pas le lieu des bacs.
//
// ── CE QU'IL NE FAIT PAS : il ne lit aucun montage et ne touche à rien de la matière de Boss (CLAUDE.md §0 bis). Il crée le
// dossier de son lieu s'il manque, et rien d'autre. Ce qu'il ne voit pas : un outil qui écrirait sur un chemin en dur sans
// passer par os.tmpdir() — c'est son banc qui le cherche, dans le code, pas lui.
const fs = require('fs');
const path = require('path');
const os = require('os');
const NL = String.fromCharCode(10);
const DECL = JSON.parse(fs.readFileSync(path.join(__dirname, 'ou-ecrire.json'), 'utf8'));
const QUATRE = Object.keys(DECL.lieux);
const REFUSES = DECL.volumes_refuses.map(v => v.toUpperCase());

const racine = () => process.env.TRAQL_ATELIER || DECL.racine;
const volume = (p) => path.resolve(p).slice(0, 2).toUpperCase();
function lieu(quoi) {
  if (!QUATRE.includes(quoi)) throw new Error(`ou-ecrire : « ${quoi} » n'est pas un des lieux déclarés (${QUATRE.join(', ')})`);
  return path.resolve(racine(), DECL.lieux[quoi]);
}
function refuser(m) { process.stderr.write('OU-ECRIRE — ' + m + NL); process.exit(1); }
function placer() {
  const r = racine(), v = volume(r);
  if (REFUSES.includes(v)) refuser(`la racine ${r} est sur ${v} : un bac, un clone, un colis ou une copie ne s'écrit ni sur ${REFUSES.join(' ni sur ')}.`);
  if (!fs.existsSync(v + path.sep)) refuser(`${v} n'est pas monté : rien ne s'écrit à sa place sur ${REFUSES.join(' ou ')}. Monter W:, puis relancer.`);
  const b = lieu('bacs');
  fs.mkdirSync(b, { recursive: true });
  process.env.TEMP = b; process.env.TMP = b; process.env.TMPDIR = b; process.env.TRAQL_BACS = b;
  const t = path.resolve(os.tmpdir());
  if (t.toUpperCase() !== b.toUpperCase()) refuser(`os.tmpdir() rend ${t} au lieu de ${b} après la pose.`);
  return b;
}
module.exports = { placer, lieu, QUATRE, REFUSES };

if (require.main === module) {
  const b = placer();
  console.log(`ou-ecrire : racine ${racine()} · volume ${volume(racine())} · os.tmpdir() = ${os.tmpdir()}`);
  for (const q of QUATRE) console.log(`   ${q.padEnd(7)} ${lieu(q)}`);
  console.log(`   refusés : ${REFUSES.join(', ')}`);
  void b;
}
