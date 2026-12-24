# Govi

Intégration Home Assistant pour piloter **zone par zone** une bande Govee H612A (5 m), en local via le Wi-Fi.

- une lumière pour la bande entière et une lumière par zone (couleur, luminosité, marche/arrêt) ;
- l'action `govi.paint` pour peindre plusieurs zones d'un coup.

## Prérequis

Dans l'app **Govee Home** : bande → réglages → activer **Contrôle LAN**. Donner à la bande une adresse IP fixe dans la box.

## Installation

1. Marketplace → menu ⋮ → **Dépôts personnalisés** → `https://github.com/mitfd/govi`, type **Intégration**.
2. Télécharger **Govi**, puis redémarrer Home Assistant.
3. Paramètres → Appareils et services → Ajouter une intégration → **Govi** : saisir l'IP et le nombre de zones.

## Carte visuelle

Chargée automatiquement avec l'intégration :

```yaml
type: custom:govi-strip-card
entity: light.bande_h612a
zones: 10
```

## Exemple

```yaml
action: govi.paint
target:
  entity_id: light.bande_h612a
data:
  segments: [1, 2, 3]
  rgb_color: [255, 0, 0]
  brightness_pct: 60
```

## Limites

- Une zone allume ses LED de couleur **ou** sa LED blanche, pas les deux : les blancs et tons pâles passent automatiquement sur la LED blanche.

- La bande n'accuse pas réception : l'état affiché est supposé.
- Le nombre de zones est de 10 par défaut (mesuré sur une H612A de 5 m), modifiable dans les options.

Format des trames établi d'après [teh-hippo/ha-govee-led-ble](https://github.com/teh-hippo/ha-govee-led-ble) (MIT).
