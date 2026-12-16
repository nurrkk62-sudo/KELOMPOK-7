# Arsitektur Infrastruktur - Kelompok 7 (Bioskop Layar Mas)

- Stack: tiket (tiket-bioskop)
- Port Layanan: 3001
- Overlay Network: tiket-net (driver: overlay, scope: swarm, attachable: true)
- Object Storage: RustFS dengan bucket tiket-nota dan named volume
- Docker Secrets: rustfs_access dan rustfs_secret

## Topologi Swarm (2 Node)
- Manager (Leader): Nur-rahma-karyadi (10.149.68.164), label role=storage
- Worker: worker-swarm (10.149.68.249), label role=worker

## Alur Layanan
Klien / Kasir / Asisten (:3001)
  -> Ingress Routing Mesh (:3001)
    -> Replika tiket_app (node.labels.role == worker)
      -> Overlay Network tiket-net
        -> RustFS (node.labels.role == storage) + Named Volume + Bucket tiket-nota

Docker Secrets (rustfs_access, rustfs_secret) -> /run/secrets/

## Keamanan & Penempatan
- Manager (Nur-rahma-karyadi, 10.149.68.164) berlabel role=storage untuk layanan penyimpanan persisten.
- Worker (worker-swarm, 10.149.68.249) berlabel role=worker untuk replika aplikasi.
- Firewall ufw aktif dengan default deny incoming; port terbuka: 22/tcp, 3001/tcp, 2377/tcp, 7946/tcp, 7946/udp, 4789/udp.
