# Fiche expert — `courriel-imap-smtp`

Version 1.0.0 — 06/12/2026 — Statut registre : **ok** — admise le 06/12/2026 (verdict MATERIEL 5/5,
oracle-judge session S′ `claude -p` ; dossier A/B : `fixtures/fixture-courriel-imap-smtp.md` ; verdict : `run-admission/verdict-courriel-imap-smtp.json` ;
contre-épreuve rouge NON_MATERIEL 0/5 : `run-admission/verdict-contre-epreuve-courriel-imap-smtp.json`).

## 0. Mérite un expert (3 conditions, renseignées à la création)
1. Récurrence : TF-2748 (lot L-10 du plan de mise à jour des compétences du 21/11/2026), décidé dans la campagne du 05/12/2026 et recentré le 06/12/2026 (action A-12) par une mesure : sur les quatre compétences du sujet, une session neuve sans outil couvre 5 pièges sur 5 du poste Windows, mais laisse absents 5 pièges sur 12 du courriel, tous propres à OVHcloud ou aux jeux de caractères. Trois produits les ont rencontrés (C-024, Produit-02 ; C-025, Produit-12 ; C-026, SP-3), d'août à septembre 2026 ; tout produit qui lit ou envoie du courrier les rencontre.
2. Corpus disponible : checklist propre constituée le 06/12/2026 (`references/corpus-courriel-imap-smtp.md`, 5 points), sur la norme Encoding du WHATWG et trois pages d'OVHcloud lues le jour même ; les constats non relus à la source y sont marqués.
3. Non-recouvrement : une seule des 26 fiches existantes cite la messagerie (`grep -il "IMAP\|SMTP\|OVH\|courriel"` sur `fiches/*.md`, 06/12/2026) : `interop-archi`, pour Microsoft 365 et Graph seulement ; aucun skill de forge-agents ne cite IMAP ni SMTP.

## 1. domaine
`courriel-imap-smtp` — lecture et envoi de courrier par IMAP et SMTP chez un hébergeur mutualisé
(OVHcloud MX Plan et Email Pro rencontrés) : jeux de caractères des corps, en-têtes et noms de dossiers,
séparateurs et dossier des envoyés, lecture sans changer l'état « lu », hôtes et ports publiés, domaine de
l'expéditeur, preuve d'acheminement, et, pendant une migration de domaine chez OVHcloud, redirection web
et jetons de l'API. Jamais la délivrabilité ni la réputation d'envoi, jamais Exchange ni Microsoft 365.

## 2. declencheurs
- `content_patterns` : `\bIMAP\b|\bSMTP\b|MX Plan|Email Pro|BODY\.PEEK|UTF-7|RFC 2047|createToken|currentCredential|redirection web d'OVH`
- Types de demandes : relevé automatique de boîtes par IMAP, envoi de notifications par SMTP depuis un domaine ou un sous-domaine, affichage des messages accentués, copie des envois dans le dossier des envoyés, migration d'un domaine dont la messagerie et la redirection sont chez OVHcloud, jeton de l'API d'OVHcloud pour un geste de migration
- Ne pas router : la messagerie Microsoft 365 ou Outlook par Graph (→ `interop-archi`), la bascule DNS vers Cloudflare et ses enregistrements de messagerie (→ `ops-cloudflare`), la délivrabilité et la réputation d'envoi. Le motif ne route pas « courriel », « e-mail », « mail » ni « OVH » seuls.

## 3. corpus
Chemins résolus (test d'existence exécuté le 06/12/2026) :
- `.claude/skills/experts-forge/references/corpus-courriel-imap-smtp.md`
- La checklist propre EST le corpus ci-dessus — constituée le 06/12/2026, après la baseline de la fixture (figée à 17:55:22, la recherche des sources commencée à 18:29).

## 4. rubrique (À FIGER — 3 à 7 axes)
Contribution rendue exclusivement en annotations identifiées « Contribution expert-courriel-imap-smtp » ;
1 à 3 annotations actionnables par axe, ancrées corpus + faits ; généralités transposables interdites.
1. Jeux de caractères — étiquette ISO-8859-1 lue en windows-1252 selon la norme du WHATWG, en-têtes RFC 2047 et noms de dossiers en UTF-7 modifié décodés à part. (corpus §1)
2. Dossiers et lecture — séparateur « / » en Email Pro et « . » en MX Plan, `INBOX` répété, dossier des envoyés choisi par son attribut ou par une table vérifiée, `EXAMINE` et `BODY.PEEK[]`. (corpus §2)
3. Envoi — hôtes et ports publiés par OVHcloud, domaine de l'expéditeur qui doit porter un MX ou un A (450 « Domain not found »), preuve par un envoi réel après déploiement. (corpus §3)
4. Migration de domaine chez OVHcloud — redirection web sans HTTPS, droits d'un jeton déclarés par méthode, vérification et révocation par l'API, constats sur le bouton « + », le joker, `nameServer` et `currentCredential`. (corpus §4, §5)

## 5. frontiere
N'exécute pas, ne juge pas, ne configure aucune boîte, aucune zone ni aucun jeton. Aucune valeur réelle
d'identifiant : placeholders (`<boite@domaine>`, `<application_key>`, `<zone>`). Aucun avis sur la
délivrabilité ni sur le contenu des messages. Les réglages cités sont ceux des pages lues, datées.

## 6. fixture_valeur
- Demande témoin : plan de relevé IMAP et d'envoi SMTP pour les boîtes OVHcloud (Email Pro et MX Plan) d'une agence, avec un sous-domaine de notifications et la redirection de l'ancien site pendant la migration du domaine, détail : `fixtures/fixture-courriel-imap-smtp.md`.
- Baseline : section A de `fixtures/fixture-courriel-imap-smtp.md` — **figée le 06/12/2026 à 17:55:22 par une session neuve sans outil, AVANT toute recherche, la rédaction du corpus et la présente fiche** ; elle a servi d'abord à la mesure de couverture de TF-2748.
- Critère : au moins un élément actionnable absent de la baseline — verdict par `oracle-judge`
  armé de la rubrique d'admission (profil `run-admission/profil-admission.json`).
