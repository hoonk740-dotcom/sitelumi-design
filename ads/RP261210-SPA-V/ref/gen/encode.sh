# 사용: bash encode.sh h|v [입력 무음 mp4] [버전 v1] [웹 접미사]  → deliver/ 4K·FHD, out/web*_*.mp4, out/poster*_*.jpg
o=$1; F=../songhaeon-adrecruit/bin/ffmpeg.exe; w=$([ $o = h ] && echo 가로 || echo 세로)
s=${2:-out/silent_$o.mp4}; v=${3:-v1}; x=${4:-}
fhd=$([ $o = h ] && echo 1920:1080 || echo 1080:1920); web=$([ $o = h ] && echo 1280:720 || echo 720:1280)
C="-c:v libx264 -profile:v high -pix_fmt yuv420p -r 30 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 256k -ar 48000 -movflags +faststart -t 30"
$F -v error -y -i $s -i audio/mix.wav $C -preset slow -b:v 24M -minrate 24M -maxrate 24M -bufsize 24M -x264-params nal-hrd=cbr "deliver/송해온_해수온천_${w}_30초_4K_$v.mp4"
$F -v error -y -i $s -i audio/mix.wav -vf scale=$fhd:flags=lanczos $C -preset slow -b:v 16M -minrate 16M -maxrate 16M -bufsize 16M -x264-params nal-hrd=cbr "deliver/송해온_해수온천_${w}_30초_FHD_$v.mp4"
$F -v error -y -i $s -i audio/mix.wav -vf scale=$web:flags=lanczos $C -preset slow -b:v 1.4M -maxrate 2M -bufsize 3M -b:a 128k out/web${x}_$o.mp4
$F -v error -y -ss 12.8 -i $s -frames:v 1 -vf scale=$web -q:v 3 out/poster${x}_$o.jpg
echo done $o
