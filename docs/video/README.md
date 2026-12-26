# Dossier de production de la vidéo

Livrable final du bloc : une **vidéo commentée de 20 minutes au maximum**, rendue début janvier 2027, évaluée par un jury **technique** sur la grille C1 à C10 (voir `CLAUDE.md`). Cartes Trello : S2-10 et S3-11 (séquences filmées), S4-06 (support visuel), S4-07 (script et assemblage), S4-08 (voix off, montage, export).

Ce dossier est la source unique pour préparer la vidéo, sur n'importe quel poste.

| Fichier | Contenu | Mis à jour |
|---|---|---|
| [avancement.md](avancement.md) | Carte de l'avancement par critère, inventaire de ce qui est fait avec ses preuves, planning jusqu'au rendu | À chaque fin de session ou de carte |
| [storyboard.md](storyboard.md) | Les 8 chapitres : durée, critères visés, message clé, trame de la voix off, visuels | Brouillon, script final en S4-07 |
| [script.md](script.md) | Voix off écrite, plan par plan, avec la correspondance passage → critère | Version 1 ; à compléter avec les mesures AWS |
| [plans-a-filmer.md](plans-a-filmer.md) | Liste des plans à capturer, session par session, et règles de capture | Avant chaque session AWS |
| [guide-style.md](guide-style.md) | Identité visuelle de Collector.shop : palette, typographies, ambiance, règles pour l'IA | Stable |
| [prompts-gemini.md](prompts-gemini.md) | Prompts prêts à l'emploi pour Gemini (images Nano Banana Pro, clips Veo, musique) | Au fil de la production |
| [audio.md](audio.md) | Enregistrement et traitement de la voix off, musique, sous-titres | Stable |

## But

La vidéo ne raconte pas le projet dans l'ordre chronologique : elle **apporte la preuve de chaque critère de la grille**, dans l'ordre où le jury les évalue, avec un vocabulaire technique précis.

**Fil rouge** : *livrer un POC sécurisé et industrialisé dans un environnement contraint.* Les contraintes du Learner Lab (pas de rôle IAM, pas de nom de domaine, sessions de 4 heures détruites à chaque fois) structurent le récit : chaque contrainte a produit une décision argumentée (ADR), et chaque écart entre le POC et la cible alimente le plan de remédiation (C8).

## Format

| Paramètre | Valeur |
|---|---|
| Durée | **18 min 30 visées**, 20 min au maximum (marge de 1 min 30 pour le montage) |
| Image | 1920 × 1080, 16:9, 30 images/s, MP4 (H.264, AAC) |
| Voix | Voix off de l'étudiant, traitée pour la clarté (voir [audio.md](audio.md)), sous-titres français incrustés ou fournis en SRT |
| Langue | Français ; termes techniques en anglais quand c'est l'usage (pipeline, quality gate, Ingress) |
| Structure | 8 chapitres annoncés par un carton de titre, sommaire visible en début de vidéo |

## Trois familles de visuels

| Famille | Part | Origine | Règle |
|---|---|---|---|
| **Preuves** | ~60 % | Captures d'écran réelles : terminal, console AWS, GitHub Actions, SonarCloud, application | Jamais générées par IA : un jury technique repère un faux écran. Filmées pendant les sessions ([plans-a-filmer.md](plans-a-filmer.md)) |
| **Schémas techniques** | ~25 % | Construits à partir des fichiers du dépôt (Mermaid, ADR, tableaux), éventuellement animés étape par étape | Pas d'IA d'images : elle écrit mal le texte et invente des flèches |
| **Habillage** | ~15 % | IA générative (Gemini) : logo et univers de Collector.shop, fonds de chapitre, clips d'ambiance, musique | Suivre [guide-style.md](guide-style.md) ; aucun texte dans les images générées, les titres sont ajoutés au montage |

## Stockage des fichiers

- **Dans Git (ce dossier)** : tout ce qui est texte (storyboard, prompts, script) et les images finales légères (PNG ou WebP de moins de 1 Mo) dans `assets/`.
- **Hors de Git** : les rushes vidéo et les clips générés, trop lourds pour un dépôt. Les ranger dans un dossier Google Drive « Collector.shop — vidéo » avec la même arborescence (`rushes/session-a/`, `generes/`, `audio/`, `montage/`) et noter leur nom dans [plans-a-filmer.md](plans-a-filmer.md).
