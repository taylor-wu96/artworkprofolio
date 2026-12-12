#!/usr/bin/env bash
# 重新產生 tools/fonts/*.woff2（平常不用跑；只有換字體版本或補缺字時才需要）。
# 需要：python3 -m venv venv && venv/bin/pip install fonttools brotli，再把 venv/bin 放進 PATH。
set -euo pipefail

# 思源繁中版沒收、要從簡中版補的字。改這裡時，src/lib/fonts.mjs 的 range 也要一起改。
EXTRA='U+34D3'
LATIN='U+0020-024F,U+02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2116,U+2122,U+2190-2199,U+2212,U+2215,U+25A0-25CF'

OUT="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
REPO=https://raw.githubusercontent.com/google/fonts/main/ofl
cd "$TMP"

curl -sSfL "$REPO/inter/Inter%5Bopsz%2Cwght%5D.ttf" -o inter.ttf
curl -sSfL "$REPO/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf" -o mono.ttf
curl -sSfL "$REPO/notosanstc/NotoSansTC%5Bwght%5D.ttf" -o sans-tc.ttf
curl -sSfL "$REPO/notoseriftc/NotoSerifTC%5Bwght%5D.ttf" -o serif-tc.ttf
curl -sSfL "$REPO/notosanssc/NotoSansSC%5Bwght%5D.ttf" -o sans-sc.ttf
curl -sSfL "$REPO/notoserifsc/NotoSerifSC%5Bwght%5D.ttf" -o serif-sc.ttf

# 只留站上用的字重 400–600。
fonttools varLib.instancer inter.ttf opsz=14 wght=400:600 -o inter-i.ttf -q
fonttools varLib.instancer mono.ttf wght=400:600 -o mono-i.ttf -q
fonttools subset inter-i.ttf --unicodes="$LATIN" --flavor=woff2 \
  --layout-features='kern,liga,calt,ccmp,locl,mark,mkmk,tnum,case' --output-file="$OUT/inter-latin.woff2"
fonttools subset mono-i.ttf --unicodes="$LATIN" --flavor=woff2 \
  --layout-features='kern,ccmp,locl,mark,mkmk,zero' --output-file="$OUT/jetbrains-mono-latin.woff2"

for k in sans serif; do
  fonttools varLib.instancer $k-tc.ttf wght=400:600 -o $k-i.ttf -q
  fonttools subset $k-i.ttf --unicodes='*' --flavor=woff2 \
    --layout-features='kern,ccmp,locl,mark,mkmk,palt,halt' --output-file="$OUT/noto-$k-tc.woff2"
  fonttools subset $k-sc.ttf --unicodes="$EXTRA" --output-file=$k-x.ttf
  fonttools varLib.instancer $k-x.ttf wght=400:600 -o $k-xi.ttf -q
  fonttools subset $k-xi.ttf --unicodes='*' --flavor=woff2 --output-file="$OUT/noto-$k-tc-extra.woff2"
done
