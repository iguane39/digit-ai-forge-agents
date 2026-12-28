#!/usr/bin/env node
/**
 * trio.mjs — la commande du Trio (T13 de la revue « Challenge du Trio par le Trio » du 15/12/2026) : une demande, Codex et Gemini
 * en parallèle, une seule commande.
 *
 * LE FAIT. Jusqu'à la version 1.12.0, Claude copiait l'entrée dans un dossier jetable par agent, lançait les agents en parallèle,
 * attendait, relançait à la main un JSON vide (TF-3047, TF-3053) et fusionnait les sorties, à chaque demande. Une session
 * interrompue reprenait tout depuis le début (TF-2642). Les 3 membres du Trio ont relevé ce geste manuel le 15/12/2026.
 *
 * CE QUE FAIT LA COMMANDE. Elle lit `etat` du lanceur, copie l'entrée dans `<travail>/<agent>/` pour chaque agent prêt (sans
 * `.git`, sans `.env` ni `.env.*`, à toute profondeur), lance les agents en parallèle par `agent-tiers.mjs`, appelé en
 * sous-processus et jamais recopié, relance UNE fois un PARTIEL de relecture sans preuve de lecture (JSON vide, aucun extrait
 * vérifié) ou un FAIL d'aveu (clé `erreur` du JSON), garde l'état dans `<travail>/trio-etat.json`, ressort les fichiers écrits par
 * chaque agent dans `<travail>/livrables/<agent>/`, puis retire les copies, sauf --garder.
 * La sortie standard ne porte que des verdicts et des comptes, jamais le texte des constats : Claude scelle sa propre réponse
 * avant de lire celles des tiers, puis les confronte à l'aveugle par confronter.mjs (T8). Les sorties complètes du lanceur vivent
 * dans `<travail>/sorties/<agent>.json`, chaque essai aussi (`<agent>-essai<N>.json`).
 * Revue 20261217a, T2 à T4 : --reponse-claude s'admet avec toute relecture (jamais dans --entree) et son empreinte SHA-256 entre dans trio-etat.json avant le lancement
 *   (`reponse_claude`), que confronter.mjs --etat contrôle ; la commande de confrontation de `consigne` est complète (annexe, correspondance, fichiers de sortie sous
 *   <travail>, et `--variantes` en conception) ; la sortie ne nomme aucun modèle (textes du lanceur masqués) et ne compte rien par agent : le modèle et les comptes
 *   d'extraits de chaque agent sont dans `<travail>/revelation-trio.json`, à lire après l'arbitrage.
 *
 * CAMPAGNE TRIO-1.14 (revue « Challenge du Trio 1.13.1 par le Trio », 20261215b, lot l2a).
 * - V3 : --delai, --modele et --effort passent au lanceur tels quels, pour les 3 gestes ; le lanceur les valide. Ils ne font pas partie
 *   de la demande : une reprise ou une relance peut les changer.
 * - V7 : la relance unique se décide sur les champs du lanceur (interface 3), jamais sur un contrôle refait ici : un FAIL au délai
 *   (`delai_atteint`) se relance avec --delai égal à 2 × `delai_s` ; un PARTIEL de relecture dont `preuve_lecture.ok` est faux et un FAIL
 *   d'aveu (`aveu_erreur`) se relancent tels quels. Un PARTIEL au délai garde ses livrables sans relance (TF-2856 : la relance effacerait la
 *   copie). Le résumé recopie `motif`, `statut`, `avertissement` et `alerte_noms` tels quels, et la fin de `erreur` (`erreur_fin`, 300
 *   caractères) quand le motif manque. Le dossier de travail se nomme sur la sortie d'erreur dès sa création.
 * - V1 : un agent ressort l'union de `fichiers_ecrits`, des noms de --livrables et de --nom présents et non vides dans sa copie ; chaque
 *   copie se vérifie par son empreinte, et une copie non vérifiée garde le dossier de l'agent (`copies_non_verifiees`).
 * - V8 : --relancer <agent> relance un agent fini, en échec ou non ; trio-etat.json (version 2) garde les empreintes de l'entrée, de la
 *   consigne et de chaque sortie ; la reprise refuse une entrée ou une consigne modifiée au même chemin, et relance une tâche finie dont
 *   la sortie a disparu ou changé.
 * - V9 et V13 : le croisement ne porte que des totaux et ne compte que les sorties en PASS ou PARTIEL.
 * - V18 : un agent dont le dernier succès manque ou date de plus de 24 heures passe par `etat --verifier` ; non vérifié, il n'est pas lancé
 *   (NON_VERIFIE, motif de la sonde) et Claude fait sa part. Un agent sondé au passage suit sa sonde, l'information la plus récente.
 * - V21 : un premier lancement refuse un --travail existant non vide ; seules les copies créées par l'exécution s'effacent.
 * - V25 : chaque lancement pose AGENT_TIERS_DEMANDE (12 hexadécimaux tirés une fois par demande, gardés dans trio-etat.json) et
 *   AGENT_TIERS_ESSAI (le numéro d'essai de la tâche), que le journal du lanceur recopie (interface 5).
 *
 * TF-3253 (étude 20261216b du pilot, D-295 (b)) : relire --annexe <dépôt git> [--commit <sha>] [--exclure <motif>]… --reponse-claude <fichier>.
 *   Le commit se résout ici une fois (HEAD sans --commit) et passe tel quel aux 2 lanceurs, qui posent l'annexe projet/ (agent-tiers.mjs) ;
 *   trio-etat.json le garde, et une reprise relance sur ce même commit. Aveugle de l'auteur : un dépôt d'annexe qui contient le dossier de
 *   travail ou la réponse de Claude est refusé (code 2) ; --reponse-claude est donc exigé avec --annexe. La sortie porte `annexe` (dépôt,
 *   commit, motifs, puis comptes et exclusions du lanceur), jamais un compte de fichiers cités par agent.
 *
 * LOT 1 DU CHALLENGE ISTO (1.20.0, demande du porteur du 18/12/2026 : « améliorer drastiquement son fonctionnement »). Le Trio mesurait ses gestes, jamais son
 * intention : un livrable meilleur que celui de Claude seul. Chaque ajout nomme la stratégie de la cascade qu'il sert (references/CASCADE.json).
 * - STR-3 : relire --reponse-claude enchaîne la confrontation à la fin du lancement (confrontation.json, arbitrage-tableau.md, arbitrage-details.md sous --travail,
 *   chemins dans `arbitrer`) ; une confrontation en échec laisse le verdict des agents et se dit dans `arbitrer.motif`, la commande de `consigne` la rejoue.
 *   `trio.mjs clore --travail <dossier> [--arbitrage <f>]` lit trio-etat.json, joue confronter.mjs --clore avec la demande et l'objet, puis rend la révélation.
 * - STR-1, STR-3 : --objet porteur|challenge|banc|recette (obligatoire depuis Trio-25, C1 ; le défaut porteur, puis non_dit, est retiré), gardé dans trio-etat.json, passé au lanceur par
 *   --objet : les 2 journaux séparent le travail du porteur des bancs, des recettes et des challenges.
 * - STR-1 à STR-4 : `trio.mjs bilan [--objet <objet>] [--depuis AAAA-MM-JJ]` lit les 2 journaux et rend les indicateurs de chaque stratégie (bilanStrategies de
 *   confronter.mjs) ; STR-5 se lit dans les revues.
 * - Contrainte « aucun nom de client chez un tiers » : un lanceur qui rend NON_VERIFIE (porte des noms qui n'a rien pu juger) n'a rien envoyé ; l'agent compte comme
 *   un agent non vérifié. Un à blanc NON_VERIFIE ne laisse lancer aucun des 2 agents.
 *
 * LOT 2A DU CHALLENGE ISTO (boucles 2 et 3 du challenge du 18/12/2026 : des indicateurs qui mesurent l'effet). Chaque ajout nomme la stratégie ou la contrainte qu'il sert.
 * - STR-3, STR-4 (changement 3) : `clore` ne rend la correspondance des étiquettes qu'après la ligne écrite au journal d'arbitrage et la clôture gardée dans trio-etat.json
 *   (`cloture` : empreinte de la confrontation et groupes retenus après fusion, avec leurs sources) ; un journal inaccessible rend FAIL (code 1), sans révélation, et la même
 *   commande se rejoue sans doubler la ligne (`deja_close`). Journal coupé (AGENT_TIERS_JOURNAL=0) : la clôture se garde dans l'état seul, `journal` nul.
 * - STR-1 (changement 4) : `livrer`, geste à part joué après la correction du livrable et le jugement de l'oracle du domaine, écrit la ligne `type: "livraison"` du journal
 *   d'arbitrage (voir la fonction `livrer`) ; la sortie de `clore` en donne la commande (`livraison`).
 * - STR-1, STR-3 (changement 6) : une reprise avec un autre objet est refusée ; la commande de secours de `cloture` porte --objet ; `bilan` compte `journaux.lignes_non_dit`
 *   (les lignes d'avant Trio-25) et avertit dès qu'il y en a.
 *
 * TRIO-25 (22/12/2026, étude 20261222c, levier L4 : un bilan qui voit tout l'usage du Trio). Chaque ajout nomme la stratégie qu'il sert.
 * - STR-3 (C1) : --objet est obligatoire sur relire, concevoir et image ; sans lui, ou avec une valeur inconnue, refus (code 2) avant tout travail, le message donne les
 *   4 valeurs. clore, livrer et bilan ne l'exigent pas (bilan --objet admet encore non_dit, pour les lignes d'avant). Une demande d'avant Trio-25, d'objet non dit, se clôt
 *   et se livre encore, mais ne se reprend plus.
 * - STR-3 (C2) : --agent codex|antigravity fait passer un seul tiers par le parcours complet (sonde de ce tiers seul, copie, journal, confrontation, clôture) ; l'autre
 *   est dit NON_DEMANDE, ni sondé ni lancé. La sortie porte `agent_demande`. --agent fait partie de la demande : une reprise le redit. C'est la voie d'un tiers seul.
 * - STR-3 (C3) : chaque lancement du lanceur pose AGENT_TIERS_PARCOURS = « trio.mjs <demande> » ; le journal des gestes le recopie (`parcours`), avec la session Claude Code
 *   (`session`). Un appel direct du lanceur y est « hors parcours » ; `bilan` les compte (`journaux.gestes_hors_parcours`) et avertit.
 * - STR-1 à STR-5 (changement 5) : `bilan` rend les indicateurs sous les noms de references/CASCADE.json (bilanStrategies de confronter.mjs) ; --jusqua et --version
 *   rejouent la mesure avant et après une évolution.
 * - STR-2 (changement 9) : avec --livrables, seuls les fichiers nommés (ou leurs variantes) ressortent sous livrables/<agent>/ ; la liste autorisée s'applique avant le
 *   contrôle et la copie, et les autres fichiers écrits se listent dans agents.<agent>.fichiers_non_ressortis (masqués : l'agent les nomme).
 * - STR-2 (changement 11, incident RT-68) : concevoir --variantes <N> (avec --livrables) demande N variantes de chaque livrable, <nom>-1.<ext> … <nom>-N.<ext>, relayé au
 *   lanceur qui les contrôle ; la sortie porte `compte` {attendu, livre} par agent lancé et pour la demande, Claude compris avec --livrables-claude <dossier> (`compte.claude`).
 *   Un compte court de la demande rend PARTIEL (code 4) et le dit dans `motif`. Les agents relaient aussi `oracles_design_verdict` (changement 8) et
 *   `retires_non_verifies` (changement 13, contrainte C-2 : les fichiers que le lanceur n'a pas envoyés, faute de pouvoir les faire lire par la porte des noms).
 *
 * TRIO25, LEVIER L2 DE L'ÉTUDE 20261222c DU PILOT (TF-3311, STR-3 : « toute demande du porteur lancée est close » ; le 22/12/2026, 1 relecture du porteur close sur 7).
 * - C4 : une demande neuve d'objet porteur est refusée (code 2) tant qu'une relecture du porteur au retour arbitrable, lancée depuis moins de JOURS_OUVERTE jours (7), n'est ni
 *   close ni abandonnée ; le refus (`ouvertes`) nomme chaque relecture ouverte, sa date, son geste et son dossier de travail, avec les 2 commandes qui la ferment (clore,
 *   abandonner). Le dossier se lit au fichier des demandes (fichierDemandes de confronter.mjs), où une demande du porteur se note à son premier lancement ; inconnu ou disparu, la
 *   commande devient abandonner --demande. Ni challenge, ni banc, ni recette ne bloquent ou ne sont bloqués ; une reprise n'est pas une demande neuve ; sans agent prêt (C-3) ou
 *   journal coupé, rien ne bloque.
 * - C5 : `abandonner`, à motifs fermés (MOTIFS_ABANDON ; autre exige --note), écrit la ligne `type: "abandon"` du journal d'arbitrage et garde l'abandon dans trio-etat.json.
 * - C7 : le champ livraison du fichier d'arbitrage est retiré (confronter.mjs l'ignore et le signale) : la livraison ne se déclare que par `livrer`.
 * - C8 : `clore` passe à confronter.mjs --clore le lancement et le retour des tiers (`--lance-le`, `--retour-le`), qui écrivent delai_cloture_s et duree_arbitrage_s ; `livrer`
 *   écrit delai_correction_s, de la clôture à la livraison ; la commande de secours de `cloture` porte les 2 heures.
 *
 * TF-3314 (levier L3 de l'étude 20261222c du pilot, C12 à C16, STR-4) : l'auteur arbitrait seul les objections à son texte (32 groupes retenus sur 33 le 20/12/2026). relire
 * écrit la consigne de l'arbitre neuf (<travail>/consigne-arbitre.md, `arbitrer.arbitre`) ; la session lance un agent de lecture seule sur elle et enregistre sa réponse dans
 * <travail>/avis-arbitre.md ; clore la passe à confronter.mjs --clore avec l'entrée, la table de correspondance et l'annexe de la demande, qui en vérifient les preuves, ou
 * relaie --sans-arbitre <motif> ; livrer refuse un groupe retenu sans l'appliquer (applique: false).
 *
 * Usage :
 *   node trio.mjs relire|concevoir|image --objet <porteur|challenge|banc|recette> --entree <dossier> (--consigne <f>|--prompt <t> --nom <x.png>) [--json] [--livrables a,b]   (T23 : --entree est facultatif pour image)
 *        [--agent codex|antigravity]   (Trio-25, C2 : un seul tiers, parcours complet)
 *        [--variantes <N>] [--livrables-claude <dossier>]   (concevoir seulement, lot 2a ; --variantes exige --livrables)
 *        --rubrique <fichier.json>   (concevoir, obligatoire, trio25 C17 : la rubrique de notation, critères, échelle et poids, scellée par son empreinte dans trio-etat.json
 *          (`rubrique`, du modèle de `reponse_claude`) avant le lancement du premier agent ; `confronter.mjs --variantes --etat` et `livrer` en vérifient le sceau ; gabarit :
 *          references/rubrique-conception.json)
 *        [--pseudonymes <table>] [--correspondance <table>] [--delai <s>] [--modele <id>] [--effort <niveau>]
 *        [--annexe <dépôt git> [--commit <sha>] [--exclure <motif>]… --reponse-claude <fichier>]   (relire seulement)
 *        [--angles <fichier>]   (relire seulement, lot trio25-d, L7 et STR-1 : un angle par tiers, « ## <identifiant> » puis son texte ; le tirage attribue un angle à chaque tiers, ajouté à sa consigne
 *        sous <travail>/consignes/<agent>.md ; attribution gardée dans trio-etat.json, revelation-trio.json et le journal des gestes ; TRIO_ANGLES_GRAINE fixe le tirage, recettes seulement ; references/lanceur.md)
 *        [--secrets-acceptes <f.json>]   (TF-3256 : les constats de l'oracle des secrets acceptés par appel, relayés aux 2 lanceurs ; voir references/lanceur.md)
 *        [--travail <dossier hors dépôt>] [--garder] [--reprendre] [--relancer codex|antigravity] [--sortie <f>]
 *   --travail absent : un dossier neuf sous le dossier temporaire du poste ; --reprendre et --relancer l'exigent. Donné pour un premier
 *     lancement, il est absent ou vide.
 *   --reprendre : reprend l'état de --travail ; une tâche finie (un verdict rendu, sa sortie intacte) n'est pas relancée, une tâche
 *     interrompue l'est, sur une copie neuve. Une tâche dont le processus noté vit encore refuse la reprise (code 2), PID nommé.
 *   --relancer <agent> : reprend l'état et relance cet agent même fini, l'essai suivant gardé dans sorties/ ; l'autre suit --reprendre.
 *   TRIO_LANCEUR_JS (recettes seulement) : un faux lanceur à la place d'agent-tiers.mjs.
 *   node trio.mjs clore --travail <dossier> [--arbitrage <f>] [--avis <f>] [--sans-arbitre <motif>] [--sortie <f>]   (STR-3 ; TF-3314 : --avis absent, <travail>/avis-arbitre.md
 *     s'il existe) --arbitrage absent : <travail>/arbitrage.json ; sortie {verdict, geste, travail,
 *     demande, objet, ligne, journal, deja_close?, groupes_retenus, groupes_sous_reserve (TF-3451 : les retenus dont Claude conteste la portée, avec leur `reserve`),
 *     correspondance (étiquette → membre), revelation (contenu de revelation-trio.json)} ; code 2 sans état,
 *     confrontation ou arbitrage, ou sur un arbitrage refusé ; code 1 (lot 2a) quand le journal ou l'état ne s'écrit pas : rien n'est révélé, la commande se rejoue.
 *   node trio.mjs livrer --travail <dossier> [--appliques <n,n,…>] [--variante A|B|C] --oracle <nom> --verdict PASS|PARTIEL|FAIL|NON_JOUE [--sortie <f>]   (lot 2a, STR-1)
 *     Trio25 (C17) : en conception, --notes <f.json> ({ lettre: { critère: note } }) est exigé : rubrique scellée présente et inchangée, notes sur ses seuls critères et dans son
 *     échelle ; la ligne porte rubrique_empreinte, variantes_notees, rang_variante_retenue et note_variante_retenue, la sortie `classement` {scores, classement, rangs}.
 *     relire : --appliques, après clore ; concevoir et image : --variante, après confronter.mjs --variantes. Sortie {verdict, geste, travail, demande, objet, ligne, journal} ;
 *     code 2 avant clore, sur un groupe non retenu, une variante absente, un oracle en chemin ou un verdict inconnu ; code 1 quand le journal ne s'écrit pas.
 *   node trio.mjs abandonner (--travail <dossier> | --demande <id>) --motif <livrable_abandonne|demande_doublon|retours_inexploitables|delai_depasse|autre> [--note "<texte>"] [--sortie <f>]
 *     (trio25, STR-3) sortie {verdict, geste, travail?, demande, objet, ligne, journal, deja_abandonnee?} ; code 2 sur une demande close, inconnue, d'un autre geste que relire, ou
 *     déjà abandonnée d'un autre motif ; code 1 quand le journal ou l'état ne s'écrit pas.
 *   node trio.mjs bilan [--objet <objet>] [--depuis AAAA-MM-JJ] [--jusqua AAAA-MM-JJ] [--version x.y.z] [--sortie <f>]   (STR-1 à STR-4) sortie {verdict PASS, geste, filtres,
 *     journaux, avertissements?, strategies, non_mesure} ; --objet admet aussi non_dit (lot 2a), qui retient les lignes sans objet dit. Lot 2a (changement 5) : les
 *     indicateurs portent les noms de references/CASCADE.json (STR-1 apport_livre, apport_propre ; STR-2 conception_utilisable, variante_tiers_retenue, image_aboutie ;
 *     STR-3 cloture, arbitrables, livraison, duree_mediane_s par geste ; STR-4 ecart_tiers, ecart_claude, ecarts_sans_preuve, graves_remontes, et depuis TF-3451
 *     retenus_sous_reserve et ecartes_par_motif) ; --jusqua (le jour
 *     compris) et --version (version_skill des lignes) rejouent les indicateurs avant et après une évolution (STR-5).
 * Sortie : {verdict, geste, travail, objet, agent_demande?, agents: {codex, antigravity}, croisement, annonce, arbitrer?, consigne}
 *   croisement (relire --json) : {vu_par_1, vu_par_2, constats_total, sources} ; (concevoir, image) : {livrables}.
 *   agents.<agent> : verdict, statut, motif, erreur_fin, message, avertissement, alerte_noms, essais, relance, reprise, livrables,
 *   copies_non_verifiees… ; NON_VERIFIE : agent qui n'a pas passé `etat --verifier`, avec le motif de sa sonde.
 *   T16 (lot trio-l2g) : avec 2 agents à lancer, `base_scellee` {scellee, empreinte | verdict} : un seul `--a-blanc` du lanceur sur une copie jetable de l'entrée,
 *   <travail>/base-scellee.json passé aux 2 lanceurs par --base-scellee (porte des noms et oracle des secrets joués une fois, voir le commentaire avant `baseScellee`).
 *   R5 (lot trio-l2g) : relire donne aussi `cloture` {commande, arbitrage, confrontation, demande, consigne} : la commande confronter.mjs --clore (T6), chemins sous
 *   <travail>, --demande <identifiant de trio-etat.json> ; jamais dans la commande de `consigne`.
 *   R3 (lot trio-l2g) : avec --annexe, agents.<agent>.reglages_annexe porte forfait_delai_s (T5) et exclusions_depot (T7) du lanceur, noms de modèle masqués.
 * Exit : 0 PASS ou CLAUDE_SEUL (aucun agent prêt ni vérifié : Claude fait le geste seul, ce n'est pas une erreur) · 1 FAIL (tous les
 *   agents lancés ont échoué) · 2 REFUS (usage, dossier sous un dépôt git, --travail non vide, porte des noms, état incompatible,
 *   entrée ou consigne modifiée) · 3 lanceur absent · 4 PARTIEL (un agent au moins n'a pas rendu PASS).
 * Non jugé : une entrée modifiée entre deux essais d'une même exécution (la relance recopie l'entrée telle qu'elle est alors).
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, readdirSync, statSync, copyFileSync, renameSync, openSync, readSync, closeSync } from "node:fs";
import { join, resolve, dirname, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { extraireConstats, etatExtrait, regrouper, matrice, lanceur, masquerTiers, bilanStrategies, OBJETS, fichierArbitrage as journalArbitrage, fichierGestes as journalGestes,
  VERDICTS_LIVRAISON, ligneLivraison, ajouterAuJournalArbitrage, OBJETS_JOURNAL, lireRubrique, verifierSceauRubrique, noterVariantes } from "./confronter.mjs";
// trio25 (TF-3311, STR-3) : l'abandon, les relectures ouvertes et le fichier des demandes du porteur.
import { MOTIFS_ABANDON, JOURS_OUVERTE, PREUVE_MIN, ligneAbandon, relecturesOuvertes, fichierDemandes, REGLE_REJOINT, REGLE_DEMENTI } from "./confronter.mjs";
import { appendFileSync } from "node:fs";

const AGENTS = ["codex", "antigravity"];
// Les verdicts d'un tiers qui n'a rien rendu : absent du poste, non vérifié, ou non demandé (--agent, Trio-25 C2) ; il n'entre ni dans le croisement ni dans la révélation.
const SANS_RETOUR = ["ABSENT", "NON_VERIFIE", "NON_DEMANDE"];
const NOMS = { codex: "Codex", antigravity: "Gemini (par Antigravity)" };
const GESTES = ["relire", "concevoir", "image"];
const A_VALEUR = ["--entree", "--consigne", "--prompt", "--nom", "--livrables", "--pseudonymes", "--correspondance", "--travail", "--sortie", "--delai", "--modele", "--effort", "--relancer",
  "--annexe", "--commit", "--exclure", "--reponse-claude", "--secrets-acceptes", "--objet", "--variantes", "--livrables-claude", "--agent", "--angles", "--rubrique",
  "--demande-arbitre", "--source-arbitre"];
// TF-3253 : --exclure se répète, un motif par occurrence, tous relayés au lanceur. Lot trio-phases (suite 2) : --source-arbitre aussi, une source par occurrence.
const REPETABLES = ["--exclure", "--source-arbitre"];
const DRAPEAUX = ["--json", "--garder", "--reprendre"];
// Les options admises par tous les gestes ; au-delà, chaque geste n'admet que les siennes (PERMISES), les autres sont refusées (code 2).
const COMMUNES = ["--entree", "--travail", "--garder", "--reprendre", "--relancer", "--sortie", "--delai", "--modele", "--effort", "--objet", "--agent"];
// V18 : un dernier succès plus ancien que cette fraîcheur fait passer l'agent par `etat --verifier` avant tout lancement.
const FRAICHEUR_SUCCES_MS = 24 * 3600 * 1000;
const CONFRONTER = join(dirname(fileURLToPath(import.meta.url)), "confronter.mjs");
const TRIO_JS = fileURLToPath(import.meta.url);
const PERMISES = {
  relire: ["--consigne", "--json", "--pseudonymes", "--correspondance", "--annexe", "--commit", "--exclure", "--reponse-claude", "--secrets-acceptes", "--angles", "--demande-arbitre", "--source-arbitre"],
  // Lot 2a du challenge ISTO (STR-2, changement 11) : --variantes <N> (N variantes de chaque livrable, relayé au lanceur) et --livrables-claude <dossier> (le compte de Claude).
  concevoir: ["--consigne", "--json", "--livrables", "--pseudonymes", "--secrets-acceptes", "--variantes", "--livrables-claude", "--rubrique"],
  image: ["--prompt", "--nom", "--secrets-acceptes"],
};
const REQUISES = { relire: ["--consigne"], concevoir: ["--consigne"], image: ["--prompt", "--nom"] };

/**
 * Lot trio25-d (L7, changement C11, STR-1) : le fichier d'angles de `relire --angles`. Un angle par section « ## <identifiant> [— titre] » (identifiant : lettres, chiffres, _ et -,
 * 32 au plus ; le titre, facultatif, suit un tiret ou deux-points) ; le texte de la section est l'angle. Rend { angles: [{ id, texte }] } ou { message } : fichier vide, texte avant le premier
 * titre, identifiant invalide ou répété, angle sans texte, nombre d'angles différent du nombre de tiers de la demande. Non jugé : un « ## » écrit dans le texte d'un angle ouvre un angle.
 */
