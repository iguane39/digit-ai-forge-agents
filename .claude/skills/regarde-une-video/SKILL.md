---
name: regarde-une-video
description: Transforme une vidéo en ligne ou locale en contenu exploitable — transcription horodatée de la parole obtenue en local sans clé API, plus des frames échantillonnées par détection de scène que Claude lit comme images. Couvre les videos comme les carrousels photo TikTok, sur TikTok, YouTube, Instagram, Loom, X, Vimeo et les fichiers .mp4/.mov/.mkv/.webm. Use when l'utilisateur colle un lien de vidéo ou un fichier vidéo et veut savoir ce qu'elle contient, dit ou montre : résumer, analyser une accroche, retranscrire, repérer un moment précis, décortiquer une création concurrente, diagnostiquer un bug depuis un screencast. Déclencher aussi sur « qu'est-ce qu'il y a dans cette vidéo », « regarde cette vidéo », « que dit-elle à 0:30 ». Ne pas déclencher pour une page web sans vidéo (→ recherche web classique) ni pour générer ou monter une vidéo.
license: MIT
metadata:
  version: 1.1.2
  requires: ffmpeg, python3, exécution de code activée
---

# Regarde une vidéo

Transforme une URL ou un fichier vidéo en deux entrants exploitables : une **transcription
horodatée** et un **jeu de frames** que tu lis avec l'outil `view`. Whisper tourne en local —
aucune clé API.

## Démarrage rapide

```bash
python3 scripts/watch.py "<URL ou chemin>"
```

Puis lis chaque frame listée en sortie avec `view`, et réponds en croisant ce que tu **vois**
avec ce que tu **entends**. Ne réponds jamais depuis le seul titre ou la seule légende.

## Prérequis

L'exécution de code doit être activée (Paramètres → Fonctionnalités). `ffmpeg` est déjà présent
sur l'environnement Claude ; le script installe `yt-dlp` et `faster-whisper` au premier appel
(compter 1 à 2 min la première fois de chaque conversation, l'environnement étant éphémère).

## Workflow

1. **Lancer le script.** Il enchaîne métadonnées → téléchargement → frames → transcription.
2. **Lire toutes les frames** listées, avec `view`, en parallèle. Le texte incrusté à l'écran
   (sous-titres brûlés, accroches, prix, captures d'interface) se lit directement dessus :
   c'est souvent la moitié du message sur un format court.
3. **Répondre en citant les horodatages.** « à 00:12 elle montre X pendant qu'elle dit Y ».
4. **Nettoyer** le répertoire de travail affiché en fin de sortie, sauf question de suivi annoncée.

## Options utiles

| Option | Quand |
|---|---|
| `--start 0:15 --end 0:45` | cibler un passage : budget de frames beaucoup plus dense |
| `--width 1024` | du texte fin à lire (slides, terminal, capture d'écran) |
| `--model small` | transcription difficile : accent marqué, audio bruité, musique forte |
| `--no-audio` | seules les images comptent — évite le téléchargement du modèle |
| `--force-transcription` | forcer Whisper sur un carrousel dont la bande-son est une piste commerciale |
| `--no-video` | seule la parole compte — le plus rapide et le moins coûteux en tokens |
| `--max-frames N` | resserrer le budget de tokens |

## Points de vigilance

- **TikTok n'a pas de piste de sous-titres.** La transcription passe forcément par Whisper local ;
  c'est normal que l'étape 4 prenne quelques secondes de plus.
- **Une URL de profil ou de playlist est refusée.** Il faut l'URL d'une vidéo précise.
- **Les liens courts sont acceptés** (`vm.tiktok.com`, `vt.tiktok.com`, `tiktok.com/t/…`, boutons
  « Partager »). Ils ne portent pas la forme `/photo/<id>` : la normalisation se rejoue donc sur
  l'URL résolue, récupérée dans l'erreur de yt-dlp, et l'appel est retenté une fois. Le mécanisme
  est générique — aucune liste de domaines à maintenir — mais il s'appuie sur le libellé
  `Unsupported URL:` de yt-dlp : si ce libellé change, on retombe sur un échec propre.
- **Les posts TikTok en mode photo** (carrousels d'images) sont pris en charge : l'URL `/photo/`
  est normalisée en `/video/`, les images du carrousel sont téléchargées dans l'ordre de publication
  et listées comme des frames sans horodatage (`img 3/10`). Deux réserves : la liste d'images passe
  par un résolveur tiers quand `yt-dlp` ne l'expose pas — dépendance externe non contractuelle, à
  revérifier si la sortie devient vide ; et une bande-son identifiée comme piste commerciale
  (titre + album + artiste tiers) n'est **pas** transcrite, la transcription ne produisant que des
  paroles approximatives d'une œuvre protégée. `--force-transcription` passe outre. Une voix off sur
  son original reste transcrite normalement.
- **Un carrousel n'expose souvent aucun format téléchargeable**, pas même sa piste sonore : la
  lecture des métadonnées se fait donc en `--ignore-no-formats-error`, et la bande-son est reprise
  auprès du résolveur tiers quand `yt-dlp` ne rend aucun fichier. Un carrousel muet reste un cas
  nominal : la transcription est alors annoncée indisponible, jamais traitée comme un échec.
- **Vidéo muette ou purement musicale** : la transcription revient vide. Dis-le, et appuie
  l'analyse sur les frames seules.
- **Budget de tokens.** Chaque frame est une image (~200 tokens en 512 px, environ 4 fois plus
  en 1024 px). Au-delà de 10 minutes la couverture se dilue : préférer `--start/--end` sur le
  passage utile plutôt qu'un balayage large.
- **Conditions d'utilisation.** Le téléchargement de contenu est contraire aux CGU de la plupart
  des plateformes. En usage professionnel facturé, ce point doit être explicite auprès du client.

## Exemples

```bash
# Décortiquer une accroche
python3 scripts/watch.py "https://www.tiktok.com/@compte/video/123" --start 0:00 --end 0:08

# Retranscrire un long entretien, sans image
python3 scripts/watch.py "https://youtu.be/abc" --no-video --model small

# Diagnostiquer un bug depuis un screencast, texte d'interface lisible
python3 scripts/watch.py /mnt/user-data/uploads/bug.mov --width 1024

# Décortiquer un carrousel photo TikTok
python3 scripts/watch.py "https://www.tiktok.com/@compte/photo/123"
```
