# REPLAYING TRAQL'S SCOUT — WITHOUT US, ONE COMMAND PER ENGINE, (ALMOST) NOTHING TO INSTALL

*English version of `eclaireur/REJOUABLE-PAR-UN-TIERS.md` (the French original is kept beside it). Rewritten 27 December 2026 (Boss's decision: a single path, `rejouer.js`, and the prerequisites melted away). Written for someone who is neither us nor a TraQL developer, on a fresh machine, without us. **One command per engine**: `rejouer` **downloads and verifies** everything it needs, brings up a **THROWAWAY** server, rebuilds the Dolibarr database from the publisher's package, runs the scout (**frozen, never modified**), and **COMPARES** to the repository's reference. The Dolibarr scout is only a witness.*

## WHAT REJOUER DOES NOT TOUCH
- **No service on your machine.** A **fresh, throwaway** server, in a temporary folder, on **its own** port — **3326** (MariaDB), **3324** (MySQL 8), **5433** (PostgreSQL), bound to `127.0.0.1` —, **stopped at the end**. Your own MariaDB/MySQL on **3306**, if any, is **never** touched.
- **The scout is frozen**: `rejouer` re-launches it, never modifies it.
- **In tier mode, nothing is written into the kit or onto the machine**: only a reusable **cache** and a **throwaway bac**, under your temporary folder.

## WHAT REJOUER DOES FOR YOU — the prerequisites have melted
- It **downloads and verifies by fingerprint** (url + sha256 declared in `banc-de-gestes/construire/moteurs-jetables.json`): **the engine**, **PHP 8.3.38**, and **the Dolibarr 24.0.0 package** (sha256 `ee08409dfe0dc8c1bba776a1610214a33423a9f6e17d4d53ecb87e6be311c93a`).
- It **generates IN MEMORY** the throwaway-account secrets **banc** and **traql** — like the throwaway administration account —, **never written, never displayed** (neither value nor length). You have **no password to choose or type**.
- The two drivers **mysql2** and **pg** are **already embedded in the kit** (`node_modules` embedded): **nothing to lay down**.

So all that is left to you is: **Node** (P2), **the VC++ runtime if it is missing** (P4 — `rejouer` tells you), and **proving the scout against the freeze** (P5).

## HOW TO READ THIS DOCUMENT
This document and `RESULTATS.txt` are plain text. Without an editor: `Get-Content -Raw REJOUABLE-BY-A-THIRD-PARTY.md` (Windows) or `cat REJOUABLE-BY-A-THIRD-PARTY.md` (Linux/macOS). Keep `RESULTATS.txt`, one line per step — **that is the file you report back to us, at `contact@traql.dev`**. Each system command is in **two blocks** (`powershell` / `bash`): paste the one for your system. If a command does not return what is announced, **stop**: `rejouer` names the cause.

## THE ONLY PREREQUISITES

### P1 — RECEIVE, VERIFY, EXTRACT THE KIT
Verify the fingerprint of `depot-eclaireur-24.0.0.zip` against `EMPREINTES.txt` **before opening**, then extract into a new folder:
```powershell
certutil -hashfile depot-eclaireur-24.0.0.zip SHA256
mkdir depot; cd depot; tar -xf ..\depot-eclaireur-24.0.0.zip
```
```bash
sha256sum depot-eclaireur-24.0.0.zip
mkdir depot && cd depot && tar -xf ../depot-eclaireur-24.0.0.zip
```
**All the commands below run from this folder** (it contains `eclaireur/` and `cartographe/`).

### P2 — NODE.JS
**Proven version: v24.15.0** (or a recent LTS ≥ 18; the reading does not depend on it, measured). `https://nodejs.org/dist/v24.15.0/` (`SHASUMS256.txt` published beside it). Install, **new** window, `node --version`.

### P3 — INTERNET AND DISK SPACE (nothing to install: `curl` and `Expand-Archive` ship with Windows 10/11)
`rejouer` downloads, into a **reusable cache**, the engine (**MariaDB ~99 MB** → ~0.4 GB extracted; **MySQL 8 ~268 MB** → ~1.5 GB; **PostgreSQL ~368 MB** → ~1.3 GB), **PHP ~34 MB**, **Dolibarr ~95 MB**. Plan for ~2 GB free per engine; the cache is reused from one run to the next.

### P4 — THE MICROSOFT VC++ RUNTIME (x64), ONLY IF MISSING
`rejouer` **detects** `vcruntime140.dll` at start. If it is missing, it **stops** and tells you to install it: `https://aka.ms/vs/17/release/vc_redist.x64.exe`. **It never installs it itself** (that link serves the latest version, with no sha256 to pin). On many machines it is already there; that is not guaranteed.

### P5 — PROVE THE SCOUT AGAINST THE FREEZE (your proof, with the standard tool alone, then by our rule)
```powershell
Get-FileHash eclaireur/adaptateur.js,eclaireur/carte.js,eclaireur/eclaireur.js,eclaireur/ecrire.js,eclaireur/instructions.js,eclaireur/moteurs/mysql.json,eclaireur/pieces.json,bibliotheque/empreinte-stable/empreinte-stable.js,cartographe/empreinte-de-l-eclaireur.js -Algorithm SHA256 | Format-List
```
```bash
sha256sum eclaireur/adaptateur.js eclaireur/carte.js eclaireur/eclaireur.js eclaireur/ecrire.js eclaireur/instructions.js eclaireur/moteurs/mysql.json eclaireur/pieces.json bibliotheque/empreinte-stable/empreinte-stable.js cartographe/empreinte-de-l-eclaireur.js
```
Each fingerprint must equal the one in `cartographe/reperage/GEL-ECLAIREUR.json`. Then the whole fingerprint (our rule):
```
node cartographe/empreinte-de-l-eclaireur.js --moteur mysql
```
**Expected**: `VERT — l'éclaireur du dépôt a l'empreinte du gel`, whole fingerprint `503c00ef519a1f54…0e539`.

## THE COMMAND — ONE PER ENGINE
```
node banc-de-gestes/mesurer/rejouer.js --moteur mariadb    --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur mysql8     --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur postgresql --mode tiers
```
**To prove everything, run all three.** *(Option `--cache <folder>` to place/reuse the download cache.)*

**What `rejouer` does, each time**: downloads and **verifies the fingerprint** of the engine, of PHP and of Dolibarr; **generates in memory** the `banc`/`traql` secrets; brings up a **fresh throwaway server** (3326 / 3324 / 5433); creates **fresh accounts**; rebuilds the **Dolibarr database**; **runs the frozen scout** (through the **embedded** `mysql2`/`pg` drivers); **compares** to the reference (`cartographe/comparer-au-tiers.js`); **stops** the server.

**Obtained / Announced**, for each engine: `empreinte <moteur> verifiee`, `empreinte PHP verifiee`, `empreinte Dolibarr verifiee`; the recipe runs to the end; `RELEVÉS CONCORDANTS = 4 sur 4 · ÉCARTS = 0`, **exit code 0**.

**The only tolerated difference** in `comparer-au-tiers`: at reading 100, the "hors liste" line (count verified, named); at reading 400 under MySQL 8 / PostgreSQL, the fingerprint of **case 418** (server settings — time zone, locale), specific to each machine, name matching. **No other.**

**If `rejouer` stops**, it **names** the cause: wrong fingerprint (engine, PHP or Dolibarr), missing VC++ runtime, Dolibarr version outside the attested domain, port in use… Read it; do not work around it.

## WHAT IT WRITES, AND WHERE (measured)
- **Cache**: `<temporary folder>\moteurs-cache` (engine + PHP + Dolibarr downloaded), **reusable**; `--cache <folder>` places it elsewhere.
- **Throwaway bac**: `<temporary folder>\rejouer-<moteur>-XXXXXX` (datadir, Dolibarr database, readings).
- **In tier mode: nothing else** — not a line into the kit, not a service on the machine.

## WHAT EACH PROOF ESTABLISHES
1. **The scout's fingerprint = the freeze** (P5): the code is ours, proven by the standard tool alone.
2. **The engine, PHP and Dolibarr fingerprints = the declared ones**: `rejouer` refuses otherwise.
3. **The database rebuilt from the publisher's zip, verified by its published sha256**: it does not come from us.
4. **The reading identical byte for byte to our reference** (`cartographe/reperage/etalons`, `…-mysql8`, `…-postgresql`): what the scout returns is exactly what we publish — without taking our word for it.

## WHAT YOU REPORT BACK (to `contact@traql.dev`)
`RESULTATS.txt`: one line per engine — `<engine> | obtained: RELEVÉS CONCORDANTS = N sur 4, ÉCARTS = M, code X | announced: 4 sur 4, 0, 0` — plus any stop cause `rejouer` named.

## THE THREE ENGINES, IN BRIEF
The **same** frozen scout; `--moteur` chooses the adapter (`eclaireur/adaptateur.js` for MariaDB, `…mysql8`, `…postgresql`), and each compares to **its** family reference. No file copied by hand. The queries sent, per engine, are in `REQUETES-PAR-MOTEUR.txt`.

## LICENSE
**GPL-3.0-or-later** — see `LICENSE`.
