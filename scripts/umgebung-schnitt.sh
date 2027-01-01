#!/bin/sh
# Schneidet die Umgebungsaufnahmen zu: sh scripts/umgebung-schnitt.sh <ordner mit reden.mp3, jubel1.mp3 …>   (Quellen: public/sounds/QUELLEN.md)
Z="$(dirname "$0")/../public/sounds"
s() { [ -f "$1/$2.mp3" ] || return 0; ffmpeg -v error -y -ss "$3" -t "$4" -i "$1/$2.mp3" -af "$5" -ar 48000 -b:a "$6" -map_metadata -1 "$Z/amb_$2.mp3"; }
s "$1" reden 12 122 "highpass=f=130:p=2" 112k
s "$1" jubel1 0 19.5 "highpass=f=140,afade=t=out:st=17:d=2.5" 128k
s "$1" jubel2 0 11.6 "highpass=f=160,afade=t=out:st=9.6:d=2" 112k
s "$1" fluegel 0 3.3 "highpass=f=170:p=2,highpass=f=170:p=2,afade=t=out:st=2.3:d=1" 128k
s "$1" schwarm 20.4 10.5 "highpass=f=320:p=2,afade=t=in:d=0.25,afade=t=out:st=6.5:d=4" 128k
s "$1" alarm1 1.8 27 "highpass=f=380:p=2,highpass=f=380:p=2" 128k
s "$1" alarm2 1.05 25.5 "highpass=f=400" 112k
s "$1" alarm3 0 30 "highpass=f=350,volume=-6dB" 112k
# Staunen: s2 <ordner> <quelle> <ziel> <von> <dauer>   (nur wenn die Quellen im Ordner liegen)
s2() { [ -f "$1/$2.mp3" ] || return 0; ffmpeg -v error -y -ss "$4" -t "$5" -i "$1/$2.mp3" -af "highpass=f=170,afade=t=in:d=0.04,afade=t=out:st=$(echo "$5 - 0.7" | bc):d=0.7" -ar 48000 -b:a 112k -map_metadata -1 "$Z/amb_$3.mp3"; }
s2 "$1" ooh1 ooh1 1.0 3.0
s2 "$1" ooh1 ooh2 5.6 3.3
s2 "$1" ooh1 ooh3 11.6 2.3
s2 "$1" ooh2 ooh4 0 2.4
s2 "$1" ooh2 ooh5 3.4 2.7
s2 "$1" staunen1 staunen1 0 2.6
s2 "$1" staunen2 staunen2 5.2 3.0
s2 "$1" staunen2 staunen3 12.45 2.3
