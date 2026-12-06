#!/bin/bash
# tools/critic.sh <round> — render the review set from the built index.html into /private/tmp/bh-critic/r<round>
R=${1:-1}; O=/private/tmp/bh-out; D=/private/tmp/bh-critic/r$R
cd "$(dirname "$0")/.." && node tools/build.mjs || exit 1
export SRC=index.html
push() { curl -s -m 150 -X POST "localhost:8377/push?t=140" --data "$1"; echo; }
C="[[1028,667,1400,900,'centre'],[160,120,1400,900,'corner']]"
rm -f $O/m[0-9L].* $O/i[0-9].*
for v in 0 1 2 3 4; do tools/shoot.sh x 3456x2234 "" > /dev/null; push "BH.S[8]=20; BH.view($v); return await shot('m$v',{small:1728,crops:$C})" > /dev/null; done
tools/shoot.sh x 3456x2234 "" > /dev/null; push "BH.S[8]=20; BH.view(0); BH.labels(); return await shot('mL',{small:1728})" > /dev/null
for v in 0 2 3; do tools/shoot.sh x 1206x2622 "" > /dev/null; push "BH.S[8]=20; BH.view($v); return await shot('i$v',{small:1300,crops:[[103,911,1000,800,'centre']]})" > /dev/null; done
rm -rf $D; mkdir -p $D
cp $O/m0.s.jpg $D/macbook-view1-full.jpg; cp $O/m0.centre.png $D/macbook-view1-crop-centre-100pct.png; cp $O/m0.corner.png $D/macbook-view1-crop-corner-100pct.png
cp $O/m1.s.jpg $D/macbook-view2-full.jpg; cp $O/m1.centre.png $D/macbook-view2-crop-centre-100pct.png
cp $O/m2.s.jpg $D/macbook-view3-full.jpg; cp $O/m2.centre.png $D/macbook-view3-crop-centre-100pct.png
cp $O/m3.s.jpg $D/macbook-view4-full.jpg; cp $O/m3.centre.png $D/macbook-view4-crop-centre-100pct.png
cp $O/m4.s.jpg $D/macbook-view5-full.jpg; cp $O/m4.centre.png $D/macbook-view5-crop-centre-100pct.png
cp $O/mL.s.jpg $D/macbook-view1-labels-on.jpg || true
cp $O/i0.s.jpg $D/iphone-view1-full.jpg; cp $O/i0.centre.png $D/iphone-view1-crop-centre-100pct.png
cp $O/i2.s.jpg $D/iphone-view3-full.jpg; cp $O/i3.s.jpg $D/iphone-view4-full.jpg
ls -la $D
