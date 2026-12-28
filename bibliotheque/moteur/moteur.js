// MOTEUR — la seule pièce qui parle à une base. Ouvrir avec le compte déclaré, exécuter avec
// des valeurs, rendre les lignes. Rien d'autre.
//
// CE QU'ELLE NE FAIT PAS, ET C'EST DÉLIBÉRÉ : elle ne s'interdit pas d'écrire. La garantie de
// lecture seule est le COMPTE, jamais du code — et la preuve de cette garantie (tenter une
// écriture, montrer le refus de la base) reste AVANT l'embranchement, chez celui qui appelle.
// Une pièce de transport qui se mettrait à juger les ordres serait une garantie de plus à
// maintenir, et une de plus à croire sur parole.
//
// UNE SEULE DIFFÉRENCE ENTRE LES DEUX DIALECTES, ET ELLE COMPTE : MySQL numérote ses valeurs
// avec « ? », Postgres avec « $1, $2 ». Celui qui appelle produit des « ? » ; c'est ici qu'on
// traduit. Savoir repris de Knex (MIT) — .toSQL().toNative() fait la même bascule par dialecte.
// LIMITE DÉCLARÉE : on remplace TOUS les « ? » de la requête. Aucune des nôtres n'en contient
// dans un littéral, puisque toute valeur voyage à côté — si ça changeait, ceci casserait.

'use strict';
const fs = require('fs');
const path = require('path');

