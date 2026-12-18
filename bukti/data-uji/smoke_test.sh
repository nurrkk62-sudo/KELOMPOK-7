#!/usr/bin/env bash
set -euo pipefail
BASE_URL="${1:-http://10.149.68.164:3001}"
USER_NAME="${2:-user}"
USER_PASS="${3:-user123}"
COOKIE="/tmp/cookies_bioskop_uji.txt"

curl -fsS "${BASE_URL}/health" && echo ""
curl -fsS -L -c "$COOKIE" -b "$COOKIE" -X POST -d "username=${USER_NAME}&sandi=${USER_PASS}" "${BASE_URL}/login" > /dev/null
curl -fsS -L -b "$COOKIE" -c "$COOKIE" -X POST -d "pelanggan=Uji+Asisten&q_S1=1" "${BASE_URL}/simpan" | grep -oE 'TKT-[0-9A-Za-z_-]+|Nota gagal[^<]*' | head -n 5 || true
curl -fsS -b "$COOKIE" "${BASE_URL}/riwayat" | grep -oE 'TKT-[0-9A-Za-z_-]+|Uji Asisten' | head -n 8 || true