function lireAngles(fichier, attendus) {
  const texte = readFileSync(fichier, "utf8").replace(/^\uFEFF/, "");
  if (!texte.trim()) return { message: "fichier d'angles vide : un angle par tiers est attendu, chacun sous un titre « ## <identifiant> »" };
  const avant = [], angles = [];
  for (const l of texte.split(/\r?\n/)) {
    if (/^##(\s|$)/.test(l)) {
      const m = /^##\s+([A-Za-z0-9][A-Za-z0-9_-]{0,31})(?:\s+[—–:-]\s*.*)?\s*$/.exec(l);
      if (!m) return { message: `identifiant d'angle invalide dans « ${l.trim().slice(0, 60)} » : « ## <identifiant> » ou « ## <identifiant> — <titre> », l'identifiant de lettres, chiffres, _ et - (32 au plus)` };
      angles.push({ id: m[1], lignes: [] });
    } else (angles.length ? angles[angles.length - 1].lignes : avant).push(l);
  }
  if (avant.join("").trim()) return { message: "du texte précède le premier titre « ## <identifiant> » : chaque angle se range sous son titre, rien avant le premier" };
  const vus = new Set();
  for (const a of angles) {
    if (vus.has(a.id.toLowerCase())) return { message: `identifiant d'angle répété : ${a.id}` };
    vus.add(a.id.toLowerCase());
    a.texte = a.lignes.join("\n").trim();
    if (!a.texte) return { message: `l'angle ${a.id} est sans texte` };
  }
  if (angles.length !== attendus) return { message: `${attendus} angle(s) attendu(s), un par tiers de la demande : ${angles.length} trouvé(s)` };
  return { angles: angles.map(({ id, texte: t }) => ({ id, texte: t })) };
}
/** Un générateur à graine (recettes seulement, TRIO_ANGLES_GRAINE) : FNV-1a de la graine, puis mulberry32 ; rend un flottant dans [0, 1). */
function aleaDeGraine(graine) {
  let h = 2166136261;
  for (const c of graine) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Le tirage des angles, fait une fois, au premier lancement : un mélange de Fisher-Yates des angles, le k-ième tiers de la demande recevant le k-ième. Sans graine, crypto.randomInt.
 *  Fusion trio25 (adaptation 1) : avec --agent, 1 tiers et 1 angle : l'attribution est directe, sans tirage (`tirage: "direct"`). */
function tirerAngles(demande, tiers, empreinteFichier) {
  const graine = process.env.TRIO_ANGLES_GRAINE || "", alea = graine ? aleaDeGraine(graine) : null;
  const ordre = demande.liste.map((_, i) => i);
  for (let i = ordre.length - 1; i > 0; i--) { const j = alea ? Math.floor(alea() * (i + 1)) : randomInt(i + 1); [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; }
  return { fichier: demande.fichier, empreinte: empreinteFichier, tirage: tiers.length === 1 ? "direct" : alea ? "graine" : "hasard",
    attribution: Object.fromEntries(tiers.map((t, k) => [t, { numero: ordre[k] + 1, id: demande.liste[ordre[k]].id }])) };
}

const [geste, ...reste] = process.argv.slice(2);
let sortieDemandee = null;
function fin(verdict, corps, code) {
  const s = JSON.stringify({ verdict, geste, ...corps }, null, 1) + "\n";
  if (sortieDemandee) writeFileSync(sortieDemandee, s);
  process.stdout.write(s);
  process.exit(code);
}
const refus = (message) => fin("REFUS", { message }, 2);

// Lot 1 du challenge ISTO (1.20.0) : 2 sous-gestes sans agent, chacun avec ses seules options. `clore` (STR-3) clôt l'arbitrage d'une demande sans commande à
// recopier : l'état donne la demande et l'objet, la clôture faite, la sortie rend la révélation. `bilan` (STR-1 à STR-4) rend les indicateurs de la cascade.
async function sousGeste() {
  const opts = {}, connues = geste === "clore" ? ["--travail", "--arbitrage", "--avis", "--sans-arbitre", "--sortie"] : geste === "livrer" ? ["--travail", "--appliques", "--variante", "--oracle", "--verdict", "--notes", "--sortie"] : ["--objet", "--depuis", "--jusqua", "--version", "--sortie"];
  for (let i = 0; i < reste.length; i += 2) {
    if (!connues.includes(reste[i])) refus(`option inconnue avec ${geste} : ${reste[i]} (attendues : ${connues.join(", ")})`);
    if (reste[i + 1] === undefined || reste[i + 1].startsWith("--")) refus(`${reste[i]} attend une valeur`);
    if (reste[i] in opts) refus(`${reste[i]} donnée deux fois`);
    opts[reste[i]] = reste[i + 1];
  }
  sortieDemandee = opts["--sortie"] ? resolve(opts["--sortie"]) : null;
  if (geste === "bilan") {
    if (opts["--objet"] !== undefined && !OBJETS_JOURNAL.includes(opts["--objet"])) refus(`--objet : ${OBJETS_JOURNAL.join(", ")} est attendu`);
    const date = (k) => opts[k] === undefined || (/^\d{4}-\d{2}-\d{2}$/.test(opts[k]) && Number.isFinite(Date.parse(`${opts[k]}T00:00:00`)));
    if (!date("--depuis")) refus("--depuis : une date AAAA-MM-JJ est attendue");
    // Lot 2a du challenge ISTO (STR-5, changement 5) : --jusqua (le jour donné compris) et --version x.y.z rejouent les indicateurs avant et après une évolution.
    if (!date("--jusqua")) refus("--jusqua : une date AAAA-MM-JJ est attendue, le dernier jour compris");
    if (opts["--depuis"] !== undefined && opts["--jusqua"] !== undefined && opts["--jusqua"] < opts["--depuis"]) refus("--jusqua précède --depuis : la période est vide");
    if (opts["--version"] !== undefined && !/^\d+\.\d+\.\d+$/.test(opts["--version"])) refus("--version : une version x.y.z du skill est attendue (version_skill des journaux)");
    const lire = (f) => {
      const lignes = []; let illisibles = 0;
      if (existsSync(f)) for (const l of readFileSync(f, "utf8").split("\n").filter((x) => x.trim())) { try { lignes.push(JSON.parse(l)); } catch { illisibles++; } }
      return { lignes, illisibles };
    };
    const g = lire(journalGestes()), a = lire(journalArbitrage());
    const filtres = { objet: opts["--objet"] || null, depuis: opts["--depuis"] || null, jusqua: opts["--jusqua"] || null, version: opts["--version"] || null };
    const b = bilanStrategies(g.lignes, a.lignes, filtres);
    // Lot trio-phases : les lignes `type: "phase"` des chaînes de phases (une par phase), comptées à part sous les mêmes filtres (bilanPhases de phases.mjs).
    const { bilanPhases } = await import("./phases.mjs");
    fin("PASS", { ...b, phases: bilanPhases(a.lignes, filtres), journaux: { ...b.journaux, lignes_illisibles: { gestes: g.illisibles, arbitrage: a.illisibles }, fichiers: { gestes: journalGestes(), arbitrage: journalArbitrage() } } }, 0);
  }
  if (geste === "livrer") await livrer(opts);
  if (!opts["--travail"]) refus("clore : --travail attendu, le dossier de travail de la demande (celui de trio.mjs relire)");
  const travailClos = resolve(opts["--travail"]), fichierEtat = join(travailClos, "trio-etat.json"), confrontation = join(travailClos, "confrontation.json");
  let e = null; try { e = JSON.parse(readFileSync(fichierEtat, "utf8")); } catch { /* jugé ci-dessous */ }
  if (!e || typeof e !== "object" || typeof e.demande !== "string") refus(`clore : trio-etat.json absent, illisible ou sans identifiant de demande dans ${travailClos}`);
  if (!existsSync(confrontation)) refus(`clore : ${confrontation} absent : la confrontation se joue d'abord (trio.mjs relire --reponse-claude la joue, sinon la commande de son champ consigne)`);
  const arbitrage = resolve(opts["--arbitrage"] || join(travailClos, "arbitrage.json"));
  if (!existsSync(arbitrage)) refus(`clore : fichier d'arbitrage absent (${arbitrage}) : Claude l'écrit d'abord (format : references/lanceur.md, journal d'arbitrage)`);
  const objet = OBJETS_JOURNAL.includes(e.objet) ? e.objet : null;
  // TF-3314 (C13, C14) : l'avis de l'arbitre neuf, la réponse de l'arbitre enregistrée telle quelle, se contrôle à la source de la demande (entrée, table de correspondance,
  // annexe au commit figé, gardées dans trio-etat.json) ; --sans-arbitre dit la dérogation. confronter.mjs --clore juge l'un et l'autre.
  const avis = resolve(opts["--avis"] || join(travailClos, "avis-arbitre.md")), sig = e.signature && typeof e.signature === "object" ? e.signature : {};
  if (opts["--avis"] !== undefined && !existsSync(avis)) refus(`clore : --avis ${avis} absent : la réponse de l'arbitre neuf s'y enregistre telle quelle`);
  const relaisArbitre = [...(existsSync(avis) ? ["--avis", avis, ...(sig.entree ? ["--dossier", sig.entree] : []), ...(sig.correspondance ? ["--correspondance", sig.correspondance] : []),
    ...(sig.annexe && e.annexe_commit ? ["--annexe", sig.annexe, "--commit", e.annexe_commit] : [])] : []), ...(opts["--sans-arbitre"] !== undefined ? ["--sans-arbitre", opts["--sans-arbitre"]] : [])];
  // trio25 (C8, STR-3) : le lancement et le retour des tiers de trio-etat.json passent à la clôture, qui en écrit les délais (heuresDeLaDemande).
  const r = spawnSync(process.execPath, [CONFRONTER, "--clore", arbitrage, "--confrontation", confrontation, "--demande", e.demande, ...(objet ? ["--objet", objet] : []), ...heuresDeLaDemande(e), ...relaisArbitre], { encoding: "utf8", timeout: 120000, windowsHide: true });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé ci-dessous */ }
  // Lot 2a du challenge ISTO (STR-3, STR-4, changement 3) : une clôture qui n'est pas persistée ne révèle rien. Un journal inaccessible rend FAIL (code 1), relançable : la même
  // commande se rejoue, et la clôture rejouée ne double pas la ligne (confronter.mjs --clore, idempotent par demande et empreinte de la confrontation).
  if (!j || j.verdict !== "PASS") fin(j && j.verdict === "REFUS" ? "REFUS" : "FAIL", { travail: travailClos, message: `la clôture n'a pas abouti (code ${r.status})${j && j.message ? ` : ${j.message}` : ""} ; rien n'est révélé${j && j.verdict === "REFUS" ? "" : ", la commande se rejoue telle quelle"}` }, j && j.verdict === "REFUS" ? 2 : 1);
  // La clôture se garde dans trio-etat.json AVANT la révélation : les groupes retenus après fusion, avec leurs sources, que `trio.mjs livrer` lit. Une clôture déjà gardée pour la
  // même confrontation ne se réécrit pas ; un état qui ne s'écrit pas rend FAIL, sans révélation.
  const empreinte = j.ligne && j.ligne.empreinte_confrontation;
  if (!(e.cloture && e.cloture.empreinte_confrontation === empreinte && Array.isArray(e.cloture.groupes_retenus)) && Array.isArray(j.groupes_retenus)) {
    e.cloture = { le: new Date().toISOString(), ligne_ts: j.ligne.ts, empreinte_confrontation: empreinte, journal: j.journal ? "écrit" : "coupé", groupes_retenus: j.groupes_retenus };
    const texte = JSON.stringify(e, null, 1) + "\n", tmp = fichierEtat + ".tmp";
    try {
      writeFileSync(tmp, texte);
      let renomme = false;
      for (let essai = 0; essai < 3 && !renomme; essai++) { try { renameSync(tmp, fichierEtat); renomme = true; } catch { /* rejoué */ } }
      if (!renomme) { writeFileSync(fichierEtat, texte); rmSync(tmp, { force: true }); }
    } catch (x) { fin("FAIL", { travail: travailClos, message: `la ligne du journal d'arbitrage est écrite, mais trio-etat.json ne garde pas la clôture (${x.code || x.message}) : rien n'est révélé ; la même commande se rejoue sans doubler la ligne` }, 1); }
  }
  // L'arbitrage est clos et gardé : la correspondance des étiquettes et ce qui désigne chaque agent (modèle, comptes) se lisent maintenant, jamais avant.
  let correspondance = null, revelation = null;
  try { correspondance = JSON.parse(readFileSync(confrontation, "utf8")).revelation || null; } catch { /* dite nulle */ }
  try { revelation = JSON.parse(readFileSync(join(travailClos, "revelation-trio.json"), "utf8")); } catch { /* dite nulle */ }
  // TF-3451 (STR-4) : les groupes retenus sous réserve, listés à part avec ce que Claude conteste, pour que la restitution les montre au porteur.
  const retenusClos = e.cloture && Array.isArray(e.cloture.groupes_retenus) ? e.cloture.groupes_retenus : null;
  fin("PASS", { travail: travailClos, demande: e.demande, objet, ligne: j.ligne, journal: j.journal, ...(j.deja_close ? { deja_close: true } : {}), ...(j.motif ? { motif: j.motif } : {}), ...(j.avertissement ? { avertissement: j.avertissement } : {}),
    groupes_retenus: e.cloture ? e.cloture.groupes_retenus : null, groupes_sous_reserve: retenusClos ? retenusClos.filter((g) => g && typeof g.reserve === "string") : null, correspondance, revelation,
    // Lot 2a (STR-1, changement 4) : la livraison est un geste à part, joué après la correction du livrable et le jugement de l'oracle du domaine.
    livraison: { commande: `node "${TRIO_JS}" livrer --travail "${travailClos}" --appliques <n,n,…> --oracle <nom de l'oracle du domaine> --verdict <PASS|PARTIEL|FAIL|NON_JOUE>`,
      consigne: "après la correction du livrable avec les groupes retenus et le jugement de l'oracle de son domaine : les numéros appliqués (groupes_retenus), l'oracle et son verdict ; --appliques absent, aucun groupe appliqué ; un groupe sous réserve (groupes_sous_reserve) peut figurer parmi les appliqués sans y être attendu" } }, 0);
}

/**
 * Lot 2a du challenge ISTO (STR-1, changement 4) : `trio.mjs livrer --travail <d> [--appliques <n,n,…>] [--variante A|B|C] --oracle <nom> --verdict PASS|PARTIEL|FAIL|NON_JOUE`, la
 * livraison, geste à part. Joué après la correction du livrable et le jugement de l'oracle du domaine ; il écrit au journal d'arbitrage une ligne `type: "livraison"`
 * (ligneLivraison de confronter.mjs), avec l'objet de la demande. Relire : refusé avant `clore` ; il lit les groupes retenus après fusion de trio-etat.json et refuse un groupe
 * non retenu (écarté, absent, ou qui en a rejoint un autre, nommé) ; il compte les groupes appliqués, ceux qu'un tiers au moins a vus (`appliques_tiers`) et ceux que la
 * réponse scellée de Claude n'a pas (`appliques_seuls_tiers`). Conception et image : --variante lit <travail>/variantes.revelation.json (confronter.mjs --variantes) et écrit
 * `variante_retenue` (claude, codex ou antigravity). Journal inaccessible : FAIL (code 1), rien d'écrit, la commande se rejoue ; coupé (AGENT_TIERS_JOURNAL=0) : PASS, `journal` nul.
 * Non jugé : que le livrable ait bien pris les groupes déclarés, et que l'oracle nommé ait bien été joué (Claude le déclare) ; une seconde livraison s'ajoute, le bilan lit la dernière.
 */
async function livrer(opts) {
  if (!opts["--travail"]) refus("livrer : --travail attendu, le dossier de travail de la demande");
  const travailLivre = resolve(opts["--travail"]);
  let e = null; try { e = JSON.parse(readFileSync(join(travailLivre, "trio-etat.json"), "utf8")); } catch { /* jugé ci-dessous */ }
  if (!e || typeof e !== "object" || typeof e.demande !== "string") refus(`livrer : trio-etat.json absent, illisible ou sans identifiant de demande dans ${travailLivre}`);
  if (typeof opts["--oracle"] !== "string" || !/^[A-Za-z0-9._-]{1,64}$/.test(opts["--oracle"])) refus("livrer : --oracle attendu, le nom court de l'oracle du domaine qui a jugé le livrable corrigé (lettres, chiffres, point, _ et -, 64 au plus), jamais un chemin");
  if (!VERDICTS_LIVRAISON.includes(opts["--verdict"])) refus(`livrer : --verdict attendu, ${VERDICTS_LIVRAISON.join(", ")} : le verdict de cet oracle sur le livrable remis`);
  const g = e.signature && e.signature.geste, objetLivre = OBJETS_JOURNAL.includes(e.objet) ? e.objet : null;
  let compte, classementLivre = null;
  if (g === "relire") {
    if (opts["--notes"] !== undefined) refus("livrer : --notes va avec concevoir (le classement des variantes sur la rubrique scellée) ; une relecture livre les groupes appliqués (--appliques)");
    if (opts["--variante"] !== undefined) refus("livrer : --variante va avec concevoir et image ; une relecture livre les groupes appliqués (--appliques)");
    const cl = e.cloture;
    if (!cl || !Array.isArray(cl.groupes_retenus)) refus("livrer : la demande n'est pas close (trio-etat.json ne garde aucune clôture) ; trio.mjs clore d'abord, puis la correction du livrable et le jugement de son oracle, puis livrer");
    const vus = new Set(), appliques = [];
    for (const x of opts["--appliques"] === undefined ? [] : opts["--appliques"].split(",").map((y) => y.trim())) {
      if (!/^[1-9]\d{0,5}$/.test(x)) refus(`livrer : --appliques attend des numéros de groupe séparés par des virgules (« ${x.slice(0, 20)} » n'en est pas un)`);
      const k = Number(x);
      if (vus.has(k)) refus(`livrer : le groupe n° ${k} est cité deux fois dans --appliques`);
      vus.add(k);
      const r = cl.groupes_retenus.find((gr) => gr && gr.n === k);
      if (!r) {
        const fondu = cl.groupes_retenus.find((gr) => gr && Array.isArray(gr.fusionnes) && gr.fusionnes.includes(k));
        refus(fondu ? `livrer : le groupe n° ${k} a rejoint le groupe n° ${fondu.n} à la clôture : cite le n° ${fondu.n}` : `livrer : le groupe n° ${k} n'est pas un groupe retenu de la clôture (écarté, ou absent de la confrontation) : un groupe non retenu ne se livre pas`);
      }
      // TF-3314 (C15) : un groupe retenu sans l'appliquer (applique: false, sous « fondé, remède non établi ») ne se livre pas comme appliqué.
      if (r.applique === false) refus(`livrer : le groupe n° ${k} a été retenu sans l'appliquer à la clôture (applique: false) : il ne se livre pas comme appliqué`);
      appliques.push(r);
    }
    const sources = (r) => (Array.isArray(r.sources) ? r.sources : []);
    compte = { appliques: appliques.length, appliques_tiers: appliques.filter((r) => sources(r).some((s) => s !== "claude")).length, appliques_seuls_tiers: appliques.filter((r) => !sources(r).includes("claude")).length };
  } else if (g === "concevoir" || g === "image") {
    if (opts["--appliques"] !== undefined) refus("livrer : --appliques va avec relire ; en conception et en image, la livraison dit la variante retenue (--variante A, B ou C)");
    if (!/^[ABC]$/.test(opts["--variante"] || "")) refus("livrer : --variante A, B ou C attendue, la lettre sous laquelle la variante retenue a été présentée");
    const fichierRevelation = join(travailLivre, "variantes.revelation.json");
    let rev = null; try { rev = JSON.parse(readFileSync(fichierRevelation, "utf8")); } catch { /* jugé ci-dessous */ }
    if (!rev || !rev.revelation || typeof rev.revelation !== "object") refus(`livrer : ${fichierRevelation} absent ou illisible : les variantes se présentent d'abord sous A, B, C (la commande confronter.mjs --variantes de la consigne)`);
    const source = rev.revelation[opts["--variante"]];
    if (!["claude", "codex", "antigravity"].includes(source)) refus(`livrer : la variante ${opts["--variante"]} n'existe pas dans ${fichierRevelation}`);
    compte = { variante_retenue: source };
    // Trio25 (STR-2, TF-3315, C17) : en conception, la livraison classe les variantes sur la rubrique scellée au lancement : sceau tenu (rubrique présente, inchangée), notes
    // sur ses critères et eux seuls. Une image n'a pas de rubrique. Non jugé : la justesse des notes, et leur date (elles se donnent après le scellement par construction du flux).
    if (g === "concevoir") {
      const v = verifierSceauRubrique(e.rubrique);
      if (v.message) refus(`livrer : ${v.message}`);
      if (typeof opts["--notes"] !== "string") refus("livrer : --notes <fichier.json> attendu en conception : les notes de chaque variante sur les critères de la rubrique scellée ({ \"A\": { \"critère\": note, … }, \"B\": … }) ; sans elles, le classement ne vaut pas mesure");
      let notes = null; try { notes = JSON.parse(readFileSync(resolve(opts["--notes"]), "utf8")); } catch { refus(`livrer : --notes illisible ou absent (${resolve(opts["--notes"])}) : un fichier JSON { lettre: { critère: note } } est attendu`); }
      const n = noterVariantes(v.rubrique, notes, Object.keys(rev.revelation).sort());
      if (n.message) refus(`livrer : ${n.message}`);
      const lettre = opts["--variante"];
      compte.classement = { rubrique_empreinte: v.sceau.empreinte, variantes_notees: Object.keys(n.scores).length, rang_variante_retenue: n.rangs[lettre], note_variante_retenue: n.scores[lettre] };
      classementLivre = { scores: n.scores, classement: n.classement, rangs: n.rangs };
    } else if (opts["--notes"] !== undefined) refus("livrer : --notes va avec concevoir ; une image se livre sans rubrique");
  } else refus(`livrer : le geste « ${g} » de trio-etat.json ne se livre pas (relire, concevoir ou image)`);
  const ligne = ligneLivraison({ geste: g, demande: e.demande, objet: objetLivre, oracle: opts["--oracle"], verdict: opts["--verdict"], ...compte });
  // trio25 (C8, STR-3) : le délai de correction, de la ligne de clôture à la livraison, en secondes (null avant une clôture qui n'a pas gardé son heure).
  if (g === "relire") { const s = Math.round((Date.parse(ligne.ts) - Date.parse(e.cloture.ligne_ts)) / 1000); ligne.delai_correction_s = Number.isFinite(s) && s >= 0 ? s : null; }
  const ecrit = ajouterAuJournalArbitrage(ligne);
  if (ecrit.echec) fin("FAIL", { travail: travailLivre, message: ecrit.motif }, 1);
  fin("PASS", { travail: travailLivre, demande: e.demande, objet: objetLivre, ligne, journal: ecrit.journal, ...(classementLivre ? { classement: classementLivre } : {}), ...(ecrit.motif ? { motif: ecrit.motif } : {}) }, 0);
}

/** trio25 (C8, STR-3) : les heures qui fondent les délais de la clôture, lues dans un état du Trio : le lancement (`debut`) et le retour des tiers (la fin la plus tardive des
 *  tâches) ; rend les options --lance-le et --retour-le de confronter.mjs --clore, une heure illisible omise. */
function heuresDeLaDemande(e) {
  const iso = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}T/.test(x) && Number.isFinite(Date.parse(x));
  const retour = Object.values((e && e.taches) || {}).map((t) => t && t.fin).filter(iso).sort().pop();
  return [...(e && iso(e.debut) ? ["--lance-le", e.debut] : []), ...(retour ? ["--retour-le", retour] : [])];
}
/** trio25 : les lignes lisibles d'un journal JSONL ; un fichier absent ou illisible n'en a aucune, une ligne illisible s'ignore. */
function lignesDe(f) {
  let texte = ""; try { texte = readFileSync(f, "utf8"); } catch { return []; }
  return texte.split("\n").filter((x) => x.trim()).flatMap((l) => { try { const x = JSON.parse(l); return x && typeof x === "object" ? [x] : []; } catch { return []; } });
}