// ── LA DÉCLARATION DU COMPTE. Elle vit PAR CLIENT, hors dépôt, et le mot de passe n'y est pas :
// le fichier ne déclare que le NOM de la variable d'environnement qui le porte.
// On cherche d'abord connexion-<logiciel>.json : une machine peut brancher deux logiciels.
// UN REFUS DOIT DONNER UNE DIRECTION. Constater et s'éteindre est un blocage sans recours :
// celui qui lit ne sait pas quoi faire de sa journée. Ce que dit la base est exact mais muet —
// « ECONNREFUSED » ne dit pas à qui parler. La direction vit ICI, une fois, pas dans chaque appelant.
//
// ── DEUX CHOSES ÉTAIENT ÉCRITES ICI QUI NE S'ÉCRIVENT PAS DANS UNE PIÈCE, mesurées le
// 8 septembre 2026 en PROVOQUANT le refus sur les trois montages, mot de passe faux posé dans
// la fenêtre de la commande.
//
// (1) LE NOM DU FICHIER. « connexion.json » était en dur dans quatre phrases sur cinq. Sur
// ERPNext, qui sert connexion-erpnext.json, le refus disait donc au client d'aller vérifier une
// variable dans un fichier qu'il n'a pas. La pièce SAIT quel fichier elle a ouvert — litConnexion
// le rend sous « fichier » depuis le 5 septembre, pour le repli — il n'y avait qu'à le lire.
//
// (2) CE QUI DISTINGUE UN REFUS DE BASE D'UN AUTRE. « ER_ACCESS_DENIED_ERROR » et
// « ER_BAD_DB_ERROR » sont des noms de mysql2 : sur PostgreSQL aucun des deux ne sort, et un
// client Odoo tombait dans le repli générique. Mesuré : MariaDB rend ER_ACCESS_DENIED_ERROR,
// PostgreSQL rend le SQLSTATE 28P01. ZÉRO DIRECTION PROPRE À LA BASE NE FONCTIONNAIT SUR
// POSTGRESQL — les deux qui marchaient des deux côtés sont des codes de NODE, pas de la base.
// Les codes viennent donc de dialecte.codes_refus_connexion, comme codes_refus_droits juste à
// côté depuis le 23 août : une DONNÉE DÉCLARÉE, et il n'y a aucun « si postgres » ici.
//
// LE TEST SUR LE MESSAGE EST RETIRÉ. Il lisait /Access denied/ — la formule de MariaDB, qui se
// traduit selon la langue du serveur, quand le code, lui, ne bouge pas. C'est l'argument que
// base-odoo.json porte déjà mot pour mot pour les refus de droits.
//
// ECONNREFUSED ET ENOTFOUND RESTENT ÉCRITS ICI, ET CE N'EST PAS UN OUBLI : ce sont des codes de
// NODE — la connexion TCP refusée, le nom d'hôte non résolu — identiques sous les deux pilotes
// parce qu'aucune base ne les produit. Les déclarer par montage reviendrait à recopier trois fois
// la même valeur et à laisser croire qu'elle pourrait différer.
//
// (3) LA CONNEXION QUI S'OUVRE PUIS SE COUPE — posé le 14 septembre 2026. Arrivé à Boss ce jour-là :
// trois traversées arrêtées sur « Connection terminated unexpectedly », et le repli générique lui
// faisait vérifier que le compte existe, qu'il a SELECT, que la base est joignable. Tout était vrai ;
// la cause était un tunnel Docker à moitié établi. UNE CONNEXION COUPÉE AVANT DE S'ÉTABLIR NE DIT RIEN
// DU COMPTE : l'authentification n'a pas eu lieu. Mesuré sans aucune base, par un faux serveur local
// qui accepte puis raccroche : pg rend le MESSAGE « Connection terminated unexpectedly » sans code
// (pg/lib/client.js l.199) ; mysql2 rend le code PROTOCOL_CONNECTION_LOST ; une fermeture brutale rend
// ECONNRESET sous les deux. ECONNRESET est un code de NODE : il est écrit ici, comme ECONNREFUSED. Les
// deux autres sont des formes de pilote : ils se DÉCLARENT, catégorie « coupee ».
// POUR pg, LA DÉCLARATION PORTE UN MESSAGE, PARCE QUE LE PILOTE NE DONNE AUCUN CODE — ET CE N'EST PAS
// LE RETOUR DU TEST RETIRÉ PLUS HAUT : celui-là lisait un texte renvoyé par le SERVEUR, qui se traduit
// selon sa langue ; celui-ci est écrit dans le PILOTE, et ne se traduit pas. D'où « cod » : le code
// quand il existe, sinon le message.
// LE MESSAGE NE DIT PAS LA CAUSE — on ne la connaît pas. Il dit quoi vérifier, du moins cher au plus cher.
function direction(e, c) {
  const cod = String((e && e.code !== undefined && e.code !== null) ? e.code : ((e && e.message) || ''));
  const fichier = (c && c.fichier) || 'connexion.json';
  const decl = (c && c.codes_refus_connexion) || {};
  const dit = n => Array.isArray(decl[n]) && decl[n].indexOf(cod) >= 0;
  if (cod === 'ECONNREFUSED') return `\n  Rien n'écoute à cette adresse. Vérifie que le serveur tourne, puis l'hôte et le port déclarés dans ${fichier}.`;
  if (dit('mot_de_passe')) return `\n  Le compte existe peut-être, mais pas avec ce mot de passe ou depuis cette machine. Le mot de passe vient de la variable nommée dans ${fichier} — vérifie qu'elle est posée dans CETTE fenêtre.`;
  if (dit('base_absente')) return `\n  Le serveur répond, mais cette base n'existe pas chez lui. Vérifie le nom déclaré dans ${fichier}.`;
  if (cod === 'ENOTFOUND') return `\n  Ce nom d'hôte ne se résout pas. Vérifie l'adresse déclarée dans ${fichier}.`;
  if (cod === 'ECONNRESET' || dit('coupee')) return `\n  La connexion s'est ouverte, puis coupée avant de s'établir : rien n'a été dit sur le compte.`
    + `\n  Vérifie, dans l'ordre : le port répond-il depuis cette machine, puis la base répond-elle sur son propre serveur.`
    + `\n  Si les deux répondent, redémarre le service de la base.`;
  return `\n  Le compte de lecture doit exister, avoir le droit SELECT, et être joignable depuis cette machine.`;
}

