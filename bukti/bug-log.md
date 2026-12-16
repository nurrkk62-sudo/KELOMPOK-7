# Catatan Bug - Anggota 2 (Bioskop Layar Mas)

## Bug 1: Endpoint & Bucket Default Mengarah ke Lokal/Lama
- File: .env & lib/storage.js
- Gejala: Aplikasi mengarah ke http://localhost:9000 dan bucket tiket-nota-lama.
- Penyebab: Nilai awal masih memakai konfigurasi uji lokal.
- Sebelum: AWS_ENDPOINT=http://localhost:9000 / AWS_BUCKET=tiket-nota-lama
- Sesudah: Endpoint default http://rustfs:9000 dan bucket tiket-nota via env/stack.

## Bug 2: Kredensial S3 Tidak Membaca Docker Secret
- File: lib/storage.js
- Gejala: Kredensial hanya dibaca dari environment variable, bukan /run/secrets/*.
- Penyebab: Belum ada helper pembaca file Docker secret.
- Sebelum: accessKeyId: process.env.AWS_ACCESS_KEY_ID
- Sesudah: Membaca /run/secrets/rustfs_access dan /run/secrets/rustfs_secret dengan fallback env.

## Bug 3: Potensi Bentrok ID Nota Antar Replika
- File: server.js
- Gejala: Transaksi bersamaan pada milidetik yang sama bisa menghasilkan ID TKT-<timestamp> yang sama.
- Penyebab: ID hanya memakai Date.now().
- Sebelum: const id = 'TKT-' + Date.now();
- Sesudah: const id = 'TKT-' + Date.now() + '-' + randomUUID().slice(0, 6);
