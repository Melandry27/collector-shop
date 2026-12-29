# Guide de style

Identité visuelle de Collector.shop pour la vidéo, les slides et les assets générés. Objectif : une vidéo cohérente du début à la fin, qui fasse « produit sérieux » sans détourner l'attention des preuves techniques.

## Ambiance

**« La vitrine du collectionneur, la nuit »** : un fond bleu nuit profond, des objets de collection éclairés par une lumière chaude et dorée, et de fines lignes lumineuses turquoise qui évoquent le réseau et le cloud. Le chaud représente le métier (les objets, les passionnés) ; le froid représente la technique (la plateforme qui les relie).

Mots-clés : élégant, calme, précis, premium sans être luxueux, éditorial.

À éviter : style « hacker » (cagoules, code vert qui défile), robots humanoïdes, néons saturés, cartoon.

## Palette

| Rôle | Couleur | Hex | Usage |
|---|---|---|---|
| Fond principal | Bleu nuit | `#0E1726` | Fonds de chapitre, slides |
| Fond secondaire | Ardoise | `#1B2638` | Cartes, encadrés |
| Accent métier | Or chaud | `#E0A93B` | Titres de chapitre, mises en avant, logo |
| Accent technique | Turquoise | `#2BB3A3` | Flèches et flux des schémas, liens |
| Texte | Ivoire | `#F4F1EA` | Texte courant |
| Texte secondaire | Gris bleuté | `#8A97AB` | Légendes, sources |
| Succès | Vert | `#3FB27F` | « Fait », jobs verts, critère atteint |
| Alerte | Corail | `#E2574C` | Échec, CVE, risque critique |

## Typographies (gratuites, Google Fonts)

| Usage | Police | Graisse |
|---|---|---|
| Titres | Space Grotesk | 600–700 |
| Texte | Inter | 400–500 |
| Code, commandes, identifiants | JetBrains Mono | 400 |

## Éléments graphiques

- Cartons de chapitre : numéro en grand (or), titre (ivoire), critères visés en petit (gris bleuté), sur un fond généré de la série « vitrine ».
- Bandeau bas pour les preuves : `Critère C4 · Pipeline CI/CD · PR #37` en Inter 24 px, fond ardoise à 85 % d'opacité.
- Mise en avant dans une capture : cadre arrondi turquoise de 4 px, ou zoom progressif. Pas de flèches rouges dessinées à main levée.
- Schémas : fond bleu nuit, boîtes ardoise, flèches turquoise, statut en vert, orange ou corail.

## Règles pour les images générées par IA

1. **Aucun texte dans l'image** : les modèles déforment les lettres. Les titres sont ajoutés au montage.
2. **Aucune marque, aucun logo, aucun personnage protégé** : objets de collection génériques uniquement (vinyle sans étiquette, appareil photo argentique sans marque, figurine robot de fantaisie, pièces de monnaie anciennes, timbres, montre de poche, carte à collectionner au dos uni).
3. **Aucune personne identifiable** : au plus des mains, ou une silhouette floue.
4. **Format 16:9** pour les fonds et les clips ; **1:1** pour le logo.
5. **Cohérence** : générer d'abord l'image clé (prompt I-02), puis la joindre comme référence de style à chaque nouvelle demande.
6. **Transparence** : si un filigrane apparaît sur une image générée, ne pas le retirer ; mentionner dans le générique de fin que l'habillage a été généré avec Gemini.