function litConnexion(ici, logiciel, attendu) {
  // ── LE REPLI EXISTE, ET IL DOIT SE DIRE — point 62, posé le 5 septembre 2026.
  //
  // Quand « connexion-<logiciel>.json » manque, on sert « connexion.json ». CE REPLI N'EST PAS UN
  // ACCIDENT : le fichier de Dolibarr EST « connexion.json », il n'existe aucun
  // « connexion-dolibarr.json » — mesuré. Le retirer casserait le montage le plus ancien.
  //
  // MAIS IL SERT ALORS LA BASE D'UN AUTRE LOGICIEL SOUS L'EN-TÊTE DE CELUI QU'ON DEMANDE.
  // Mesuré le 5 septembre hors dépôt, en mettant le contenu ERPNext dans le fichier de repli :
  // « check --logiciel=dolibarr » a imprimé « CHECK — dolibarr » puis « base _3682602ba65a0d79 ·
  // compte traql », CODE 0. Un rapport entier faux, avec le bon titre dessus. Et le nom du
  // fichier servi n'apparaissait NULLE PART : zéro occurrence dans toute la sortie.
  //
  // ON NOMME, ON NE REFUSE PAS. Refuser interdirait Dolibarr ; nommer laisse le montage vivre et
  // rend le repli visible là où le chiffre sort. C'est la seconde des trois sorties du §4.
  //
  // ── ET UN REPLI ATTENDU NE SE SIGNALE PAS : IL SE DÉCLARE. Mesuré le 5 septembre en posant
  // cette garde : sans cette distinction, « CONNEXION DE REPLI » sortait sur CHAQUE réponse de
  // Dolibarr — le montage le plus ancien, celui qui n'a aucun défaut — parce que son fichier EST
  // « connexion.json ». Une mention permanente s'apprend à s'ignorer, et le jour où elle compte
  // on l'ignore aussi : c'est le §10, un contrôle qui crie toujours ne garde rien.
  // LA DÉCLARATION EST DANS base-<logiciel>.json, clé « connexion_par_defaut », et elle est LUE,
  // jamais devinée — le fichier de connexion, lui, ne dit pas pour quel logiciel il est écrit,
  // et c'est précisément ce qui rend le repli dangereux pour les autres.
  // ── LA CONNEXION DÉCLARÉE PAR QUI LANCE — 7 décembre 2026, P-94, lot 6, point 292 (CLAUDE.md §0, règle 1 : on lui dit). Une chaîne
  // qui tourne dans un bac de mutation ne porte AUCUN fichier de connexion — le bac ne reçoit que ce que git suit, et la copie d'un
  // fichier de connexion est la copie d'un secret de plus. Comme le scan (« --cible-lecture », « --variable-lecture »), qui lance déclare
  // la connexion dans la variable d'environnement TRAQL_CONNEXION : un objet JSON — « logiciel » (OBLIGATOIRE : une connexion servie à
  // un autre logiciel rendait un rapport entier faux, point 62), hôte, port, base, utilisateur, préfixe, devise, fuseau, et LE NOM DU
  // SECRET : « cible », sa cible de trousseau (« TraQL-<logiciel> » si elle manque), « motdepasse_variable » en secours. AUCUN MOT DE
  // PASSE n'y est accepté. Déclarée, elle passe AVANT tout fichier : c'est l'appelant qui dit où travailler.
  const d = laConnexionDeclaree(ici, logiciel, attendu);
  if (d.raison) return d;
  const { c, chemin, repli } = d;
  return avecLeSecret(ici, logiciel, c, chemin, repli);
}

