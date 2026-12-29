# L'ÉCLAIREUR DE TraQL

**Les LLM inventent des chiffres quand ils parlent d'un ERP.** TraQL est en construction : un outil déterministe qu'un LLM appelle pour ne dire que ce qu'il voit réellement dans une installation donnée, et dire clairement ce qu'il ne voit pas. Le LLM ne calcule jamais ; chaque fait du relevé se rejoue sans lui.

**scout** est la première pièce, construite et prouvée aujourd'hui. Il prend une photo en lecture seule d'une installation Dolibarr (tables, colonnes, déclencheurs, modules, réglages, fichiers ajoutés ou modifiés par rapport à la liste de référence 24.0.0) sans lire une seule valeur, identique à l'octet d'un passage à l'autre. Prouvé sur Dolibarr 24.0.0 : sous Windows avec MariaDB, MySQL 8 et PostgreSQL 17 ; sous Linux avec MariaDB. Passé aussi sur un Dolibarr 24.0.4 installé par l'installeur officiel DoliWamp sur une seconde machine Windows, pas par nos outils : deux passages, relevés identiques à l'octet. Le branchement au LLM est prévu, pas livré.

Nous cherchons des intégrateurs Dolibarr avec de vraies installations, et toute personne qui branche des LLM sur des ERP : contact@traql.dev

