# Logbook Pengerjaan - Kelompok 7 (Bioskop Layar Mas)

| Tanggal | Nama | Dikerjakan | Kendala | Commit |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-16 | Nur Rahma Karyadi | Inisialisasi struktur repo kelompok, branch anggota1-infra, dan .gitignore (.env) | Identitas git belum diatur pada percobaan pertama | 786d838 |
| 2026-12-16 | Nur Rahma Karyadi | Setup Swarm Manager, label role=storage, overlay tiket-net, aturan UFW, login Docker Hub, dan Docker secret | Node kedua belum terpasang Docker CLI saat awal | 5cea260 |
| 2026-12-16 | Nur Rahma Karyadi | Dokumentasi arsitektur (ARSITEKTUR.md), bukti docker secret ls, dan logbook | Menunggu stack aplikasi untuk uji drain | 9e23d03 |
| 2026-12-16 | Nur Rahma Karyadi | Join worker-swarm (10.149.68.249) ke Swarm (10.149.68.164), label role=worker, dan sinkronisasi overlay tiket-net | Muncul pesan soft lockup / I/O error saat boot VM worker | d60d2e3 |
| 2026-12-16 | Nur Rahma Karyadi | Pengujian Anggota 3: stress test 300 pembeli (300/300 HTTP 200, 0 gagal), self-healing setelah docker kill (exit 137 pulih otomatis), rolling update start-first 3/3 replika, dan verifikasi nota RustFS | Port 3001 bentrok Uptime Kuma sehingga endpoint uji diarahkan ke port 3011 | 146f69a |
| 2026-12-16 | Nur Rahma Karyadi | Pencatatan hasil stress test 300 pembeli, self-healing, dan rolling update ke logbook | - | 65786be |
| 2026-12-17 | Nur Rahma Karyadi | Hardening keamanan v4: hapus .env dari Git, tambah .env ke .gitignore & .dockerignore, migrasi SESSION_SECRET ke Docker secret, rotasi RustFS ke rustfs_access_v2/rustfs_secret_v2, rollback start-first | Sempat muncul InvalidAccessKeyId sesaat ketika uji dijalankan saat transisi container RustFS | 55b7b1a |
| 2026-12-17 | Nur Rahma Karyadi | Commit skrip uji_300_pembeli.py dan 6 file log hasil uji (rolling update, kill-node failover, stress test 3x3) | Error 14/1092 request selama ~8 detik saat failover worker-swarm; 579 objek tiket-nota tetap utuh | a623830 |
| 2026-12-17 | nurrkk62-sudo | Pembaruan ARSITEKTUR.md: topologi v4, diagram Mermaid, batasan sistem, dan analisis risiko | - | bc0c8b2 |
| 2026-12-17 | nurrkk62-sudo | Pembaruan README.md: runbook deploy v4, panduan rotasi secret, dan akses asisten | - | 7f560e1 |

## Ringkasan Stress Test Matriks 3x3 (`hasil_stress_3x3.txt`)

| Replika | Beban (`c` / `n`) | Gagal | RPS | Mean (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `c=10`, `n=1000` | 0 | 691,49 | 14,461 | 5 | 73 | 94 | 97 |
| 1 | `c=50`, `n=3000` | 0 | 1.032,03 | 48,448 | 30 | 94 | 116 | 792 |
| 1 | `c=150`, `n=6000` | 0 | 1.438,42 | 104,281 | 90 | 172 | 337 | 2.947 |
| 3 | `c=10`, `n=1000` | 0 | 2.248,37 | 4,448 | 2 | 12 | 59 | 81 |
| 3 | `c=50`, `n=3000` | 0 | 2.507,25 | 19,942 | 8 | 75 | 83 | 105 |
| 3 | `c=150`, `n=6000` | 0 | 3.055,87 | 49,086 | 24 | 112 | 177 | 1.065 |
| 5 | `c=10`, `n=1000` | 0 | 3.550,35 | 2,817 | 1 | 4 | 24 | 70 |
| 5 | `c=50`, `n=3000` | 0 | 4.231,16 | 11,817 | 6 | 49 | 73 | 94 |
| 5 | `c=150`, `n=6000` | 0 | 3.148,03 | 47,649 | 15 | 86 | 1.182 | 1.541 |

*(Catatan: pada `c=150`, performa 5 replika turun dibanding `c=50` akibat perebutan CPU/penjadwalan pada 2 VM dengan batas `0.50` CPU per replika. Sebagai pembanding `hasil_stress.txt` pada `c=50, n=3000`: 1 replika `768,93` RPS, 3 replika `1.893,56` RPS, 5 replika `3.312,55` RPS — seluruhnya `0` gagal.)*
