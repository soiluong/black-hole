#!/bin/bash
# tools/shoot.sh <prefix> [res=1728x1117] [views="0 1 2 3 4"] — open the page in a fresh Safari tab and save one render per view
P=${1:-s}; RES=${2:-1728x1117}; VIEWS=${3:-"0 1 2 3 4"}
pkill -f "tools/server.mjs"; sleep 0.3
export SID=$RANDOM$RANDOM
(cd "$(dirname "$0")/.." && nohup node tools/server.mjs ${SRC:-src/index.html} 8377 /private/tmp/bh-out > /private/tmp/bh-out/server.log 2>&1 &)
sleep 0.7
open ${BG--g} -a Safari "http://localhost:8377/?dbg&res=$RES&n=$SID$QS"
for i in $(seq 1 30); do sleep 0.7; R=$(curl -s -m 8 -X POST "localhost:8377/push?t=6" --data 'return self.BH?document.getElementById("e").textContent||"ok":"wait"'); [ "$R" != '"wait"' ] && [ -n "$R" ] && [ "$R" != "timeout" ] && break; done
echo "page: $R"
for v in $VIEWS; do
  curl -s -m 100 -X POST localhost:8377/push --data "BH.S[8]=20; BH.view($v); ${EXTRA}; return await shot('$P$v')" ; echo
done
