#!/bin/sh
# Run once the 864 composed frames, poster and score/Foley stems are present.
set -eu
cd "$(dirname "$0")/../.."
python3 tools/launch/mix.py
cp output/launch/render/cover.jpg output/Between-Worlds-Key-Art.jpg
export_film() {
  file=$1
  bitrate=$2
  shift 2
  ffmpeg -v error -y -framerate 30 -start_number 0 -i output/launch/render/f%04d.jpg \
    -i output/launch/mix.wav -map 0:v:0 -map 1:a:0 \
    -vf 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p' \
    -c:v libx264 -preset medium -profile:v high -level 4.1 "$@" \
    -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
    -force_key_frames '0,1.6,4.8,6.4,9.6,12.8,14.4,16,17.6,19.2,22.4,25.6' \
    -c:a aac -b:a "$bitrate" -ar 48000 -t 28.8 -movflags +faststart \
    -metadata title='两界 · 凌空逐影 | BETWEEN WORLDS' "output/$file.mp4"
}
export_film Between-Worlds-Launch 256k -crf 15 -maxrate 45M -bufsize 50M
export_film Between-Worlds-Web 192k -crf 21 -maxrate 6600k -bufsize 9M
