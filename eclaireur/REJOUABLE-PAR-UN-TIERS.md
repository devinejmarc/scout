# REJOUER L'ÉCLAIREUR DE TRAQL — SANS NOUS, UNE COMMANDE PAR MOTEUR, (PRESQUE) RIEN À INSTALLER

*Réécrit le 27 décembre 2026 (décision de Boss : un seul chemin, `rejouer.js`, et les prérequis fondus). Écrit pour quelqu'un qui n'est ni nous ni développeur de TraQL, sur une machine neuve, sans nous. **Une commande par moteur** : `rejouer` **télécharge et vérifie** tout ce qu'il faut, monte un serveur **JETABLE**, refait la base Dolibarr depuis le paquet de l'éditeur, passe l'éclaireur (**gelé, jamais modifié**), et **COMPARE** à l'étalon du dépôt. L'éclaireur Dolibarr n'est qu'un témoin. (Version anglaise : `eclaireur/REJOUABLE-BY-A-THIRD-PARTY.md`.)*

## CE QUE REJOUER NE TOUCHE PAS
- **Aucun service de votre poste.** Serveur **neuf, jetable**, dans un dossier temporaire, sur **son** port — **3326** (MariaDB), **3324** (MySQL 8), **5433** (PostgreSQL), lié à `127.0.0.1` —, **arrêté à la fin**. Votre MariaDB/MySQL éventuel sur **3306** n'est **jamais** touché.
- **L'éclaireur est gelé** : `rejouer` le relance, il ne le modifie jamais.
- **En mode tiers, rien n'est écrit dans le kit ni sur le poste** : seulement un **cache** réutilisable et un **bac jetable**, sous votre dossier temporaire.

## CE QUE REJOUER FAIT POUR VOUS — les prérequis ont fondu
- Il **télécharge et vérifie par empreinte** (url + sha256 déclarés dans `banc-de-gestes/construire/moteurs-jetables.json`) : **le moteur**, **PHP 8.3.38**, et **le paquet Dolibarr 24.0.0** (sha256 `ee08409dfe0dc8c1bba776a1610214a33423a9f6e17d4d53ecb87e6be311c93a`).
- Il **génère EN MÉMOIRE** les secrets des comptes jetables **banc** et **traql** — comme le compte d'administration jetable —, **jamais écrits, jamais affichés** (ni valeur, ni longueur). Vous n'avez **aucun mot de passe à choisir ni à taper**.
- Les deux pilotes **mysql2** et **pg** sont **déjà embarqués dans le kit** (`node_modules` embarqué) : **rien à poser**.

Il ne reste donc à votre charge que : **Node** (P2), **le runtime VC++ s'il manque** (P4 — `rejouer` vous le dit), et **prouver l'éclaireur contre le gel** (P5).

## COMMENT LIRE CE DOCUMENT
Ce document et `RESULTATS.txt` sont du texte simple. Sans éditeur : `Get-Content -Raw REJOUABLE-PAR-UN-TIERS.md` (Windows) ou `cat REJOUABLE-PAR-UN-TIERS.md` (Linux/macOS). Tenez `RESULTATS.txt`, une ligne par étape — **c'est ce fichier que vous nous renverrez, à `contact@traql.dev`**. Chaque commande système est en **deux blocs** (`powershell` / `bash`) : collez celui de votre système. Si une commande ne rend pas ce qui est annoncé, **arrêtez-vous** : `rejouer` nomme la cause.

## LES SEULS PRÉREQUIS

### P1 — RECEVOIR, VÉRIFIER, EXTRAIRE LE KIT
Vérifiez l'empreinte de `depot-eclaireur-24.0.0.zip` contre `EMPREINTES.txt` **avant d'ouvrir**, puis extrayez dans un dossier neuf :
```powershell
certutil -hashfile depot-eclaireur-24.0.0.zip SHA256
mkdir depot; cd depot; tar -xf ..\depot-eclaireur-24.0.0.zip
```
```bash
sha256sum depot-eclaireur-24.0.0.zip
mkdir depot && cd depot && tar -xf ../depot-eclaireur-24.0.0.zip
```
**Toutes les commandes ci-dessous se lancent depuis ce dossier** (il contient `eclaireur/` et `cartographe/`).

