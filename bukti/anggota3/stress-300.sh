#!/bin/sh
URL_HEALTH="http://10.149.68.164:3011/health"
URL_LOGIN="http://10.149.68.164:3011/login"
TOTAL=300
CONC=25
OUT="bukti/anggota3/hasil-300.log"
: > "$OUT"

seq 1 "$TOTAL" | xargs -P "$CONC" -I {} sh -c '
  code_h=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "'"$URL_HEALTH"'")
  code_l=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "'"$URL_LOGIN"'")
  echo "req={}: health=$code_h login=$code_l"
' >> "$OUT"

echo "Total baris: $(wc -l < "$OUT")"
echo "Health 200: $(grep -c 'health=200' "$OUT")"
echo "Login 200:  $(grep -c 'login=200' "$OUT")"
echo "Gagal/non-200: $(grep -Ev 'health=200 login=200' "$OUT" | wc -l)"
