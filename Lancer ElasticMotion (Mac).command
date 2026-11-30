#!/bin/bash
# ElasticMotion Studio — double-clique ce fichier pour ouvrir le Studio.
# (La première fois : clic droit > Ouvrir, puis « Ouvrir » dans la fenêtre de macOS.)
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/.volta/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

if ! command -v npm >/dev/null 2>&1; then
  osascript -e 'display dialog "Il faut d’abord installer Node.js (version LTS), puis relancer ce fichier." buttons {"Ouvrir nodejs.org"} default button 1 with title "ElasticMotion Studio"' >/dev/null 2>&1
  open "https://nodejs.org/fr/download"
  exit 1
fi

# Déjà ouvert ? on affiche juste la page.
if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1; then
  open "http://localhost:3000"
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "Première ouverture : installation (une minute environ)…"
  npm install --legacy-peer-deps || { echo; echo "L'installation a échoué. Vérifie ta connexion internet puis relance."; read -r -p "Appuie sur Entrée pour fermer."; exit 1; }
fi

echo
echo "ElasticMotion Studio démarre sur http://localhost:3000"
echo "Laisse cette fenêtre ouverte pendant que tu travailles (ferme-la pour arrêter le Studio)."
echo
(for i in $(seq 1 40); do sleep 0.5; if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1; then open "http://localhost:3000"; break; fi; done) &
npm run dev