/**
 * trio25 (C5, STR-3 ; levier L2 de l'étude 20261222c du pilot, TF-3311) : `trio.mjs abandonner (--travail <d> | --demande <id>) --motif <code> [--note "<texte>"]`. Une relecture
 * qui ne se clôt pas s'abandonne avec un motif fermé (MOTIFS_ABANDON ; `autre` exige --note) : la ligne `type: "abandon"` du journal d'arbitrage (ligneAbandon de confronter.mjs)
 * porte la demande, l'objet, le motif et la note, jamais un chemin. --travail lit la demande dans trio-etat.json et y garde l'abandon (`abandon`) ; --demande sert quand le
 * dossier est perdu, et l'objet se lit alors au journal des gestes. Refusé (code 2) sur une demande close (clôture gardée dans l'état, ou ligne de clôture au journal), inconnue,
 * d'un autre geste que relire (une conception ou une image se livre, elle ne se clôt pas) ou déjà abandonnée d'un autre motif ; le même abandon rejoué rend la ligne écrite
 * (`deja_abandonnee`). Journal inaccessible : FAIL (code 1), rien d'écrit ; coupé (AGENT_TIERS_JOURNAL=0) : PASS, `journal` nul, l'état seul garde l'abandon. Une clôture jouée
 * après un abandon l'emporte au bilan. Non jugé : qu'une note ne nomme ni client ni personne (Claude la pseudonymise) ; elle compte de PREUVE_MIN à 200 caractères, sur une
 * ligne, sans chemin, adresse ni emplacement entre chevrons.
 */
