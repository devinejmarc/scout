// LE DOLIBARR D'ESSAI, ÉTAPE 4 — UN PASSAGE DE L'ÉCLAIREUR DU DÉPÔT SUR L'INSTALLATION, LES QUATRE CARTES DE L'ÉCLAIREUR.
//   node passer-l-eclaireur.js [montage.json] [--moteur <mysql|mysql8|postgresql>] <nom-du-passage>
// LECTURE SEULE : le compte de lecture du montage (traql, SELECT seul), et les trois racines que l'intégrateur donnerait au rack
// (« --eclaireur-racine », cartographe/rack.js l.60-63) : celles que le montage déclare (« racines »). Les relevés vont dans
// releves/<nom-du-passage>/ ; un passage qui existe n'est jamais réécrit. Le passage note ce qui l'a produit : le HEAD du
// dépôt, l'empreinte de l'éclaireur et de chaque carte.
// L'ENVELOPPE À CÔTÉ DE CHAQUE RELEVÉ — 28 novembre 2026, mandat « finir l'éclaireur » : « <carte>.releve.txt.enveloppe », écrite
// par l'enveloppe de l'éclaireur (eclaireur/ecrire.js), comme le rack. C'est la paire que l'atelier lit pour un étalon
// (cartographe/atelier-de-banc.js, « --etalons ») ; sans elle, il disait « ÉTALON ILLISIBLE ».
'use strict';
const { C, NL, heure, empreinte, montage, journal, secretDe, fs, path } = require('../communs/montage.js');
const { verifierSysteme } = require('../communs/domaine.js');   // le systeme seulement : l'eclaireur PASSE sur toute version de Dolibarr, la version n'est qu'une entree (correction Boss, 27 dec. 2026) -- c'est rejouer qui exige que l'etalon corresponde a la version rejouee
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2);
// --moteur <mysql|mysql8|postgresql> — CHOISIT L'ADAPTATEUR DU MOTEUR, DÉCLARÉ AU GEL (moteurs[X].aller['eclaireur/adaptateur.js']), au lieu
// de l'échange MANUEL du fichier adaptateur.js que le tiers devait faire (défaut relevé le 26 décembre 2026, point 2 ; correctif A de Boss).
// Le gel reste intact : on pose l'adaptateur du moteur sur adaptateur.js, puis on le RESTAURE à la sortie. Sans --moteur : l'adaptateur en
// place (MariaDB par défaut), comportement d'origine. --dire-moteur : imprime l'adaptateur que --moteur choisirait, et s'arrête, sans serveur.
const idxMoteur = argv.indexOf('--moteur');
const MOTEUR = idxMoteur >= 0 ? argv[idxMoteur + 1] : null;
const DIRE_MOTEUR = argv.includes('--dire-moteur');
const args = argv.filter((a, i) => a !== '--moteur' && a !== '--dire-moteur' && !(idxMoteur >= 0 && i === idxMoteur + 1));
const m = montage(args[0]);   // le montage est le premier positionnel (le nom du passage est le dernier) ; --moteur / --dire-moteur ont été retirés
const P = 'passer-l-eclaireur';

// L'ADAPTATEUR D'UN MOTEUR EST DÉCLARÉ AU GEL, JAMAIS CODÉ ICI (§0, règle 2). Le gel vit à côté des cartes (cartographe/reperage/).
function adaptateurDuMoteur(moteur) {
  const gelp = path.join(path.dirname(C.CARTES), 'GEL-ECLAIREUR.json');
  let gel; try { gel = JSON.parse(fs.readFileSync(gelp, 'utf8')); } catch (e) { return { err: `le gel ne se lit pas (${gelp}) : ${e.code || e.message}` }; }
  const moteurs = (gel && gel.moteurs) || {};
  const connus = Object.keys(moteurs).sort().join(', ');
  const a = moteurs[moteur] && moteurs[moteur].aller && moteurs[moteur].aller['eclaireur/adaptateur.js'];
  if (!a) return { err: `moteur « ${moteur} » inconnu — le gel en connaît : ${connus}` };
  return { rel: a };
}

