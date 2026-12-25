<div align="center">

<img src="docs/title.jpg" alt="Landgrab title screen: floating islands at sunset" width="100%">

# Landgrab

You live on a floating island, and the only way to grow is to pull pieces off the other islands.

It's a real-time strategy game that runs in the browser, for 1 to 4 players.

[![MIT licence](https://img.shields.io/badge/licence-MIT-b6e05a?style=for-the-badge&labelColor=0b222c)](LICENSE)
![WebGPU](https://img.shields.io/badge/graphics-WebGPU-ff9d3f?style=for-the-badge&labelColor=0b222c)
![1 to 4 players](https://img.shields.io/badge/players-1_to_4-6fb0ff?style=for-the-badge&labelColor=0b222c)
![One HTML file](https://img.shields.io/badge/the_game-one_HTML_file-ffd24a?style=for-the-badge&labelColor=0b222c)

</div>

## The idea

Most strategy games give you gold or wood to collect. Here you take other people's land.

You shoot a harpoon at a rival island and pull until a piece tears off. Then you have to choose. If you keep it, your island gets bigger and your core is better protected. If you burn it, you get fuel to build with. You can't burn your own land, so for fuel you need loose rocks or someone else's land. Rival land gives more.

<table>
  <tr>
    <td width="50%"><img src="docs/tear.jpg" alt="Ropes between four floating islands by day"><br>Day, the first ropes go out</td>
    <td width="50%"><img src="docs/sunset.jpg" alt="Three upgrade cards at sunset"><br>Sunset, if you stop stealing your island starts to crumble</td>
  </tr>
  <tr>
    <td><img src="docs/night.jpg" alt="Islands fighting at night among clouds"><br>Night, with a core under attack</td>
    <td><img src="docs/core.jpg" alt="A core exploding in a ring of light"><br>A core that just broke</td>
  </tr>
</table>

After nine minutes a storm starts and the outer land breaks away. The last core standing wins.

## Play

You need a recent Chrome or Edge, because the game uses WebGPU. I haven't tested it in Safari yet.

To play alone against three computer rivals, click Code and then Download ZIP, unzip it and double-click `app/landgrab.html`. You don't have to install anything.

### Play with friends

One person runs the server, the others only need a browser. For the server you need [Node.js](https://nodejs.org) 20 or newer on macOS or Linux.

```sh
git clone https://github.com/KevinvdBurg/landgrab.git
cd landgrab/app
npm install
npm start
```

1. Open `http://localhost:8080`, click "Play with friends" and then "Open a room".
2. Friends on the same wifi open the `https://` address from the terminal and fill in the room code.
3. Their browser gives a certificate warning, because the certificate is made on your own computer. Click "Advanced" and then "Proceed".

You can play with 2 to 4 people. The computer plays the empty seats. If someone loses connection the computer takes over until they are back.

## How it works

| Build | What it does |
|---|---|
| Harpoon | Hooks land and pulls until it tears off |
| Cutter | Flies out and cuts ropes |
| Crew | Walk over your ropes, hack land loose and attack open cores |
| Cannon | Damages land, so it tears off sooner |

Some rules that are good to know:

- You can only damage a core when the land next to it is gone. A core without any land also falls.
- If a rival pulls your land, you can hook it yourself and pull back. One of the two ropes will snap.
- Big islands tear more easily, and stealing from the biggest island gives extra fuel.
- Every island has three special pieces. Gold gives double fuel, a fort takes half the damage, and powder damages the biggest rival when you burn it.
- The fuel you earn also levels up your core. With every level you pick an upgrade.

<details>
<summary>Controls</summary>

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

## How it's built

The islands, clouds, sounds and music are all made in code, there are no downloaded models or recordings. The music gets faster and louder when the match gets more dangerous.

For multiplayer the server only puts the orders in the right sequence and sends them to everyone. Every browser then calculates the same match. They also compare results, so if one browser is out of sync it gets corrected. Particles and falling rocks are only visual and never change the outcome.

```mermaid
flowchart LR
  A[Your orders] --> S((Server<br>puts orders in turns))
  B[Friends' orders] --> S
  S --> R1[Rules in your browser]
  S --> R2[Rules in their browsers]
  R1 --> V1[Graphics, sound, music]
  R2 --> V2[Graphics, sound, music]
```

It uses [three.js](https://threejs.org) for the graphics, [Rapier](https://rapier.rs) for the falling rocks, [ws](https://github.com/websockets/ws) for multiplayer and [esbuild](https://esbuild.github.io) for the build.

| Folder | What is in it |
|---|---|
| `app/` | The game, its server and its tests |
| `app/src/engine/` | Islands, sky, clouds, particles and physics |
| `prototype/src/` | The rules and the computer rivals, the game still uses these |
| `prototype/` | The first playable version, with simpler graphics |

### Working on it

Run this in `app/`, on macOS or Linux:

```sh
npm install
npm run build      # creates landgrab.html
npm start
```

`npm run gate` runs all the tests. It needs Google Chrome and I only ran it on a Mac, so on another system you may have to change `app/test/chrome.mjs`. If you only want to test the rules, run `npm install` and `npm run gate:rules` in `prototype/`.

## Licence

[MIT](LICENSE), so you can use it for whatever you want. The libraries and fonts have [their own licences](THIRD_PARTY_LICENSES.md).
