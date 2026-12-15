# Prompts pour Gemini

Prompts prêts à coller dans l'application Gemini (abonnement Google AI Pro) pour produire l'habillage décrit dans le [guide de style](guide-style.md). Les prompts sont en anglais : les modèles d'image et de vidéo y obéissent plus précisément. Les titres et textes français sont ajoutés au montage, jamais dans l'image.

## Mode d'emploi

- **Images** : outil de création d'images de Gemini (Nano Banana Pro). Commencer par **I-02** (image clé), puis la joindre à chaque demande suivante avec la consigne *« Use the attached image as the style reference. »*
- **Vidéos** : outil vidéo de Gemini (Veo). Les clips durent environ 8 secondes et le quota quotidien est faible avec l'abonnement Pro (quelques vidéos par jour) : **4 clips en tout**, à étaler sur plusieurs jours. Partir d'une image validée (*image to video*) donne un résultat plus cohérent qu'un texte seul.
- **Musique** : outil de création musicale de Gemini (morceaux de 30 secondes).
- Ranger chaque résultat retenu sous le nom indiqué (`assets/` pour les images légères dans Git, Google Drive `generes/` pour les clips et la musique) et cocher la ligne.

## Images

| ID | Asset | Fichier | Fait |
|---|---|---|---|
| I-01 | Logo (pictogramme seul) | `assets/logo.png` | ☐ |
| I-02 | Image clé : la vitrine | `assets/key-visual.png` | ☐ |
| I-03 à I-09 | Fonds des chapitres 1 à 7 | `assets/chapitre-1.png` … | ☐ |
| I-10 | Miniature de la vidéo | `assets/miniature.png` | ☐ |

### I-01 — Logo

```
Minimalist logo symbol for a collectibles marketplace startup called Collector.shop.
A simple geometric display case (a glass cabinet seen from the front) whose shelves
subtly form a network of connected nodes. Flat vector style, warm gold (#E0A93B)
on a deep navy background (#0E1726), thin turquoise (#2BB3A3) accent lines.
Centered, generous margins, square 1:1. No text, no letters, no gradients overload,
no existing brand resemblance.
```

### I-02 — Image clé (référence de style)

```
Cinematic wide shot of an elegant collector's display cabinet at night, seen slightly
from the side. Inside, softly spot-lit with warm golden light: a vintage film camera
without branding, a vinyl record without a label, antique coins, postage stamps,
a pocket watch, a small fantasy tin robot toy. The background is deep navy blue
(#0E1726). Thin glowing turquoise lines (#2BB3A3) run along the shelves and fade into
the darkness like a subtle data network connecting the objects. Calm, premium,
editorial photography, shallow depth of field, 16:9. No text, no logos, no people.
```

### I-03 à I-09 — Fonds de chapitre (série)

Joindre I-02 et utiliser ce modèle en remplaçant `[SUJET]` :

```
Use the attached image as the style reference (same palette, lighting and mood).
Create a 16:9 background image with plenty of empty dark space on the left third
for a title. Subject on the right: [SUJET].
Deep navy background, warm golden spotlight on the subject, thin turquoise network
lines. No text, no logos, no people.
```

| ID | Chapitre | `[SUJET]` |
|---|---|---|
| I-03 | 1. Processus qualité | `a jeweler's loupe resting on a stack of quality-inspection cards beside a small brass scale, suggesting careful measurement` |
| I-04 | 2. Architecture | `an architect's brass drafting compass over a blueprint whose lines become glowing turquoise connections between three small display boxes` |
| I-05 | 3. Expérimentation | `a glass terrarium-like sandbox cabinet containing small glowing building blocks being tested, laboratory atmosphere, vintage brass instruments` |
| I-06 | 4. Pipeline CI/CD | `a precise brass conveyor mechanism carrying sealed collectible boxes through a series of inspection gates, one gate glowing coral red and stopping a box` |
| I-07 | 5. Démonstration | `a collectible object being placed into a lit display case while a soft notification glow appears on a nearby shelf` |
| I-08 | 6. Sécurité | `a heavy antique vault door slightly open, revealing collectibles protected by layered translucent turquoise shields` |
| I-09 | 7. Bilan | `the complete display cabinet seen from the front, every shelf lit, a sense of accomplishment, dawn light starting to warm the navy background` |

### I-10 — Miniature

```
Use the attached image as the style reference. 16:9 thumbnail composition: the lit
display cabinet on the right, a large empty dark area on the left for a title,
higher contrast and slightly more saturated gold than the reference, crisp focus.
No text, no logos, no people.
```

## Clips vidéo (Veo)

| ID | Clip | Utilisation | Fichier (Drive) | Fait |
|---|---|---|---|---|
| V-01 | Ouverture | 0:00, avant le carton titre | `generes/V-01-ouverture.mp4` | ☐ |
| V-02 | Transition | Entre les chapitres (réutilisée, raccourcie) | `generes/V-02-transition.mp4` | ☐ |
| V-03 | Cloud | Fond du chapitre 3 pendant l'explication du lab | `generes/V-03-cloud.mp4` | ☐ |
| V-04 | Clôture | Fin du chapitre 7 | `generes/V-04-cloture.mp4` | ☐ |

### V-01 — Ouverture (à partir de I-02)

```
Animate the attached image. Slow cinematic dolly-in toward the display cabinet.
The warm spotlights gently turn on one by one on each collectible, then the thin
turquoise network lines light up along the shelves, connecting the objects.
Calm, premium mood. Soft ambient sound, no music, no dialogue, no text. 16:9.
```

### V-02 — Transition

```
Abstract transition: on a deep navy background, thin turquoise light lines draw a
simple network that converges into a warm golden point of light, which then expands
softly to fill the frame. Smooth, elegant, minimal. No text, no objects, no dialogue,
subtle whoosh sound. 16:9.
```

### V-03 — Cloud

```
Slow aerial movement above an abstract landscape of floating dark navy cubes
representing cloud servers, connected by thin turquoise light lines; a few cubes
glow warm gold as if hosting collectibles. Night atmosphere, calm, minimal,
no text, no logos, no dialogue. 16:9.
```

### V-04 — Clôture (à partir de I-09)

```
Animate the attached image. Slow dolly-out from the fully lit display cabinet while
dawn light gradually warms the background. All turquoise network lines pulse once,
gently. Peaceful ending. Soft ambient sound, no dialogue, no text. 16:9.
```

## Musique

| ID | Morceau | Utilisation | Fait |
|---|---|---|---|
| M-01 | Thème d'ouverture et de clôture | Sous V-01 et V-04 | ☐ |
| M-02 | Nappe de fond | En boucle très bas sous la voix (voir [audio.md](audio.md)) | ☐ |

```
M-01 : Short cinematic but understated intro theme, 30 seconds, warm felt piano and
soft analog synth pads, slow build, modern and elegant, ends with a gentle resolution.
No vocals.
```

```
M-02 : Minimal ambient background loop for a technical presentation, 30 seconds,
soft pulsing synth pad, very sparse, no melody that competes with speech, no drums,
no vocals, seamless loop.
```