if (MOTEUR || DIRE_MOTEUR) {
  if (!MOTEUR) { console.log('usage : --dire-moteur va avec --moteur <mysql|mysql8|postgresql>'); process.exit(2); }
  const r = adaptateurDuMoteur(MOTEUR);
  if (r.err) { console.log(`ARRÊT — ${r.err}`); process.exit(2); }
  if (DIRE_MOTEUR) { console.log(`MOTEUR ${MOTEUR} → ${r.rel}`); process.exit(0); }
  const cible = path.join(path.dirname(C.ECLAIREUR), 'adaptateur.js');   // le fichier que l'éclaireur charge — eclaireur/instructions.js le prend sous le nom « ./adaptateur.js »
  const src = path.join(C.DEPOT, r.rel);
  if (path.resolve(src) !== path.resolve(cible)) {
    // L'ÉCHANGE, AVEC RESTAURATION GARANTIE — le gel ne bouge pas : adaptateur.js redevient ce qu'il était, même si le passage échoue.
    const sauve = fs.readFileSync(cible);
    fs.writeFileSync(cible, fs.readFileSync(src));
    process.on('exit', () => { try { fs.writeFileSync(cible, sauve); } catch (e) { /* restauration de l'adaptateur */ } });
  }
}

const NOM = args[args.length - 1];
if (!NOM || !/^[0-9]-[a-z0-9-]+$/.test(NOM)) { console.log('usage : node passer-l-eclaireur.js [montage.json] [--moteur <mysql|mysql8|postgresql>] <n-nom-du-passage>'); process.exit(2); }
const OUT = path.join(m.releves, NOM);