### P2 — NODE.JS
**Version éprouvée : v24.15.0** (ou une LTS récente ≥ 18 ; le relevé n'en dépend pas, mesuré). `https://nodejs.org/dist/v24.15.0/` (`SHASUMS256.txt` publié à côté). Installez, **nouvelle** fenêtre, `node --version`.

### P3 — INTERNET ET PLACE DISQUE (rien à installer : `curl` et `Expand-Archive` sont dans Windows 10/11)
`rejouer` télécharge, dans un **cache réutilisable**, le moteur (**MariaDB ~99 Mo** → ~0,4 Go extrait ; **MySQL 8 ~268 Mo** → ~1,5 Go ; **PostgreSQL ~368 Mo** → ~1,3 Go), **PHP ~34 Mo**, **Dolibarr ~95 Mo**. Prévoyez ~2 Go libres par moteur ; le cache se réutilise d'un passage à l'autre.

### P4 — LE RUNTIME MICROSOFT VC++ (x64), SEULEMENT S'IL MANQUE
`rejouer` **détecte** `vcruntime140.dll` au départ. S'il manque, il **s'arrête** et vous dit de l'installer : `https://aka.ms/vs/17/release/vc_redist.x64.exe`. **Il ne l'installe jamais lui-même** (ce lien sert la dernière version, sans sha256 à figer). Sur beaucoup de machines il est déjà là ; ce n'est pas garanti.

### P5 — PROUVER L'ÉCLAIREUR CONTRE LE GEL (votre preuve, sans aucun programme à nous, puis par notre règle)
```powershell
Get-FileHash eclaireur/adaptateur.js,eclaireur/carte.js,eclaireur/eclaireur.js,eclaireur/ecrire.js,eclaireur/instructions.js,eclaireur/moteurs/mysql.json,eclaireur/pieces.json,bibliotheque/empreinte-stable/empreinte-stable.js,cartographe/empreinte-de-l-eclaireur.js -Algorithm SHA256 | Format-List
```
```bash
sha256sum eclaireur/adaptateur.js eclaireur/carte.js eclaireur/eclaireur.js eclaireur/ecrire.js eclaireur/instructions.js eclaireur/moteurs/mysql.json eclaireur/pieces.json bibliotheque/empreinte-stable/empreinte-stable.js cartographe/empreinte-de-l-eclaireur.js
```
Chaque empreinte doit égaler celle de `cartographe/reperage/GEL-ECLAIREUR.json`. Puis l'empreinte entière (notre règle) :
```
node cartographe/empreinte-de-l-eclaireur.js --moteur mysql
```
**Attendu** : `VERT — l'éclaireur du dépôt a l'empreinte du gel`, empreinte entière `503c00ef519a1f54…0e539`.

## LA COMMANDE — UNE PAR MOTEUR
```
node banc-de-gestes/mesurer/rejouer.js --moteur mariadb    --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur mysql8     --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur postgresql --mode tiers
```
**Pour tout prouver, lancez les trois.** *(Option `--cache <dossier>` pour placer/réutiliser le cache des téléchargements.)*

**Ce que `rejouer` fait, à chaque fois** : télécharge et **vérifie l'empreinte** du moteur, de PHP et de Dolibarr ; **génère en mémoire** les secrets `banc`/`traql` ; monte un **serveur jetable neuf** (3326 / 3324 / 5433) ; crée des **comptes neufs** ; refait la **base Dolibarr** ; **passe l'éclaireur gelé** (par les pilotes `mysql2`/`pg` **embarqués**) ; **compare** à l'étalon (`cartographe/comparer-au-tiers.js`) ; **arrête** le serveur.

**Obtenu / Annoncé**, pour chaque moteur : `empreinte <moteur> verifiee`, `empreinte PHP verifiee`, `empreinte Dolibarr verifiee` ; la recette va au bout ; `RELEVÉS CONCORDANTS = 4 sur 4 · ÉCARTS = 0`, **code de sortie 0**.

**La seule différence tolérée** par `comparer-au-tiers` : au relevé 100, la ligne « hors liste » (compte vérifié, nommé) ; au relevé 400 sous MySQL 8 / PostgreSQL, l'empreinte de la **case 418** (réglages serveur — fuseau, locale), propre à chaque machine, nom concordant. **Aucune autre.**

**Si `rejouer` s'arrête**, il **nomme** la cause : empreinte fausse (moteur, PHP ou Dolibarr), runtime VC++ manquant, version Dolibarr hors du domaine attesté, port occupé… Lisez-la ; ne contournez pas.

## CE QU'IL ÉCRIT, ET OÙ (mesuré)
- **Cache** : `<dossier temporaire>\moteurs-cache` (moteur + PHP + Dolibarr téléchargés), **réutilisable** ; `--cache <dossier>` le place ailleurs.
- **Bac jetable** : `<dossier temporaire>\rejouer-<moteur>-XXXXXX` (datadir, base Dolibarr, relevés).
- **En mode tiers : rien d'autre** — pas une ligne dans le kit, pas un service du poste.

## CE QUE CHAQUE PREUVE ÉTABLIT
1. **L'empreinte de l'éclaireur = le gel** (P5) : le code est le nôtre, prouvé à l'outil standard seul.
2. **Les empreintes du moteur, de PHP et de Dolibarr = celles déclarées** : `rejouer` refuse sinon.
3. **La base refaite depuis le zip de l'éditeur, vérifié par sa somme sha256 publiée** : elle ne vient pas de nous.
4. **Le relevé identique à l'octet à notre étalon** (`cartographe/reperage/etalons`, `…-mysql8`, `…-postgresql`) : ce que l'éclaireur rend est exactement ce que nous publions — sans nous croire sur parole.

## CE QU'ON NOUS RENVOIE (à `contact@traql.dev`)
`RESULTATS.txt` : une ligne par moteur — `<moteur> | obtenu : RELEVÉS CONCORDANTS = N sur 4, ÉCARTS = M, code X | annoncé : 4 sur 4, 0, 0` — plus toute cause d'arrêt que `rejouer` a nommée.

## LES TROIS MOTEURS, EN BREF
Le **même** éclaireur gelé ; `--moteur` choisit l'adaptateur (`eclaireur/adaptateur.js` pour MariaDB, `…mysql8`, `…postgresql`), et chacun se compare à **son** étalon de famille. Aucun fichier copié à la main. Les requêtes envoyées, par moteur, sont dans `REQUETES-PAR-MOTEUR.txt`.

## LICENCE
**GPL-3.0-or-later** — voir `LICENSE`.
