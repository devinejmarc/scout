// L'ÉCLAIREUR — LIRE UNE CARTE ET RANGER SES CASES. Il n'y contrôle rien.
//
//   lireCarte(carte) -> { entete: { nom, version, moteur }, prefixe, cases: [{ c, numero, ancien, famille, famille_numero }] }
//   enBlocs(cases)   -> [{ famille, famille_numero, cases }]
//
// LE CONTRÔLE DES CARTES EST À L'ATELIER, ET L'ÉCLAIREUR N'EN GARDE AUCUN — règles de Boss du 12 novembre 2026 : le
// compositeur de l'atelier ne compose une carte qu'avec le jeu de l'éclaireur et des paramètres bien formés, et les cartes
// ne viennent que de l'atelier. L'arrêt devant une instruction inconnue est retiré le 12 novembre au soir.
// (Les versions d'avant sont archivées : v1, qui refusait la carte ; v2, qui cochait « error » ; v3, qui s'arrêtait.)

'use strict';

const estObjet = (o) => o && typeof o === 'object' && !Array.isArray(o);
const ILLISIBLE = '(illisible)';

function lireCarte(carte) {
  const e = estObjet(carte) && estObjet(carte.carte) ? carte.carte : {};
  const m = estObjet(carte) && estObjet(carte.moteur) ? carte.moteur : {};
  const brutes = estObjet(carte) && Array.isArray(carte.cases) ? carte.cases : [];
  return {
    entete: { nom: typeof e.nom === 'string' ? e.nom : ILLISIBLE, version: typeof e.version === 'string' ? e.version : ILLISIBLE,
              moteur: { type: m.type, codeTableAbsente: m.code_table_absente } },
    // LE PRÉFIXE SOUS LEQUEL LA CARTE ÉCRIT SES TABLES, ET SES TABLES TÉMOINS — 27 novembre 2026. Hors de l'entête : il ne va ni
    // au relevé, ni à l'enveloppe. Une carte qui n'en déclare pas s'adresse aux tables telles qu'elle les écrit.
    prefixe: estObjet(m.prefixe_des_tables) ? m.prefixe_des_tables : null,
    cases: brutes.map(c => ({ c, numero: String(c.numero), ancien: c.ancien ? String(c.ancien) : 'nouvelle',
                              famille: String(c.famille), famille_numero: String(c.famille_numero) })),
  };
}

// L'ORDRE D'ÉCRITURE : famille par famille, dans l'ordre où la carte les nomme ; dans une famille, les numéros croissants.
function enBlocs(cases) {
  const cles = [];
  const cle = (x) => x.famille_numero + ' ' + x.famille;
  for (const x of cases) if (!cles.includes(cle(x))) cles.push(cle(x));
  return cles.map(k => {
    const ici = cases.filter(x => cle(x) === k).sort((a, b) => Number(a.numero) - Number(b.numero));
    return { famille: ici[0].famille, famille_numero: ici[0].famille_numero, cases: ici };
  });
}

module.exports = { lireCarte, enBlocs };