// LE COMMIT DU DÉPÔT, SANS EXIGER GIT — mandat BM de Boss, 19 décembre 2026 : le tiers joue l'épreuve depuis une archive zip, sans git. Si git est
// là et le dossier est un dépôt, on le lit par « rev-parse HEAD » ; sinon on le lit dans « cartographe/reperage/COMMIT-DU-DEPOT.txt », que la
// commande d'archive (cartographe/archiver-le-depot.js) y a écrit ; sinon on le dit « sans-commit ». Le commit ne va que dans passage.json, jamais
// dans le relevé ni l'enveloppe : il n'en change pas l'octet. L'ancienne ligne plantait quand git était absent (null.trim()).
function leCommitDuDepot(depot) {
  const r = spawnSync('git', ['-C', depot, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  if (r.status === 0 && r.stdout && r.stdout.trim()) return r.stdout.trim();
  try { const c = fs.readFileSync(path.join(depot, 'cartographe', 'reperage', 'COMMIT-DU-DEPOT.txt'), 'utf8').trim(); if (c) return c; } catch (e) { /* pas de fichier */ }
  return 'sans-commit (ni git ni COMMIT-DU-DEPOT.txt)';
}

(async () => {
  if (fs.existsSync(OUT)) { journal(m, P, `le passage ${NOM} existe déjà : rien n'est réécrit`); process.exit(1); }
  // LE DOMAINE (hors gel) — mandat de Boss, 27 décembre 2026 : refus nommé hors du domaine attesté. Le système d'abord (aucune base requise).
  { const ds = verifierSysteme(MOTEUR || 'mysql'); if (!ds.ok) { journal(m, P, `REFUS DOMAINE : ${ds.motif}`); process.exit(2); } }   // (systeme, moteur) : --moteur, defaut « mysql » (l'adaptateur en place = MariaDB)
  const M = require(C.MOTEUR), E = require(C.ECLAIREUR);
  const cheminEcrire = path.join(path.dirname(C.ECLAIREUR), 'ecrire.js');   // la pièce de l'éclaireur qui écrit l'enveloppe
  const { enveloppe } = require(cheminEcrire);
  const s = secretDe(m.lecture.secret);
  if (!s) { journal(m, P, `aucun secret pour le compte de lecture ${m.lecture.compte}`); process.exit(1); }
  const o = await M.ouvrir(E.PILOTE, { hote: m.hote, port: m.port_base, base: m.base, utilisateur: m.lecture.compte, motdepasse: s.valeur }, [C.DEPOT]);
  if (!o.ok) { journal(m, P, `connexion du compte de lecture refusée : ${o.raison}`); process.exit(1); }
  const executer = (sql, v) => M.executer(o, sql, v);
  // LES RACINES SONT UNE DONNÉE DU MONTAGE QUAND IL LES DÉCLARE (répétition du rack, 20 novembre 2026) : un éclaireur lancé du portable,
  // par le réseau, ne voit pas les fichiers du serveur — son montage déclare « racines »: {} et les cases des fichiers disent d'elles-mêmes
  // « demande d'accès » (eclaireur/instructions.js, lister_racine). DEPUIS LE 13 DÉCEMBRE 2026 (mandat W) : le montage les donne toujours (communs/montage.js), et ce passeur n'en écrit aucune.
  const racines = m.racines; if (!racines || typeof racines !== 'object') { await M.fermer(o); journal(m, P, 'le montage ne donne pas ses racines (« racines ») : aucune n\'est supposée'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const cartes = fs.readdirSync(C.CARTES).filter(n => /^carte-eclaireur-[a-z0-9]+-[0-9]+-[a-z-]+[.]json$/.test(n)).sort();   // les cartes de l'éclaireur du lieu (« CARTES »), aucun logiciel écrit
  const comptes = {}, chrono = {};   // chrono : la duree de chaque carte (ms), demandee par Boss le 27 dec. 2026 ; ecrite dans passage.json, hors du releve (ne change pas l'octet)
  for (const n of cartes) {
    const t0 = Date.now();
    const r = await E.cocher(fs.readFileSync(path.join(C.CARTES, n)), { fichier: n, executer, racines });
    chrono[n] = Date.now() - t0;
    if (r.releve.includes(s.valeur)) { await M.fermer(o); journal(m, P, `ROUGE : le relevé de ${n} porte le secret du compte de lecture — il n'est pas écrit`); process.exit(1); }
    fs.writeFileSync(path.join(OUT, n.replace(/[.]json$/, '.releve.txt')), r.releve, { flag: 'wx' });
    fs.writeFileSync(path.join(OUT, n.replace(/[.]json$/, '.releve.txt.enveloppe')), enveloppe(r.entete, r.fin), { flag: 'wx' });
    for (const k of Object.keys(r.comptes)) comptes[k] = (comptes[k] || 0) + r.comptes[k];
  }
  await M.fermer(o);
  const head = C.DEPOT_HEAD || leCommitDuDepot(C.DEPOT);   // DEPOT_HEAD : lieu.json ; sinon git, sinon le fichier de l'archive (mandat BM, sans git)
  fs.writeFileSync(path.join(OUT, 'comptes.json'), JSON.stringify(comptes, null, 1) + NL, { flag: 'wx' });
  // passage.json est un fichier PRODUIT, que l'intégrateur peut nous envoyer : il ne porte AUCUNE valeur du client (règle de Boss,
  // 29 décembre 2026 : ni le nom de la base, ni le compte, ni les chemins des racines). Il garde ce qui PROUVE le passage — le commit du
  // dépôt, l'empreinte de l'éclaireur et des cartes, le chrono — et, des racines, SEULS LEURS NOMS (« code », « scripts »), jamais les
  // chemins. Personne dans le kit ne lit « base » ni « lecture » de ce fichier (comparer-la-reconstruction n'en lit que « le » et « cartes »).
  fs.writeFileSync(path.join(OUT, 'passage.json'), JSON.stringify({ passage: NOM, le: heure(), racines: Object.keys(racines || {}),
    depot_head: head, eclaireur_sha256: empreinte(C.ECLAIREUR), chrono_ms: chrono, chrono_total_ms: Object.values(chrono).reduce((a, b) => a + b, 0),
    cartes: Object.fromEntries(cartes.map(n => [n, empreinte(path.join(C.CARTES, n))])) }, null, 1) + NL, { flag: 'wx' });
  journal(m, P, `passage ${NOM} : ${cartes.length} cartes — ${Object.keys(comptes).sort().map(k => k + ' ' + comptes[k]).join(' · ')} — dépôt ${head.slice(0, 7)}`);
  journal(m, P, `chrono ${NOM} (ms) : ${cartes.map(n => (/-([0-9]+)-/.exec(n) || [, n])[1] + '=' + chrono[n]).join(' · ')} · total ${Object.values(chrono).reduce((a, b) => a + b, 0)}`);
})().catch(e => { journal(m, P, `ERREUR : ${e.code || ''} ${String(e.message).slice(0, 300)}`); process.exit(1); });
