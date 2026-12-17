const fs = require('fs');
const {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3');

function bacaSecret(nama, envFallback, defaultVal = '') {
  const path = `/run/secrets/${nama}`;
  if (fs.existsSync(path)) {
    return fs.readFileSync(path, 'utf8').trim();
  }
  return (process.env[envFallback] || defaultVal).trim();
}

const accessKeyId = bacaSecret('rustfs_access', 'AWS_ACCESS_KEY_ID');
const secretAccessKey = bacaSecret('rustfs_secret', 'AWS_SECRET_ACCESS_KEY');

if (!accessKeyId || !secretAccessKey) {
  throw new Error('Kredensial S3/RustFS belum tersedia (secret rustfs_access/rustfs_secret atau env AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY).');
}

const s3 = new S3Client({
  endpoint: process.env.AWS_ENDPOINT || 'http://rustfs:9000',
  region: process.env.AWS_DEFAULT_REGION || 'us-east-1',
  forcePathStyle: process.env.AWS_USE_PATH_STYLE_ENDPOINT !== 'false',
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
});

const BUCKET = process.env.AWS_BUCKET || 'tiket-nota';

async function simpan(key, body, type) {
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: type }));
}

async function simpanJikaBelumAda(key, body, type) {
  try {
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: type,
      IfNoneMatch: '*',
    }));
    return { ok: true };
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 412 || e?.name === 'PreconditionFailed') {
      return { ok: false, reason: 'exists' };
    }
    throw e;
  }
}

async function hapus(key) {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

async function daftar(prefix) {
  const r = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix }));
  return (r.Contents || []).sort((a, b) => b.LastModified - a.LastModified);
}

async function ambil(key) {
  return s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
}

module.exports = { simpan, simpanJikaBelumAda, hapus, daftar, ambil, BUCKET };
