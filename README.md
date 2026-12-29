# scout (éclaireur)

**LLMs make up figures when they read an ERP.** Before you trust a figure, you need to know everything in the installation that can change it. **scout lists it.** It finds the customizations in a Dolibarr installation — tables, columns, triggers, modules, settings, files added or modified — read-only, without reading a single value, byte-for-byte identical from one run to the next. For Dolibarr integrators who take over or audit an installation they did not build. Dolibarr integrator? We are looking for real installations to survey, read-only: contact@traql.dev

**Why this exists.** scout is the first stage of TraQL: a deterministic tool that an LLM calls to answer questions about figures in an ERP without hallucinations. TraQL answers with the proof, or says it cannot and why. The LLM never computes and never chooses. scout is the part that is built and proven today: it draws the closed list of everything in an installation that can condition a figure, without reading a single value.

*`scout` is the English name of TraQL's **éclaireur**. Inside this kit the folders keep their French name
`eclaireur/` (e.g. `eclaireur/eclaireur.js`, `eclaireur/REJOUABLE-PAR-UN-TIERS.md`) — that is expected, not a mistake.*

The scout **inventories the structure** of a software's database (here Dolibarr).
It states, case by case, what exists and whether it could read it. It does **not** judge, and it **compares
nothing** itself: comparing a reading to a **frozen reference** is `rejouer`'s job (below), and only to show the
reading is **reproducible and equal to that reference**, rebuilt from the publisher's package. It runs on
**three engines**: MariaDB, MySQL 8, PostgreSQL 17.

Proven on Dolibarr 24.0.0 (reading equal to the reference, byte for byte, on three engines) and 24.0.4 (the same reading twice, byte for byte, on an installation we did not make).

**Delivered today:** the scout. **Planned:** the scan (the judgement), the sorter, and the wiring to the LLM.

*(La version française de ce README est à côté, dans `LISEZ-MOI.md`.)*

## What it does
- It **inventories** the engine's **catalogue** (tables, columns, indexes, triggers, routines, sequences,
  schemas, settings…) and the **disk** of the code, through a **read-only** account (SELECT).
- It returns one **reading** per map: **counts**, **presences**, and structure **fingerprints** (sha256),
  each case **open or closed** — **never a datum**.
- It **compares nothing** itself. Comparing a reading to the engine family's frozen reference
  (`cartographe/reperage/etalons`, `…-mysql8`, `…-postgresql`) is `rejouer`'s job (below), and only to show the
  reading is reproducible and equal to that reference.

## What it does NOT do
- **No value leaves**: it counts, it notes a presence, it hashes a structure — it never returns the
  content of a row, nor a setting's value. Some settings appear **only by a fingerprint of the value, never
  the value itself**; and a name of an engine setting is named, never the time zone nor the locale.
- **Never the documents**: it reads the code and the catalogue, not the client's `documents` folder.
- **It writes NOTHING at the client's**: the scout is read-only, guaranteed by the account's rights, not by a
  regular expression. Only the one-time setup creates the read-only account (SELECT only), and creating it
  needs a database **admin** account (CREATE USER + GRANT SELECT); the scout itself never writes.
- **It opens no connection and reads no secret**: the caller passes it an already-open connection, and the
  only files it opens to hash are the publisher's own listed files — never the installation's configuration
  file, nor any file holding a password (the reference list carries no such file).
- **No client name** leaves the database: what belongs to the software is named (tables `llx_…`, engine
  settings); what belongs to the client is **counted**, without being named.
- **It does not judge.** The scout is a witness: it says what exists and whether it could read it. The
  judgement of whether a figure is trustworthy is the **scan's** job, downstream — a separate stage.

## What you get
A real, deterministic count, printed on screen — here an excerpt from a Dolibarr 24.0.4 installed by DoliWamp on
a second Windows machine, with an installation we did not make (no value appears in it — checked):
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
Each line is **open** or **closed**. *Open* = the scout could read and count it. *Closed* = the thing exists and
the scout saw it, but its read-only account may not read or name it — the scout counts it and flags it, so you
can ask for that door to be opened. Every line cites its witness `[carte, case]`; the figures are structure
(how many tables, columns, settings), never a value from a row.

Files are counted against the **24.0.0** reference list, so on another version the version gap also counts as *hors liste* — 939 files on this 24.0.4 install; a list per version is planned.

## What we're looking for
**Proven so far:** a Dolibarr 24.0.0 base rebuilt from the publisher's package, on three engines, and one Dolibarr 24.0.4 installed by the official Windows installer (DoliWamp) on a second Windows machine, with an installation we did not make — the same reading twice, byte for byte.

We want to prove the scout against installations we did **not** build. We are looking for:
- **Dolibarr integrators** — run the scout on a real client installation (read-only) and send us the
  deterministic count; it costs you three steps.
- **Other ERPs** — any ERP on MariaDB/MySQL or PostgreSQL whose structure we could inventory the same way.

In every case: read-only, no value leaves, no client name leaves.

## How to use this kit — start with replay
Tested on Windows (10/11), and on Linux (Ubuntu 24.04) with MariaDB. MySQL 8 and PostgreSQL are not yet proven
under Linux; macOS is not yet attested.

**Replay first.** One command per engine shows the reading is **reproducible and equal to the frozen
reference**: on a Dolibarr 24.0.0 base rebuilt from the publisher's own package, on a **throwaway** server that
touches **no service on your machine**, its reading **is that reference, byte for byte**:
```
node banc-de-gestes/mesurer/rejouer.js --moteur mariadb    --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur mysql8     --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur postgresql --mode tiers
```
Expected each time: `RELEVÉS CONCORDANTS = 4 sur 4 · ÉCARTS = 0`. The throwaway server runs on **its own**
port (3326 / 3324 / 5433) and stops at the end; your own 3306, if any, is **never** touched. `rejouer`
downloads and verifies the engine, PHP and Dolibarr by url + sha, generates the throwaway secrets **in memory**,
and the `mysql2`/`pg` drivers are **embedded in the kit** (`node_modules`) — so there is almost nothing to
install: just **Node**, and the **VC++ runtime if it is missing** (`rejouer` tells you). No MariaDB to install,
no root password to type, no database to rebuild by hand.
Full prerequisites and per-engine detail (including proving the scout against the freeze): **`eclaireur/REJOUABLE-BY-A-THIRD-PARTY.md`**
(French: `eclaireur/REJOUABLE-PAR-UN-TIERS.md`).

**Then, on your own existing Dolibarr** (read-only), run the scout and read a **deterministic count** — three
steps after the install, each count line citing its case (map + number + K-code): see
**`eclaireur/MON-DOLIBARR.txt`** (and, to install Dolibarr first, `eclaireur/INSTALLER-DOLIWAMP.txt`).
Step 2 **creates the read-only account itself** (SELECT only; its password is drawn at random and stored in the
Windows keychain, never typed or shown) — there is nothing to set up. Creating that account needs a database
**admin** account (CREATE USER + GRANT SELECT); once it exists, the scout runs under SELECT only.

## The queries
Every query the scout sends, **per engine**, with its `file:line`, is in **`REQUETES-PAR-MOTEUR.txt`** —
drawn from the code, never rewritten by hand.

## Contact
contact@traql.dev

## License
**GPL-3.0-or-later** — see `LICENSE`. You may run it, study it, modify it and redistribute it under the
same terms.
