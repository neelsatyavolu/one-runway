#!/bin/zsh
# 100 one-hour shifts, five at a time (about 25 s).
cd "${0:h}/.." && d=$(mktemp -d)
for k in 0 1 2 3 4; do node --experimental-strip-types --no-warnings tools/soak.ts $((k*20+1)) 20 60 > $d/$k & done; wait
cat $d/* | grep -B1 -A4 "!" | head -${1:-30}
awk '/landed/{for(i=1;i<=NF;i++){if($i=="landed")l+=$(i+1);if($i=="departed")d+=$(i+1);if($i=="around")g+=$(i+1);if($i=="conflicts")c+=$(i+1)}n++}/!/{b++}END{print n,"shifts, trouble lines",b+0,"; per hour: landed",l/n,"departed",d/n,"around",g/n,"conflicts",c/n}' $d/*
