# Catatan Bug & Perbaikan - Kelompok 7 (Bioskop Layar Mas)

Seluruh potongan kode *sebelum/sesudah* ditarik dari riwayat Git (`5b213fc`, `9e26397`, `55585c7`, `55b7b1a`, `7cc1000`).

---

## Bug 1: Endpoint/Bucket Awal & `NODE_PATH` pada Inisialisasi Bucket
- **File:** `.env`, `lib/storage.js`, `init-bucket.sh` (commit `9e26397`, diselaraskan lagi di `55b7b1a`)
- **Gejala:** Konfigurasi uji lokal mengarah ke `http://localhost:9000` dan bucket `tiket-nota-lama`; skrip `init-bucket.sh` juga berisiko gagal menemukan `@aws-sdk/client-s3` dan tidak menampilkan detail error saat `HeadBucket`/`CreateBucket` gagal.
- **Sebelum (`init-bucket.sh`, sebelum `9e26397`):**
```sh
ENDPOINT="${AWS_ENDPOINT:-http://rustfs:9000}"
...
echo "Menunggu S3/RustFS di $ENDPOINT ..."
...
  } catch (_) {
    await s3.send(new CreateBucketCommand({ Bucket: '$BUCKET' }));
    console.log('Bucket $BUCKET berhasil dibuat.');
```
- **Sesudah (`9e26397` & final Swarm `55b7b1a`):**
  - `init-bucket.sh` menambahkan pencarian `NODE_PATH`, fallback instalasi ke `/tmp/s3-init`, serta pencetakan objek `err`.
  - Di `stack.yml` final (`55b7b1a`), `rustfs` disatukan ke dalam stack Swarm sehingga endpoint kembali ke DNS internal `http://rustfs:9000` dengan bucket `tiket-nota`.
```sh
export NODE_PATH="/app/node_modules:${NODE_PATH:-}"
if [ ! -d "/app/node_modules/@aws-sdk/client-s3" ]; then
  echo "Menginstal @aws-sdk/client-s3 ke /tmp/s3-init..."
  mkdir -p /tmp/s3-init
  npm --prefix /tmp/s3-init install --no-save @aws-sdk/client-s3 >/dev/null 2>&1 || true
  export NODE_PATH="/tmp/s3-init/node_modules:$NODE_PATH"
fi
echo "Menunggu S3/RustFS di $ENDPOINT (bucket:$BUCKET) ..."
...
  } catch (err) {
```
  *(Catatan: pada `9e26397` endpoint sempat mengarah ke `http://10.149.68.164:9000` selama fase RustFS standalone sebelum dimigrasikan ke Swarm di `55b7b1a`.)*

---

## Bug 2: Kredensial S3 Hardcoded/Default & Tidak Wajib dari Docker Secret
- **File:** `stack.yml`, `lib/storage.js` (commit `55585c7`, `55b7b1a`)
- **Gejala:** Kredensial awal masih tertulis plaintext (`kelompok7` -> `rustfs_admin`/`rustfs_secret_key`), dan `lib/storage.js` tetap jatuh ke nilai default `'kelompok7'` jika secret tidak terbaca.
- **Sebelum (`stack.yml` commit `55585c7` & `lib/storage.js` sebelum `55b7b1a`):**
```yaml
# stack.yml (55585c7 - masih plaintext env)
- AWS_ACCESS_KEY_ID: kelompok7
- AWS_SECRET_ACCESS_KEY: kelompok7
+ AWS_ACCESS_KEY_ID: rustfs_admin
+ AWS_SECRET_ACCESS_KEY: rustfs_secret_key
```
```js
// lib/storage.js
return process.env[envFallback] || defaultVal;
...
credentials: {
  accessKeyId: bacaSecret('rustfs_access', 'AWS_ACCESS_KEY_ID', 'kelompok7'),
  secretAccessKey: bacaSecret('rustfs_secret', 'AWS_SECRET_ACCESS_KEY', 'kelompok7'),
},
```
- **Sesudah (`55b7b1a`):**
```js
// lib/storage.js
return (process.env[envFallback] || defaultVal).trim();
}
const accessKeyId = bacaSecret('rustfs_access', 'AWS_ACCESS_KEY_ID');
const secretAccessKey = bacaSecret('rustfs_secret', 'AWS_SECRET_ACCESS_KEY');
if (!accessKeyId || !secretAccessKey) {
  throw new Error('Kredensial S3/RustFS belum tersedia (secret rustfs_access/rustfs_secret atau env AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY).');
}
```
```yaml
# stack.yml
RUSTFS_ACCESS_KEY_FILE: /run/secrets/rustfs_access
RUSTFS_SECRET_KEY_FILE: /run/secrets/rustfs_secret
secrets: [rustfs_access, rustfs_secret]
```

