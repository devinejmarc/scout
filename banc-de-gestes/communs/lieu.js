// LE LIEU — CE QUI DIFFÈRE D'UNE MACHINE À L'AUTRE, ET RIEN D'AUTRE. Un fichier JSON que nomme la variable d'environnement TRAQL_LIEU.
// Il vit hors du dépôt. Aucune clé n'a de valeur par défaut : une pièce demande celles dont elle a besoin, et s'arrête si l'une manque.
// Le gabarit est banc-de-gestes/lieu-gabarit.json.
'use strict';
const fs = require('fs');

function lire() {
  const ou = process.env.TRAQL_LIEU;
  if (!ou) throw new Error('REFUS : la variable TRAQL_LIEU ne nomme aucun fichier de lieu : rien ne démarre');
  let l;
  try { l = JSON.parse(fs.readFileSync(ou, 'utf8')); } catch (e) { throw new Error(`REFUS : le fichier de lieu ne se lit pas (${ou}) : ${e.message}`); }
  delete l._;
  return l;
}

// Rend tout le lieu, après avoir vérifié que les clés demandées y sont. Une clé déclarée à null existe : ce lieu dit qu'il n'a pas cette chose.
function exiger(...cles) {
  const l = lire(), manque = cles.filter(k => l[k] === undefined);
  if (manque.length) throw new Error(`REFUS : le fichier de lieu ne déclare pas : ${manque.join(', ')}`);
  return l;
}

module.exports = { exiger };
