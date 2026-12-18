# Bioskop Layar Mas — Kelompok 7 (Paket C)

Aplikasi loket tiket bioskop berbasis **Node.js 20** dan **Object Storage S3 (RustFS)** yang berjalan di atas **Docker Swarm 2 node** (`Nur-rahma-karyadi` dan `worker-swarm`). Setiap pembelian disimpan sebagai nota JSON di bucket **`tiket-nota`**, sementara ID replika (hostname container) ditampilkan di bilah atas.

- **Image aktif:** `192.168.1.28:5000/tiket-bioskop:v4` (non-root, membaca kredensial dari Docker Secrets)
- **Detail topologi, diagram, hasil uji, dan analisis risiko:** lihat [`ARSITEKTUR.md`](ARSITEKTUR.md)
- **Riwayat pengerjaan & perbaikan bug:** lihat [`LOGBOOK.md`](LOGBOOK.md) dan [`bukti/bug-log.md`](bukti/bug-log.md)

## Akses Asisten & Akun Demo

| Layanan | URL | Keterangan |
| :--- | :--- | :--- |
| Aplikasi Web | `http://192.168.1.28:3001` | Login aplikasi; akun awal: `admin / admin123` (Panel Admin) dan `user / user123` |
| Health Check | `http://192.168.1.28:3001/health` | Mengembalikan JSON `{"status":"ok","replika":"<id>"}` |
| RustFS Console | `http://192.168.1.28:9001` | Login memakai kredensial aktif (diberikan terpisah, tidak disimpan di repo) |
| RustFS S3 API | `http://192.168.1.28:9000` | Endpoint internal Swarm: `http://rustfs:9000`, bucket `tiket-nota` |

> **Catatan keamanan:** Kredensial aktif RustFS (`rustfs_access_v2`, `rustfs_secret_v2`) disimpan di luar repositori Git pada `~/.tiket-rustfs-creds` (izin `600`) di node Manager dan tidak pernah di-commit.

## Runbook Operasional (Node Manager: `Nur-rahma-karyadi`)

### 1. Prasyarat Cluster & Secrets
Pastikan kedua node `Ready`, overlay network `tiket-net` tersedia, dan 3 Docker Secret sudah dibuat:
```bash
docker node ls
docker network ls | grep tiket-net
docker secret ls   # rustfs_access_v2, rustfs_secret_v2, session_secret
```
Jika membuat secret dari nol pada cluster baru (jangan simpan nilai di file repo):
```bash
openssl rand -hex 32 | tr -d '\n' | docker secret create session_secret -
printf '%s' "layarmas_$(openssl rand -hex 6)" | docker secret create rustfs_access_v2 -
printf '%s' "$(openssl rand -hex 24)" | docker secret create rustfs_secret_v2 -
```

### 2. Build, Push ke Registry Lokal, dan Deploy Stack
```bash
cd ~/tiket-bioskop
IMG=192.168.1.28:5000/tiket-bioskop:v4
docker build -t "$IMG" .
docker push "$IMG"
docker stack deploy -c stack.yml tiket
```
Pastikan status akhir: `tiket_tiket_app` `3/3`, `tiket_rustfs` `1/1`, dan `tiket_init-bucket` `0/1` (`Bucket tiket-nota sudah ada.`).

### 3. Verifikasi Kesehatan & Integritas Bucket `tiket-nota`
```bash
docker service ls
curl -s [http://192.168.1.28:3001/health](http://192.168.1.28:3001/health); echo
curl -s -o /dev/null -w "login=%{http_code}\n" [http://192.168.1.28:3001/login](http://192.168.1.28:3001/login)

CID=$(docker ps -q -f name=tiket_tiket_app -f status=running | head -n1)
docker exec -e NODE_NO_WARNINGS=1 "$CID" node -e 'const fs=require("fs"),{S3Client,ListObjectsV2Command}=require("@aws-sdk/client-s3");new S3Client({endpoint:process.env.AWS_ENDPOINT,region:"us-east-1",forcePathStyle:true,credentials:{accessKeyId:fs.readFileSync("/run/secrets/rustfs_access","utf8").trim(),secretAccessKey:fs.readFileSync("/run/secrets/rustfs_secret","utf8").trim()}}).send(new ListObjectsV2Command({Bucket:"tiket-nota"})).then(r=>console.log("Total:",(r.Contents||[]).length)).catch(e=>console.error(e.message))'
```

### 4. Rotasi Docker Secret RustFS (Tanpa Kehilangan Data)
1. Buat secret versi baru (mis. `rustfs_access_v3`, `rustfs_secret_v3`) dan simpan salinannya di `~/.tiket-rustfs-creds` (izin `600`).
2. Perbarui bagian `secrets:` pada `stack.yml` agar `rustfs_access` dan `rustfs_secret` menunjuk ke `name: rustfs_access_v3` / `rustfs_secret_v3`.
3. Jalankan `docker stack deploy -c stack.yml tiket`, tunggu `tiket_rustfs` dan seluruh replika `tiket_tiket_app` selesai berganti (hindari uji segera di tengah transisi agar tidak terkena `InvalidAccessKeyId` sementara).
4. Verifikasi ulang jumlah objek `tiket-nota`, baru hapus secret versi lama dengan `docker secret rm`.

### 5. Rollback & Pemeliharaan Disk Worker
- Rollback otomatis aktif bila pembaruan gagal (`failure_action: rollback`, `order: start-first`). Rollback manual:
  ```bash
  docker service rollback tiket_tiket_app
  ```
- Jika penggunaan disk `/` di `worker-swarm` mendekati penuh (terakhir `81,8%` dari `24,44 GB`), bersihkan image lama tidak terpakai di node worker:
  ```bash
  docker image prune -f
  ```

## Perbaikan Utama dari Versi Awal
- Menambahkan `Dockerfile` multi-stage berbasis `node:20-alpine` (non-root `node`).
- Memperbaiki endpoint default & nama bucket (`lib/storage.js`) ke `http://rustfs:9000` dan `tiket-nota`.
- Menghapus ketergantungan `.env`: kredensial S3 (`rustfs_access_v2`, `rustfs_secret_v2`) dan `session_secret` dibaca dari `/run/secrets/*` (`lib/storage.js`, `lib/auth.js`).
- Menghindari bentrok ID nota antar-replika dengan akhiran UUID acak (`server.js`: `TKT-<timestamp>-<randomUUID().slice(0, 6)>`).
- Menghapus file `.env` dari pelacakan Git dan memastikan masuk `.gitignore` serta `.dockerignore`.

- **Video Demo (maks. 3 menit):** https://drive.google.com/file/d/1lnyLE6HEXgilrZh1_QDpoLuJf8ibIchM/view?usp=sharing

## Akses Uji Asisten & Cadangan Demo
- Aplikasi: `http://10.149.68.164:3001` (health: `/health`, catatan: `10.149.x.x` IP privat; gunakan jalur VPN/Tailscale/jaringan yang diberikan)
- RustFS S3 / Bucket: `http://10.149.68.164:9000` (bucket: `tiket-nota`) | Console: `http://10.149.68.164:9001`
- Akun uji: `admin` / `admin123` dan `user` / `user123`
- Video demo (maks. 3 menit): https://drive.google.com/file/d/1lnyLE6HEXgilrZh1_QDpoLuJf8ibIchM/view?usp=sharing
- Data uji siap pakai: `bukti/data-uji/sample_orders.json` & `bukti/data-uji/smoke_test.sh`
