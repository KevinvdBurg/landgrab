#!/bin/zsh
# Double-click to open a game server on this Mac and the game in your browser.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js is needed: https://nodejs.org"; read -r; exit 1; }
(sleep 1.5; open "http://localhost:8080") &
exec node server.mjs
