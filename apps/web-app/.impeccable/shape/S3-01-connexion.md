# Shape — S3-01 : coquille et connexion

Mode : Operate. Monde visuel imposé (PRODUCT.md, guide de style), pas de tirage de directions. Construction code-first. Brief rédigé avant le code, non soumis à validation intermédiaire (la demande va jusqu'à la PR).

## Écrans

| Route | Accès | Tâche | États |
|---|---|---|---|
| `/` | public | Comprendre le produit, se connecter | anonyme, connecté |
| `/callback` | technique | Terminer le flux PKCE puis revenir à la page demandée | en cours, échec avec action « Réessayer » |
| `/seller` | rôle `seller` | Point d'entrée de l'espace vendeur | anonyme → connexion, mauvais rôle → accès refusé |
| `/buyer` | rôle `buyer` | Point d'entrée de l'espace acheteur | idem |
| autre | public | Revenir au catalogue | introuvable |

`/callback` et non `/auth/callback` : derrière l'ALB, `/auth` est servi par Keycloak.

## Hiérarchie et interaction

- Barre supérieure bleu nuit, unique élément sombre : marque, navigation filtrée par rôle, langue FR/EN, connexion ou nom + déconnexion. Page claire en dessous.
- L'entrée de navigation active porte un trait or (or sur bleu nuit : contraste suffisant).
- Lien d'évitement vers le contenu en premier dans l'ordre de tabulation.
- Une page protégée ouverte sans session affiche une invitation à se connecter, avec un bouton ; pas de redirection automatique vers Keycloak (évite les boucles et reste lisible en vidéo).

## Couleurs de travail

- Fond `#F6F7F9`, surfaces `#FFFFFF`, encre `#0E1726`, encre secondaire `#4A5568`.
- Liens et focus : turquoise foncé `#0B6E64` (le `#2BB3A3` de la charte ne passe pas AA sur blanc).
- Or `#E0A93B` : aplats et traits sur bleu nuit seulement, jamais en texte sur blanc.
- Space Grotesk pour les titres, Inter pour toute l'UI, JetBrains Mono pour les identifiants. Polices auto-hébergées.

## Hors périmètre

Catalogue, publication, centres d'intérêt, notifications (S3-05). Mode sombre.
