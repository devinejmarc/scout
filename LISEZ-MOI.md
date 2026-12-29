# L'ÉCLAIREUR DE TraQL

**Les LLM inventent des chiffres quand ils lisent un ERP.** Avant de croire un chiffre, il faut savoir tout ce qui, dans l'installation, peut le changer. **scout le liste.** Il trouve les personnalisations d'une installation Dolibarr — tables, colonnes, déclencheurs, modules, réglages, fichiers ajoutés ou modifiés — en lecture seule, sans lire une seule valeur, identique à l'octet d'un passage à l'autre. Pour les intégrateurs Dolibarr qui reprennent ou auditent une installation qu'ils n'ont pas construite. Intégrateur Dolibarr ? Nous cherchons de vraies installations à relever, en lecture seule : contact@traql.dev

**Pourquoi ce kit existe.** L'éclaireur est le premier étage de TraQL : un outil déterministe qu'un LLM appelle pour répondre aux questions sur les chiffres d'un ERP sans hallucination. TraQL répond avec la preuve, ou dit qu'il ne peut pas et pourquoi. Le LLM ne calcule rien et ne choisit rien. L'éclaireur est la partie construite et prouvée aujourd'hui : il dresse la liste fermée de tout ce qui, dans une installation, peut conditionner un chiffre, sans lire une seule valeur.

L'éclaireur **inventorie la structure** d'une base de données d'un logiciel (ici Dolibarr). Il dit, case par case, ce qui existe et s'il a pu le lire. Il ne juge pas, et il ne **confronte**
rien : la comparaison à une **référence gelée** est le rôle de `rejouer` (plus bas), et seulement pour montrer
que le relevé est **reproductible et égal à cette référence**, refaite depuis le paquet de l'éditeur. Il tourne
sur **trois moteurs** : MariaDB, MySQL 8, PostgreSQL 17.

Éprouvé sur Dolibarr 24.0.0 (relevé égal à l'étalon, à l'octet, sur les trois moteurs) et 24.0.4 (le même relevé deux fois, à l'octet, sur une installation que nous n'avons pas construite).

**Livré aujourd'hui :** l'éclaireur. **Prévu :** le scan (le jugement), le trieur, et le branchement au LLM.

## Ce qu'il fait
- Il **inventorie** le **catalogue** du moteur (tables, colonnes, index, déclencheurs, routines, séquences,
  schémas, réglages…) et le **disque** du code, par un compte en **lecture seule** (SELECT).
- Il rend un **relevé** par carte : des **comptes**, des **présences**, des **empreintes** (sha256) de
  structure, chaque case **ouverte ou fermée** — **jamais une donnée**.
- Il ne **confronte** rien lui-même : la comparaison du relevé à la référence gelée de la famille du moteur
  (dossiers `cartographe/reperage/etalons`, `…-mysql8`, `…-postgresql`) est le rôle de `rejouer`, et ne sert
  qu'à montrer que le relevé est reproductible et égal à cette référence (voir plus bas).

## Ce qu'il ne fait PAS
- **Aucune valeur ne sort** : il compte, il constate une présence, il hache une structure — il ne rend
  jamais le contenu d'une ligne, ni une valeur de réglage. Certains réglages n'apparaissent **que par une
  empreinte de la valeur, jamais la valeur** ; un nom de réglage du moteur se nomme, jamais le fuseau ni la locale.
- **Jamais les documents** : il lit le code et le catalogue, pas le dossier `documents` du client.
- **Il n'écrit RIEN chez le client** : l'éclaireur est en lecture seule, garantie par les droits du compte,
  pas par une expression régulière. Seule l'installation (une fois) crée le compte de lecture (SELECT seul), et
  la créer demande un compte **administrateur** de la base (CREATE USER + GRANT SELECT) ; l'éclaireur lui-même n'écrit jamais.
- **Il n'ouvre aucune connexion et ne lit aucun secret** : l'appelant lui passe une connexion déjà ouverte, et
  les seuls fichiers qu'il ouvre pour les hacher sont les fichiers listés par l'éditeur — jamais le fichier de
  configuration de l'installation, ni aucun fichier portant un mot de passe (la liste de référence n'en porte aucun).
- **Aucun nom de client** ne quitte la base : ce qui appartient au logiciel se nomme (tables `llx_…`,
  réglages du moteur) ; ce qui appartient au client se **compte**, sans se nommer.

## Ce que vous obtenez
Un compte réel, déterministe, imprimé à l'écran — ici un extrait d'un Dolibarr 24.0.4 installé par DoliWamp sur
une seconde machine Windows, avec une installation que nous n'avons pas faite (aucune valeur n'y figure —
vérifié) :
```
==================== CE QUE L'ÉCLAIREUR A COMPTÉ SUR LA BASE INDIQUÉE (mysql) ====================
  (déterministe : chaque ligne renvoie à un témoin — carte, case, K-code ; aucune valeur inventée)

  CARTE 100-FICHIERS — fichiers
    111 (K67) lister_racine [FERMÉ] : 13617 ligne(s)   [carte 100, case 111]
    113 () compter_plus_recents : 80 ligne(s)   [carte 100, case 113]
    121 () lister_racine [FERMÉ] : (aucune valeur)   [carte 100, case 121]

  CARTE 200-STRUCTURE — structure de la base
    211 (K06) tables : 275   [carte 200, case 211]
    213 (K73) colonnes : 275 ligne(s)   [carte 200, case 213]
    221 (K59) triggers [FERMÉ] : (aucune valeur)   [carte 200, case 221]

  CARTE 300-REGLAGES-MODULES — réglages et modules
    313 (K03) compter_par_motif : 2 ligne(s)   [carte 300, case 313]
    322 (K51) presence_par_nom : 1   [carte 300, case 322]
    328 (K72) compter_lignes : 2 ligne(s)   [carte 300, case 328]

  CARTE 400-ENVIRONNEMENT-DROITS — environnement et droits
    411 (K61) comparer_version_du_moteur : atteint   [carte 400, case 411]
    412 (K69) presence_schema : present present   [carte 400, case 412]
    421 (K62) compter_privileges : 5 ligne(s)   [carte 400, case 421]
```
Chaque ligne est **ouverte** ou **fermée**. *Ouvert* = l'éclaireur a pu lire et compter. *Fermé* = la chose
existe et l'éclaireur l'a vue, mais son compte en lecture seule ne lui permet pas de la lire ni de la nommer —
il la compte et la signale, pour qu'on puisse demander d'ouvrir cette porte. Chaque ligne cite son témoin
`[carte, case]` ; les chiffres sont de la structure (combien de tables, de colonnes, de réglages), jamais une
valeur d'une ligne.

