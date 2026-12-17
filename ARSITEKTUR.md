# Arsitektur Infrastruktur — Kelompok 7 (Bioskop Layar Mas)

- **Stack:** `tiket` (image aplikasi `192.168.1.28:5000/tiket-bioskop:v4`)
- **Port Layanan:** Aplikasi `3001/tcp` (ingress), RustFS S3 API `9000/tcp`, RustFS Console `9001/tcp`, Registry lokal `5000/tcp`
- **Overlay Network:** `tiket-net` (external, driver `overlay`, scope `swarm`, attachable)
- **Object Storage:** RustFS (`rustfs/rustfs:latest`), bucket `tiket-nota`, named volume `rustfs_data:/data`
- **Data Aplikasi:** named volume `app_data:/app/data-app` (`db.json` akun & log aktivitas SSE)
- **Docker Secrets aktif:** `rustfs_access_v2`, `rustfs_secret_v2`, `session_secret`

## Topologi Swarm (2 Node, Engine 29.9.3)

| Peran | Hostname | IP Saat Ini | IP Awal (16 Des) | Label Node | Layanan Utama |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Manager (Leader) | `Nur-rahma-karyadi` | `192.168.1.28` | `10.149.68.164` | `role=storage` | Swarm Control Plane, Registry `:5000`, `tiket_rustfs`, replika `tiket_tiket_app` |
| Worker | `worker-swarm` | `192.168.1.27` | `10.149.68.249` | `role=worker` | Replika `tiket_tiket_app` (dan tugas one-shot `tiket_init-bucket`) |

## Diagram Arsitektur

```mermaid
flowchart TB
    User["Klien / Kasir / Asisten"] -->|"HTTP :3001"| Mesh["Swarm Ingress Routing Mesh (:3001)"]
    Admin["Asisten (Console Storage)"] -->|"HTTP :9001"| RFS

    subgraph Swarm["Docker Swarm Cluster (tiket-net overlay)"]
        Mesh --> App1["tiket_app replika 1<br/>(:v4, non-root, max 0.50 CPU / 256M)"]
        Mesh --> App2["tiket_app replika 2<br/>(:v4, non-root, max 0.50 CPU / 256M)"]
        Mesh --> App3["tiket_app replika 3<br/>(:v4, non-root, max 0.50 CPU / 256M)"]
        Init["init-bucket (0/1 one-shot)<br/>init-bucket.sh"] -->|"S3 :9000"| RFS

        App1 -->|"S3 :9000 (tiket-nota)"| RFS["tiket_rustfs (1/1)<br/>placement: role == storage"]
        App2 -->|"S3 :9000 (tiket-nota)"| RFS
        App3 -->|"S3 :9000 (tiket-nota)"| RFS

        RFS --- VolR["Named Volume: rustfs_data<br/>(579 objek terverifikasi)"]
        Secrets["Docker Secrets<br/>rustfs_access_v2 · rustfs_secret_v2 · session_secret"] -.->|"/run/secrets/"| App1
        Secrets -.->|"/run/secrets/"| App2
        Secrets -.->|"/run/secrets/"| App3
        Secrets -.->|"/run/secrets/"| RFS
        Secrets -.->|"/run/secrets/"| Init
    end
```

## Kebijakan Deployment (`stack.yml`)
- **Rolling Update & Rollback:** `parallelism: 1`, `delay: 5s`, `order: start-first`, `failure_action: rollback` (keduanya memakai `start-first`).
- **Batas Resource `tiket_app`:** `limits` `0.50` CPU / `256M` RAM; `reservations` `0.10` CPU / `64M` RAM; `restart_policy: any` (`delay: 5s`).
- **Failover `tiket_app`:** tidak dikunci ke `role=worker` sehingga saat `worker-swarm` mati, seluruh 3 replika otomatis dipindahkan ke Manager (`Nur-rahma-karyadi`).
- **Penempatan Storage:** `tiket_rustfs` dikunci ke `node.labels.role == storage` agar tidak berpindah meninggalkan volume lokal `rustfs_data`.
- **Firewall (`ufw`, konfigurasi awal):** `default deny incoming`; port `22/tcp`, `3001/tcp`, `2377/tcp`, `7946/tcp`, `7946/udp`, `4789/udp` (verifikasi ulang port `5000/tcp`, `9000/tcp`, dan `9001/tcp` sesuai kebutuhan akses worker dan asisten).

