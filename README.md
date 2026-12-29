# scout (éclaireur)

**LLMs make up figures when they talk about an ERP.** TraQL is being built as the deterministic tool an LLM calls, so it says only what it actually sees in a given installation and says plainly what it cannot see. The LLM never computes; every fact in the reading replays without it.

**scout** is the first piece, built and proven today. It takes a read-only picture of a Dolibarr installation (tables, columns, triggers, modules, settings, files added or modified against the 24.0.0 reference list) without reading a single value, identical to the byte from one run to the next. Proven on Dolibarr 24.0.0: on Windows with MariaDB, MySQL 8 and PostgreSQL 17; on Linux with MariaDB. Also run on a Dolibarr 24.0.4 set up by the official DoliWamp installer on a second Windows machine, not by our tools: two runs, byte-identical readings. The LLM wiring is planned, not delivered.

We are looking for Dolibarr integrators with real installations, and for anyone wiring LLMs to ERPs: contact@traql.dev

*`scout` is the English name of TraQL's **éclaireur**. Inside this kit the folders keep their French name
`eclaireur/` (e.g. `eclaireur/eclaireur.js`, `eclaireur/REJOUABLE-PAR-UN-TIERS.md`) — that is expected, not a mistake.*

*(La version française de ce README est à côté, dans `LISEZ-MOI.md`.)*

