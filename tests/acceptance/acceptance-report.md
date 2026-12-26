### Recette : 52 scénarios conformes sur 52

Exécutée le 2026-12-26, version `locale`.

| Story | Scénario | Résultat |
|---|---|---|
| US-01 Se connecter en tant que vendeur | Un jeton vendeur donne accès à l’espace vendeur | Conforme |
| US-01 Se connecter en tant que vendeur | Jeton expiré | Conforme |
| US-02 Publier un article | Envoi d’une photo | Conforme |
| US-02 Publier un article | Type de fichier refusé | Conforme |
| US-02 Publier un article | Photo trop volumineuse | Conforme |
| US-02 Publier un article | Trop de photos | Conforme |
| US-02 Publier un article | Soumission d’un article complet | Conforme |
| US-02 Publier un article | Champs obligatoires manquants | Conforme |
| US-02 Publier un article | Frais de port négatifs | Conforme |
| US-03 Le contrôle automatique accepte l’article | Article conforme accepté | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Photo manquante | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Adresse e-mail dans la description | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Numéro de téléphone dans la description | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Photo référencée mais absente du stockage | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Bornes du prix : 0 € | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Bornes du prix : 0,01 € | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Bornes du prix : 10 000 € | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Bornes du prix : 10 000,01 € | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Plusieurs motifs cumulés | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Aucune notification pour un article refusé | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Resoumission après correction | Conforme |
| US-04 Le contrôle automatique refuse l’article avec un motif | Seul un article refusé peut être resoumis | Conforme |
| US-04b Un prix inhabituel déclenche une revue manuelle | Prix au-delà de 10 fois la médiane | Conforme |
| US-04b Un prix inhabituel déclenche une revue manuelle | Catégorie sans historique suffisant | Conforme |
| US-04b Un prix inhabituel déclenche une revue manuelle | Un motif de refus l’emporte sur la revue manuelle | Conforme |
| US-04b Un prix inhabituel déclenche une revue manuelle | Prix égal à 10 fois la médiane | Conforme |
| US-05 Consulter le catalogue sans compte | Catalogue vide | Conforme |
| US-05 Consulter le catalogue sans compte | Liste publique des articles publiés | Conforme |
| US-05 Consulter le catalogue sans compte | Filtrer par catégorie | Conforme |
| US-05 Consulter le catalogue sans compte | Détail d’un article non publié | Conforme |
| US-06 Paramétrer ses centres d’intérêt | Enregistrer ses centres d’intérêt | Conforme |
| US-06 Paramétrer ses centres d’intérêt | Identifiant de catégorie mal formé | Conforme |
| US-06 Paramétrer ses centres d’intérêt | Modifier ses centres d’intérêt | Conforme |
| US-06 Paramétrer ses centres d’intérêt | Préférences propres à chaque acheteur | Conforme |
| US-07 Recevoir une notification à la publication d’un article correspondant | Notification d’un acheteur intéressé | Conforme |
| US-07 Recevoir une notification à la publication d’un article correspondant | Acheteur intéressé par une autre catégorie | Conforme |
| US-07 Recevoir une notification à la publication d’un article correspondant | Livraison en double du même événement | Conforme |
| US-07 Recevoir une notification à la publication d’un article correspondant | Consultation de ses notifications | Conforme |
| US-07 Recevoir une notification à la publication d’un article correspondant | Événement invalide | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : aucun jeton, post /api/catalog/articles → 401 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : jeton expiré, post /api/catalog/articles → 401 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : jeton à signature falsifiée, post /api/catalog/articles → 401 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : acheteur, post /api/catalog/articles → 403 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : vendeur, post /api/catalog/articles → 201 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : acheteur, post /api/catalog/photos/upload-urls → 403 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : vendeur, post /api/catalog/photos/upload-urls → 201 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : aucun jeton, get /api/catalog/articles → 200 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : acheteur, get /api/catalog/me/articles/00000000-0000-4000-8000-000000000000 → 403 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : vendeur, put /api/notifications/me/interests → 403 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : acheteur, put /api/notifications/me/interests → 200 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Matrice d’accès : aucun jeton, get /api/notifications/me/notifications → 401 | Conforme |
| US-08 Accès refusé en 401 ou 403 selon le rôle | Un vendeur ne voit ni ne modifie l’article d’un autre vendeur | Conforme |