async function abandonner() {
  const opts = {}, connues = ["--travail", "--demande", "--motif", "--note", "--sortie"];
  for (let i = 0; i < reste.length; i += 2) {
    if (!connues.includes(reste[i])) refus(`option inconnue avec abandonner : ${reste[i]} (attendues : ${connues.join(", ")})`);
    if (reste[i + 1] === undefined || reste[i + 1].startsWith("--")) refus(`${reste[i]} attend une valeur`);
    if (reste[i] in opts) refus(`${reste[i]} donnée deux fois`);
    opts[reste[i]] = reste[i + 1];
  }
  sortieDemandee = opts["--sortie"] ? resolve(opts["--sortie"]) : null;
  if (!!opts["--travail"] === !!opts["--demande"]) refus("abandonner : --travail <dossier de travail de la demande> attendu, ou --demande <identifiant> quand le dossier est perdu ; l'un ou l'autre, jamais les 2");
  const motif = opts["--motif"];
  if (!MOTIFS_ABANDON.includes(motif)) refus(`abandonner : --motif attendu, l'un de ${MOTIFS_ABANDON.join(", ")} (autre exige --note "<texte>")`);
  const note = opts["--note"] === undefined ? null : opts["--note"].trim();
  if (motif === "autre" && !note) refus("abandonner : --motif autre exige --note \"<texte>\", la raison de l'abandon");
  if (note !== null && ([...note].length < PREUVE_MIN || [...note].length > 200 || /[\r\n]/.test(note) || /<[^<>\r\n]+>/.test(note)))
    refus(`abandonner : --note attend de ${PREUVE_MIN} à 200 caractères, sur une ligne, sans emplacement entre chevrons`);
  if (note !== null && /[A-Za-z]:[\\/]|\\|:\/\/|\/[^\s/]+\//.test(note)) refus("abandonner : --note ne porte ni chemin ni adresse (le journal d'arbitrage n'en garde aucun) ; la raison se dit en mots");
  let e = null, demande, g, objetAbandon;
  const travailAbandon = opts["--travail"] ? resolve(opts["--travail"]) : null;
  if (travailAbandon) {
    try { e = JSON.parse(readFileSync(join(travailAbandon, "trio-etat.json"), "utf8")); } catch { /* jugé ci-dessous */ }
    if (!e || typeof e !== "object" || typeof e.demande !== "string") refus(`abandonner : trio-etat.json absent, illisible ou sans identifiant de demande dans ${travailAbandon}`);
    demande = e.demande; g = e.signature && e.signature.geste; objetAbandon = OBJETS_JOURNAL.includes(e.objet) ? e.objet : null;
    if (e.cloture) refus(`abandonner : la demande ${demande} est close (le ${e.cloture.le}) : une demande close ne s'abandonne pas`);
  } else {
    demande = opts["--demande"];
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(demande)) refus("abandonner : --demande attend un identifiant de 1 à 64 caractères (lettres, chiffres, _ et -), jamais un chemin");
    const gestes = lignesDe(journalGestes()).filter((l) => l.demande === demande);
    if (!gestes.length) refus(`abandonner : la demande ${demande} est absente du journal des gestes (${journalGestes()}) : --travail <dossier> la désigne par son état`);
    g = gestes[0].geste; objetAbandon = OBJETS_JOURNAL.includes(gestes[0].objet) ? gestes[0].objet : null;
  }
  if (g !== "relire") refus(`abandonner : la demande ${demande} est un geste ${g} ; abandonner vaut pour une relecture (une conception ou une image se livre, trio.mjs livrer --variante)`);
  const journal = lignesDe(journalArbitrage());
  const close = journal.find((l) => l.type === undefined && l.demande === demande && l.par_membre);
  if (close) refus(`abandonner : la demande ${demande} est close au journal d'arbitrage (${close.ts}) : une demande close ne s'abandonne pas`);
  const deja = journal.filter((l) => l.type === "abandon" && l.demande === demande).pop();
  if (deja && (deja.motif !== motif || (deja.note ?? null) !== note)) refus(`abandonner : la demande ${demande} est déjà abandonnée (${deja.ts}, motif ${deja.motif}) : un abandon ne se réécrit pas`);
  const ligne = deja || ligneAbandon({ geste: g, demande, objet: objetAbandon, motif, note });
  const ecrit = deja ? { journal: journalArbitrage() } : ajouterAuJournalArbitrage(ligne);
  if (ecrit.echec) fin("FAIL", { ...(travailAbandon ? { travail: travailAbandon } : {}), demande, message: ecrit.motif }, 1);
  // L'abandon se garde dans trio-etat.json, comme la clôture : écrit à côté puis renommé ; un état qui ne s'écrit pas rend FAIL, et la commande se rejoue sans doubler la ligne.
  if (e && !(e.abandon && e.abandon.ligne_ts === ligne.ts)) {
    e.abandon = { le: new Date().toISOString(), ligne_ts: ligne.ts, motif, note, journal: ecrit.journal ? "écrit" : "coupé" };
    const fichierEtat = join(travailAbandon, "trio-etat.json"), texte = JSON.stringify(e, null, 1) + "\n", tmp = fichierEtat + ".tmp";
    try {
      writeFileSync(tmp, texte);
      let renomme = false;
      for (let essai = 0; essai < 3 && !renomme; essai++) { try { renameSync(tmp, fichierEtat); renomme = true; } catch { /* rejoué */ } }
      if (!renomme) { writeFileSync(fichierEtat, texte); rmSync(tmp, { force: true }); }
    } catch (x) { fin("FAIL", { travail: travailAbandon, demande, message: `la ligne d'abandon est écrite, mais trio-etat.json ne garde pas l'abandon (${x.code || x.message}) ; la même commande se rejoue sans doubler la ligne` }, 1); }
  }
  fin("PASS", { ...(travailAbandon ? { travail: travailAbandon } : {}), demande, objet: objetAbandon, ligne, journal: ecrit.journal, ...(deja ? { deja_abandonnee: true } : {}), ...(ecrit.motif ? { motif: ecrit.motif } : {}) }, 0);
}
if (geste === "clore" || geste === "bilan" || geste === "livrer") await sousGeste();
if (geste === "abandonner") await abandonner();
// Lot trio-phases (décision 330 (c) du porteur, 28/12/2026) : l'enchaînement par phases d'une demande au Trio (ouvrir, produire, consolider, isto, clore) vit dans
// phases.mjs, qui rejoue ce parcours phase par phase ; trio.mjs n'en garde que l'aiguillage. Lot trio-critique (décision 348 (b), 28/12/2026) : `phases critiquer`, la
// critique croisée entre produire et consolider, passe par le même aiguillage ; chaque critique d'un tiers est une demande `relire --agent` lancée par phases.mjs.
if (geste === "phases") await (await import("./phases.mjs")).principal(reste);

// Contrôle strict des options : une option inconnue, ou à valeur sans valeur, est refusée avant tout geste.
const o = {};
if (!GESTES.includes(geste)) refus("geste attendu : relire, concevoir, image, clore, livrer, abandonner, bilan ou phases (transcrire passe par transcrire-reunion.mjs, Gemini seul)");
for (let i = 0; i < reste.length; i++) {
  const a = reste[i];
  if (DRAPEAUX.includes(a)) { o[a] = true; continue; }
  if (!A_VALEUR.includes(a)) refus(`option inconnue : ${a}`);
  if (reste[i + 1] === undefined || reste[i + 1].startsWith("--")) refus(`${a} attend une valeur`);
  if (REPETABLES.includes(a)) (o[a] = o[a] || []).push(reste[++i]);
  else o[a] = reste[++i];
}
sortieDemandee = o["--sortie"] ? resolve(o["--sortie"]) : null;
for (const k of [...A_VALEUR, ...DRAPEAUX]) {
  if (o[k] === undefined || COMMUNES.includes(k)) continue;
  if (!PERMISES[geste].includes(k)) refus(`${k} : option refusée pour le geste ${geste}`);
}
for (const k of REQUISES[geste]) if (!o[k]) refus(`${geste} : ${k} attendu`);
// Lot 1 du challenge ISTO (1.20.0, STR-1 et STR-3) : l'objet de la demande, pour que les journaux séparent le travail du porteur des bancs, des recettes et des challenges
// du Trio. Trio-25 (C1, STR-3) : --objet est obligatoire ; sans lui, ou hors de la liste, la demande est refusée avant tout travail. Le défaut non_dit est retiré :
// il ne reste que sur les lignes d'avant, que le bilan lit et compte à part.
if (o["--objet"] === undefined) refus(`--objet est obligatoire : ${OBJETS.join(", ")} (porteur pour votre travail, challenge, banc ou recette sinon)`);
if (!OBJETS.includes(o["--objet"])) refus(`--objet : ${OBJETS.join(", ")} est attendu`);
const objet = o["--objet"];
// Trio-25 (C2, STR-3) : --agent codex|antigravity fait passer un seul tiers par le parcours complet (sonde, copie, journal, confrontation, clôture) ; l'autre n'est ni sondé ni lancé.
if (o["--agent"] !== undefined && !AGENTS.includes(o["--agent"])) refus(`--agent : ${AGENTS.join(" ou ")} est attendu (sans --agent, les 2 tiers prêts sont lancés)`);
const CIBLES = o["--agent"] ? [o["--agent"]] : AGENTS;
if (o["--nom"] && (/[\\/]/.test(o["--nom"]) || !/\.png$/i.test(o["--nom"]))) refus("--nom : un nom de fichier .png, sans chemin");
// Lot 2a du challenge ISTO (STR-2, changement 11, incident RT-68) : --variantes <N> demande N variantes de chaque livrable de --livrables (<nom>-1.<ext> … <nom>-N.<ext>),
// que le lanceur contrôle et que le compte attend ; --livrables-claude <dossier> compte aussi les livrables de Claude, sous les mêmes noms.
if (o["--variantes"] !== undefined && (!/^\d{1,2}$/.test(o["--variantes"]) || Number(o["--variantes"]) < 1 || Number(o["--variantes"]) > 20)) refus("--variantes : un nombre entier de 1 à 20 est attendu, les variantes de chaque livrable nommé par --livrables");
if (o["--variantes"] !== undefined && !o["--livrables"]) refus("--variantes exige --livrables <a,b> : les noms de base des variantes (<nom>-1.<ext> … <nom>-N.<ext>)");
if (o["--livrables-claude"] !== undefined && (!existsSync(o["--livrables-claude"]) || !statSync(o["--livrables-claude"]).isDirectory())) refus(`--livrables-claude : dossier absent (${o["--livrables-claude"]}), celui des livrables de Claude`);
// Trio25 (STR-2, TF-3315, C17) : concevoir exige la rubrique de notation, scellée ci-dessous avant le lancement du premier agent ; le refus dit quoi fournir.
if (geste === "concevoir") {
  if (!o["--rubrique"]) refus("concevoir : --rubrique <fichier> attendu, la rubrique de notation des variantes (critères, échelle, poids), écrite AVANT de voir la moindre variante et scellée par son empreinte avant le lancement du premier agent ; gabarit : references/rubrique-conception.json du skill");
  if (!existsSync(o["--rubrique"]) || !statSync(o["--rubrique"]).isFile()) refus(`--rubrique : fichier absent (${o["--rubrique"]})`);
  const lue = lireRubrique(resolve(o["--rubrique"]));
  if (lue.message) refus(lue.message);
}
/** Les noms attendus de chaque agent : ceux de --livrables ou leurs variantes (la règle de livrablesDemandes du lanceur, tenue ici à l'identique). */
const livrablesDemandes = (liste, variantes = 0) => {
  const noms = String(liste || "").split(",").map((f) => f.trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "")).filter(Boolean);
  if (!variantes) return noms;
  return noms.flatMap((f) => { const m = /^(.*?)(\.[^./\\]+)?$/.exec(f); return Array.from({ length: variantes }, (_, k) => `${m[1]}-${k + 1}${m[2] || ""}`); });
};
const livrablesAttendus = livrablesDemandes(o["--livrables"], Number(o["--variantes"] || 0));
for (const k of ["--consigne", "--pseudonymes", "--correspondance", "--reponse-claude", "--secrets-acceptes", "--angles"]) if (o[k] && !existsSync(o[k])) refus(`${k} : fichier absent (${o[k]})`);
// Lot trio25-d (L7, C11, STR-1) : --angles <fichier> donne un angle par tiers de la demande : 2 sans --agent ; 1 avec --agent (fusion trio25, adaptation 1 : les tiers demandés
// sont CIBLES, le seul tiers de --agent quand il est donné). Le compte et la forme se jugent ici, avant tout lancement ; le tirage, lui, se fait au premier lancement (tirerAngles)
// et se garde dans l'état.
const tiersDemandes = CIBLES;
let anglesDemande = null;
if (o["--angles"]) {
  if (!statSync(o["--angles"]).isFile()) refus(`--angles : un fichier est attendu (${o["--angles"]})`);
  const lu = lireAngles(o["--angles"], tiersDemandes.length);
  if (lu.message) refus(`--angles : ${lu.message}`);
  anglesDemande = { fichier: resolve(o["--angles"]), liste: lu.angles };
}
// T2 (revue 20261217a) : --reponse-claude s'admet avec toute relecture arbitrée ; --annexe l'exige toujours, --commit et --exclure ne vont qu'avec --annexe.
if (!o["--annexe"] && (o["--commit"] || o["--exclure"])) refus("--commit et --exclure ne vont qu'avec --annexe <dépôt git> (relire)");
if (o["--reponse-claude"] && !statSync(o["--reponse-claude"]).isFile()) refus(`--reponse-claude : un fichier est attendu (${o["--reponse-claude"]})`);
// T23 (revue 20261217a) : image n'a pas besoin d'une entrée, le geste génère un fichier d'après son prompt : sans --entree, chaque agent reçoit un dossier vide
// (`entree` vaut null). relire et concevoir l'exigent toujours : un document à relire, un brief.
if (!o["--entree"] && geste !== "image") refus("--entree attendu : le dossier à confier aux agents (document à relire, brief)");
const entree = o["--entree"] ? resolve(o["--entree"]) : null;
if (entree && (!existsSync(entree) || !statSync(entree).isDirectory())) refus(`--entree : dossier absent (${entree})`);
// Lot trio-phases (suite 2) : les sources que la consigne de l'arbitre neuf joint à celles que les constats citent (la demande d'origine, la capture et le fil d'une phase isto) :
// des fichiers de --entree, par un chemin relatif, que la confrontation enchaînée relaie à confronter.mjs --consigne-arbitre. Elles ne font pas partie de la demande.
for (const f of [...(o["--demande-arbitre"] ? [o["--demande-arbitre"]] : []), ...(o["--source-arbitre"] || [])])
  if (/^([A-Za-z]:|[\\/])/.test(f) || f.split(/[\\/]/).includes("..") || !entree || !existsSync(join(entree, f))) refus(`${f === o["--demande-arbitre"] ? "--demande-arbitre" : "--source-arbitre"} : « ${f} » n'est pas un fichier de --entree, par un chemin relatif sans « .. » : l'arbitre neuf relit ses sources dans l'entrée de la demande`);
if (o["--relancer"] && !AGENTS.includes(o["--relancer"])) refus("--relancer attend codex ou antigravity : l'agent fini à relancer");
if (o["--relancer"] && !CIBLES.includes(o["--relancer"])) refus(`--relancer ${o["--relancer"]} : la demande ne vise que ${CIBLES.join(", ")} (--agent)`);
// V8 : --relancer reprend l'état comme --reprendre, et relance en plus l'agent qu'il nomme.
const reprise = !!(o["--reprendre"] || o["--relancer"]);
if (reprise && !o["--travail"]) refus(`${o["--relancer"] ? "--relancer" : "--reprendre"} exige --travail : le dossier dont l'état se reprend`);

