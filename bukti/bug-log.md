# Catatan Bug - Kelompok 7 (Bioskop Layar Mas)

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

## Bug 4: Container Berjalan sebagai Root (user: "0:0") & Izin Tulis data-app
- File: stack.yml & Dockerfile (commit 5b213fc, 55b7b1a)
- Gejala: Layanan tiket_app sempat dikonfigurasi memakai user: "0:0" (root) untuk menghindari kendala izin tulis pada volume /app/data-app.
- Penyebab: Override user: "0:0" di stack.yml.
- Sebelum: user: "0:0" aktif pada definisi service di stack.yml.
- Sesudah: Override dihapus (Spec User = ""), Dockerfile menyiapkan mkdir & chown -R node:node /app/data-app serta USER node. Terverifikasi di bukti/cek-non-root.txt (uid=1000(node)).

## Bug 5: File .env Terlacak di Git & SESSION_SECRET Belum Menggunakan Docker Secret
- File: .env, .gitignore, .dockerignore, stack.yml, lib/auth.js (commit 55b7b1a)
- Gejala: File .env sempat ikut tercatat di repositori dan SESSION_SECRET masih mengandalkan file/env biasa.
- Penyebab: Rahasia aplikasi belum dipisahkan ke Docker Secrets dan .env belum dibersihkan dari pelacakan Git.
- Sebelum: .env terlacak di Git, kredensial RustFS versi awal & SESSION_SECRET belum terkelola via Docker Secret.
- Sesudah: .env dihapus dari repo dan ditambahkan ke .gitignore/.dockerignore, SESSION_SECRET dimigrasikan ke Docker Secret session_secret, dan kunci RustFS dirotasi ke rustfs_access_v2 & rustfs_secret_v2.

## Bug 6: Bentrok Port 3001 dengan Uptime Kuma
- File: stack.yml (konfigurasi publikasi port)
- Gejala: Pengujian awal tidak dapat menggunakan port 3001 sehingga endpoint uji sempat dialihkan ke port 3011 dan tidak selaras dengan aturan UFW 3001/tcp maupun soal.
- Penyebab: Port 3001 di host bentrok dengan layanan Uptime Kuma yang berjalan.
- Sebelum: Publikasi port host sempat dialihkan ke 3011.
- Sesudah: Layanan dipublikasikan kembali pada *:3001->3001/tcp selaras dengan aturan UFW 3001/tcp (endpoint /health dan /login aktif).

## Bug 7: Error InvalidAccessKeyId Sementara Saat Rotasi Secret RustFS
- File: stack.yml & prosedur rotasi (README.md)
- Gejala: Muncul error InvalidAccessKeyId sesaat ketika pengujian dijalankan tepat setelah deploy rotasi kredensial RustFS.
- Penyebab: Jeda transisi pergantian container antara tiket_rustfs dan replika tiket_tiket_app ketika beralih ke rustfs_access_v2 & rustfs_secret_v2.
- Sebelum: Pengujian langsung dijalankan di tengah proses transisi container.
- Sesudah: Verifikasi menunggu hingga tiket_rustfs dan seluruh replika tiket_tiket_app selesai berganti (didokumentasikan di panduan rotasi README.md).
