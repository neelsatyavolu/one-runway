#!/bin/zsh
# tools/look.sh <shift> <seconds> <mode> [name] : one picture of a running shift
cd "${0:h}/.."
EVAL="one.skip($2);${JS:-0};one.view.setCamera('$3',one.game.selected);0" THEN=${THEN:-3000} node tools/shot.mjs "http://localhost:5199/?shift=$1&test${Q:-}" shots/${4:-$3}.png ${W:-1440} ${H:-900} ${WAIT:-6000}
