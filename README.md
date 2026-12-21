# Gust Spin

A Longshot script mod (`loltour/gust-spin`): Link moves fast with the left stick while he does a magic spin attack.

## Settings

On the mod's page in the Mods tab:

- `Spin movement`: on or off. Off, the spin is the game's own.
- `Spin distance`: Normal, +25%, +50% or +100%. It scales his speed; the spin takes as long as before.

## How it works

While Link's spin attack plays, the left stick moves him (a burst that eases to a cruise), along the camera's view,
until his body stops turning (0.44 s, 0.72 s fully charged; the rest is recovery), and he faces that way. A spin
without magic is left as the game has it. His own controls root him during the spin, so the mod moves him itself
(`player.setPosition`). That move is not swept, so each step is checked with two rays first: one ahead at waist height
for walls, one down for the ground. Tune the constants at the top of `src/main.ts`; `SPINS` has the game's names for
the spin's body animations.

The spin also whirls up dust and grit, the way his sword turns; what he picks up stays behind him as he moves on.
The mod draws them itself (`gfx.world`); their numbers are at the top of `src/wind.ts`.

## Files

- `src/main.ts`: the mod. The game compiles it as it loads it, and reloads it when a file changes.
- `src/wind.ts`, `fx/`: the wind, and its dust sprite and grit model.
- `mod.toml`: its id, version, permissions and settings (the game's manifest: docs/modding/manifest.md). Its first
  line, `#:schema`, names the manifest's JSON Schema for your editor (Even Better TOML, taplo; `types/mod.schema.json`
  is a copy of it).
- `types/`: the API's types for your editor and TypeScript 7's `tsgo`, written by `Longshot.exe mod types`.

`Longshot.exe mod check` checks it as the game would take it (`--types`: with tsgo too), and `mod run` plays it.

To release a version, set it in `mod.toml`, then tag the commit with it (`git tag v1.0.0`) and push the tag: players add
the repository's URL as a source and install the mod from it, and each new tag is an update.

## License

[MIT](LICENSE)
