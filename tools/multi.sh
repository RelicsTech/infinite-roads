#!/bin/bash
# renders several views in parallel: tools/multi.sh out.jpg cols 'json' 'json' ...   (JOBS lanes, SP = scratch folder)
SP=${SP:-/tmp/infinite-roads}; S=$SP/shots; mkdir -p $S; o=$1; c=$2; shift 2; a=("$@"); J=${JOBS:-3}; n=${#a[@]}; f=()
for ((j=0;j<J;j++)); do v=(); for ((i=j;i<n;i+=J)); do v+=("${a[i]}"); done; [ ${#v[@]} -gt 0 ] && { rm -f $S/q$j*.png; timeout 115 node tools/shot.mjs $S/q$j.png "${v[@]}" > $S/lq$j 2>&1 & }; done; wait
for ((i=0;i<n;i++)); do j=$((i%J)); k=$((i/J)); m=$(( (n-j+J-1)/J )); [ $m -gt 1 ] && f+=("$S/q${j}_$k.png") || f+=("$S/q$j.png"); done
grep -h -A25 ERR $S/lq* | cut -c1-500 | head -40; grep -ho '"i":.*' $S/lq* | cut -c1-420; python3 "$(dirname "$0")/sheet.py" $S/$o $c "${f[@]}"