Here for the tool? → [What it does](#what-it-does) · [The proof](#the-proof) · [Known limits](#known-limits)

## What we do for you

The scout takes a snapshot of a Dolibarr installation: what comes from the publisher, what does not, and where. It counts what does not come from the publisher, but it does not name it and does not say what it changes. That is our job. We do it remotely, for Dolibarr integrators, firms or freelancers:

- **Before a takeover**: you inherit an installation someone else built. We tell you what was added, modified or patched, and what to watch.
- **Before an upgrade** (v24 is recommended for the e-invoicing module): what will break for this specific client, external modules included, so you can price your quote without working blind.
- **On a version other than 24.0.0**: the published reference list no longer matches, and the count mixes the publisher's changes with the client's. We build the list for your client's version from the publisher's official archive.
- **After an intervention**: a before / after record that shows your client what changed, and what did not.
- **When a figure does not add up**: we find out why, and give you the explanation.

Every fact in our reports points back to the scout's snapshot.

Freelancing? Hand us the tedious part of a job and bill it to your client with your margin. The report can be delivered under your name. Our rates are low on purpose: what we learn from each job improves our tool, and part of your payment is that learning.

Write to us: contact@traql.dev

## An installation in our hands

- **What leaves your premises for our tool: the scout's report, and only with your consent.** It contains no value, no name of an added file, no column name.
- **What we read during a job** (the detail of an addition, where a figure comes from) is read with your client's consent, and stays in a folder of its own for that job.
- **When the job ends**, that folder is deleted. We keep no copy of your client's database.
- We never modify the installation: the kit only creates a read-only account, which your administrator can drop.

## What it does

The scout reads two things: the database schema and the code tree. It compares them with a reference list, the one for Dolibarr 24.0.0 as the publisher releases it.

- **The code**: each file from the publisher's list that is present keeps its name and size. Other files, added or modified, are folded into a single line: their number and the sum of their sizes. Their names never leave.
- **The database**: one line per table in the reference list.
- **A refused permission is never a zero.** A box that could not read says "closed", with the reason.

It opens no connection itself: the launcher reads the password, opens the read-only account's connection and hands it over. The scout opens no client file, except to fingerprint the files of the publisher's package. `conf/conf.php` is never read.

## What it does not do

- It does not name what the client added.
- It writes nothing into the installation. Installing the kit only creates a read-only account.
- It does not survey the documents folder.
- It does not follow symbolic links: a link is reported as a line with no size.
- It takes no snapshot lock: a file modified during the survey can yield an inconsistent picture. This behaviour is defined in the code, but has not yet been measured on a real installation.

## Reading a report

Example from a **fresh** Dolibarr 24.0.4, compared with the 24.0.0 list:

- **box 111, 13,617 lines**: the publisher's files present and named, plus three technical lines (folders, off-list, client-specific zone).
- **"hors liste : 939"** (off-list): these are not client additions. It is the gap between 24.0.4 and 24.0.0. On a 24.0.0, this line counts only what does not come from the publisher.
- **box 121, "(aucune valeur) [FERMÉ]"** (no value, closed): the path of the documents folder was not given.
- **box 221, "(aucune valeur) [FERMÉ]"**: the read-only account has no right to read triggers. The box is closed; it does not return "0".

The number shown depends only on what the box read: no line gives "(aucune valeur)", one line gives the value, several give "N ligne(s)". The [FERMÉ] mark is independent of that number: a box closed because files are off-list keeps its lines.

## Running it

Replay the proof:

```
node banc-de-gestes/mesurer/rejouer.js --moteur mariadb    --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur mysql8     --mode tiers
node banc-de-gestes/mesurer/rejouer.js --moteur postgresql --mode tiers
```

Create the read-only account, then run the scout on your Dolibarr:

```
node banc-de-gestes/construire/creer-compte-lecture.js --base <nom> --compte <compte> \
     [--hote <h>] [--port <n>] [--cible <cible-trousseau>] [--variable <VARIABLE_ENV>] [--admin-variable <VARIABLE_ENV>] [--dire]

node banc-de-gestes/mesurer/passer-sur-mon-dolibarr.js \
     --moteur <mysql|mysql8|postgresql> --base <nom> --compte <compte_de_lecture> --htdocs <dossier htdocs de Dolibarr> \
     [--scripts <dossier scripts>] [--hote <h>] [--port <n>] [--fuseau <tz>] [--sortie <dossier neuf>] \
     [--cible <cible-trousseau>] [--variable <VARIABLE_ENV>]
```

### On Linux

There is no keyring: the password goes through an environment variable.

    export TRAQL_MDP_ADMIN='<admin-password>'          # to create the read-only account
    export TRAQL_MDP_MON_DOLIBARR='<read-password>'    # chosen by you; read by both tools

Set `TRAQL_MDP_MON_DOLIBARR` before creating the account. Otherwise the tool stops, because it cannot store the password.

To replay the proof, give the folder of a PHP 8.3 from your system: `--php /usr/bin`. On Windows, the kit downloads and verifies PHP 8.3.38 by itself. The PHP version changes no byte of the report: PHP is only used by the installer.

## The proof

The report is replayed on a reference installation, built on a throwaway server, and compared with a reference report committed in the repository, byte for byte, with two named exceptions listed in `cartographe/comparer-au-tiers.js`.

- **Windows**: 4 reports out of 4, one per map, 0 differences, on MariaDB 12.3.2, MySQL 8.4.13.1 and PostgreSQL 17.12-4.
- **Linux**: 4 out of 4, 0 differences, on MariaDB 12.3.2 only (Ubuntu 24.04.5, Node v24.24.0, PHP 8.3.6). On Linux, MySQL 8 and PostgreSQL are refused by name: they are not yet proven.

Verification files: `GEL-ECLAIREUR.json`, `base-etalon-24.0.0.json`, `base-etalon-24.0.0-pgsql.json`.

## Known limits

- The published reference list is for 24.0.0 only.
- macOS is not measured.
- MySQL 8 and PostgreSQL on Linux are not proven.
- Running the scout on Windows against code mounted from a Linux server is not measured. On a Linux server, run it on the server (proven for MariaDB).
- Symbolic links and files modified during a survey: behaviour defined, never measured on a real installation.
- The word "signed" remains in four kit files, including the `liste_signee` key: the publisher's list is not signed, it is a checksum list. Fix planned for v0.1.4.

## What comes next

MySQL 8 and PostgreSQL on Linux, then macOS.

The scout's engine contains no name specific to Dolibarr, and a guard in our build chain checks it: everything specific to Dolibarr lives in its map. Other software will follow, each with its own map and its own proof.

## The queries
Every query the scout sends, **per engine**, with its `file:line`, is in **`REQUETES-PAR-MOTEUR.txt`** —
drawn from the code, never rewritten by hand.

## What the kit ships

The scout relies on 25 npm packages, shipped in `node_modules`: 22 under the MIT licence, 2 under ISC (pg-int8, split2) and 1 under Apache-2.0 (long). All are compatible with GPL-3.0-or-later. Two packages, pg-types and pgpass, carry their licence only in their README: `TIERS.md` reproduces it.

The kit contains no code file from Dolibarr, MariaDB, MySQL or PostgreSQL. The engines and PHP are downloaded at replay time and verified by their fingerprint.

The maps and baselines contain facts taken from Dolibarr 24.0.0, licensed GPL v3: file paths, fingerprints, table and column names. The file fingerprints are checksums published by the publisher (the list is not signed). Of the 14,544 fingerprints, 341 were computed by us, on the verified official archive.

## Licence

GPL-3.0-or-later.