// LA CONNEXION DÉCLARÉE, SANS SON SECRET — 7 décembre 2026, P-94, lot 6, point 3 du mandat « fin du lot » : ce que litConnexion lit
// AVANT d'aller au trousseau (TRAQL_CONNEXION, sinon le fichier), rendu seul. Une pièce qui doit DIRE sur quelle base elle a travaillé
// (lecteur3 --rendre, champ « connexion ») la lit ici, comme la chaîne : elle lisait le fichier à côté d'elle, et rendait sa base même
// quand qui lance en déclarait une autre. Rend { c, chemin, repli } — chemin null quand la connexion est déclarée — ou { raison }.
function laConnexionDeclaree(ici, logiciel, attendu) {
  let c, chemin = null, repli = null;
  if (process.env.TRAQL_CONNEXION !== undefined) {
    try { c = JSON.parse(process.env.TRAQL_CONNEXION); } catch (e) { return { raison: `la connexion déclarée par TRAQL_CONNEXION ne se lit pas : ${e.message}` }; }
    if (!c || typeof c !== 'object') return { raison: 'la connexion déclarée par TRAQL_CONNEXION n\'est pas un objet' };
    if (c.logiciel !== logiciel) return { raison: `la connexion déclarée par TRAQL_CONNEXION est pour « ${c.logiciel} », pas pour « ${logiciel} » — elle n'est pas servie à un autre logiciel` };
    if (['motdepasse', 'mot_de_passe', 'password', 'secret'].some(k => Object.prototype.hasOwnProperty.call(c, k)))
      return { raison: 'la connexion déclarée par TRAQL_CONNEXION porte un mot de passe — refusée : elle ne nomme que le secret (« cible »), jamais sa valeur' };
  } else {
  const demande = `connexion-${logiciel}.json`;
  chemin = path.join(ici, demande);
  if (!fs.existsSync(chemin)) {
    chemin = path.join(ici, 'connexion.json');
    if (!attendu) repli = { demande, servi: 'connexion.json' };
  }
  if (!fs.existsSync(chemin))
    return { raison: `aucun connexion-${logiciel}.json ni connexion.json — ce fichier est PAR CLIENT, il ne voyage pas avec l'adaptateur ; qui lance peut aussi la déclarer dans TRAQL_CONNEXION` };
  try { c = JSON.parse(fs.readFileSync(chemin, 'utf8').replace(/^\uFEFF/, '')); }
  catch (e) { return { raison: `connexion illisible : ${e.message}` }; }
  if (!c.motdepasse_variable) return { raison: `la connexion ne déclare pas motdepasse_variable` };
  }
  return { c, chemin, repli };
}