const sousDepot = (d) => { for (let x = d; ; x = dirname(x)) { if (existsSync(join(x, ".git"))) return x; if (dirname(x) === x) return null; } };
const dedans = (enfant, parent) => (enfant + sep).toLowerCase().startsWith((parent + sep).toLowerCase());
let travail = o["--travail"] ? resolve(o["--travail"]) : null;
// T2 : la réponse de Claude ne se range jamais dans --entree, que la copie confie aux 2 agents.
const reponseClaude = o["--reponse-claude"] ? resolve(o["--reponse-claude"]) : null;
if (reponseClaude && entree && dedans(reponseClaude, entree)) refus(`aveugle de l'auteur : la réponse de Claude (${reponseClaude}) est dans --entree (${entree}), que la copie confie aux 2 agents ; elle vit hors de ce dossier`);
// TF-3253 : l'annexe projet/ du geste relire. Le commit se résout une fois, ici, et les 2 lanceurs reçoivent le même. Point 9 de la consigne du lot,
// l'aveugle de l'auteur : le dépôt de l'annexe ne contient ni le dossier de travail (les sorties des agents, ou le dossier temporaire du poste où il
// naîtra) ni la réponse de Claude, sinon un commit peut les porter jusqu'aux tiers. Ce contrôle passe avant celui d'un --travail sous git.
let annexe = null;
if (o["--annexe"]) {
  if (!o["--reponse-claude"]) refus("--annexe exige --reponse-claude <fichier> : la réponse de Claude, écrite et scellée avant le lancement ; l'aveugle de l'auteur se vérifie sur son emplacement");
  let moduleAnnexe = null;
  try { moduleAnnexe = await import(new URL("./annexe.mjs", import.meta.url).href); } catch { refus("module de l'annexe absent (scripts/annexe.mjs à côté de trio.mjs)"); }
  const r = moduleAnnexe.resoudreAnnexe(o["--annexe"], o["--commit"] || null);
  if (r.message) refus(r.message);
  const lieuTravail = travail || tmpdir(), reponse = resolve(o["--reponse-claude"]);
  if (dedans(lieuTravail, r.depot)) refus(`aveugle de l'auteur : le dépôt de l'annexe (${r.depot}) contient le dossier de travail du Trio (${lieuTravail}), où vivent les sorties des agents ; un --travail hors de ce dépôt est attendu`);
  if (dedans(reponse, r.depot)) refus(`aveugle de l'auteur : le dépôt de l'annexe (${r.depot}) contient la réponse de Claude (${reponse}) ; elle vit hors de ce dépôt`);
  annexe = { depot: r.depot, commit: r.commit, exclure: o["--exclure"] || [] };
}
if (travail) {
  const depot = sousDepot(travail);
  if (depot) refus(`--travail sous un dépôt git (${depot}) : un dossier jetable hors de tout dépôt est attendu`);
  if (entree && (dedans(travail, entree) || dedans(entree, travail))) refus("--travail et --entree ne s'emboîtent pas : la copie de l'entrée se ferait dans elle-même");
  // V21 : un premier lancement ne travaille que dans un dossier absent ou vide ; rien de ce qu'un dossier existant porte n'est effacé.
  if (existsSync(travail) && !statSync(travail).isDirectory()) refus(`--travail n'est pas un dossier (${travail})`);
  if (!reprise && existsSync(travail) && !existsSync(join(travail, "trio-etat.json")) && readdirSync(travail).length)
    refus(`--travail est un dossier existant non vide (${travail}) : un premier lancement exige un dossier absent ou vide, rien n'y est effacé`);
}
const LANCEUR = lanceur();
if (!existsSync(LANCEUR)) fin("ABSENT_LANCEUR", { message: `lanceur absent : ${LANCEUR}` }, 3);

// L'état du poste : seuls les agents prêts reçoivent un geste ; un agent absent laisse Claude faire sa part, sans erreur.
const lireEtatPoste = (verifier) => {
  // Trio-25 (C2) : avec --agent, la sonde réelle ne vise que le tiers demandé (etat --verifier --agent) ; la détection sans sonde garde les 2 agents, et l'annonce unique avec elle.
  const r = spawnSync(process.execPath, [LANCEUR, "etat", ...(verifier ? ["--verifier"] : []), ...(verifier && o["--agent"] ? ["--agent", o["--agent"]] : [])], { encoding: "utf8", timeout: 180000 });
  let j = null; try { j = JSON.parse(r.stdout); } catch { /* jugé par l'appelant */ }
  return { j, code: r.status };
};
const { j: etatPoste, code: codeEtat } = lireEtatPoste(false);
if (!etatPoste || !Array.isArray(etatPoste.disponibles)) fin("FAIL", { message: `le lanceur n'a pas rendu son état (code ${codeEtat})` }, 1);
const annonce = etatPoste.annonce || null;

// trio25 (C4, STR-3 ; levier L2 de l'étude 20261222c du pilot, TF-3311) : « toute demande du porteur lancée est close ». Une demande neuve du porteur est refusée (code 2) tant
// qu'une relecture du porteur au retour arbitrable, lancée depuis moins de JOURS_OUVERTE jours, n'est ni close (clore) ni abandonnée avec un motif (abandonner). Les 2 journaux
// se lisent avec les définitions du bilan (relecturesOuvertes) ; le dossier de travail de chaque relecture ouverte se lit au fichier des demandes. Rien ne bloque une reprise
// (ce n'est pas une demande neuve), un autre objet, un poste sans agent prêt (C-3 : Claude fait seul, sans erreur) ni un journal coupé (rien ne s'y mesure).
if (objet === "porteur" && !reprise && etatPoste.disponibles.length && process.env.AGENT_TIERS_JOURNAL !== "0") {
  const ouvertes = relecturesOuvertes(lignesDe(journalGestes()), lignesDe(journalArbitrage()));
  if (ouvertes.length) {
    const dossiers = new Map();
    for (const l of lignesDe(fichierDemandes())) if (typeof l.demande === "string" && typeof l.travail === "string") dossiers.set(l.demande, l.travail);
    const motifs = `<${MOTIFS_ABANDON.join("|")}>`;
    const detail = ouvertes.map(({ demande, lancee_le }) => {
      const d = dossiers.get(demande);
      let connu = false; try { connu = !!d && JSON.parse(readFileSync(join(d, "trio-etat.json"), "utf8")).demande === demande; } catch { /* dossier disparu : inconnu */ }
      return { demande, geste: "relire", lancee_le, travail: connu ? d : null, commandes: connu
        ? { clore: `node "${TRIO_JS}" clore --travail "${d}"`, abandonner: `node "${TRIO_JS}" abandonner --travail "${d}" --motif ${motifs}` }
        : { clore: `node "${TRIO_JS}" clore --travail <dossier de travail de la demande>`, abandonner: `node "${TRIO_JS}" abandonner --demande ${demande} --motif ${motifs}` } };
    });
    fin("REFUS", { objet, ouvertes: detail, motifs_abandon: MOTIFS_ABANDON,
      message: `${detail.length} relecture(s) du porteur lancée(s) depuis moins de ${JOURS_OUVERTE} jours, au retour arbitrable, ni close(s) ni abandonnée(s) : une demande neuve du porteur attend que chacune le soit (STR-3, toute demande du porteur lancée est close). `
        + detail.map((x) => `Demande ${x.demande}, relire, lancée le ${x.lancee_le}, dossier de travail ${x.travail || "non relevé"} : ${x.commandes.clore} après l'arbitrage, ou ${x.commandes.abandonner}`).join(" ; ")
        + ` (autre exige --note "<texte>").` }, 2);
  }
}

/** V8 et V1 : l'empreinte SHA-256 du contenu d'un fichier, lu par blocs. */
function empreinte(p) {
  const h = createHash("sha256"), tampon = Buffer.alloc(1 << 20), fd = openSync(p, "r");
  try { for (let n = readSync(fd, tampon, 0, tampon.length, null); n > 0; n = readSync(fd, tampon, 0, tampon.length, null)) h.update(tampon.subarray(0, n)); }
  finally { closeSync(fd); }
  return h.digest("hex");
}
/** V8 : l'empreinte de l'entrée telle que la copie la voit (sans `.git`, sans lien, sans `.env` ni `.env.*`) : chemins triés, empreinte de chacun. */
function empreinteEntree(d) {
  const lignes = [];
  const marche = (x, rel) => {
    for (const e of readdirSync(x, { withFileTypes: true })) {
      if (e.name === ".git" || e.isSymbolicLink()) continue;
      const p = join(x, e.name), r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) marche(p, r);
      else if (e.isFile() && !/^\.env(\..*)?$/i.test(e.name)) lignes.push(`${r}\t${empreinte(p)}`);
    }
  };
  marche(d, "");
  return createHash("sha256").update(lignes.sort().join("\n")).digest("hex");
}

const signature = { geste, entree, consigne: o["--consigne"] ? resolve(o["--consigne"]) : null, prompt: o["--prompt"] || null, nom: o["--nom"] || null, json: !!o["--json"],
  livrables: o["--livrables"] || null, pseudonymes: o["--pseudonymes"] ? resolve(o["--pseudonymes"]) : null, correspondance: o["--correspondance"] ? resolve(o["--correspondance"]) : null,
  // TF-3253 : l'annexe fait partie de la demande (dépôt, commit tel que demandé, motifs, réponse de Claude) ; sans annexe, la signature reste celle d'avant.
  // T2 : la réponse de Claude en fait partie aussi sans annexe, par son chemin ; sans --reponse-claude, la signature reste celle d'avant.
  ...(annexe ? { annexe: annexe.depot, commit: o["--commit"] || null, exclure: annexe.exclure } : {}),
  ...(reponseClaude ? { reponse_claude: reponseClaude } : {}),
  // TF-3256 : les constats de l'oracle des secrets acceptés par appel font partie de la demande ; sans l'option, la signature reste celle d'avant.
  ...(o["--secrets-acceptes"] ? { secrets_acceptes: resolve(o["--secrets-acceptes"]) } : {}),
  // Lot 1 du challenge ISTO : un objet autre que porteur fait partie de la demande ; porteur, la signature reste celle d'avant.
  ...(objet !== "porteur" ? { objet } : {}),
  // Trio-25 (C2) : le tiers seul fait partie de la demande ; sans --agent, la signature reste celle d'avant.
  ...(o["--agent"] ? { agent: o["--agent"] } : {}),
  // Lot 2a (changement 11) : le nombre de variantes fait partie de la demande ; sans --variantes, la signature reste celle d'avant. --livrables-claude n'en fait pas partie.
  ...(o["--variantes"] !== undefined ? { variantes: Number(o["--variantes"]) } : {}),
  // Lot trio25-d (C11) : le fichier d'angles fait partie de la demande ; sans --angles, la signature reste celle d'avant.
  ...(anglesDemande ? { angles: anglesDemande.fichier } : {}),
  // Trio25 (C17) : la rubrique fait partie de la demande, par son chemin ; sans --rubrique (les autres gestes), la signature reste celle d'avant.
  ...(o["--rubrique"] ? { rubrique: resolve(o["--rubrique"]) } : {}) };
const empreintes = { entree: entree ? empreinteEntree(entree) : null, consigne: signature.consigne ? empreinte(signature.consigne) : null, ...(anglesDemande ? { angles: empreinte(anglesDemande.fichier) } : {}) };
// T2 : le sceau de la réponse de Claude, relevé ici, écrit dans l'état avant le lancement du premier agent ; confronter.mjs --etat le contrôle.
const sceauClaude = reponseClaude ? { chemin: reponseClaude, empreinte: empreinte(reponseClaude), scelle_le: new Date().toISOString() } : null;
// Trio25 (C17) : la rubrique de notation se scelle de même (même forme, même empreinte), dans trio-etat.json avant le lancement du premier agent ; `livrer` et
// `confronter.mjs --variantes` la contrôlent.
const sceauRubrique = o["--rubrique"] ? { chemin: resolve(o["--rubrique"]), empreinte: empreinte(resolve(o["--rubrique"])), scelle_le: new Date().toISOString() } : null;
let etat = null;
if (travail && existsSync(join(travail, "trio-etat.json"))) {
  if (!reprise) refus(`un état du Trio existe déjà dans ${travail} : --reprendre pour le reprendre, --relancer <agent> pour relancer un agent, ou un autre --travail`);
  try { etat = JSON.parse(readFileSync(join(travail, "trio-etat.json"), "utf8")); } catch { refus("trio-etat.json illisible : un autre --travail est attendu"); }
  if (!etat || etat.version !== 2) refus(`l'état de --travail vient d'une autre version de trio.mjs (version ${etat && etat.version}), sans empreintes : la reprise exige un --travail neuf`);
  // Lot 2a (changement 6) : une reprise ne change pas l'objet de la demande. Trio-25 (C1) : l'objet se redit à chaque reprise ; une demande d'avant, d'objet non dit (non_dit), ne se reprend plus.
  if (etat.objet !== objet) refus(`la reprise porte l'objet ${objet}, le premier lancement l'objet ${etat.objet ?? "absent"} : une reprise ne change pas l'objet d'une demande ; ${OBJETS.includes(etat.objet) ? `reprendre avec --objet ${etat.objet}` : "cette demande n'a pas d'objet dit (lancée avant la 1.25) : un --travail neuf est attendu"}`);
  if (JSON.stringify(etat.signature) !== JSON.stringify(signature)) refus("l'état de --travail porte une autre demande (geste, entrée ou options) : la reprise exige la même commande");
  // V8 : la reprise compare des contenus, pas des chemins : une entrée ou une consigne réécrite au même chemin est une autre demande.
  if (!etat.empreintes || etat.empreintes.entree !== empreintes.entree) refus(`l'entrée a été modifiée depuis le premier lancement (${entree}, d'après l'empreinte de son contenu) : la reprise ne mêle pas deux entrées, un --travail neuf est attendu`);
  if (etat.empreintes.consigne !== empreintes.consigne) refus(`la consigne a été modifiée au même chemin depuis le premier lancement (${signature.consigne}, d'après son empreinte) : la reprise ne mêle pas deux consignes, un --travail neuf est attendu`);
  // Lot trio25-d (C11) : le fichier d'angles se compare par son contenu, comme la consigne ; l'attribution tirée au premier lancement reste dans l'état (jamais retirée à la reprise).
  if (anglesDemande && (!etat.empreintes || etat.empreintes.angles !== empreintes.angles)) refus(`le fichier d'angles a été modifié au même chemin depuis le premier lancement (${anglesDemande.fichier}, d'après l'empreinte de son contenu) : la reprise ne mêle pas deux fichiers d'angles, un --travail neuf est attendu`);
  // T2 : la réponse de Claude se compare par son contenu à celle que le premier lancement a scellée.
  if (sceauClaude) {
    if (!etat.reponse_claude || typeof etat.reponse_claude.empreinte !== "string") refus("l'état de --travail ne garde aucune empreinte de la réponse de Claude (premier lancement antérieur à son scellement) : la reprise exige un --travail neuf");
    if (etat.reponse_claude.empreinte !== sceauClaude.empreinte) refus(`la réponse de Claude a été modifiée depuis le premier lancement (${reponseClaude}, d'après l'empreinte gardée dans trio-etat.json le ${etat.reponse_claude.scelle_le}) : la reprise ne mêle pas deux réponses, un --travail neuf est attendu`);
  }
  // Trio25 (C17) : de même pour la rubrique : une reprise ne mêle pas deux rubriques.
  if (sceauRubrique) {
    if (!etat.rubrique || typeof etat.rubrique.empreinte !== "string") refus("l'état de --travail ne garde aucune rubrique scellée (premier lancement antérieur à son scellement) : la reprise exige un --travail neuf");
    if (etat.rubrique.empreinte !== sceauRubrique.empreinte) refus(`la rubrique a été modifiée depuis le premier lancement (${sceauRubrique.chemin}, d'après l'empreinte gardée dans trio-etat.json le ${etat.rubrique.scelle_le}) : la reprise ne mêle pas deux rubriques, un --travail neuf est attendu`);
  }
  const vivant = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
  for (const [a, t] of Object.entries(etat.taches)) if (t.etat === "en_cours" && t.pid && vivant(t.pid))
    refus(`la tâche ${a} tourne encore (PID ${t.pid}) : attends sa fin, ou arrête-la par ce PID, puis reprends`);
  // TF-3253 : l'annexe reste figée au commit du premier lancement, même si HEAD a bougé depuis : la reprise ne mêle pas deux annexes.
  if (annexe && etat.annexe_commit) annexe.commit = etat.annexe_commit;
} else if (reprise) refus(`aucun état du Trio à reprendre dans ${travail}`);

// V8 : une tâche finie se reprend telle quelle si sa sortie est intacte (empreinte) ; disparue, modifiée, ou nommée par --relancer, elle se relance.
const relancer = o["--relancer"] || null;
const finies = [], motifsReprise = {};
if (etat) for (const a of CIBLES) {
  const t = etat.taches[a];
  if (!t || t.etat !== "finie") continue;
  const f = join(travail, "sorties", `${a}.json`);
  if (a === relancer) motifsReprise[a] = "relance demandée par --relancer";
  else if (!existsSync(f)) motifsReprise[a] = "sortie de la tâche finie disparue de sorties/ : tâche relancée";
  else if (t.empreinte_sortie !== empreinte(f)) motifsReprise[a] = "sortie de la tâche finie modifiée depuis sa fin (empreinte) : tâche relancée";
  else {
    const change = livrableChange(a, t);   // T13 : le manifeste des livrables, après la sortie
    if (change) motifsReprise[a] = change; else { finies.push(a); delete t.motif_reprise; }
  }
}
if (relancer && !etatPoste.disponibles.includes(relancer)) refus(`--relancer ${relancer} : ${NOMS[relancer]} n'est pas prêt sur ce poste`);
let aLancer = CIBLES.filter((a) => !finies.includes(a) && etatPoste.disponibles.includes(a));
// V18 : avant de lancer, un agent sans dernier succès, ou au dernier succès de plus de 24 heures, passe par `etat --verifier` ; un agent
// non vérifié n'est pas lancé et Claude fait sa part. La sonde vise tous les agents installés : un agent sondé au passage suit sa sonde.
const nonVerifies = {};
const perime = (a) => {
  const s = etatPoste.agents && etatPoste.agents[a] && etatPoste.agents[a].dernier_succes;
  const t = typeof s === "string" ? Date.parse(s) : NaN;
  return !Number.isFinite(t) || Date.now() - t > FRAICHEUR_SUCCES_MS;
};
if (aLancer.some(perime)) {
  const { j: verifie, code: codeVerif } = lireEtatPoste(true);
  for (const a of aLancer) {
    const v = verifie && verifie.agents && verifie.agents[a] && verifie.agents[a].verifie;
    if (v ? v.ok === true : !perime(a)) continue;
    nonVerifies[a] = v && typeof v.motif === "string" && v.motif.trim() ? v.motif : `le lanceur n'a pas rendu la vérification de l'agent (etat --verifier, code ${codeVerif})`;
  }
  aLancer = aLancer.filter((a) => !nonVerifies[a]);
}
const sansAgent = (a) => (!CIBLES.includes(a)
  ? { verdict: "NON_DEMANDE", message: `${NOMS[a]} n'est pas demandé (--agent ${o["--agent"]}) : il n'est ni sondé ni lancé ; ce n'est pas une erreur.` }
  : nonVerifies[a]
  ? { verdict: "NON_VERIFIE", motif: nonVerifies[a], message: `${NOMS[a]} n'a pas passé la vérification de son abonnement (etat --verifier) : il n'est pas lancé, Claude fait sa part. Le motif de la sonde se dit au porteur ; ce n'est pas un échec du geste.` }
  : { verdict: "ABSENT", message: `${NOMS[a]} n'est pas configuré sur ce poste : Claude fait sa part. Ce n'est pas une erreur.` });
