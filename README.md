# Gust Spin

**Turn Link's spin attack into a gust of wind.** Steer his magic spin with the left stick and he sweeps across the
field, sword out, with dust and grit whirling up behind him.

![Link crossing Hyrule Field in one spin attack](https://raw.githubusercontent.com/loltour/gust-spin-longshot/main/media/cover.png)

> **You need the magic spin first.** The mod does nothing until Link has the **Gift of Improved Spin**.

## What it does

![A fully charged spin, with Link moving and dust whirling up](https://raw.githubusercontent.com/loltour/gust-spin-longshot/main/.github/preview.webp)

- **Move while you spin.** In the normal game a spin attack roots Link to the spot. Now he starts with a burst of speed,
  much faster than he runs, and eases off as the spin ends.
- **You steer.** He goes where you point the left stick, and faces that way. Leave the stick alone and he spins on the
  spot.
- **It kicks up dust.** Dust and grit whirl round with his sword and hang in the air along his path.
- **It respects the world.** He slides along walls and follows slopes.

## How to use it

Do a spin attack and hold the left stick in the direction you want to go. Charge it fully to travel further.

It works for both child and adult Link. Before you have the gift, the spin is the game's own.

## Settings

In the game's **Mods** tab, on Gust Spin's page:

| Setting | Options | |
|---|---|---|
| **Spin movement** | On / Off | Off gives you the game's own spin back |
| **Spin distance** | Normal, +25%, +50%, +100% | How far a spin takes him; the spin takes as long as before |

A spin on Normal covers about 4 metres, or 7 when fully charged.

## Install

In the Longshot launcher, click **Add mods**, search for **Gust Spin** and click **Install**. The first time you play, the
game asks for the mod's permissions: it reads your stick and what Link is doing, moves him, and draws the dust.

## Good to know

- The dust looks the same everywhere: it doesn't change with the ground or the light.
- In multiplayer, every player in the room runs the mod.

## For modders

The movement is in `src/main.ts` and the dust in `src/wind.ts`, each with its numbers at the top. Found a bug or have an
idea? [Open an issue](https://github.com/loltour/gust-spin-longshot/issues).

[MIT licence](https://github.com/loltour/gust-spin-longshot/blob/main/LICENSE)