function avecLeSecret(ici, logiciel, c, chemin, repli) {
  // ── LE SECRET SE CHERCHE OÙ « rack.js » LE CHERCHE DÉJÀ — mandat de Boss du 13 octobre 2026.
  //
  // CETTE LIGNE LISAIT « process.env[c.motdepasse_variable] » ET RIEN D'AUTRE. Un seul terme, et
  // 9 pièces sur 172 passent par ce point — mesuré le 13 octobre. Pendant ce temps « rack.js »
  // en employait TROIS, dans l'ordre : sa mémoire, le TROUSSEAU, puis la variable de secours
  // (lignes 509 à 515), et il faisait déjà pareil pour le jeton de l'atelier vingt lignes plus
  // haut. DEUX SECRETS, LA MÊME FORME, LA MÊME PIÈCE — et elle n'avait jamais traversé.
  // CE QUE ÇA COÛTAIT, MESURÉ : « check.js --logiciel dolibarr » sortait en CODE 1, « la base a
  // refusé la connexion », SUR UNE BASE OUVERTE — il prenait les 7 caractères périmés d'une
  // variable quand le trousseau en portait 6 qui ouvrent.
  //
  // LA CIBLE EST DÉRIVÉE DU NOM DU MONTAGE, PAS DEVINÉE : « TraQL-<logiciel> », exactement la
  // forme de « rack.js » ligne 404. Aucun « si odoo », aucune liste : le nom arrive en paramètre.
  //
  // ET LA CLÉ PEUT MANQUER — un paquet assemblé avant ce jour ne la porte pas. On retombe alors
  // sur le seul terme qu'il avait, ET ON LE DIT dans « secret_de » : un repli muet serait le
  // contrôle muet que le §4 condamne.
  const CIBLE = chemin === null && typeof c.cible === 'string' && c.cible ? c.cible : `TraQL-${logiciel}`;
  let secret;
  try {
    const K = require(path.join(__dirname, '..', 'lire-secret', 'lire-secret.js'));
    const r = K.lireSecret(CIBLE, c.motdepasse_variable);
    secret = { valeur: r.valeur === null ? undefined : r.valeur, ou: r.ou };
  } catch (e) {
    const v = process.env[c.motdepasse_variable];
    secret = { valeur: v, ou: v === undefined ? null
      : `la variable ${c.motdepasse_variable} — la clé « lire-secret » est absente de ce paquet` };
  }
  const mdp = secret.valeur;
  // LE REFUS NOMME LES DEUX TERMES CHERCHÉS, et il garde « n'est pas posée » : sans les deux noms,
  // l'intégrateur ne sait pas où ranger son secret ; sans cette phrase, le banc du moteur ne
  // reconnaît plus le refus qu'il éprouve depuis le premier jour.
  if (mdp === undefined) return { raison: `aucun secret pour ce montage : ni le trousseau sous « ${CIBLE} », ni la variable d'environnement ${c.motdepasse_variable || '(aucune nommée)'}, qui n'est pas posée` };
  // ── CE QUE LE MONTAGE DÉCLARE DE SES REFUS DE CONNEXION, LU ICI ET NULLE PART AILLEURS.
  // Il voyage avec la connexion parce que « direction » n'a que ça sous la main, et parce que les
  // deux se lisent au même moment : comment joindre cette base, et comment elle dit non.
  // ABSENT OU ILLISIBLE NE CASSE RIEN : aucune direction précise ne sort, le repli parle, et la
  // connexion se fait quand même. Un fichier de déclaration abîmé ne doit pas empêcher de LIRE.
  let codes = null;
  try {
    const b = JSON.parse(fs.readFileSync(path.join(ici, `base-${logiciel}.json`), 'utf8').replace(/^﻿/, ''));
    codes = ((b || {}).dialecte || {}).codes_refus_connexion || null;
  } catch (err) { /* pas de déclaration : la direction générique, et elle est juste */ }
  // « fuseau » VOYAGE AVEC « devise » — 24 novembre 2026, mandat « ce que voit le client », point 4 : le fuseau du client se
  // déclare une fois, dans sa connexion, et le lecteur y compte « aujourd'hui ». Cette lecture ne rendait que les clés qu'on lui
  // avait nommées, et le fuseau déclaré n'arrivait pas.
  return { hote: c.hote, port: c.port, base: c.base, utilisateur: c.utilisateur,
           motdepasse: mdp, secret_de: secret.ou, prefixe: c.prefixe, devise: c.devise, fuseau: c.fuseau,
           fichier: chemin === null ? 'TRAQL_CONNEXION (déclarée par qui lance)' : path.basename(chemin),
           codes_refus_connexion: codes, repli };
}

