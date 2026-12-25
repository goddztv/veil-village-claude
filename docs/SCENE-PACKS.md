# Scene packs

A scene pack is a folder of data in `scenes/`: a `manifest.json` and light `.glb` models. It never runs code.

*Em português: uma cena é só uma pasta com `manifest.json` e modelos `.glb`. Copie a pasta `vila-do-veu`, troque os modelos e abra com `?cena=nome-da-pasta`.*

## Make one

1. Copy `scenes/vila-do-veu` to `scenes/my-scene` (lowercase letters, numbers and hyphens).
2. Change the manifest and the models.
3. Run `npm run demo` and open `http://127.0.0.1:4817/?cena=my-scene`.
4. The demo goes through all seven statuses and one invasion per round, so you can check every station.

## Manifest

Positions are `[x, z]` on the ground, in meters, or `[x, y, z]` with height. The camera looks from +z.

| Field | Meaning |
|---|---|
| `name`, `license`, `credits` | Required for a pull request |
| `ring` | `center` and `radius` of the path everyone walks along. Keep it clear of buildings |
| `scenery` | Models placed at the origin, such as ground and mountains |
| `actor`, `props` | The character and the objects it holds |
| `sign` | A model with `at` and `turn` |
| `battle` | Optional; without it the scene has no invasion. `model`, `rift` (where invaders come from), `front` (where they gather), `via` (way in from the ring) and at least 4 `spots`. The last three spots are for the guards |
| `stations` | All seven keys below, always |

Station keys: `missoes`, `selos`, `arena`, `santuario`, `quadro`, `cha`, `arvore`. Each one has:

| Field | Meaning |
|---|---|
| `label`, `label_en` | The name shown in the scene, in Portuguese and in English. Without `label_en`, `label` is used for both |
| `model`, `at`, `turn`, `scale` | Model, position, rotation in radians and optional size |
| `tag` | Where the label floats, relative to the station |
| `via` | The way in, relative to the station. The path from the ring to `via` must be free |
| `spots` | Where agents stand, relative to the station. `arvore` uses `[]`: idle agents walk along the ring |

## Models

The easiest way is to keep `shinobi`, `aderecos` and `rasga-veu` and change only the buildings. If you replace them, keep these node names, because the animation looks for them:

- **Actor:** `tronco` holding `cabeca`, `bracoE`, `bracoD`, `pernaE`, `pernaD`. About 1.6 m tall, facing +z.
  Optional pieces, one set per agent: heads `capuz`, `coque`, `rabo`, `franja` (and `chapeu` for the guards), faces `veu` or `sorriso`, and gear `rolo`, `cachecol`, `bolsa`, `lampiao`. Pieces that do not exist are skipped.
- **Props:** `pergaminho` (with `papel`, `rolo`, `linha0` to `linha4`), `chamado`, `exclamacao`, `selo`, `sino`, `xicara`.
- **Invader:** `cabeca`, `bracoE`, `bracoD`.

Some material names have a special role: `luz` glows orange at night, `runa` glows blue, `fenda` glows violet on invaders, and `pele`, `faixa`, `cabelo` and `traje` are recolored for each agent.

Fixed for now: the camera, the lamp positions, the falling leaves around `arvore` and the Veil, a circle 16 m in radius around the origin.

## Before sending it

- Whole pack under 600 KB, with no textures or animation clips.
- Every asset is yours or CC0, with a source link in `credits`. Nothing from an existing franchise.
- A day and a night screenshot from `--demo` in the pull request (`?cena=my-scene&ceu=dia` and `&ceu=noite`).
