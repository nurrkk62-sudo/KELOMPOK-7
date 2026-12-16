#!/bin/sh
set -e

ENDPOINT="${AWS_ENDPOINT:-http://rustfs:9000}"
BUCKET="${AWS_BUCKET:-tiket-nota}"
ACCESS_KEY="${AWS_ACCESS_KEY_ID:-$(cat /run/secrets/rustfs_access 2>/dev/null || echo kelompok7)}"
SECRET_KEY="${AWS_SECRET_ACCESS_KEY:-$(cat /run/secrets/rustfs_secret 2>/dev/null || echo kelompok7)}"

export AWS_ACCESS_KEY_ID="$ACCESS_KEY"
export AWS_SECRET_ACCESS_KEY="$SECRET_KEY"
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-us-east-1}"

echo "Menunggu S3/RustFS di $ENDPOINT ..."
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
  } catch (_) {
    await s3.send(new CreateBucketCommand({ Bucket: '$BUCKET' }));
    console.log('Bucket $BUCKET berhasil dibuat.');
  }
})();
" 2>/dev/null; do
  sleep 2
done