// ── LE PILOTE. Il est installé là où l'utilisateur a lancé npm, c'est-à-dire à côté du
// programme qu'il appelle — pas à côté de cette pièce. Déplacer une pièce sur l'étagère ne
// doit RIEN changer à la commande d'installation qu'on a écrite dans le LISEZ-MOI : on cherche
// donc aussi dans le dossier de l'appelant. Un retrait qui obligerait le client à réapprendre
// son installation serait un gain pour nous payé par lui.
// ET LA COMMANDE EST « npm ci » — corrigé le 11 septembre 2026. Le refus disait « npm install
// <pilote> » : lancé dans le paquet, il prend la DERNIÈRE version publiée et réécrit le
// package.json livré, qui épingle celle sur laquelle le lecteur a été éprouvé. « npm ci » pose
// exactement celles du verrou livré, et n'écrit ni l'un ni l'autre.
function pilote(nom, chemins) {
  try { return require(nom); } catch (e) { /* pas ici, on cherche à côté de l'appelant */ }
  for (const d of chemins || []) {
    try { return require(require.resolve(nom, { paths: [d] })); } catch (e) { /* ni là */ }
  }
  return null;
}

// ── OUVRIR. Rend une session, ou une raison. Jamais une exception qui remonte.
// `chemins` : où chercher le pilote en plus d'ici — le dossier de l'appelant, en général.
async function ouvrir(type, c, chemins) {
  if (type === 'postgres') {
    const pg = pilote('pg', chemins);
    if (!pg) return { ok: false, raison: `pg absent — depuis le dossier du paquet : npm ci` };
    // LA DATE SORT TELLE QUE LA BASE LA DONNE — le pendant postgres de « dateStrings » plus bas.
    // 1114 est l'OID de « timestamp without time zone », le type NAÏF (1184 est celui qui porte
    // un fuseau, 1082 est DATE). Sans ce parseur, pg construit un objet Date en INTERPRÉTANT la
    // valeur naïve dans le fuseau DU CLIENT — mesuré le 2026-08-21, même base, même lecture :
    //     TZ=UTC          -> 2026-08-05 09:08:27      TZ=Asia/Bangkok -> 2026-08-05 02:08:27
    // Sept heures, et c'est la première qui est juste : Odoo ÉCRIT en UTC, et il le déclare
    // dans son propre code — odoo/sql_db.py:527, « Return the transaction's timestamp
    // NOW() AT TIME ZONE 'UTC' », posé par models.py:4737 et 5139. Une colonne naïve d'Odoo EST
    // une valeur UTC : c'est le pilote qui avait tort de l'interpréter, pas la base d'être vague.
    // ET 1082, « date » : le MEME defaut, en pire. Une colonne date rend un Date pose a MINUIT
    // LOCAL, donc le JOUR change. Mesure du 2026-08-21 sur account_move.invoice_date :
    //     TZ=UTC          -> 2026-08-01T00:00:00Z      TZ=Asia/Bangkok -> 2026-07-31T17:00:00Z
    // Une piece du 1er aout se lit le 31 juillet : elle change de PERIODE, et le chiffre avec.
    // Le contrat odoo porte 36 colonnes « timestamp » sur 13 tables et 19 colonnes « date » sur
    // 7 tables — couvrir la premiere seule aurait ete un « 1 clause sur 3 » de plus.
    // 1184 (« timestamp with time zone ») n'est PAS traite ici : il porte son fuseau, pg en fait
    // un instant juste, et le rendre brut le remettrait dans celui du serveur. Mesure : le
    // contrat odoo n'en declare AUCUNE colonne. Le jour ou il en declare une, elle se mesure.
    pg.types.setTypeParser(1114, v => v);
    pg.types.setTypeParser(1082, v => v);
    const cx = new pg.Client({ host: c.hote, port: c.port || 5432, database: c.base,
                               user: c.utilisateur, password: c.motdepasse });
    try { await cx.connect(); } catch (e) { return { ok: false, raison: `la base a refusé la connexion : ${e.message}${direction(e, c)}` }; }
    return { ok: true, type, cx };
  }
  if (type === 'mysql') {
    const mysql = pilote('mysql2/promise', chemins);
    if (!mysql) return { ok: false, raison: `mysql2 absent — depuis le dossier du paquet : npm ci` };
    try {
      const cx = await mysql.createConnection({
        host: c.hote, port: c.port || 3306, database: c.base,
        user: c.utilisateur, password: c.motdepasse,
        multipleStatements: false,  // deuxième garantie, déclarée : un envoi = un ordre
        dateStrings: true,          // LA DATE SORT TELLE QUE LA BASE LA DONNE. Sans ça, mysql2
                                    // construit un objet Date que JS affiche dans le fuseau ET la
                                    // langue du poste : deux machines, deux réponses. Une réponse
                                    // qu'on veut signer ne peut pas dépendre de qui la lit.
                                    // POSÉE ICI, DONC UNE FOIS — ET ELLE NE L'AVAIT ÉTÉ QUE POUR UN
                                    // MOTEUR SUR DEUX. Cette phrase est restée vraie de mysql2 et
                                    // fausse de pg pendant tout ce temps : la branche postgres,
                                    // vingt lignes plus haut, n'avait pas son équivalent, et rien
                                    // ne le disait. « Posée ici, donc une fois » ne garantit rien
                                    // pour le second moteur — c'est la forme du « 1 clause » qui
                                    // ne valait pas « 1 clause sur 3 » : une affirmation vraie
                                    // dans son périmètre, lue comme un inventaire. Le manque a été
                                    // trouvé le 2026-08-21, par une date lue chez Odoo, et posé
                                    // dans la branche postgres avec la même raison que celle-ci.
      });
      return { ok: true, type, cx };
    } catch (e) { return { ok: false, raison: `la base a refusé la connexion : ${e.message}${direction(e, c)}` }; }
  }
  return { ok: false, raison: `moteur « ${type} » inconnu — déclare mysql ou postgres` };
}

