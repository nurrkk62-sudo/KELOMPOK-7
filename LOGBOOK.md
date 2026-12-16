# Logbook Pengerjaan - Kelompok 7 (Bioskop Layar Mas)

| Tanggal | Nama | Dikerjakan | Kendala | Commit |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-16 | Nur Rahma Karyadi | Inisialisasi struktur repo kelompok, branch anggota1-infra, dan .gitignore (.env) | Identitas git belum diatur pada percobaan pertama | 786d838 |
| 2026-12-16 | Nur Rahma Karyadi | Setup Swarm Manager, label role=storage, overlay tiket-net, aturan UFW, login Docker Hub, dan Docker secret | Node kedua belum terpasang Docker CLI saat awal | 5cea260 |
| 2026-12-16 | Nur Rahma Karyadi | Dokumentasi arsitektur (ARSITEKTUR.md), bukti docker secret ls, dan logbook | Menunggu stack aplikasi untuk uji drain | 9e23d03 |
| 2026-12-16 | Nur Rahma Karyadi | Join worker-swarm (10.149.68.249) ke Swarm (10.149.68.164), label role=worker, dan sinkronisasi overlay tiket-net | Muncul pesan soft lockup / I/O error saat boot VM worker | d60d2e3 |
| 2026-12-16 | Nur Rahma Karyadi | Pengujian Anggota 3: stress test 300 pembeli (300/300 HTTP 200, 0 gagal), self-healing setelah docker kill (exit 137 pulih otomatis), rolling update start-first 3/3 replika, dan verifikasi nota RustFS | Port 3001 bentrok Uptime Kuma sehingga endpoint uji diarahkan ke port 3011 | 146f69a |
