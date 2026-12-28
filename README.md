# scout (éclaireur)

**LLMs make up figures when they talk about an ERP.** TraQL is being built as the deterministic tool an LLM calls, so it says only what it actually sees in a given installation and says plainly what it cannot see. The LLM never computes; every fact in the reading replays without it.

**scout** is the first piece, built and proven today. It takes a read-only picture of a Dolibarr installation (tables, columns, triggers, modules, settings, files added or modified against the 24.0.0 reference list) without reading a single value, identical to the byte from one run to the next. Proven on Dolibarr 24.0.0 with MariaDB, MySQL 8 and PostgreSQL 17. Also run on a Dolibarr 24.0.4 set up by the official DoliWamp installer on a second Windows machine, not by our tools: two runs, byte-identical readings. Windows only for now. The LLM wiring is planned, not delivered.

We are looking for Dolibarr integrators with real installations, and for anyone wiring LLMs to ERPs: contact@traql.dev

*`scout` is the English name of TraQL's **éclaireur**. Inside this kit the folders keep their French name
`eclaireur/` (e.g. `eclaireur/eclaireur.js`, `eclaireur/REJOUABLE-PAR-UN-TIERS.md`) — that is expected, not a mistake.*

*(La version française de ce README est à côté, dans `LISEZ-MOI.md`.)*

## What it does
- It **inventories** the engine's **catalogue** (tables, columns, indexes, triggers, routines, sequences,
  schemas, settings…) and the **disk** of the code, through a **read-only** account (SELECT).
- It returns one **reading** per map: **counts**, **presences**, and structure **fingerprints** (sha256),
  each case **open or closed** — **never a datum**.
- It **confronts nothing** itself. Comparing a reading to the engine family's reference
  (`cartographe/reperage/etalons`, `…-mysql8`, `…-postgresql`) is `rejouer`'s job (below), and only to prove
  the scout reads right.

## What it does NOT do
- **No value leaves**: it counts, it notes a presence, it hashes a structure — it never returns the
  content of a row, nor a setting's value (e.g. a fingerprint of the value, never the value; a name of
  an engine setting, never the time zone nor the locale).
- **Never the documents**: it reads the code and the catalogue, not the client's `documents` folder.
- **It writes NOTHING at the client's**: read-only, guaranteed by the account's rights, not by a regular
  expression.
- **It opens no connection and reads no secret**: the caller passes it an already-open connection.
- **No client name** leaves the database: what belongs to the software is named (tables `llx_…`, engine
  settings); what belongs to the client is **counted**, without being named.
- **It does not judge.** The scout is a witness: it says what exists and whether it could read it. The
  judgement of whether a figure is trustworthy is the **scan's** job, downstream — a separate stage.

## What you get
A real, deterministic count, printed on screen — here an excerpt from a Dolibarr 24.0.4 installed by DoliWamp on
a second Windows machine, with an installation we did not make (no value appears in it — checked):
```
==================== CE QUE L'ÉCLAIREUR A COMPTÉ SUR « dolibarr » (mysql) ====================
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
Tested on Windows only for now (Windows 10/11). Linux and macOS are not yet attested.

**Replay first.** One command per engine proves the **scout reads right**: on a Dolibarr 24.0.0 base rebuilt
from the publisher's own package, on a **throwaway** server that touches **no service on your machine**, its
reading **is the reference, byte for byte**:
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
Windows keychain, never typed or shown) — there is nothing to set up.

## The queries
Every query the scout sends, **per engine**, with its `file:line`, is in **`REQUETES-PAR-MOTEUR.txt`** —
drawn from the code, never rewritten by hand.

## Contact
contact@traql.dev

## License
**GPL-3.0-or-later** — see `LICENSE`. You may run it, study it, modify it and redistribute it under the
same terms.