---

## Bug 3: Potensi Bentrok ID Nota Antar Replika (`Date.now()`)
- **File:** `server.js` (commit `55b7b1a`, dirapikan di `7cc1000`)
- **Gejala:** Pada transaksi serentak di milidetik yang sama (uji 300 pembeli), dua replika bisa menghasilkan nama objek `nota/TKT-<timestamp>.json` yang identik sehingga saling menimpa.
- **Sebelum:**
```js
const id = 'TKT-' + Date.now();
```
- **Sesudah (`55b7b1a`):**
```js
const id = 'TKT-' + Date.now() + '-' + require('crypto').randomUUID().slice(0, 6);
```
  *(Pada `:v5` / `7cc1000`, `randomUUID` diimpor di awal file: `const { randomUUID } = require('crypto');`.)*
- **Verifikasi:** `hasil_300_pembeli.txt` (`264/300`) meningkat menjadi `hasil_300_pembeli_v3.txt` (`300/300`, `300` ID `TKT` unik, `0` gagal).

---

## Bug 4: Container Berjalan sebagai Root (`user: "0:0"`) & Izin Tulis `/app/data-app`
- **File:** `stack.yml`, `Dockerfile` (commit `5b213fc`, `55b7b1a`)
- **Gejala:** Untuk mengatasi kendala izin tulis pada `/app/data-app`, `stack.yml` sempat memaksa container berjalan sebagai root (`user: "0:0"`).
- **Sebelum (`stack.yml` commit `5b213fc` & `Dockerfile` sebelum `55b7b1a`):**
```yaml
# stack.yml (5b213fc)
tiket_app:
  image: 10.149.68.164:5000/tiket-bioskop:v1
+ user: "0:0"
```
```dockerfile
# Dockerfile
COPY --from=builder /app/node_modules ./node_modules
COPY . .
```
- **Sesudah (`55b7b1a`):** Override `user: "0:0"` dihapus dari `stack.yml`, kepemilikan file ditetapkan ke `node:node` saat build, dan `/app/data-app` disiapkan sebelum `USER node`.
```dockerfile
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node . .
RUN mkdir -p /app/data-app && chown -R node:node /app/data-app && chmod +x /app/init-bucket.sh
USER node
```
- **Verifikasi:** `bukti/cek-non-root.txt` menunjukkan proses berjalan sebagai `uid=1000(node) gid=1000(node)`.

---

## Bug 5: `.env` Terlacak di Git, Fallback `SESSION_SECRET` Lemah, & Race File Temporer `db.json`
- **File:** `.env`, `.gitignore`, `.dockerignore`, `lib/auth.js`, `stack.yml` (commit `55b7b1a`)
- **Gejala:** File `.env` (15 baris) sempat tercatat di Git, `lib/auth.js` memakai fallback statis `'ganti-rahasia-ini'`, serta nama file temporer `tulis(db)` hanya memakai `process.pid` sehingga berpotensi bentrok pada penulisan paralel dalam satu proses.
- **Sebelum (`lib/auth.js`):**
```js
const RAHASIA = process.env.SESSION_SECRET || 'ganti-rahasia-ini';
...
const tmp = DB_FILE + '.' + process.pid + '.tmp';
```
- **Sesudah (`55b7b1a`):** `.env` dihapus dari repo dan ditambahkan ke `.gitignore` / `.dockerignore`, secret dirotasi (`rustfs_access_v2`, `rustfs_secret_v2`, `session_secret`), dan `lib/auth.js` diperkeras:
```js
const RAHASIA = (() => {
  const f = process.env.SESSION_SECRET_FILE || '/run/secrets/session_secret';
  try { const v = fs.readFileSync(f, 'utf8').trim(); if (v) return v; } catch {}
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  throw new Error('SESSION_SECRET atau secret session_secret belum tersedia.');
})();
...
const tmp = DB_FILE + '.' + process.pid + '.' + crypto.randomBytes(6).toString('hex') + '.tmp';
```