## Ringkasan Bukti Pengujian
| Pengujian | Total Req | Sukses | Gagal | Latensi | Catatan |
| :--- | :---: | :---: | :---: | :---: | :--- |
| 300 pembeli (sebelum perbaikan) | `300` | `264` | `36` | p50 `622,8 ms` / p95 `1.144,1 ms` / max `1.692,4 ms` | 16 `Connection refused`, 15 `Connection reset`, 5 `RemoteDisconnected` |
| 300 pembeli (setelah perbaikan, `:v3`) | `300` | `300` | `0` | p50 `498,3 ms` / p95 `684,7 ms` / max `801,1 ms` | `91,85 RPS`, `300` ID `TKT` unik |
| Rolling update `:v2` → `:v3` | `348` | `348` | `0` | avg `2,5 ms` / max `5,7 ms` | `6` replika unik, `0%` error |
| Kill node `worker-swarm` | `1.092` | `1.078` | `14` | avg `2,4 ms` / max `1.008,7 ms` | Error terjadi di jendela ~8 detik (`16:33:17–16:33:25` UTC); `579` objek `tiket-nota` utuh |

*(Detail log tersimpan di `hasil_300_pembeli.txt`, `hasil_300_pembeli_v3.txt`, `hasil_rolling_update.txt`, `hasil_kill_node.txt`, `hasil_stress.txt`, dan `hasil_stress_3x3.txt`.)*

## Batasan Sistem & Analisis Risiko
1. **Single Point of Failure (SPOF) di Manager:** hanya ada 1 node Manager yang sekaligus menampung Swarm quorum, registry `:5000`, dan volume lokal `rustfs_data`. Jika `Nur-rahma-karyadi` mati, seluruh layanan dan storage ikut berhenti. *Mitigasi lanjutan:* tambah minimal 3 Manager (quorum Raft) dan gunakan storage terdistribusi/replikasi (mis. multi-node object storage atau backup S3 berkala).
2. **Sinkronisasi `app_data` (`db.json`) Lokal per Node:** volume `app_data` bersifat lokal di masing-masing node, sehingga perubahan akun baru atau log aktivitas di satu node tidak otomatis tersinkron ke node lain (berbeda dari nota tiket yang sudah terpusat di RustFS). *Mitigasi lanjutan:* pindahkan data pengguna/aktivitas ke database terpusat (mis. PostgreSQL/SQLite terpusat via layanan DB atau Redis).
3. **Belum Ada Mekanisme Kunci Kursi (*Seat Locking*):** aplikasi saat ini mencatat pembelian nota JSON langsung ke RustFS tanpa validasi konflik kursi paralel (*double-booking*). *Mitigasi lanjutan:* tambahkan layanan transaksi/lock terpusat (mis. transaksi database atau Redis lock) per `(jadwal, nomor_kursi)`.
4. **Kapasitas Disk `worker-swarm`:** penggunaan `/` mencapai `81,8%` dari `24,44 GB` (per 17 Des 2026). *Mitigasi:* jalankan pembersihan image/layer tidak terpakai (`docker image prune`) secara berkala atau perluas disk VM.
5. **Peringatan Dukungan Node.js pada AWS SDK v3:** runtime `node v20.20.2` menampilkan `NodeVersionSupportWarning` (versi baru AWS SDK v3 setelah minggu pertama Januari 2027 membutuhkan Node `>=22`). *Mitigasi:* jadwalkan peningkatan base image di `Dockerfile` ke `node:22-alpine`.
6. **Histori Repositori Publik:** file `.env` lama pernah tercatat di riwayat commit repositori publik. File telah dihapus (`55b7b1a`), `.env` masuk `.gitignore`/`.dockerignore`, `SESSION_SECRET` dipindah ke Docker Secret, dan kredensial RustFS telah dirotasi ke `rustfs_access_v2`/`rustfs_secret_v2`.