Vous venez pour l'outil ? → [Ce qu'il fait](#ce-quil-fait) · [La preuve](#la-preuve) · [Les limites connues](#les-limites-connues)

## Ce que nous faisons pour vous

L'éclaireur photographie une installation Dolibarr : ce qui vient de l'éditeur, ce qui n'en vient pas, et où. Il compte ce qui ne vient pas de l'éditeur, mais il ne le nomme pas et ne dit pas ce que ça change. Ça, c'est notre travail. Nous le faisons à distance, pour les intégrateurs Dolibarr, cabinets ou indépendants :

- **Avant une reprise** : vous récupérez une installation faite par un autre. Nous vous disons ce qui a été ajouté, modifié ou bricolé, et ce qu'il faudra surveiller.
- **Avant une montée de version** (la v24 est recommandée pour le module de facture électronique) : ce qui va casser chez ce client précis, modules externes compris, pour chiffrer votre devis sans travailler à l'aveugle.
- **Sur une version autre que la 24.0.0** : la liste de référence publiée ne correspond plus, et le compte mélange les changements de l'éditeur et ceux du client. Nous construisons la liste de la version de votre client depuis l'archive officielle de l'éditeur.
- **Après une intervention** : un constat avant / après, qui montre à votre client ce qui a changé, et ce qui n'a pas bougé.
- **Quand un chiffre ne colle pas** : nous cherchons pourquoi, et nous vous rendons l'explication.

Chaque fait de nos rapports renvoie à la photo prise par l'éclaireur.

Vous êtes indépendant ? Confiez-nous la partie fastidieuse d'une mission et refacturez-la à votre client avec votre marge. Le rapport peut être livré à votre nom. Nos tarifs sont bas exprès : ce que nous apprenons de chaque mission améliore notre outil, et une partie de votre paiement, ce sont ces enseignements.

Écrivez-nous : contact@traql.dev

## Une installation confiée

- **Ce qui sort de chez vous pour notre outil : le relevé de l'éclaireur, et seulement avec votre accord.** Il ne contient aucune valeur, aucun nom de fichier ajouté, aucun nom de colonne.
- **Ce que nous lisons pendant une mission** (le détail d'un ajout, l'origine d'un chiffre) se lit avec l'accord de votre client, et reste dans un dossier propre à la mission.
- **À la fin de la mission**, ce dossier est effacé. Nous ne gardons aucune copie de la base de votre client.
- Nous ne modifions jamais l'installation : le kit crée seulement un compte en lecture seule, que votre administrateur peut supprimer.

## Ce qu'il fait

L'éclaireur lit deux choses : le schéma de la base et l'arborescence du code. Il les compare à une liste de référence, celle de Dolibarr 24.0.0 telle que l'éditeur la publie.

- **Le code** : chaque fichier de la liste de l'éditeur qui est présent garde son nom et sa taille. Les autres fichiers, ajoutés ou modifiés, sont repliés en une seule ligne : leur nombre et la somme de leurs tailles. Leurs noms ne sortent jamais.
- **La base** : une ligne par table de la liste de référence.
- **Un droit refusé n'est jamais un zéro.** Une case qui n'a pas pu lire dit « fermé », avec la raison.

Il n'ouvre aucune connexion lui-même : c'est le lanceur qui lit le mot de passe, ouvre la connexion du compte de lecture et la lui passe. L'éclaireur n'ouvre aucun fichier du client, sauf pour prendre l'empreinte des fichiers du paquet de l'éditeur. `conf/conf.php` n'est jamais lu.

## Ce qu'il ne fait pas

- Il ne nomme pas ce que le client a ajouté.
- Il n'écrit rien dans l'installation. L'installation du kit crée seulement un compte en lecture seule.
- Il ne relève pas le dossier des documents.
- Il ne suit pas les liens symboliques : un lien est relevé comme une ligne sans taille.
- Il ne prend pas d'instantané : un fichier modifié pendant le relevé peut donner une photo incohérente. Ce comportement est défini dans le code, mais il n'a pas encore été mesuré sur une installation réelle.

## Lire un relevé

Exemple tiré d'une Dolibarr 24.0.4 **neuve**, comparée à la liste 24.0.0 :

- **case 111, 13 617 lignes** : les fichiers de l'éditeur présents et nommés, plus trois lignes techniques (dossiers, hors liste, zone propre au client).
- **« hors liste : 939 »** : ce ne sont pas des ajouts du client. C'est l'écart entre la 24.0.4 et la 24.0.0. Sur une 24.0.0, cette ligne ne compte que ce qui ne vient pas de l'éditeur.
- **case 121, « (aucune valeur) [FERMÉ] »** : le chemin du dossier des documents n'a pas été donné.
- **case 221, « (aucune valeur) [FERMÉ] »** : le compte de lecture n'a pas le droit de lire les déclencheurs (triggers). La case est fermée, elle ne rend pas « 0 ».

Le nombre affiché dépend seulement de ce que la case a lu : aucune ligne donne « (aucune valeur) », une ligne donne la valeur, plusieurs donnent « N ligne(s) ». La mention [FERMÉ] est indépendante de ce nombre : une case fermée parce que des fichiers sont hors liste garde ses lignes.

## Lancer

Rejouer la preuve :

```
node banc-de-gestes/mesurer/rejouer.js --moteur mariadb    --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur mysql8     --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur postgresql --mode tiers
```

Créer le compte de lecture, puis passer l'éclaireur sur votre Dolibarr :

```
node banc-de-gestes/construire/creer-compte-lecture.js --base <nom> --compte <compte> \
     [--hote <h>] [--port <n>] [--cible <cible-trousseau>] [--variable <VARIABLE_ENV>] [--admin-variable <VARIABLE_ENV>] [--dire]

node banc-de-gestes/mesurer/passer-sur-mon-dolibarr.js \
     --moteur <mysql|mysql8|postgresql> --base <nom> --compte <compte_de_lecture> --htdocs <dossier htdocs de Dolibarr> \
     [--scripts <dossier scripts>] [--hote <h>] [--port <n>] [--fuseau <tz>] [--sortie <dossier neuf>] \
     [--cible <cible-trousseau>] [--variable <VARIABLE_ENV>]
```

### Sous Linux

Il n'y a pas de trousseau : le mot de passe passe par une variable d'environnement.

    export TRAQL_MDP_ADMIN='<mot-de-passe-admin>'          # pour créer le compte de lecture
    export TRAQL_MDP_MON_DOLIBARR='<mot-de-passe-lecture>' # choisi par vous ; lu par les deux outils

Remplissez `TRAQL_MDP_MON_DOLIBARR` avant de créer le compte. Sinon, l'outil s'arrête, faute de pouvoir ranger le mot de passe.

Pour rejouer la preuve, donnez le dossier d'un PHP 8.3 de votre système : `--php /usr/bin`. Sous Windows, le kit télécharge et vérifie PHP 8.3.38 tout seul. La version de PHP ne change aucun octet du relevé : PHP ne sert qu'à l'installateur.

## La preuve

Le relevé se rejoue sur une installation de référence, montée sur un serveur jetable, et se compare à un relevé de référence enregistré dans le dépôt, à l'octet près, à deux exceptions près, nommées dans `cartographe/comparer-au-tiers.js`.

- **Windows** : 4 relevés sur 4, un par carte, 0 écart, sur MariaDB 12.3.2, MySQL 8.4.13.1 et PostgreSQL 17.12-4.
- **Linux** : 4 sur 4, 0 écart, sur MariaDB 12.3.2 seulement (Ubuntu 24.04.5, Node v24.24.0, PHP 8.3.6). Sous Linux, MySQL 8 et PostgreSQL sont refusés par leur nom : ils ne sont pas encore prouvés.

Fichiers de vérification : `GEL-ECLAIREUR.json`, `base-etalon-24.0.0.json`, `base-etalon-24.0.0-pgsql.json`.

## Les limites connues

- La liste de référence publiée est celle de la 24.0.0 seulement.
- macOS n'est pas mesuré.
- MySQL 8 et PostgreSQL sous Linux ne sont pas prouvés.
- Le cas où l'éclaireur tourne sous Windows et lit un code monté depuis un serveur Linux n'est pas mesuré. Sur un serveur Linux, faites-le tourner sur le serveur (prouvé pour MariaDB).
- Les liens symboliques et les fichiers modifiés pendant un relevé : comportement défini, jamais mesuré sur une installation réelle.
- Le mot « signée » subsiste dans quatre fichiers du kit, dont la clé `liste_signee` : la liste de l'éditeur n'est pas signée, c'est une liste de sommes de contrôle. Correction prévue en v0.1.4.

## La suite

MySQL 8 et PostgreSQL sous Linux, puis macOS.

Le moteur de l'éclaireur ne contient aucun nom propre à Dolibarr, et une garde de notre chaîne de fabrication le vérifie : tout ce qui est propre à Dolibarr est dans sa carte. D'autres logiciels suivront, chacun avec sa carte et sa preuve.

## Les requêtes
Toutes les requêtes que l'éclaireur envoie, **par moteur**, avec leur `fichier:ligne`, sont dans
**`REQUETES-PAR-MOTEUR.txt`** — tirées du code, jamais réécrites à la main.

## Ce que le kit embarque

L'éclaireur s'appuie sur 25 paquets npm, livrés dans `node_modules` : 22 sous licence MIT, 2 sous ISC (pg-int8, split2) et 1 sous Apache-2.0 (long). Toutes ces licences sont compatibles avec la GPL-3.0-or-later. Deux paquets, pg-types et pgpass, ne livrent leur licence que dans leur README : `TIERS.md` en reprend le texte.

Le kit ne contient aucun fichier de code de Dolibarr, de MariaDB, de MySQL ou de PostgreSQL. Les moteurs et PHP sont téléchargés au moment du rejeu, et vérifiés par leur empreinte.

Les cartes et les étalons contiennent des faits tirés de Dolibarr 24.0.0, sous licence GPL v3 : chemins de fichiers, empreintes, noms de tables et de colonnes. Les empreintes des fichiers sont des sommes de contrôle publiées par l'éditeur (la liste n'est pas signée). Sur les 14 544 empreintes, 341 ont été calculées par nous, sur l'archive officielle vérifiée.

## Licence

GPL-3.0-or-later.