---

## Bug 6: Bentrok Port Host `3001` dengan Uptime Kuma
- **File:** `stack.yml` (commit `5b213fc` -> `55b7b1a` / `:v5`)
- **Gejala:** Port host `3001` bentrok dengan Uptime Kuma pada fase awal sehingga publikasi port sempat dialihkan ke `3011` dan tidak selaras dengan aturan UFW `3001/tcp`.
- **Sebelum (`stack.yml` pada `5b213fc`):**
```yaml
ports:
  - target: 3001
    published: 3011
```
- **Sesudah (`stack.yml` aktif):** Layanan dipublikasikan kembali di `*:3001->3001/tcp`, selaras dengan aturan UFW `3001/tcp` serta pengujian `/health` dan `/login`.

---

## Bug 7: Error `InvalidAccessKeyId` Sementara Saat Rotasi Secret RustFS
- **File:** `stack.yml` & prosedur operasional rotasi di `README.md` (commit `7f560e1`)
- **Gejala:** Permintaan pengujian langsung mengembalikan `InvalidAccessKeyId` sesaat ketika dieksekusi tepat setelah rotasi secret `rustfs_access_v2` & `rustfs_secret_v2`.
- **Penyebab:** Jeda transisi pergantian container (`start-first`) ketika `tiket_rustfs` dan seluruh replika `tiket_tiket_app` belum selesai beralih ke secret versi baru.
- **Sebelum -> Sesudah (Prosedur):**
  - *Sebelum:* Pengujian ditembak langsung segera setelah `docker stack deploy`.
  - *Sesudah:* Verifikasi menunggu hingga `tiket_rustfs` (`1/1`) dan seluruh `3/3` replika `tiket_tiket_app` selesai berganti ke image & secret baru (terdokumentasi di panduan rotasi `README.md`).

---

## Penyempurnaan Fitur `:v5` — Pencegahan Double-Booking Kursi Lintas Replika (commit `7cc1000`)
- **File:** `lib/storage.js`, `server.js`, `uji_double_booking.py`, `hasil_double_booking.txt`
- **Risiko Sebelumnya:** Penyimpanan kunci lokal per node (`/app/data-app`) tidak mampu mencegah dua pembeli di node berbeda memesan kursi yang sama.
- **Sesudah (`lib/storage.js` & `server.js`):** Penulisan objek kunci atomik `kursi-lock/S<studio>-<jadwal>-<kursi>.json` di bucket `tiket-nota` memakai header conditional S3 `IfNoneMatch: "*"` (ditolak dengan `412 PreconditionFailed` -> dikonversi menjadi HTTP `409 Conflict`, serta otomatis di-*rollback* dengan `hapus(lockKey)` jika penyimpanan nota gagal).
```js
// lib/storage.js (7cc1000)
await s3.send(new PutObjectCommand({
  Bucket: BUCKET, Key: key, Body: body, ContentType: type, IfNoneMatch: '*',
}));
```
- **Verifikasi (`hasil_double_booking.txt`):**
  - 2 pembeli, kursi sama (`S4 21:30 J19`): `1` sukses (`200`), `1` ditolak (`409`), `0` error.
  - 20 pembeli, kursi sama (`S4 21:30 J20`): `1` sukses (`200`), `19` ditolak (`409`), `0` error.
  - 2 pembeli, kursi beda (`J17` vs `J18`): `2` sukses (`200`), `0` ditolak.