// ── LA PLAGE SÛRE DES NOMBRES. Ce qui ne tient pas dans un nombre sûr NE DEVIENT PAS UN NOMBRE.
//
// LE FAIT, mesuré le 23 août : la base répond « 9007199254740993 » en texte, mysql2 rend le
// nombre 9007199254740992. Un chiffre perdu, SANS UN MOT. Et il est perdu pour de bon : en
// JavaScript les deux littéraux sont le MÊME nombre, on ne peut pas remonter au vrai.
//
// LES DEUX MOTEURS NE PERDENT PAS PAREIL, ET LA RÈGLE EST LA MÊME. pg rend les bigint en
// CHAÎNE : le texte est intact, et c'est celui qui convertirait qui perdrait. mysql2 a déjà
// converti quand Moka voit la ligne. Aucun « si mysql » ici : on ne regarde pas le pilote, on
// regarde LA VALEUR.
//
// ON REFUSE, on ne rattrape pas. Ni BigInt ni chaîne : MDN dit « n'employez BigInt que lorsque
// des valeurs supérieures à 2^53 sont raisonnablement attendues », et elles ne le sont pas —
// le banc a 491 pour plus grand identifiant et 9 332 pour plus grand montant. Rendre la chaîne
// déplacerait le problème chez celui qui somme.
//
// LE SEUIL EST UNE MAGNITUDE, PAS UNE FORME. On ne teste pas isSafeInteger : 8450.5 n'est pas un
// entier sûr et c'est un montant parfaitement légitime. On compare |v| à MAX_SAFE_INTEGER, ce
// qui vaut pour un identifiant comme pour un montant. Un identifiant de cette taille existe dans
// la nature (les « snowflake »), un montant non — les DEUX sont refusés, avec le même motif :
// Moka ne certifie pas un nombre qu'il ne peut pas vouloir.
//
// C'EST UN SYMPTÔME, PAS LA PERTE. Côté mysql, la valeur vue est déjà tronquée ; on détecte
// qu'elle touche la borne, pas qu'un chiffre a sauté. C'est assez pour refuser, ce n'est pas
// assez pour dire lequel — et le refus le dit.
const PLAGE = Number.MAX_SAFE_INTEGER;
function horsPlageSure(lignes) {
  const faits = [];
  if (!Array.isArray(lignes)) return faits;
  for (const l of lignes) {
    if (!l || typeof l !== 'object') continue;
    for (const col of Object.keys(l)) {
      const v = l[col];
      let depasse = false;
      if (typeof v === 'bigint') depasse = (v < 0n ? -v : v) > BigInt(PLAGE);
      else if (typeof v === 'number') depasse = Number.isFinite(v) && Math.abs(v) > PLAGE;
      else if (typeof v === 'string') {
        const t = v.trim();
        if (/^[+-]?[0-9]+([.][0-9]+)?$/.test(t)) depasse = Math.abs(Number(t)) > PLAGE;
      }
      if (depasse && faits.length < 3) faits.push(`${col} = ${String(v)}`);
      if (faits.length >= 3) return faits;
    }
  }
  return faits;
}
function refusPlage(faits) {
  return { ok: false, raison: `hors de la plage sûre des nombres JavaScript (2^53-1 = ${PLAGE}) : `
    + faits.join(' · ')
    + ` — ce qui ne tient pas dans un nombre sûr ne devient pas un nombre` };
}

