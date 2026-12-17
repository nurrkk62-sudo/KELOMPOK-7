#!/bin/sh
set -e

baca_nilai() {
  secret_file="/run/secrets/$1"
  env_val="$2"
  if [ -f "$secret_file" ]; then
    tr -d '\r\n' < "$secret_file"
  else
    printf '%s' "$env_val"
  fi
}

ENDPOINT="${AWS_ENDPOINT:-http://rustfs:9000}"
BUCKET="${AWS_BUCKET:-tiket-nota}"
ACCESS_KEY="$(baca_nilai rustfs_access "${AWS_ACCESS_KEY_ID:-}")"
SECRET_KEY="$(baca_nilai rustfs_secret "${AWS_SECRET_ACCESS_KEY:-}")"

if [ -z "$ACCESS_KEY" ] || [ -z "$SECRET_KEY" ]; then
  echo "ERROR: Kredensial S3/RustFS belum diatur (secret atau env kosong)." >&2
  exit 1
fi

export AWS_ENDPOINT="$ENDPOINT"
export AWS_BUCKET="$BUCKET"
export AWS_ACCESS_KEY_ID="$ACCESS_KEY"
export AWS_SECRET_ACCESS_KEY="$SECRET_KEY"
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-us-east-1}"
export NODE_PATH="/app/node_modules:${NODE_PATH:-}"

if [ ! -d "/app/node_modules/@aws-sdk/client-s3" ]; then
  echo "Menginstal @aws-sdk/client-s3 ke /tmp/s3-init..."
  mkdir -p /tmp/s3-init
  npm --prefix /tmp/s3-init install --no-save @aws-sdk/client-s3 >/dev/null 2>&1 || true
  export NODE_PATH="/tmp/s3-init/node_modules:$NODE_PATH"
fi

echo "Menunggu S3/RustFS di $ENDPOINT (bucket: $BUCKET) ..."
until node -e '
const { S3Client, HeadBucketCommand, CreateBucketCommand } = require("@aws-sdk/client-s3");
(async () => {
  const endpoint = process.env.AWS_ENDPOINT;
  const bucket = process.env.AWS_BUCKET;
  const s3 = new S3Client({
    endpoint,
    region: process.env.AWS_DEFAULT_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    console.log("Bucket " + bucket + " sudah ada.");
  } catch (err) {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
      console.log("Bucket " + bucket + " berhasil dibuat.");
    } catch (createErr) {
      console.error("Gagal cek/buat bucket:", createErr.Code || createErr.name, createErr.message);
      process.exit(1);
    }
  }
})();
'; do
  echo "Mencoba ulang dalam 3 detik..."
  sleep 3
done
