# Voix off, musique et sous-titres

La voix off est celle de l'étudiant. Pour qu'elle soit claire, on combine un enregistrement soigné, un traitement léger (le « mix ») et des sous-titres.

## Enregistrer

- **Micro** : un micro-casque ou un micro USB, à 10–15 cm de la bouche et légèrement de côté (évite les « p » et les « b » qui claquent). Le micro intégré d'un portable est à éviter.
- **Pièce** : la plus calme et la plus meublée possible (rideaux, lit, étagères absorbent l'écho). Fenêtres fermées, ventilateurs et notifications coupés.
- **Méthode** : **un fichier par chapitre**, lu depuis le script final (S4-07). Laisser 2 secondes de silence au début (utile pour la réduction de bruit). En cas d'erreur, marquer une pause et reprendre la phrase entière : la coupe se fait au montage.
- **Débit** : environ 140 mots par minute. Le script d'un chapitre de 3 minutes fait donc environ 420 mots.
- **Logiciel** : Audacity (gratuit), en WAV 48 kHz, mono.

## Traiter la voix (le « mix »)

Dans Audacity, dans cet ordre, sur chaque fichier :

| Étape | Effet | Réglage de départ | But |
|---|---|---|---|
| 1 | Réduction du bruit | Profil pris sur les 2 s de silence, réduction 12 dB | Supprimer le souffle de fond |
| 2 | Filtre passe-haut | 80 Hz | Supprimer les grondements graves |
| 3 | Compresseur | Seuil -18 dB, ratio 3:1 | Égaliser les passages forts et faibles |
| 4 | Normalisation de sonie | -16 LUFS | Volume final homogène entre les chapitres |

Écouter le résultat au casque : si la voix sonne « métallique », réduire l'étape 1 (8 dB au lieu de 12).

## Musique

- Ouverture et clôture : thème M-01 à volume normal, coupé dès que la voix commence.
- Sous la voix : nappe M-02 environ **25 dB sous la voix**, voire supprimée dans les passages de démonstration où le jury doit lire l'écran.

## Sous-titres

Ils rendent la vidéo lisible même si une phrase est mal articulée, et aident pour les termes techniques.

- Générer les sous-titres automatiques en français dans le logiciel de montage (par exemple Clipchamp, inclus dans Windows), puis **les relire entièrement** : les termes techniques (EKS, Trivy, PKCE, Keycloak) sont souvent mal transcrits.
- Style : Inter, ivoire sur fond ardoise semi-transparent, 2 lignes au maximum, en bas de l'écran (au-dessus du bandeau de preuve).

## Vérification finale

- Durée totale inférieure à 20 minutes.
- Aucun passage où la musique couvre la voix.
- Écoute complète une fois au casque et une fois sur les haut-parleurs d'un portable.