if (!finies.length && !aLancer.length) {
  fin("CLAUDE_SEUL", { objet: etat && etat.objet ? etat.objet : objet, ...(o["--agent"] ? { agent_demande: o["--agent"] } : {}), ...(annexe ? { annexe } : {}), agents: Object.fromEntries(AGENTS.map((a) => [a, sansAgent(a)])), croisement: null, annonce,
    consigne: Object.keys(nonVerifies).length
      ? "Aucun agent n'est à la fois prêt et vérifié sur ce poste : Claude fait le geste seul. Le motif de chaque agent non vérifié est dans agents ; ce n'est pas un échec du geste."
      : "Aucun agent n'est prêt sur ce poste : Claude fait le geste seul. Ce n'est pas une erreur, ne le signale pas comme tel." }, 0);
}
// V21 : une copie d'agent ne s'efface que si le Trio l'a créée ; un dossier au nom d'un agent que l'état ne connaît pas est refusé.
if (travail) for (const a of aLancer) if (existsSync(join(travail, a)) && !(etat && etat.taches[a] && etat.taches[a].copie))
  refus(`${join(travail, a)} existe et l'état du Trio ne dit pas l'avoir créé : rien n'y est effacé, un autre --travail est attendu`);
if (!travail) travail = mkdtempSync(join(tmpdir(), "trio-"));
mkdirSync(join(travail, "sorties"), { recursive: true });
// V7 : le chemin du dossier de travail se dit dès sa création : une commande interrompue a déjà nommé l'état à reprendre.
process.stderr.write(`trio : dossier de travail ${travail}\n`);
// V25 : l'identifiant de la demande se tire une fois et se garde : une reprise le conserve, le journal du lanceur le recopie.
// Lot 1 du challenge ISTO : l'objet de la demande se garde avec elle ; `trio.mjs clore` le lit pour la ligne du journal d'arbitrage.
const demandeNeuve = !etat;   // trio25 (C4) : une demande neuve du porteur se note au fichier des demandes, plus bas
if (!etat) etat = { version: 2, signature, empreintes, demande: randomBytes(6).toString("hex"), objet, debut: new Date().toISOString(), taches: {}, ...(annexe ? { annexe_commit: annexe.commit } : {}), ...(sceauClaude ? { reponse_claude: sceauClaude } : {}), ...(sceauRubrique ? { rubrique: sceauRubrique } : {}),
  // Lot trio25-d (C11) : l'attribution des angles se tire une fois, ici, et se garde : une reprise ou une relance la reprend de l'état, jamais d'un nouveau tirage.
  ...(anglesDemande ? { angles: tirerAngles(anglesDemande, tiersDemandes, empreintes.angles) } : {}) };
const objetDemande = OBJETS_JOURNAL.includes(etat.objet) ? etat.objet : objet;
// Lot trio25-d (C11) : la consigne de chaque tiers = celle de la demande, puis son angle ; un fichier par tiers sous <travail>/consignes/, écrit à chaque lancement d'après l'état
// (l'empreinte du fichier d'angles et celle de la consigne sont contrôlées plus haut : une reprise réécrit les mêmes textes). La consigne d'origine n'est pas touchée.
const consigneParAgent = {};
if (etat.angles && anglesDemande) {
  mkdirSync(join(travail, "consignes"), { recursive: true });
  const consigneBase = readFileSync(resolve(o["--consigne"]), "utf8").trimEnd();
  for (const a of AGENTS) {
    const x = etat.angles.attribution[a], angle = x && anglesDemande.liste[x.numero - 1];
    if (!angle || angle.id !== x.id) continue;
    consigneParAgent[a] = join(travail, "consignes", `${a}.md`);
    writeFileSync(consigneParAgent[a], `${consigneBase}\n\n## Angle de ta relecture\n\n${angle.texte}\n\nCet angle oriente ta relecture : porte-y ton effort d'abord. Le format de réponse demandé plus haut ne change pas.\n`);
  }
}
for (const a of aLancer) {
  const p = etat.taches[a] || {};
  // T8 : --relancer remet le compteur de relances de l'agent nommé à 0 : relancé à la main, il garde sa relance automatique.
  etat.taches[a] = { etat: "a_faire", essais: p.essais || 0, relances: a === relancer ? 0 : p.relances || 0, ...(p.copie ? { copie: p.copie } : {}), ...(motifsReprise[a] ? { motif_reprise: motifsReprise[a] } : {}) };
}
const fichierEtat = join(travail, "trio-etat.json");
// L'état s'écrit à côté puis se renomme : une interruption ne laisse jamais un état à moitié écrit. Un renommage refusé (fichier ouvert
// par un lecteur sous Windows) se rejoue, puis l'état s'écrit en place.
const ecrireEtat = () => {
  const t = fichierEtat + ".tmp", texte = JSON.stringify(etat, null, 1) + "\n";
  writeFileSync(t, texte);
  for (let essai = 0; essai < 3; essai++) { try { renameSync(t, fichierEtat); return; } catch { /* rejoué */ } }
  writeFileSync(fichierEtat, texte); rmSync(t, { force: true });
};
ecrireEtat();
// trio25 (C4, STR-3) : une demande neuve du porteur se note au fichier des demandes (demande → dossier de travail), que le refus des relectures ouvertes lit pour nommer leur
// dossier ; coupé avec les journaux (AGENT_TIERS_JOURNAL=0), et une écriture qui échoue ne change rien au geste.
if (demandeNeuve && objetDemande === "porteur" && process.env.AGENT_TIERS_JOURNAL !== "0") {
  try { mkdirSync(dirname(fichierDemandes()), { recursive: true }); appendFileSync(fichierDemandes(), JSON.stringify({ ts: etat.debut, demande: etat.demande, geste, objet: objetDemande, travail }) + "\n"); }
  catch { /* le refus dira « dossier de travail non relevé » et donnera abandonner --demande */ }
}

/** Copie l'entrée sans `.git` (dossier ou fichier d'un arbre lié), sans `.env` ni `.env.*`, sans lien symbolique ; rend les comptes. */
function copier(src, dst, exclus = { git: 0, env: 0, liens: 0 }) {
  mkdirSync(dst, { recursive: true });
  for (const e of readdirSync(src, { withFileTypes: true })) {
    const s = join(src, e.name), d = join(dst, e.name);
    if (e.name === ".git") { exclus.git++; continue; }
    if (e.isSymbolicLink()) { exclus.liens++; continue; }
    if (e.isDirectory()) copier(s, d, exclus);
    else if (e.isFile()) { if (/^\.env(\..*)?$/i.test(e.name)) { exclus.env++; continue; } copyFileSync(s, d); }
  }
  return exclus;
}
/** L'absence de fichier d'environnement se vérifie après la copie : un fichier trouvé se supprime sans être lu ; rend leur nombre. */
function retirerEnv(d) {
  let n = 0;
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) n += retirerEnv(p);
    else if (/^\.env(\..*)?$/i.test(e.name)) { rmSync(p, { force: true }); n++; }
  }
  return n;
}
const passage = [];
if (o["--consigne"]) passage.push("--consigne", resolve(o["--consigne"]));
if (o["--prompt"]) passage.push("--prompt", o["--prompt"]);
if (o["--nom"]) passage.push("--nom", o["--nom"]);
if (o["--json"]) passage.push("--json");
if (o["--livrables"]) passage.push("--livrables", o["--livrables"]);
if (o["--variantes"]) passage.push("--variantes", o["--variantes"]);   // lot 2a (changement 11) : le lanceur dérive les mêmes noms attendus
if (o["--pseudonymes"]) passage.push("--pseudonymes", resolve(o["--pseudonymes"]));
if (o["--correspondance"]) passage.push("--correspondance", resolve(o["--correspondance"]));
// TF-3256 : le fichier des constats de l'oracle des secrets acceptés, relayé tel quel aux 2 lanceurs (chacun juge sa copie du dossier).
if (o["--secrets-acceptes"]) passage.push("--secrets-acceptes", resolve(o["--secrets-acceptes"]));
// TF-3253 : le dépôt de l'annexe, le commit résolu (ou repris de l'état) et chaque motif, tels quels ; la réponse de Claude ne part jamais au lanceur.
if (annexe) { passage.push("--annexe", annexe.depot, "--commit", annexe.commit); for (const m of annexe.exclure) passage.push("--exclure", m); }
// V3 (interface 4) : --modele et --effort passent tels quels, le lanceur les valide ; --delai aussi, sauf à la relance d'un délai atteint.
if (o["--modele"]) passage.push("--modele", o["--modele"]);
if (o["--effort"]) passage.push("--effort", o["--effort"]);
// Trio-25 (C1) : l'objet de la demande passe au lanceur en argument (--objet y est obligatoire) ; l'objet gardé dans l'état prime, pour qu'une reprise ne le change pas.
passage.push("--objet", objetDemande);
/** Lot trio25-d (C11) : les arguments d'un agent = `passage`, avec sa consigne à angle à la place de celle de la demande (la liste change quand --base-scellee s'y ajoute : calculée à l'appel). */
const passageDe = (agent) => { const i = passage.indexOf("--consigne"); return consigneParAgent[agent] && i >= 0 ? [...passage.slice(0, i + 1), consigneParAgent[agent], ...passage.slice(i + 2)] : passage; };

/** Lance le lanceur pour un essai ; `delaiRelance` (V7) remplace --delai. V25 (interface 5) : la demande et l'essai passent par l'environnement ; Trio-25 (C3) :
 *  le parcours aussi (« trio.mjs <demande> »), que le journal du lanceur recopie : un geste sans lui est « hors parcours ». */
function lancerAgent(agent, dossierAgent, essai, delaiRelance) {
  const delai = delaiRelance ? String(delaiRelance) : o["--delai"] || null;
  return new Promise((rendre) => {
    let fini = false;
    const finir = (s) => { if (!fini) { fini = true; rendre(s); } };
    // Lot trio25-d (C11) : l'angle du tiers (son identifiant) passe par AGENT_TIERS_ANGLE, que le journal des gestes du lanceur recopie ; sans --angles, la variable n'est pas posée.
    const angleDe = etat.angles && etat.angles.attribution[agent] && consigneParAgent[agent] ? { AGENT_TIERS_ANGLE: etat.angles.attribution[agent].id } : {};
    const p = spawn(process.execPath, [LANCEUR, geste, "--agent", agent, "--dossier", dossierAgent, ...passageDe(agent), ...(delai ? ["--delai", delai] : [])],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, AGENT_TIERS_DEMANDE: etat.demande, AGENT_TIERS_ESSAI: String(essai), AGENT_TIERS_PARCOURS: `trio.mjs ${etat.demande}`, ...angleDe } });
    etat.taches[agent].pid = p.pid; ecrireEtat();
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", (e) => finir({ verdict: "FAIL", motif: `lancement du lanceur impossible : ${e.message}`, code_sortie: null }));
    p.on("close", (code) => {
      let j = null; try { j = JSON.parse(out); } catch { /* jugé ci-dessous */ }
      finir(j && j.verdict ? { ...j, code_sortie: code } : { verdict: "FAIL", motif: `sortie du lanceur illisible (code ${code})`, erreur: err.slice(-1500), code_sortie: code });
    });
  });
}

/** V7 (interface 3) : la relance unique se décide sur les champs du lanceur, jamais sur un contrôle refait ici ; rend { motif, delai } ou null.
 *  Un FAIL au délai se relance à délai doublé ; un PARTIEL au délai garde ses livrables (TF-2856), la relance effacerait la copie. Une clé
 *  `erreur` dans le JSON ne relance rien : seul `aveu_erreur`, posé par le lanceur sur un FAIL d'aveu, le fait.
 *  T8 (revue 20261217a) : une relecture dont le JSON est illisible (statut « json illisible ») ou dont l'enveloppe d'Antigravity est en erreur de
 *  protocole (statut « erreur de protocole ») se relance une fois, comme le prescrit la table des verdicts de SKILL.md. */
function motifRelance(s) {
  if (!s || typeof s !== "object") return null;
  const delaiS = Number(s.delai_s);
  if (s.verdict === "FAIL" && s.delai_atteint === true && delaiS > 0) return { motif: `délai atteint à ${delaiS} s (delai_atteint du lanceur) : relancé une fois à ${2 * delaiS} s`, delai: 2 * delaiS };
  if (geste === "relire" && s.verdict === "PARTIEL" && s.preuve_lecture && s.preuve_lecture.ok === false) return { motif: "PARTIEL sans preuve de lecture (preuve_lecture.ok faux du lanceur) : relancé une fois" };
  if (s.verdict === "FAIL" && s.aveu_erreur === true) return { motif: "FAIL d'aveu d'erreur (aveu_erreur du lanceur) : relancé une fois" };
  if (geste === "relire" && s.verdict === "FAIL" && s.statut === "json illisible") return { motif: "JSON illisible (statut « json illisible » du lanceur) : relancé une fois" };
  if (geste === "relire" && s.verdict === "FAIL" && s.statut === "erreur de protocole") return { motif: "erreur de protocole de l'enveloppe (statut « erreur de protocole » du lanceur) : relancé une fois" };
  return null;
}

/** V1 : les livrables d'un agent sont l'union de `fichiers_ecrits`, des noms de --livrables et de --nom, présents et non vides dans sa copie.
 *  Chaque copie se vérifie par son empreinte avant que la copie de l'agent puisse s'effacer ; une copie non vérifiée se nomme.
 *  T13 (revue 20261217a) : un fichier resté identique à celui de l'entrée n'est pas un livrable et ne ressort jamais (`inchanges`) ; un geste en FAIL
 *  ne ressort que les fichiers que le contrôle des livrables du lanceur a admis (son champ `livrables`, absent d'un FAIL ordinaire : aucun) ;
 *  le manifeste rend l'empreinte de chaque fichier ressorti, pour que la reprise contrôle les livrables et pas seulement la sortie. */
function sauverLivrables(agent, s) {
  const dossierAgent = join(travail, agent), noms = new Set(), sortis = [], nonVerifiees = [], inchanges = [], manifeste = {}, nonRessortis = [];
  const ajouter = (f) => { if (typeof f !== "string") return; const n = f.trim().replace(/\\/g, "/").replace(/^(\.\/)+/, ""); if (n) noms.add(n); };
  if (s.verdict === "FAIL") { for (const f of Array.isArray(s.livrables) ? s.livrables : []) ajouter(f); }
  else {
    for (const f of Array.isArray(s.fichiers_ecrits) ? s.fichiers_ecrits : []) ajouter(f);
    for (const f of livrablesAttendus) ajouter(f);
    if (o["--nom"]) ajouter(o["--nom"]);
  }
  // Lot 2a du challenge ISTO (STR-2, changement 9) : avec --livrables, seuls les fichiers nommés (ou leurs variantes) ressortent ; la liste autorisée s'applique
  // avant le contrôle et la copie, et les autres fichiers écrits se listent (`fichiers_non_ressortis`), jamais copiés.
  if (livrablesAttendus.length) for (const f of [...noms]) if (!livrablesAttendus.includes(f)) { noms.delete(f); nonRessortis.push(f); }
  for (const f of noms) {
    const src = join(dossierAgent, ...f.split("/"));
    if (!dedans(src, dossierAgent)) continue;   // un nom qui sort de la copie n'est pas un livrable
    let st = null; try { st = statSync(src); } catch { /* absent */ }
    if (!st || !st.isFile() || st.size === 0) continue;
    let identique = false;
    try { const ent = join(entree, ...f.split("/")); identique = statSync(ent).isFile() && empreinte(ent) === empreinte(src); } catch { /* absent de l'entrée : un fichier neuf */ }
    if (identique) { inchanges.push(f); continue; }
    const dst = join(travail, "livrables", agent, ...f.split("/"));
    try {
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(src, dst);
      const sha = empreinte(dst);
      if (sha !== empreinte(src)) throw new Error("empreinte différente");
      sortis.push(`livrables/${agent}/${f}`); manifeste[f] = sha;
    } catch { nonVerifiees.push(f); }
  }
  return { sortis, nonVerifiees, inchanges, manifeste, nonRessortis };
}
/** T13 : à la reprise d'une tâche finie, chaque livrable de son manifeste se retrouve sous livrables/<agent>/ avec la même empreinte ; rend le motif
 *  de relance du premier qui a changé ou disparu, ou null. Un état écrit avant le manifeste n'en porte pas : rien à contrôler (non jugé). */