Les fichiers sont comptés par rapport à la liste de référence de la **24.0.0**, donc sur une autre version
l'écart de version compte aussi comme *hors liste* — 939 fichiers sur cette 24.0.4 ; une liste par version est prévue.

## Comment lire un relevé
Un relevé est un texte simple (UTF-8 sans BOM, fins de ligne LF). Une **case** par ligne, numérotée
(`211`, `213`, `417`…), avec son mot :
- **ouvert** — il a pu lire ; les lignes qui suivent (indentées par une tabulation) donnent ce qu'il a
  compté : `… <groupe> <nombre>`, ou une empreinte, ou « present / absent ». « ouvert » avec 0 veut dire
  « cherché, rien trouvé ».
- **fermé** *(raison)* — il n'a **pas** pu lire, et il dit pourquoi : un droit que le moteur refuse
  (p. ex. « borné par le droit TRIGGER, que le compte n'a pas »), ou « hors liste » (il a lu quelque
  chose hors de ce que la carte déclare ; le compte sort, jamais le nom).

Un en-tête `#` par zone donne le compte de cases ouvertes / fermées.

## Comment prouver l'éclaireur — commencez par rejouer
Éprouvé sous Windows (10/11), et sous Linux (Ubuntu 24.04) avec MariaDB. MySQL 8 et PostgreSQL ne sont pas
encore prouvés sous Linux ; macOS n'est pas encore attesté.

**Une commande par moteur** montre que le relevé est **reproductible et égal à la référence gelée** : sur une
base Dolibarr 24.0.0 refaite depuis le paquet de l'éditeur, sur un serveur **jetable** qui ne touche **aucun
service de votre poste**, son relevé **est cette référence, à l'octet** :
```
node banc-de-gestes/mesurer/rejouer.js --moteur mariadb    --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur mysql8     --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur postgresql --mode tiers
```
Attendu, à chaque fois : `RELEVÉS CONCORDANTS = 4 sur 4 · ÉCARTS = 0`. Le serveur jetable tourne sur **son**
port (3326 / 3324 / 5433) et s'arrête à la fin ; votre 3306 éventuel n'est **jamais** touché. `rejouer`
télécharge et vérifie le moteur, PHP et Dolibarr par url + sha, génère les secrets jetables **en mémoire**, et
les pilotes `mysql2`/`pg` sont **embarqués dans le kit** (`node_modules`) — donc presque rien à installer :
juste **Node**, et le **runtime VC++ s'il manque** (`rejouer` vous le dit). Pas de MariaDB à installer, pas de
mot de passe root à taper, pas de base à refaire à la main. Les prérequis et le détail (dont la preuve de
l'éclaireur contre le gel, `cartographe/reperage/GEL-ECLAIREUR.json`) sont dans **`eclaireur/REJOUABLE-PAR-UN-TIERS.md`**.

**Puis, sur votre propre Dolibarr** (lecture seule), passez l'éclaireur et lisez un **compte déterministe** —
voir **`eclaireur/MON-DOLIBARR.txt`**. Le **geste 2 crée lui-même le compte de lecture** (SELECT seul ; son mot
de passe est tiré au hasard et rangé au trousseau de Windows, jamais tapé ni affiché) — il n'y a rien à
préparer ; créer ce compte demande un compte **administrateur** de la base (CREATE USER + GRANT SELECT). Chaque moteur a **sa déclaration de recette** : `base-etalon-24.0.0.json` (MariaDB et MySQL 8),
`base-etalon-24.0.0-pgsql.json` (PostgreSQL) ; l'éclaireur reste **gelé**, `--moteur` choisit l'adaptateur,
**aucune copie de fichier à la main**.

## Prouvé à ce jour
**Prouvé à ce jour :** une base Dolibarr 24.0.0 refaite depuis le paquet de l'éditeur, sur trois moteurs, et un
Dolibarr 24.0.4 installé par l'installateur officiel Windows (DoliWamp) sur une seconde machine Windows, avec
une installation que nous n'avons pas faite — le même relevé deux fois, à l'octet.

## Les requêtes
Toutes les requêtes que l'éclaireur envoie, **par moteur**, avec leur `fichier:ligne`, sont dans
**`REQUETES-PAR-MOTEUR.txt`** — tirées du code, jamais réécrites à la main.

## Contact
contact@traql.dev

## Licence
**GPL-3.0-or-later** — voir `LICENSE`. Vous pouvez l'exécuter, l'étudier, le modifier et le redistribuer
sous les mêmes termes.
