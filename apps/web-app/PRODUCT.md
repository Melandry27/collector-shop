# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Collectionneurs particuliers, dans deux rôles :

- **Vendeur** : publie un objet de sa collection (photos, description, prix, frais de port) et suit l'issue du contrôle automatique.
- **Acheteur** : déclare les catégories qui l'intéressent et consulte les notifications créées quand un article correspondant est publié.

Un **visiteur** parcourt le catalogue sans compte. Public secondaire : un jury technique qui regarde une démo filmée du POC.

## Product Purpose

Place de marché web d'objets de collection entre particuliers. Le POC démontre une fonctionnalité de bout en bout : publication avec photos, contrôle automatique (accepté, refusé avec motifs, ou revue manuelle), puis notification des acheteurs intéressés.

## Positioning

Un article n'est mis en vente qu'après un contrôle automatisé, et un refus est toujours motivé auprès du vendeur.

## Operating Context

- Démo filmée : chaque état du parcours doit être compréhensible à l'écran sans explication orale.
- Authentification par Keycloak (OIDC, Authorization Code + PKCE). Rôles : `buyer`, `seller`, `admin`.
- Photos envoyées par le navigateur directement dans S3 par URL pré-signée.

## Capabilities and Constraints

- React 19 + TypeScript + Vite, servi en statique par nginx ; configuration d'exécution dans `/config.js`.
- 1 à 5 photos JPEG, PNG ou WebP, 5 Mo au plus chacune.
- Prix en centimes, en euros.
- Hors périmètre : paiement, chat, modération administrateur, édition d'un article.

## Brand Commitments

- Nom : Collector.shop.
- Identité imposée par `docs/video/guide-style.md` : bleu nuit `#0E1726`, or `#E0A93B`, turquoise `#2BB3A3` ; Space Grotesk (titres), Inter (texte), JetBrains Mono (identifiants). L'interface en est la version claire.
- Ton : élégant, calme, précis, premium sans être luxueux, éditorial.

## Evidence on Hand

Aucune donnée de production, aucun avis client, aucune photo réelle d'article. Les données de développement sont simulées ; ne pas inventer de chiffres de traction ni de témoignages.

## Product Principles

1. L'objet et ses photos passent avant l'interface.
2. Toute décision du contrôle automatique est lisible : statut, motif, et ce que le vendeur peut faire.
3. Une erreur est signalée au plus près du champ ou du fichier concerné.
4. Le catalogue ne demande jamais de compte.

## Accessibility & Inclusion

- WCAG 2.x AA pour les contrastes.
- Tous les parcours utilisables au clavier, champs avec libellé associé, erreurs annoncées (US-10).
- Interface complète en français et en anglais, choix conservé (US-09).