function livrableChange(agent, t) {
  const m = t.manifeste && t.manifeste.livrables;
  if (!m || typeof m !== "object") return null;
  const base = join(travail, "livrables", agent);
  for (const [f, sha] of Object.entries(m)) {
    const p = join(base, ...f.split("/"));
    if (!dedans(p, base)) return `livrable ${f} hors de livrables/${agent}/ dans le manifeste : tâche relancée`;
    let st = null; try { st = statSync(p); } catch { /* disparu */ }
    if (!st || !st.isFile()) return `livrable ${f} disparu de livrables/${agent}/ depuis la fin de la tâche : tâche relancée`;
    if (empreinte(p) !== sha) return `livrable ${f} modifié depuis la fin de la tâche (empreinte du manifeste) : tâche relancée`;
  }
  return null;
}

// V21 : les copies que cette exécution crée, les seules qu'elle efface à la fin.
const copiesCreees = new Set();
async function tache(agent) {
  const t = etat.taches[agent], dossierAgent = join(travail, agent);
  let delaiRelance = null;
  for (;;) {
    // La copie précédente de cette tâche (cet essai-ci, ou une exécution reprise dont l'état la note) cède la place à une copie neuve ;
    // la copie se note dans l'état avant de commencer, pour qu'une interruption en pleine copie la laisse reconnaissable.
    rmSync(dossierAgent, { recursive: true, force: true });
    t.copie = { git: 0, env: 0, liens: 0 }; copiesCreees.add(agent); ecrireEtat();
    if (entree) copier(entree, dossierAgent, t.copie); else mkdirSync(dossierAgent, { recursive: true });   // T23 : image sans entrée, un dossier vide
    t.copie.env += retirerEnv(dossierAgent);
    t.etat = "en_cours"; t.essais += 1; t.debut = new Date().toISOString(); ecrireEtat();
    const s = await lancerAgent(agent, dossierAgent, t.essais, delaiRelance);
    writeFileSync(join(travail, "sorties", `${agent}-essai${t.essais}.json`), JSON.stringify(s, null, 1) + "\n");
    const r = motifRelance(s);
    if (r && t.relances < 1) { t.relances = 1; t.motif_relance = r.motif; if (r.delai) delaiRelance = r.delai; delete t.pid; ecrireEtat(); continue; }
    const texte = JSON.stringify(s, null, 1) + "\n";
    writeFileSync(join(travail, "sorties", `${agent}.json`), texte);
    t.empreinte_sortie = createHash("sha256").update(texte).digest("hex");
    const l = sauverLivrables(agent, s);
    t.livrables = l.sortis; t.copies_non_verifiees = l.nonVerifiees;
    // T13 : le manifeste d'empreintes de l'essai gardé, et les fichiers rendus identiques à l'entrée, qui ne sont pas ressortis.
    t.manifeste = { essai: t.essais, livrables: l.manifeste };
    if (l.inchanges.length) t.livrables_inchanges = l.inchanges; else delete t.livrables_inchanges;
    if (l.nonRessortis.length) t.fichiers_non_ressortis = l.nonRessortis; else delete t.fichiers_non_ressortis;   // lot 2a (changement 9)
    t.etat = "finie"; t.verdict = s.verdict; t.fin = new Date().toISOString(); delete t.pid; ecrireEtat();
    return s;
  }
}

// T16 (lot trio-l2g, revue 20261217a) : les contrôles avant envoi (porte des noms, oracle des secrets) se jouent UNE fois pour les 2 agents, pas une fois chacun et
// de nouveau à chaque relance. Quand 2 agents partent, la commande joue un seul `--a-blanc` du lanceur sur une copie jetable de l'entrée (la même copie que celle des
// agents : sans `.git`, sans `.env`) avec les options de la demande ; si le lanceur rend A_BLANC, son empreinte (`empreinte_base`) et ses 2 verdicts s'écrivent dans
// <travail>/base-scellee.json, passé aux lanceurs par --base-scellee. Chaque lanceur recalcule l'empreinte de ce qu'il voit et ne reprend les verdicts que si elle
// concorde (agent-tiers.mjs) ; un à blanc refusé ne scelle rien et chaque lanceur joue ses contrôles seul, comme avant. Un seul agent : rien à partager, aucun à blanc.
// L'extraction de l'annexe reste jouée par chaque lanceur, qui la pose dans la copie de son agent.
let baseScellee = null;
// Lot 1 du challenge ISTO (1.20.0, contrainte « aucun nom de client chez un tiers ») : un à blanc NON_VERIFIE dit que la porte des noms n'a rien pu juger ; le lanceur
// n'enverrait rien. Les 2 agents se traitent alors comme des agents non vérifiés : aucun n'est lancé, Claude fait le geste seul.
let porteNonVerifiee = null;
if (aLancer.length >= 2) {
  const baseControles = join(travail, "base-controles"), fichierBase = join(travail, "base-scellee.json");
  rmSync(baseControles, { recursive: true, force: true });
  process.stderr.write("trio : contrôles avant envoi joués une fois, sur une base scellée\n");
  // Fusion du second lot : `image` se lance sans entrée (T23) ; la base des contrôles est alors un dossier vide, comme la copie de chaque agent.
  if (entree) { copier(entree, baseControles); retirerEnv(baseControles); } else mkdirSync(baseControles, { recursive: true });
  const rb = spawnSync(process.execPath, [LANCEUR, geste, "--agent", aLancer[0], "--dossier", baseControles, ...passageDe(aLancer[0]), "--a-blanc"], { encoding: "utf8", timeout: 900000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  rmSync(baseControles, { recursive: true, force: true });
  let jb = null; try { jb = JSON.parse(rb.stdout); } catch { /* jugé ci-dessous : rien ne se scelle */ }
  if (jb && jb.verdict === "NON_VERIFIE") porteNonVerifiee = jb;
  const objet = (x) => x && typeof x === "object" && !Array.isArray(x);
  if (jb && jb.verdict === "A_BLANC" && /^[0-9a-f]{64}$/.test(jb.empreinte_base || "") && objet(jb.controle_noms) && objet(jb.controle_secrets)) {
    writeFileSync(fichierBase, JSON.stringify({ version: 1, empreinte: jb.empreinte_base, scelle_le: new Date().toISOString(), controle_noms: jb.controle_noms, controle_secrets: jb.controle_secrets }, null, 1) + "\n");
    passage.push("--base-scellee", fichierBase);
    baseScellee = { scellee: true, empreinte: jb.empreinte_base };
  } else baseScellee = { scellee: false, verdict: jb && typeof jb.verdict === "string" ? jb.verdict : "ILLISIBLE" };
}

const resultats = {};
for (const a of finies) resultats[a] = JSON.parse(readFileSync(join(travail, "sorties", `${a}.json`), "utf8"));
if (porteNonVerifiee) {
  const motifPorte = typeof porteNonVerifiee.motif === "string" && porteNonVerifiee.motif.trim() ? porteNonVerifiee.motif
    : porteNonVerifiee.controle_noms && porteNonVerifiee.controle_noms.motif ? porteNonVerifiee.controle_noms.motif : "porte des noms non vérifiée (à blanc du lanceur)";
  for (const a of aLancer) resultats[a] = { verdict: "NON_VERIFIE", motif: motifPorte,
    message: `${NOMS[a]} n'a rien reçu : la porte des noms n'a rien pu juger avant l'envoi (${motifPorte}). Claude fait le geste seul ; ce n'est pas un échec du geste.` };
  aLancer = [];
}
const lances = await Promise.all(aLancer.map((a) => tache(a)));
aLancer.forEach((a, i) => { resultats[a] = lances[i]; });
// V21 et V1 : seules les copies créées par cette exécution s'effacent, et seulement quand chacun de leurs livrables est copié et vérifié.
if (!o["--garder"]) for (const a of copiesCreees) if (!(etat.taches[a].copies_non_verifiees || []).length) rmSync(join(travail, a), { recursive: true, force: true });
for (const a of AGENTS) if (!resultats[a]) resultats[a] = sansAgent(a);

// Lot 2a du challenge ISTO (STR-2, changement 11, incident RT-68) : le compte de la conception, {attendu, livre} par agent lancé et pour la demande, Claude compris
// avec --livrables-claude. Un agent livre ce qui est ressorti sous livrables/<agent>/ parmi les noms attendus ; Claude, ce que son dossier porte, présent et non vide.
// Sans --livrables, rien n'est attendu (null) et le compte dit ce qui est livré. Un compte court de la demande rend PARTIEL (plus bas).
const comptes = {};
let compteDemande = null;
if (geste === "concevoir") {
  const attendu = livrablesAttendus.length ? livrablesAttendus.length : null;
  for (const a of AGENTS.filter((x) => !SANS_RETOUR.includes(resultats[x].verdict))) {
    const sortis = ((etat.taches[a] && etat.taches[a].livrables) || []).map((f) => f.slice(`livrables/${a}/`.length));
    comptes[a] = { attendu, livre: attendu === null ? sortis.length : livrablesAttendus.filter((f) => sortis.includes(f)).length };
  }
  if (o["--livrables-claude"]) {
    const d = resolve(o["--livrables-claude"]);
    const present = (f) => { try { const st = statSync(join(d, ...f.split("/"))); return st.isFile() && st.size > 0; } catch { return false; } };
    const lister = (x, rel = "") => readdirSync(x, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lister(join(x, e.name), `${rel}${e.name}/`) : e.isFile() ? [`${rel}${e.name}`] : []));
    comptes.claude = { attendu, livre: attendu === null ? lister(d).filter(present).length : livrablesAttendus.filter(present).length };
  }
  const membres = Object.values(comptes);
  if (membres.length) compteDemande = { attendu: membres.every((c) => c.attendu !== null) ? membres.reduce((n, c) => n + c.attendu, 0) : null, livre: membres.reduce((n, c) => n + c.livre, 0), ...(comptes.claude ? { claude: comptes.claude } : {}) };
}

// Ce que Claude lit avant d'avoir confronté : des verdicts et des comptes, jamais le texte d'un constat. V7 : motif, statut, avertissement et
// alerte_noms du lanceur passent tels quels ; sans motif, la fin de `erreur` dit la cause (un délai d'Antigravity n'était que là).
// T4 (revue 20261217a) : rien de ce que Claude lit avant l'arbitrage ne nomme un modèle. Les textes que le lanceur a écrits (motif, message, avertissement,
// alerte des noms, fin de la sortie d'erreur) passent par `masquerTiers` de confronter.mjs, noms de modèle et d'agent des tiers retirés (jamais « Claude » : le lanceur lui parle) ; le modèle et les comptes d'extraits de chaque
// agent ne sortent plus ici : ils vont au fichier de révélation (revelation-trio.json), à lire après l'arbitrage. Les clés `codex` et `antigravity`, les chemins
// (`sortie`, `dossier_garde`) et les verdicts restent : ils servent à relancer et à confronter, et n'attribuent aucun constat.
const masque = (x) => (typeof x === "string" ? masquerTiers(x) : x);
// R3 (lot trio-l2g) : le forfait de délai (T5) et les exclusions du dépôt (T7) que le lanceur pose dans `annexe`, relayés par agent ; les textes passent
// par le masque comme le reste (un motif peut nommer un dossier d'agent).
const masqueProfond = (x) => (typeof x === "string" ? masquerTiers(x) : Array.isArray(x) ? x.map(masqueProfond) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, masqueProfond(v)])) : x);
const reglagesAnnexe = (s) => {
  const a = s && s.annexe && typeof s.annexe === "object" ? s.annexe : null;
  if (!a || (!("forfait_delai_s" in a) && !("exclusions_depot" in a))) return null;
  return { ...("forfait_delai_s" in a ? { forfait_delai_s: a.forfait_delai_s } : {}), ...("exclusions_depot" in a ? { exclusions_depot: masqueProfond(a.exclusions_depot) } : {}) };
};
const resume = (a) => {
  const s = resultats[a], t = etat.taches[a] || {};
  if (s.verdict === "ABSENT") return { verdict: "ABSENT", message: masque(s.message) };
  if (s.verdict === "NON_VERIFIE") return { verdict: "NON_VERIFIE", motif: masque(s.motif), message: masque(s.message) };
  const motif = typeof s.motif === "string" && s.motif.trim() ? masquerTiers(s.motif) : null;
  const erreur = typeof s.erreur === "string" ? masquerTiers(s.erreur.trim()) : "";
  const nonVerifiees = t.copies_non_verifiees || [];
  return { verdict: s.verdict, statut: masque(s.statut ?? null), motif, ...(motif === null && erreur && s.verdict !== "PASS" ? { erreur_fin: erreur.slice(-300) } : {}),
    ...(s.message ? { message: masque(s.message) } : {}), ...(s.avertissement ? { avertissement: masque(s.avertissement) } : {}), ...(s.alerte_noms ? { alerte_noms: masque(s.alerte_noms) } : {}),
    duree_s: s.duree_s ?? null, essais: t.essais ?? null, relance: masque(t.motif_relance || null), ...(t.motif_reprise ? { reprise: masque(t.motif_reprise) } : {}),
    sortie: `sorties/${a}.json`, livrables: t.livrables || [], ...((t.livrables_inchanges || []).length ? { livrables_inchanges: t.livrables_inchanges } : {}), ...(reglagesAnnexe(s) ? { reglages_annexe: reglagesAnnexe(s) } : {}),
    ...(nonVerifiees.length ? { copies_non_verifiees: nonVerifiees, dossier_garde: join(travail, a) } : {}), fichiers_ecrits: (s.fichiers_ecrits || []).length,
    controle_noms: s.controle_noms ? s.controle_noms.verdict : null, controle_secrets: s.controle_secrets ? s.controle_secrets.verdict : null,
    // Lot 2a du challenge ISTO : le compte (changement 11), les fichiers écrits hors de --livrables, non ressortis et nommés par l'agent, donc masqués (changement 9),
    // le verdict des oracles de design (changement 8) et les fichiers que le lanceur a retirés de la copie envoyée (changement 13, des chemins de l'entrée).
    ...(comptes[a] ? { compte: comptes[a] } : {}), ...((t.fichiers_non_ressortis || []).length ? { fichiers_non_ressortis: t.fichiers_non_ressortis.map((f) => masquerTiers(f, "[masqué]", { strict: true })) } : {}),
    ...(typeof s.oracles_design_verdict === "string" ? { oracles_design_verdict: s.oracles_design_verdict } : {}),
    ...(Array.isArray(s.retires_non_verifies) && s.retires_non_verifies.length ? { retires_non_verifies: s.retires_non_verifies } : {}) };
};
// T4 : ce qui désigne un agent par un nombre ou un nom de modèle, écrit à part, à lire APRÈS l'arbitrage (comme `revelation` de confronter.mjs).
const constatsParAgent = {};
const comptesDeRevelation = () => Object.fromEntries(AGENTS.filter((a) => !SANS_RETOUR.includes(resultats[a].verdict)).map((a) => {
  const s = resultats[a], ce = s.controle_extraits;
  return [a, { modele: s.modele ?? null, ...(a in constatsParAgent ? { constats: constatsParAgent[a] } : {}),
    // Lot trio25-d (C11) : l'angle de chaque tiers ({ numero, id }) se lit ici, après l'arbitrage, comme son modèle et ses comptes.
    ...(etat.angles && etat.angles.attribution[a] ? { angle: etat.angles.attribution[a] } : {}),
    controle_extraits: ce ? { total: ce.total ?? null, verifies: ce.verifies ?? null, introuvables: (ce.introuvables || []).length, non_verifiables: (ce.non_verifiables || []).length } : null }];
}));
let croisement = null;
const rendus = AGENTS.filter((a) => !SANS_RETOUR.includes(resultats[a].verdict));
if (geste === "relire" && o["--json"]) {
  // V13 : seules les sorties en PASS ou PARTIEL comptent ; V9 (interface 9) : des totaux, jamais un compte par agent nommé avant l'arbitrage.
  const parSource = rendus.filter((a) => ["PASS", "PARTIEL"].includes(resultats[a].verdict) && resultats[a].json && typeof resultats[a].json === "object")
    // T11 (revue 20261217a) : le croisement suit la règle de la matrice de confronter.mjs : un accord ne se compte qu'entre extraits vérifiés, d'après le contrôle du lanceur.
    .map((a) => ({ source: a, constats: extraireConstats(resultats[a].json).map((c) => ({ ...c, etat_extrait: etatExtrait(c, resultats[a].controle_extraits || null) })) }));
  for (const p of parSource) constatsParAgent[p.source] = p.constats.length;
  const m = matrice(regrouper(parSource), parSource.map((p) => p.source));
  croisement = { vu_par_1: m.vu_par_1, vu_par_2: m.vu_par_2, constats_total: parSource.reduce((n, p) => n + p.constats.length, 0), sources: parSource.length };
} else if (geste !== "relire") croisement = { livrables: Object.fromEntries(rendus.map((a) => [a, (etat.taches[a] && etat.taches[a].livrables) || []])) };

