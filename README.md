# Gust Spin

A Longshot script mod (`local/gust-spin`): Link moves fast with the left stick while he does a magic spin attack.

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

## Files

- `src/main.ts`: the mod. The game compiles it as it loads it, and reloads it when a file changes.
- `mod.toml`: its id, version, permissions and settings (the game's manifest: docs/modding/manifest.md). Its first
  line, `#:schema`, names the manifest's JSON Schema for your editor (Even Better TOML, taplo; `types/mod.schema.json`
  is a copy of it).
- `types/`: the API's types for your editor and TypeScript 7's `tsgo`, written by `Longshot.exe mod types`.

`Longshot.exe mod check` checks it as the game would take it (`--types`: with tsgo too), and `mod run` plays it.

To share it, first put your own name as its id's owner if it is still `local` (`id = "yourname/..."`). Then push
this folder to a git repository and tag each release with its version (`git tag v0.1.0`, then push the tag): players
add the repository's URL as a source and install the mod from it, and each new tag is an update. Submit a release to
the Longshot mods index to list it for every player, and `mod pack` makes an `.lsmod`, the mod in one file
(docs/modding/getting-started.md, step 9; an index of your own: docs/modding/publishing.md).
