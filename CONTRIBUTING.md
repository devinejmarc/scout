## Contributing

TraQL is being built, and scout, its first piece, is published so that people other than us can put it to the test. You can help in four ways.

**1. Replay the proof on your machine.**
Run `rejouer` for one engine and tell us whether you get « RELEVÉS CONCORDANTS = 4 sur 4 · ÉCARTS = 0 ». A failure is as useful to us as a success: give your system, your Node version and the full output.

**2. Read a real installation (Dolibarr integrators).**
If you take over or audit a Dolibarr installation, run scout read-only and, with your client's agreement, send us the printed count. It contains no value, no client name, no server address. Tell us only the Dolibarr version, the engine, and whether the count looked right to you or not.

**3. Widen the scope.**
We want to widen what is proven: MySQL 8 and PostgreSQL under Linux, macOS, and other ERPs on MariaDB/MySQL or PostgreSQL. Write to us first, so that we agree together on what has to be proven.

**4. Talk about the LLM wiring.**
The LLM wiring is planned, not delivered. If you connect LLMs to ERPs, your feedback on what an agent uses best, and on how to measure that it abstains when the tool cannot answer, helps us decide.

### The code
This repository is a publication: it is built from our working repository, frozen and proven on three engines. We gladly read any code proposal, but we take it into our own chain ourselves, with its proof, before publishing it. A proposal that writes on the client's side or reads a value will not be accepted.

### Rules
- Nothing leaves a client installation: no value, no client name, no document. If a report would make you send one of these, do not send it.
- Any claim about what is proven must be replayable.
- Written with AI assistance; no AI takes part in the reading. Any AI-assisted contribution must be checkable without it.
- Licence: GPL-3.0-or-later. By contributing, you agree that your work is published under the same licence.

### Write to us
Open an *issue* on the repository, or write to contact@traql.dev.

---

## Contribuer

TraQL est en construction, et scout, sa première pièce, est publié pour être éprouvé par d'autres que nous. Vous pouvez aider de quatre façons.

**1. Rejouer la preuve sur votre machine.**
Lancez `rejouer` pour un moteur et dites-nous si vous obtenez « RELEVÉS CONCORDANTS = 4 sur 4 · ÉCARTS = 0 ». Un échec nous est aussi utile qu'une réussite : indiquez votre système, la version de Node et la sortie complète.

**2. Relever une installation réelle (intégrateurs Dolibarr).**
Si vous reprenez ou auditez une installation Dolibarr, lancez scout en lecture seule et, avec l'accord de votre client, envoyez-nous le décompte imprimé. Il ne contient aucune valeur, aucun nom de client, aucune adresse de serveur. Dites-nous seulement la version de Dolibarr, le moteur, et si le décompte vous a paru juste ou non.

**3. Étendre le périmètre.**
Nous cherchons à étendre ce qui est prouvé : MySQL 8 et PostgreSQL sous Linux, macOS, et d'autres ERP sur MariaDB/MySQL ou PostgreSQL. Écrivez-nous d'abord, pour que nous cadrions ensemble ce qui est à prouver.

**4. Parler du branchement au LLM.**
Le branchement au LLM est prévu, pas livré. Si vous reliez des LLM à des ERP, vos retours sur ce qu'un agent exploite le mieux, et sur la façon de mesurer qu'il s'abstient quand l'outil ne peut pas répondre, nous aident à décider.

### Le code
Ce dépôt est une publication : il est construit à partir de notre dépôt de travail, gelé et prouvé sur trois moteurs. Nous lisons volontiers toute proposition de code, mais nous la reprenons nous-mêmes dans notre chaîne, avec sa preuve, avant de la publier. Une proposition qui écrit chez le client ou qui lit une valeur ne sera pas retenue.

### Règles
- Rien ne sort d'une installation cliente : aucune valeur, aucun nom de client, aucun document. Si un rapport vous oblige à envoyer l'un de ces éléments, ne l'envoyez pas.
- Toute affirmation sur ce qui est prouvé doit pouvoir se rejouer.
- Écrit avec l'aide d'une IA ; aucune IA ne prend part à la lecture. Toute contribution assistée par une IA doit pouvoir se vérifier sans elle.
- Licence : GPL-3.0-or-later. En contribuant, vous acceptez que votre apport soit publié sous la même licence.

### Nous écrire
Ouvrez une *issue* sur le dépôt, ou écrivez à contact@traql.dev.
