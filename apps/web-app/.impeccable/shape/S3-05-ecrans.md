# Shape — S3-05 : écrans métier

Mode : Operate, dans le monde visuel posé en S3-01 (mêmes tokens, mêmes contrôles). Briefs rédigés avant le code, non soumis à validation intermédiaire.

## Catalogue — `/` (public)

- Tâche : parcourir les articles en vente, restreindre à une catégorie.
- La photo mène : grille de vignettes 4:3, titre puis prix et port en dessous, sans cadre de carte autour. Filtre = liste déroulante native avec libellé, reflété dans l'URL (`?category=&page=`).
- États : chargement (squelettes), vide (avec ou sans filtre), erreur avec « Réessayer », photo absente, pagination au-delà de 12.

## Détail — `/articles/:id` (public)

- Tâche : juger l'objet. Photo principale + miniatures (boutons, clavier), à droite titre, prix, port, total, description.
- États : chargement, 404 « plus en vente », erreur, une seule photo (pas de miniatures).

## Publication — `/seller/new` (vendeur)

- Tâche : décrire l'objet, joindre 1 à 5 photos, soumettre, comprendre la décision.
- Une colonne, ordre : photos, titre, catégorie, description, prix, port, bouton. Chaque photo s'envoie dès sa sélection : aperçu, barre de progression, puis « Envoyée » ou erreur sur la vignette avec « Réessayer » / « Retirer ».
- Type et taille refusés avant tout appel réseau, avec le nom du fichier dans le message.
- Le front ne devance pas le contrôle automatique : un prix de 0 € ou un e-mail dans la description sont envoyés, la décision appartient au serveur.
- Issue en place du formulaire : publié (lien vers l'annonce), refusé (motifs traduits + « Corriger et soumettre à nouveau », saisie conservée), en revue (ce que cela veut dire). Le titre de l'issue reçoit le focus.
- Erreurs de validation : sous le champ, `aria-invalid` + `aria-describedby`, focus sur le premier champ fautif.

## Mes articles — `/seller` (vendeur)

- Tâche : savoir où en est chaque annonce. Liste en lignes : titre, prix, date, pastille de statut (texte + icône, jamais la couleur seule), motifs traduits sous les refus et les revues.
- États : chargement, vide avec action « Publier un article », erreur.

## Notifications — `/buyer` (acheteur)

- Tâche : voir les nouveaux articles de ses catégories. Non lues en gras avec mention « Nouveau » ; « Marquer comme lue » par ligne ; lien vers l'annonce.
- États : chargement, vide avec renvoi vers les centres d'intérêt, erreur.

## Centres d'intérêt — `/buyer/interests` (acheteur)

- Tâche : cocher des catégories, enregistrer. `fieldset` de cases à cocher, un bouton, confirmation en `role="status"`.
- États : chargement, enregistrement en cours, succès, erreur sans perte de la sélection.

## Transverse

- 401 : « session expirée » avec bouton de connexion ; 403 : accès réservé.
- Montants et dates formatés selon la langue (`Intl`). Aucun texte hors fichiers i18n, hors contenu venu de l'API.
- Hors périmètre : modération, édition ou suppression d'un article, recherche plein texte, paiement.
