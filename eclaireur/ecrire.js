// L'ÉCLAIREUR — LA FORME D'ÉCRITURE DU RELEVÉ, ET L'ENVELOPPE.
//
// LE RELEVÉ, rejouable au bit près :
//   - UTF-8 sans BOM, fins de ligne LF ;
//   - les cases en blocs de famille, et dans un bloc par numéro croissant (voir « releve », plus bas) ;
//   - une case : « 111<TAB>(K67)<TAB>ouvert », ou « 221<TAB>(K59)<TAB>fermé<TAB><raison> » ; puis ses lignes —
//     pour « ouvert », et pour « fermé » quand la case a lu et trouvé une chose hors liste (10 décembre 2026) —,
//     chacune commencée par une tabulation, ses champs séparés par une tabulation, dans l'ordre que l'instruction nomme ;
//   - les nombres en décimal sans zéro en tête ; null s'écrit null ; la tabulation, le saut de
//     ligne, le retour chariot et l'antislash d'un nom s'écrivent \t, \n, \r et \\ ;
//   - les tris : par octets UTF-8 pour les noms, par valeur pour les nombres, null en premier.
//     Jamais par la collation de la base, jamais par la langue de la machine ;
//   - aucune heure, aucune durée, aucun identifiant de connexion ou de processus, aucun chemin absolu.
//
// L'ENVELOPPE, hors du relevé et hors de la règle du bit près : le numéro d'installation, le nom, la version et
// l'empreinte de la carte, l'empreinte de l'éclaireur qui a tourné, et « fini depuis X h Y min » mesuré par le
// compteur monotone du processus qui a fini le relevé, ou « durée inconnue » quand ce compteur n'est pas là.
// Aucune heure.

'use strict';

const TAB = String.fromCharCode(9);
const LF = String.fromCharCode(10);
const ECHAPPE = { 9: 't', 10: 'n', 13: 'r', 92: String.fromCharCode(92) };

function champ(v) {
  if (v === null || v === undefined) return 'null';
  if (Buffer.isBuffer(v)) v = v.toString('utf8');
  if (typeof v === 'bigint') return v.toString(10);
  if (typeof v === 'number') return String(v);
  let s = '';
  for (const ch of String(v)) {
    const c = ch.charCodeAt(0);
    s += (ch.length === 1 && ECHAPPE[c] !== undefined) ? String.fromCharCode(92) + ECHAPPE[c] : ch;
  }
  return s;
}

const entier = (v) => (typeof v === 'number' && Number.isInteger(v)) || typeof v === 'bigint'
  || (typeof v === 'string' && /^-?[0-9]+$/.test(v));

function comparerValeur(a, b, sorte) {
  if (a === null || a === undefined) return (b === null || b === undefined) ? 0 : -1;
  if (b === null || b === undefined) return 1;
  if (sorte === 'nombre' && entier(a) && entier(b)) {
    const x = BigInt(a), y = BigInt(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  return Buffer.compare(Buffer.from(champ(a), 'utf8'), Buffer.from(champ(b), 'utf8'));
}

function trier(lignes, forme, tri) {
  if (tri !== 'champs') return lignes;
  return [...lignes].sort((l1, l2) => {
    for (let i = 0; i < forme.length; i++) {
      const c = comparerValeur(l1[i], l2[i], forme[i][1]);
      if (c) return c;
    }
    return 0;
  });
}

// LES FAMILLES EN BLOCS, ET LES DEUX MOTS — règles de Boss du 12 novembre 2026 (les blocs) et du 10 décembre 2026 (les deux mots,
// à la place des quatre). Chaque bloc commence par son en-tête :
//   « #<TAB><n° de famille><TAB><famille><TAB>cases<TAB><n><TAB>ouvert<TAB><a><TAB>fermé<TAB><b> »
// Les différences ne s'y comptent pas : l'éclaireur ne compare rien, c'est l'atelier qui les compte.
// Chaque case : « <numéro de zone><TAB>(<ancien numéro K, ou « nouvelle »>)<TAB><mot> », puis la raison pour « fermé », puis ses
// lignes, quand elle en porte : « ouvert » toujours, « fermé » quand il a lu et trouvé une chose hors liste.
// blocs : [{ famille, famille_numero, cochees: [{ numero, ancien, statut, raison?, lignes?, forme, tri }] }], dans l'ordre d'écriture
const MOTS = ['ouvert', 'fermé'];
function releve(blocs) {
  let t = '';
  for (const b of blocs) {
    const n = (s) => b.cochees.filter(c => c.statut === s).length;
    t += '#' + TAB + champ(b.famille_numero) + TAB + champ(b.famille) + TAB + 'cases' + TAB + b.cochees.length + MOTS.map(m => TAB + m + TAB + n(m)).join('') + LF;
    for (const c of b.cochees) {
      t += champ(c.numero) + TAB + '(' + champ(c.ancien) + ')' + TAB + c.statut;
      if (c.statut === 'fermé') t += TAB + champ(c.raison);
      t += LF;
      for (const l of trier(c.lignes || [], c.forme, c.tri)) t += TAB + l.map(champ).join(TAB) + LF;
    }
  }
  return t;
}

// L'ENVELOPPE, SIX LIGNES — 12 novembre 2026 au soir : ce qui a tourné, pour que l'atelier le vérifie à la réception. Une septième, « passage N sur M », quand l'aller déclare ses passages (12 décembre 2026, mandat N).
//   installation<TAB><numéro> · carte<TAB><nom> · version<TAB><version> · empreinte de la carte<TAB><16>
//   · empreinte de l'éclaireur<TAB><16> · fini depuis X h Y min (ou durée inconnue)
function enveloppe(e, finDuReleve) {
  let duree;
  if (typeof finDuReleve === 'bigint') {
    const min = (process.hrtime.bigint() - finDuReleve) / 60000000000n;
    duree = `fini depuis ${min / 60n} h ${min % 60n} min`;
  } else duree = 'durée inconnue';
  return 'installation' + TAB + champ(e.installation || '(aucune)') + LF
    + 'carte' + TAB + champ(e.nom) + LF + 'version' + TAB + champ(e.version) + LF
    + 'empreinte de la carte' + TAB + champ(e.empreinte_carte || '(aucune)') + LF
    + "empreinte de l'éclaireur" + TAB + champ(e.empreinte_eclaireur || '(aucune)') + LF + duree + LF + (e.passage ? 'passage' + TAB + champ(e.passage.numero) + ' sur ' + champ(e.passage.sur) + LF : '');   // 7e ligne, quand l'aller déclare ses passages (12 décembre 2026, mandat N)
}

module.exports = { releve, enveloppe, champ };
