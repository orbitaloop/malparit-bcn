#!/bin/zsh
# Test: chases with an automatic rider (tools/scen/police.js) and speed of the stars (tools/scen/heat.js).
cd "$(dirname "$0")/.."; T=$(mktemp -d); U="?play=1&hour=17.5&no=bun"
(node tools/ai-lab.mjs tools/scen/police.js pol --url "$U" --quiet > $T/a 2>&1) & (node tools/ai-lab.mjs tools/scen/heat.js heat --url "$U" --quiet > $T/b 2>&1) & wait; tail -n 14 $T/a | cut -c1-400; tail -n 10 $T/b | cut -c1-400; rm -r $T