// ── EXÉCUTER. Les valeurs voyagent À CÔTÉ de la requête, jamais dedans.
async function executer(s, sql, valeurs) {
  if (!s || !s.ok) return { ok: false, raison: 'session non ouverte' };
  try {
    if (s.type === 'postgres') {
      let n = 0;
      const r = await s.cx.query(sql.replace(/\?/g, () => `$${++n}`), valeurs || []);
      const horsPg = horsPlageSure(r.rows);
      if (horsPg.length) return refusPlage(horsPg);
      return { ok: true, lignes: r.rows };
    }
    const [lignes] = await s.cx.execute(sql, valeurs || []);
    const hors = horsPlageSure(lignes);
    if (hors.length) return refusPlage(hors);
    return { ok: true, lignes };
  // LE CODE VOYAGE AVEC LA RAISON, ET IL EST LE SEUL À POUVOIR SERVIR DE DISCRIMINATEUR.
  // Le message se traduit et change de version ; « Access denied » et « permission refusée »
  // sont le même refus. Le code, non : les deux pilotes exposent « code », stable, et c'est
  // le même nom de champ des deux côtés — mysql2 y met le nom symbolique de l'erreur
  // (ER_TABLEACCESS_DENIED_ERROR), pg y met le SQLSTATE (42501). Ce que chacun vaut n'est pas
  // affaire du moteur : il le remonte, celui qui appelle le compare à ce que SA base déclare.
  //
  // POURQUOI PAS sqlState CÔTÉ MARIADB : mesuré le 2026-08-23 — un refus de droits (1142) et
  // une requête malformée (1064) rendent le MÊME sqlState « 42000 ». Il ne discrimine pas.
  //
  // null QUAND LE PILOTE N'EN DONNE PAS. Pas de chaîne vide : une absence doit se lire comme
  // une absence, sinon elle se compare à une déclaration et rend « non déclaré » par accident.
  } catch (e) { return { ok: false, code: (e && e.code !== undefined && e.code !== null) ? String(e.code) : null,
                         raison: `la base a refusé la requête : ${e.message}` }; }
}

// ── FERMER. Ne rend rien et ne jette rien : refermer n'est pas une opération métier.
async function fermer(s) {
  if (s && s.ok && s.cx) { try { await s.cx.end(); } catch (_) {} }
}

// ── UN COUP : ouvrir, exécuter, fermer. Pour celui qui ne pose qu'une question.
async function unCoup(type, c, sql, valeurs, chemins) {
  const s = await ouvrir(type, c, chemins);
  if (!s.ok) return s;
  try { return await executer(s, sql, valeurs); }
  finally { await fermer(s); }
}

module.exports = { litConnexion, laConnexionDeclaree, ouvrir, executer, fermer, unCoup, horsPlageSure };
