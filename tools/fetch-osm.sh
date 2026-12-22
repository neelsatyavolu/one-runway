#!/bin/zsh
# Downloads the OpenStreetMap extracts for KSAN. Waits and retries: the public server is often full.
cd "${0:h}/../data/ksan/raw" || exit 1
for name in airfield context; do
  wait=15
  for try in {1..9}; do
    curl -s -m 200 -A "one-runway-build/0.1" --data-urlencode "data@$name.overpassql" -o "$name.part" https://overpass-api.de/api/interpreter
    if python3 -c "import json,sys; sys.exit(0 if json.load(open('$name.part'))['elements'] else 1)" 2>/dev/null; then
      mv "$name.part" "$name.json"; echo "$name: ok after $try"; break
    fi
    echo "$name: try $try failed, waiting ${wait}s"; sleep $wait; wait=$((wait*2 > 240 ? 240 : wait*2))
  done
  [[ -e "$name.part" ]] && { rm -f "$name.part"; echo "$name: gave up"; exit 1; }
  sleep 5
done
