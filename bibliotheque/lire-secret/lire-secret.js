// NOTE : LIRE-SECRET — rendre le secret d'un montage, et dire D'OÙ il vient.
//
//   lireSecret(cible, nomVariable) -> { valeur, ou }
//
// UNE CLÉ. Elle ne connaît ni Dolibarr ni Odoo, ni la base, ni la connexion : elle reçoit le nom
// d'une CIBLE de trousseau et le nom d'une VARIABLE, et rend ce qu'elle trouve. Ce qu'il faut en
// conclure appartient à celui qui appelle. « garanti », « sûr », « rassurant » ne sont pas des
// mots à elle.
//
// POURQUOI ELLE EXISTE, ET LE PRIX EST MESURÉ. Jusqu'au 13 octobre 2026, « moteur.js » lisait le
// mot de passe par UN SEUL terme — « process.env[c.motdepasse_variable] » — et 9 pièces sur 172
// passent par ce point unique. Pendant ce temps « rack.js » en employait TROIS, dans l'ordre : sa
// mémoire, le TROUSSEAU du système, puis la variable de secours ; et il faisait déjà pareil pour le
// jeton de l'atelier, vingt lignes plus haut. DEUX SECRETS, LA MÊME FORME, LA MÊME PIÈCE — et elle
// n'avait jamais traversé. CE QUE ÇA COÛTAIT, mesuré le 13 octobre : « check.js --logiciel dolibarr »
// sortait en CODE 1 — « la base a refusé la connexion » — sur une base OUVERTE, parce qu'il prenait
// les 7 caractères périmés d'une variable quand le trousseau en portait 6 qui ouvrent.
//
// L'ORDRE EST CELUI DE « rack.js », ET IL N'EST PAS ARBITRAIRE. Le trousseau AVANT la variable :
// une variable traîne dans une fenêtre, survit à un changement de mot de passe et ne dit rien ; le
// trousseau est rangé par un geste et se change par un geste. Et la variable reste, en SECOURS,
// parce qu'elle est le seul terme qui marche partout — intégration continue, conteneur, machine
// sans trousseau.
//
// ELLE NE DÉCIDE RIEN, ET SURTOUT PAS DE SE TAIRE. Quand elle ne trouve rien, elle rend
// « { valeur: null, ou: null } » : c'est à l'appelant de refuser et de NOMMER ce qui manque. Une clé
// qui rendrait une chaîne vide ferait passer « pas de secret » pour « secret vide », et la base
// répondrait « accès refusé » sans que personne sache pourquoi.
//
// AILLEURS QUE SOUS WINDOWS, ON NE FAIT PAS SEMBLANT. macOS et Linux ont « security » et
// « secret-tool » ; ils sont lus dans leur documentation et NON MESURÉS. La clé le dit et retombe
// sur la variable — même décision que « rack.js », prise par Boss le 16 septembre 2026.
//
// ET LE SECRET NE SORT PAR AUCUNE AUTRE PORTE : il est rendu à l'appelant et c'est tout. Il n'est
// jamais écrit, jamais journalisé, jamais mis dans un message. « ou » dit D'OÙ il vient, jamais ce
// qu'il vaut.

'use strict';

const { execFileSync } = require('child_process');

// ── LE TROUSSEAU, SANS AUCUNE BIBLIOTHÈQUE. Le programme PowerShell ci-dessous est celui de
// « cartographe/rack.js », transposé le 13 octobre 2026 : « cmdkey » écrit et efface, « CredRead »
// d'advapi32 relit. Il NE TOUCHE QUE LE BLOB — « B », « BS » —, c'est-à-dire le secret, et jamais
// le champ « UserName », qui est l'étiquette.
//
// ~~ET C'EST UN DOUBLON, DÉCLARÉ : « rack.js » porte encore le sien.~~ RÉUNI LE 27 NOVEMBRE 2026, mandat
// de Boss « le rack lit le coffre par la pièce commune » : « rack.js » n'a plus de copie, il lit le
// secret par cette clé — le mot de passe, le jeton de l'atelier —, et « cartographe/banc-trousseau-
// du-rack.js » le prouve avec une entrée de test rangée sous un nom à apostrophe. La dette T-40 de
// « _projet/MOKA-LES-TROUVAILLES--2026-10-13.md » est fermée. Le rack garde le seul programme qui lit
// l'ÉTIQUETTE (le champ UserName) : celle-ci ne rend que le secret.
//
// LE NOM DE LA CIBLE N'ENTRE PAS DANS LE TEXTE DU PROGRAMME — posé le 12 novembre 2026. Il était collé
// entre apostrophes dans l'appel « [T]::L » : une apostrophe dans le nom fermait la chaîne, et ce qui
// suivait devenait une instruction PowerShell — mesuré par le cas 7 de « banc-lire-secret.js » (le cas
// de l'apostrophe), qui a vu revenir le mot écrit comme s'il était le secret. Le nom passe maintenant
// par une VARIABLE D'ENVIRONNEMENT du seul processus lancé, et PowerShell la lit comme une donnée.
const VARIABLE_DE_LA_CIBLE = 'TRAQL_LIRE_SECRET_CIBLE';
const PS_LIRE = `
$c = @"
using System;using System.Runtime.InteropServices;
public class T{[DllImport("advapi32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern bool CredRead(string t,uint y,uint f,out IntPtr c);[DllImport("advapi32.dll")]static extern void CredFree(IntPtr b);
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]struct C{public uint F;public uint T2;public string TN;public string CM;public long LW;public uint BS;public IntPtr B;public uint P;public uint AC;public IntPtr A;public string TA;public string UN;}
public static string L(string k){IntPtr p;if(!CredRead(k,1,0,out p))return "";C c=(C)Marshal.PtrToStructure(p,typeof(C));string v=c.BS>0?Marshal.PtrToStringUni(c.B,(int)c.BS/2):"";CredFree(p);return v;}}
"@
Add-Type -TypeDefinition $c -Language CSharp
[T]::L($env:${VARIABLE_DE_LA_CIBLE})`;

function duTrousseau(cible) {
  if (process.platform !== 'win32') return null;
  try {
    const v = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', PS_LIRE],
      { encoding: 'utf8', env: { ...process.env, [VARIABLE_DE_LA_CIBLE]: String(cible) } }).trim();
    return v || null;
  } catch (e) { return null; }       // illisible n'est pas « absent » : l'appelant refusera et le dira
}

// ── LES TROIS TERMES, DANS L'ORDRE. C'est « rack.js », fonction « motDePasse » — la mémoire d'abord,
// le trousseau ensuite, la variable en secours —, qui appelle cette clé depuis le 27 novembre 2026,
// un terme par appel. La mémoire n'est pas ici : elle appartient au rack, qui garde un secret vivant
// le temps d'un service. Une clé ne garde rien.
function lireSecret(cible, nomVariable) {
  if (cible) {
    const t = duTrousseau(cible);
    if (t) return { valeur: t, ou: `le trousseau, cible « ${cible} »` };
  }
  if (nomVariable && process.env[nomVariable] !== undefined) {
    return { valeur: process.env[nomVariable], ou: `la variable ${nomVariable}` };
  }
  return { valeur: null, ou: null };
}

module.exports = { lireSecret };
