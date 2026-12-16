#!/bin/sh
set -e

ENDPOINT="${AWS_ENDPOINT:-http://10.149.68.164:9000}"
BUCKET="${AWS_BUCKET:-tiket-nota}"
ACCESS_KEY="${AWS_ACCESS_KEY_ID:-$(cat /run/secrets/rustfs_access 2>/dev/null || echo kelompok7)}"
SECRET_KEY="${AWS_SECRET_ACCESS_KEY:-$(cat /run/secrets/rustfs_secret 2>/dev/null || echo kelompok7)}"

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
until node -e "
const { S3Client, HeadBucketCommand, CreateBucketCommand } = require('@aws-sdk/client-s3');
(async () => {
  const s3 = new S3Client({
    endpoint: '$ENDPOINT',
    region: process.env.AWS_DEFAULT_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: '$ACCESS_KEY', secretAccessKey: '$SECRET_KEY' }
  });
  try {
    await s3.send(new HeadBucketCommand({ Bucket: '$BUCKET' }));
    console.log('Bucket $BUCKET sudah ada.');
  } catch (err) {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: '$BUCKET' }));
      console.log('Bucket $BUCKET berhasil dibuat.');
    } catch (createErr) {
      console.error('Gagal cek/buat bucket:', createErr.Code || createErr.name, createErr.message);
      process.exit(1);
    }
  }
})();
"; do
  echo "Mencoba ulang dalam 3 detik..."
  sleep 3
done
