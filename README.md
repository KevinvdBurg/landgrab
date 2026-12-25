<div align="center">

<img src="docs/title.jpg" alt="Landgrab title screen: floating islands at sunset" width="100%">

# Landgrab

**You live on a floating island. The only way to grow is to rip pieces off everyone else's.**

A real-time strategy game for the browser, where land is the only money there is.

[![MIT licence](https://img.shields.io/badge/licence-MIT-b6e05a?style=for-the-badge&labelColor=0b222c)](LICENSE)
![WebGPU](https://img.shields.io/badge/graphics-WebGPU-ff9d3f?style=for-the-badge&labelColor=0b222c)
![1 to 4 players](https://img.shields.io/badge/players-1_to_4-6fb0ff?style=for-the-badge&labelColor=0b222c)
![One HTML file](https://img.shields.io/badge/the_game-one_HTML_file-ffd24a?style=for-the-badge&labelColor=0b222c)

[Play](#play) · [How it works](#how-to-win) · [Play with friends](#play-with-friends) · [Under the hood](#under-the-hood)

</div>

## Hook it. Tear it. Keep it or burn it.

Fire a harpoon into a rival's island and hold on while the rock strains, cracks and tears free. Then choose:

- **Keep it** and your island grows, with more room to build and more ground between them and your core.
- **Burn it** for fuel, and spend that on something nastier.

Your own land never burns. If you want fuel, somebody has to lose their garden.

<table>
  <tr>
    <td width="50%"><img src="docs/tear.jpg" alt="Ropes between four floating islands by day"><br><b>Day.</b> The first ropes go out.</td>
    <td width="50%"><img src="docs/sunset.jpg" alt="Three upgrade cards at sunset"><br><b>Sunset.</b> Stop stealing and your island starts to crumble.</td>
  </tr>
  <tr>
    <td><img src="docs/night.jpg" alt="Islands fighting at night among clouds"><br><b>Night.</b> Cores are open. Nobody is safe.</td>
    <td><img src="docs/core.jpg" alt="A core exploding in a ring of light"><br><b>Lights out.</b> One core fewer.</td>
  </tr>
</table>

After nine minutes the storm arrives and eats what's left, edge first. The last core standing wins.

## Play

You need a recent **Chrome or Edge** with WebGPU. Safari hasn't been tested yet.

**Just you against three rivals:** choose **Code → Download ZIP** above, unzip it, and double-click `app/landgrab.html`. The whole game is in that one file, with nothing to install.

### Play with friends

One person hosts, using [Node.js](https://nodejs.org) 20 or newer on macOS or Linux:

```sh
git clone https://github.com/KevinvdBurg/landgrab.git
cd landgrab/app
npm install
npm start
```

1. Open `http://localhost:8080`, choose **Play with friends**, then **Open a room**.
2. Friends on the same wifi open the `https://` address shown in the terminal and type your four-letter code.
3. Their browser warns about the certificate once, because your computer made it. Choose **Advanced**, then **Proceed**.

Two to four people can play. The computer takes any empty seats, and steps in when someone drops out until they return.

## How to win

| | What it does |
|---|---|
| **Harpoon** | Hooks land and pulls until it tears off |
| **Cutter** | Flies out and cuts ropes |
| **Crew** | Ride your ropes, hack land loose and attack open cores |
| **Cannon** | Cracks land so it tears sooner |

**A few things worth knowing**

- A core can only be hurt once the land beside it is gone. A core with no land left falls too.
- Hook your own land while a rival pulls it and you're in a **tug of war**. One of the two ropes will snap.
- Big islands tear more easily, and robbing the biggest pays extra.
- Each island hides a **gold** piece worth double, a **fort** that shrugs off damage and a **powder** piece. Burn stolen powder and see who gets it.
- All the fuel you earn also levels up your core, and each level lets you pick an upgrade.

<details>
<summary><b>Controls</b></summary>

| Key | Action |
|---|---|
| Click | Hook land, cut a rope, choose |
| `W` `A` `S` `D`, scroll | Move and zoom |
| `Space` | Go home |
| `1` `2` `3` `4` | Build |
| `K` / `B` | Keep or burn |
| `F` | Hold your land |
| `E` | Upgrades |
| `T` | Crew raid or stay home |
| `P` | Pause menu |
| `M` | Sound |

</details>

## Under the hood

- **Everything is made by code.** The islands, clouds, sounds and music come from code, not from downloaded models or recordings.
- **The music follows the fight.** It speeds up and adds layers as the match gets dangerous.
- **Rules and spectacle stay apart.** Particles and falling rubble never change who wins.
- **Everyone plays the exact same match.** The server only passes on orders. Each browser works out the match itself and they compare notes, so a player who drifts out of step is put right.

```mermaid
flowchart LR
  A[Your orders] --> S((Server<br>puts orders in turns))
  B[Friends' orders] --> S
  S --> R1[Rules in your browser]
  S --> R2[Rules in their browsers]
  R1 --> V1[Graphics, sound, music]
  R2 --> V2[Graphics, sound, music]
```

Built with [three.js](https://threejs.org) on WebGPU, [Rapier](https://rapier.rs) for rubble, [ws](https://github.com/websockets/ws) for multiplayer and [esbuild](https://esbuild.github.io) to pack it.

| Folder | What's inside |
|---|---|
| `app/` | The game, its server and its tests |
| `app/src/engine/` | Islands, sky, clouds, particles and physics |
| `prototype/src/` | The rules and computer rivals, which the game still uses |
| `prototype/` | The first playable version, with simpler graphics |

### Change something

On macOS or Linux, from `app/`:

```sh
npm install
npm run build      # packs everything into landgrab.html
npm start
```

`npm run gate` runs the full test set. It needs Google Chrome and was made on a Mac, so other systems may need changes in `app/test/chrome.mjs`. For a quick check of the rules alone, run `npm run gate:rules` from `prototype/`.

## Licence

[MIT](LICENSE). Take it, change it, build on it. The libraries and fonts inside keep [their own licences](THIRD_PARTY_LICENSES.md).
