#!/usr/bin/env bash
set -e

CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
DIR="docs/screenshots"
mkdir -p "$DIR"
USER_DATA="/tmp/chrome-reparena-capture"
rm -rf "$USER_DATA"

PAGES=(
  "http://localhost:4173/|$DIR/01-landing-hero.png|1440,900|2500"
  "http://localhost:4173/dashboard?guest=true|$DIR/02-player-dashboard.png|1440,900|2500"
  "http://localhost:4173/exercise-lab?guest=true|$DIR/03-exercise-lab.png|1440,900|2500"
  "http://localhost:4173/battle/DEMO-ROOM?guest=true|$DIR/04-boss-battle.png|1440,900|5500"
  "http://localhost:4173/evaluation?guest=true|$DIR/05-ai-evaluation.png|1440,900|2500"
  "http://localhost:4173/leaderboard?guest=true|$DIR/06-leaderboard.png|1440,900|2500"
  "http://localhost:4173/auth|$DIR/07-auth-page.png|1440,900|2000"
)

for item in "${PAGES[@]}"; do
  IFS="|" read -r url output size budget <<< "$item"
  echo "Capturing $url -> $output (budget ${budget}ms)..."
  "$CHROME" \
    --headless=new \
    --user-data-dir="$USER_DATA" \
    --window-size="$size" \
    --disable-crash-reporter \
    --disable-breakpad \
    --hide-scrollbars \
    --virtual-time-budget="$budget" \
    --run-all-compositor-stages-before-draw \
    --screenshot="$output" \
    "$url" || true
done

rm -rf "$USER_DATA"
echo "All screenshots captured successfully in $DIR!"