// T4 : le fichier de révélation des comptes par agent, écrit dans le dossier de travail ; la sortie le nomme, sans en recopier un chiffre.
let revelationTrio = null;
if (rendus.length) {
  revelationTrio = join(travail, "revelation-trio.json");
  writeFileSync(revelationTrio, JSON.stringify({ role: "Comptes et modèle de chaque agent, à lire APRÈS l'arbitrage : les lire avant désigne l'auteur des constats de chaque étiquette.", agents: comptesDeRevelation() }, null, 1) + "\n");
}

const verdicts = rendus.map((a) => resultats[a].verdict);
const verdictAgents = !verdicts.length ? "CLAUDE_SEUL" : verdicts.includes("REFUS") ? "REFUS" : verdicts.every((v) => v === "PASS") ? "PASS" : verdicts.every((v) => v === "FAIL") ? "FAIL" : "PARTIEL";
// Lot 2a (STR-2, changement 11) : une conception dont le compte de la demande est court (un agent, ou Claude avec --livrables-claude, sous le compte attendu) rend PARTIEL.
const compteCourt = !!(compteDemande && compteDemande.attendu !== null && compteDemande.livre < compteDemande.attendu);
const verdict = verdictAgents === "PASS" && compteCourt ? "PARTIEL" : verdictAgents;
const code = { CLAUDE_SEUL: 0, PASS: 0, FAIL: 1, REFUS: 2, PARTIEL: 4 }[verdict];
// Un refus de la porte des noms se soigne par --pseudonymes (depuis la 1.20.0, une porte non vérifiée n'est plus un refus : NON_VERIFIE, rien n'est parti).
const remede = verdict === "REFUS" && rendus.some((a) => resultats[a].controle_noms && resultats[a].controle_noms.verdict === "REFUS") && !o["--pseudonymes"]
  ? "la porte des noms a refusé l'envoi : relance avec --pseudonymes <table « nom réel => nom d'emprunt »> (remède par défaut), sur un --travail neuf" : null;
// La commande de confrontation se donne entière : chemin absolu du script, --dossier vers l'entrée, les seules sources qui ont rendu une sortie.
const entreGuillemets = (p) => `"${p}"`;
// T2 : avec --reponse-claude, le chemin de la réponse et l'état du Trio sont préremplis, et confronter.mjs refuse une réponse dont l'empreinte a changé.
// T3 : la commande est complète : --correspondance et l'annexe (dépôt et commit résolu) comme le lancement, les 3 fichiers de sortie sous le dossier de travail ;
// il ne reste d'emplacement à remplir que la réponse de Claude, quand le lancement ne l'a pas reçue.
// Lot 1 du challenge ISTO (STR-3) : la commande s'écrit d'une liste d'options [option, valeur, entre guillemets], que la confrontation enchaînée joue telle quelle.
const tableauArbitrage = join(travail, "arbitrage-tableau.md"), detailsArbitrage = join(travail, "arbitrage-details.md"), sortieConfrontation = join(travail, "confrontation.json");
// TF-3314 (C12) : la consigne de l'arbitre neuf, que la confrontation écrit, et l'avis que la session y enregistre, la réponse de l'arbitre telle quelle.
const consigneArbitre = join(travail, "consigne-arbitre.md"), avisArbitre = join(travail, "avis-arbitre.md");
const optionsConfronter = [["--claude", sceauClaude ? sceauClaude.chemin : null],
  ...rendus.filter((a) => existsSync(join(travail, "sorties", `${a}.json`))).map((a) => [`--${a}`, join(travail, "sorties", `${a}.json`)]),
  ["--dossier", entree], ...(o["--correspondance"] ? [["--correspondance", resolve(o["--correspondance"])]] : []),
  // R2 : les motifs --exclure du lancement, relayés tels quels : la confrontation écarte des « vérifiés » un extrait de Claude sur un fichier que les tiers n'ont pas reçu.
  ...(annexe ? [["--annexe", annexe.depot], ["--commit", annexe.commit, false], ...annexe.exclure.map((m) => ["--exclure", m])] : []), ...(sceauClaude ? [["--etat", fichierEtat]] : []),
  ["--md", tableauArbitrage], ["--details", detailsArbitrage], ["--sortie", sortieConfrontation], ["--consigne-arbitre", consigneArbitre],
  // Lot trio-phases (suite 2) : les sources jointes à la consigne de l'arbitre neuf, relayées telles quelles.
  ...(o["--demande-arbitre"] ? [["--demande-arbitre", o["--demande-arbitre"]]] : []), ...(o["--source-arbitre"] || []).map((f) => ["--source-arbitre", f])];
const commandeConfronter = [`node ${entreGuillemets(CONFRONTER)}`, ...optionsConfronter.map(([k, v, guillemets = true]) => `${k} ${v === null ? "<reponse-claude.json>" : guillemets ? entreGuillemets(v) : v}`)].join(" ");
// T3 : en conception, la commande qui présente les variantes sous A, B, C : les dossiers de livrables des tiers qui en ont rendu, la sortie sous le dossier de travail.
const livrablesDesTiers = rendus.filter((a) => (etat.taches[a] && etat.taches[a].livrables || []).length && existsSync(join(travail, "livrables", a)));
const commandeVariantes = livrablesDesTiers.length
  ? [`node ${entreGuillemets(CONFRONTER)} --variantes --claude <dossier-livrables-claude>`, ...livrablesDesTiers.map((a) => `--${a} ${entreGuillemets(join(travail, "livrables", a))}`),
    `--sortie ${entreGuillemets(join(travail, "variantes"))}`, `--etat ${entreGuillemets(fichierEtat)}`].join(" ") : null;
// R5 (lot trio-l2g) : la commande qui clôt l'arbitrage (T6), dans un champ à part (la commande de `consigne` reste celle que les recettes jouent telle quelle) :
// l'arbitrage et la confrontation sous le dossier de travail, et la demande de trio-etat.json passée à confronter.mjs, qui l'inscrit dans la ligne du
// journal d'arbitrage : cette ligne se relie ainsi au journal des gestes, qui porte la même demande (V25), sans que Claude recopie l'identifiant.
const fichierArbitrage = join(travail, "arbitrage.json"), fichierConfrontation = join(travail, "confrontation.json");
// Lot 2a du challenge ISTO (STR-3, changement 7) : rien à confronter ni à clore sans un retour arbitrable, un tiers au moins en PASS ou PARTIEL ; sur des REFUS ou un double
// FAIL (dont la confrontation écarte les sources, V13), ni la confrontation enchaînée, ni le champ cloture, ni la commande de confrontation de consigne.
const arbitrables = rendus.filter((a) => ["PASS", "PARTIEL"].includes(resultats[a].verdict));
const cloture = geste === "relire" && arbitrables.length ? {
  // Lot 2a (changement 6) : la commande de secours porte l'objet de la demande, comme `trio.mjs clore`.
  // trio25 (C8) : et le lancement et le retour des tiers, dont la ligne tire ses délais. TF-3314 (C13) : elle porte aussi l'avis de l'arbitre et la source où ses preuves
  // se vérifient ; un avis absent s'y lit « pas d'avis ».
  commande: `node ${entreGuillemets(CONFRONTER)} --clore ${entreGuillemets(fichierArbitrage)} --confrontation ${entreGuillemets(fichierConfrontation)} --demande ${etat.demande} --objet ${objetDemande}${heuresDeLaDemande(etat).map((x) => ` ${x}`).join("")} --avis ${entreGuillemets(avisArbitre)} --dossier ${entreGuillemets(entree)}${o["--correspondance"] ? ` --correspondance ${entreGuillemets(resolve(o["--correspondance"]))}` : ""}${annexe ? ` --annexe ${entreGuillemets(annexe.depot)} --commit ${annexe.commit}` : ""}`,
  arbitrage: fichierArbitrage, confrontation: fichierConfrontation, demande: etat.demande,
  consigne: "après l'arbitrage seulement : Claude écrit le fichier d'arbitrage à l'emplacement donné (format : references/lanceur.md, journal d'arbitrage), puis joue cette commande ; la demande y est déjà, inutile de la recopier",
} : null;
// Lot 1 du challenge ISTO (1.20.0, STR-3) : avec --reponse-claude, la réponse de Claude est scellée avant le lancement ; la confrontation à l'aveugle s'enchaîne donc ici,
// sans commande à recopier. `arbitrer` rend ses chemins (tableau, détail, fichier d'arbitrage à écrire) et la commande de clôture ; jamais le texte d'un constat ni la
// correspondance des étiquettes. Une confrontation qui n'aboutit pas laisse le verdict des agents tel quel : `arbitrer.motif` le dit, la commande de `consigne` la rejoue.
let arbitrer = null;
if (geste === "relire" && sceauClaude && arbitrables.length) {
  const rc = spawnSync(process.execPath, [CONFRONTER, ...optionsConfronter.flatMap(([k, v]) => [k, v])], { encoding: "utf8", timeout: 300000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  let jc = null; try { jc = JSON.parse(rc.stdout); } catch { /* jugé ci-dessous */ }
  const aboutie = jc && ["PASS", "PARTIEL"].includes(jc.verdict) && [tableauArbitrage, detailsArbitrage, sortieConfrontation].every((f) => existsSync(f));
  arbitrer = aboutie
    ? { verdict: jc.verdict, ...(jc.motif ? { motif: masquerTiers(jc.motif) } : {}), tableau: tableauArbitrage, details: detailsArbitrage, fichier_arbitrage: fichierArbitrage, confrontation: sortieConfrontation,
      commande_clore: `node ${entreGuillemets(TRIO_JS)} clore --travail ${entreGuillemets(travail)}`,
      // TF-3314 (C12) : l'arbitre neuf, dû dès qu'un groupe est grave ou majeur ; un agent de lecture seule, sans le fil de la session, que la session lance sur la phrase.
      arbitre: jc.arbitre && jc.arbitre.du
        ? { du: true, groupes: jc.arbitre.groupes, consigne: consigneArbitre, avis: avisArbitre, agent: "relecteur", phrase: `Lis en entier ${consigneArbitre} et suis-la : juge chaque constat à la source, puis rends ton avis dans un seul bloc json, à la fin de ta réponse.` }
        : { du: false, motif: "aucun groupe grave ni majeur : l'arbitre neuf n'est pas dû, la demande se clôt sans lui" },
      consigne: "Si arbitre.du, la session lance d'abord l'arbitre neuf (un agent arbitre.agent, sans le fil, sur arbitre.phrase) et enregistre sa réponse telle quelle dans arbitre.avis. Claude arbitre sur le tableau et le détail (retenu ou écarté, preuve relue à la source), écrit le fichier d'arbitrage (format : references/lanceur.md, journal d'arbitrage ; lot 2a : un groupe écarté porte sa `preuve`, 15 caractères au moins sans emplacement entre chevrons, un grave d'un tiers écarté ou déclassé porte `remonte`, et `rejoint: <n>` fond le même défaut vu sous 2 titres), puis joue commande_clore, qui rend la révélation. TF-3314 : un groupe grave ou majeur retenu porte aussi sa `preuve`, une décision contraire à l'avis son `desaccord` ; à défaut de l'avis dû, commande_clore --sans-arbitre \"<motif>\" dit pourquoi. TF-3408 : " + REGLE_REJOINT + " TF-3451 : " + REGLE_DEMENTI }
    : { verdict: jc && typeof jc.verdict === "string" ? jc.verdict : "ECHEC", motif: masquerTiers(`la confrontation enchaînée n'a pas abouti (code ${rc.status}${rc.error ? `, ${rc.error.code || rc.error.message}` : ""}${jc && jc.message ? ` : ${jc.message}` : ""}) : le verdict des agents tient ; la commande de confrontation de consigne la rejoue`) };
}
// TF-3253 : l'annexe dans la sortie, le commit d'abord (« sans --commit, HEAD, écrit dans la sortie »), puis les comptes du premier lanceur qui l'a
// posée (les 2 lisent le même commit avec les mêmes motifs) ; jamais les fichiers cités par agent, qui restent dans sorties/<agent>.json.
const posee = rendus.map((a) => resultats[a] && resultats[a].annexe).find((x) => x && typeof x === "object");
const annexeSortie = annexe ? { ...annexe, ...(posee ? { fichiers: posee.fichiers, ko: posee.ko, exclus: posee.exclus, renommes: posee.renommes, ...(posee.motifs ? { motifs: posee.motifs } : {}) } : {}) } : null;
fin(verdict, { travail, objet: objetDemande, ...(o["--agent"] ? { agent_demande: o["--agent"] } : {}), ...(etat.reponse_claude ? { reponse_claude: etat.reponse_claude } : {}), ...(etat.rubrique ? { rubrique: etat.rubrique } : {}), ...(annexeSortie ? { annexe: annexeSortie } : {}), agents: Object.fromEntries(AGENTS.map((a) => [a, resume(a)])), croisement, annonce, ...(remede ? { remede } : {}), ...(cloture ? { cloture } : {}), ...(baseScellee ? { base_scellee: baseScellee } : {}),
  // Lot trio25-d (C11) : la sortie dit qu'un tirage a eu lieu, jamais lequel : l'angle de chaque tiers désignerait l'auteur des constats avant l'arbitrage (revelation-trio.json, champ angle).
  ...(etat.angles ? { angles: { fichier: etat.angles.fichier, tiers: Object.keys(etat.angles.attribution).length, tirage: etat.angles.tirage, consigne: "l'angle de chaque tiers se lit après l'arbitrage, dans la révélation (champ angle de chaque agent), jamais avant" } } : {}),
  // Lot 2a (STR-2, changement 11) : le compte de la demande, et le motif d'un PARTIEL qu'il cause seul.
  ...(compteDemande ? { compte: compteDemande } : {}), ...(compteCourt && verdictAgents === "PASS" ? { motif: `compte court : ${compteDemande.livre} livrable(s) sur ${compteDemande.attendu} attendu(s)${comptes.claude && comptes.claude.livre < comptes.claude.attendu ? `, dont ${comptes.claude.livre} sur ${comptes.claude.attendu} chez Claude` : ""} ; la conception n'est pas rendue comme complète` } : {}),
  ...(revelationTrio ? { revelation: { fichier: revelationTrio, consigne: "le modèle et les comptes d'extraits de chaque agent se lisent après l'arbitrage, jamais avant" } } : {}),
  ...(arbitrer ? { arbitrer } : {}),
  // Lot 2a (STR-2, changement 4) : en conception et en image, la variante retenue se livre après sa notation ; `trio.mjs livrer --variante` lit la révélation de la présentation.
  ...((geste === "concevoir" || geste === "image") && commandeVariantes ? { livraison: {
    commande: `node ${entreGuillemets(TRIO_JS)} livrer --travail ${entreGuillemets(travail)} --variante <A|B|C>${geste === "concevoir" ? " --notes <notes.json>" : ""} --oracle <nom de l'oracle du domaine> --verdict <PASS|PARTIEL|FAIL|NON_JOUE>`,
    consigne: `après la présentation sous A, B, C (commande de consigne) et le jugement de la variante retenue par l'oracle de son domaine : sa lettre, l'oracle et son verdict${geste === "concevoir" ? " ; en conception, --notes <notes.json> donne les notes de chaque variante sur les critères de la rubrique scellée ({ lettre: { critère: note } }), et la livraison écrit le classement qu'elles donnent" : ""}` } } : {}),
  // Lot 1 du challenge ISTO : aucun agent n'a rien reçu (absent, ou non vérifié, porte des noms comprise) : Claude fait le geste seul, comme au départ sans agent.
  consigne: verdict === "CLAUDE_SEUL"
    ? "Aucun agent n'a reçu le geste (absent, ou non vérifié : le motif de chacun est dans agents) : Claude fait le geste seul. Ce n'est pas un échec du geste."
    : geste === "relire" && !arbitrables.length
    ? `Aucun tiers n'a rendu de retour arbitrable (PASS ou PARTIEL) : il n'y a rien à confronter ni à clore. Claude relit seul, ou relance un agent (--relancer <agent>) une fois son motif lu dans agents${remede ? " (remède de la porte des noms : champ remede)" : ""}.`
    : geste === "relire" && arbitrer
    ? `${arbitrer.tableau ? "La confrontation à l'aveugle est faite : Claude arbitre (champ arbitrer). Pour la rejouer" : "La confrontation enchaînée n'a pas abouti (arbitrer.motif) : Claude la rejoue"} : ${commandeConfronter}`
    : geste === "relire"
    ? `Claude scelle sa propre réponse avant de lire les sorties, puis les confronte à l'aveugle${sceauClaude ? "" : ", sa réponse à la place de l'emplacement entre chevrons"} : ${commandeConfronter}`
    : (geste === "concevoir" || geste === "image") && commandeVariantes
      // Lot 2a (STR-2, changement 4) : image comprise, la présentation sous A, B, C écrit la révélation que `trio.mjs livrer --variante` lit (champ `livraison`).
      ? `Les variantes se présentent sous les étiquettes A, B, C, tirées au hasard ; les auteurs se révèlent après la notation. Le dossier des livrables de Claude à la place de l'emplacement entre chevrons : ${commandeVariantes}`
      : "Les variantes se présentent sous les étiquettes A, B, C, tirées au hasard ; les auteurs se révèlent après la notation." }, code);
