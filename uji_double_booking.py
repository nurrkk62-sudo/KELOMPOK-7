import concurrent.futures
import http.cookiejar
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

BASE = ["http://192.168.1.28:3001", "http://192.168.1.27:3001"]

# Login 1x untuk mendapatkan cookie sid (valid lintas node/replika)
cj = http.cookiejar.CookieJar()
login_op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
login_data = urllib.parse.urlencode({"username": "user", "sandi": "user123"}).encode()
login_op.open(urllib.request.Request(f"{BASE[0]}/login", data=login_data), timeout=10).read()
cookie_hdr = "; ".join(f"{c.name}={c.value}" for c in cj)
assert "sid=" in cookie_hdr, f"Login gagal, cookie: {cookie_hdr!r}"

def kirim(idx, studio, jadwal, kursi, barrier):
    target = BASE[idx % len(BASE)]
    data = urllib.parse.urlencode({
        "pelanggan": f"LockTest-{kursi}-{idx:02d}",
        "studio": studio,
        "jadwal": jadwal,
        "kursi": kursi,
        "q_S1": "1",
    }).encode()
    req = urllib.request.Request(f"{target}/simpan", data=data, headers={"Cookie": cookie_hdr})
    barrier.wait(timeout=10)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            body = r.read().decode("utf-8", "ignore")
            dt = (time.perf_counter() - t0) * 1000
            m = re.search(r"TKT-[0-9A-Za-z-]+", body)
            if m and "Nota gagal" not in body:
                return ("OK", r.status, target, kursi, m.group(0), dt, "")
            return ("ERR", r.status, target, kursi, "", dt, "ID TKT tidak ditemukan")
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", "ignore")
        dt = (time.perf_counter() - t0) * 1000
        if e.code == 409 and "sudah dipesan" in err_body:
            return ("CONFLICT", 409, target, kursi, "", dt, "kursi sudah dipesan")
        return ("ERR", e.code, target, kursi, "", dt, f"HTTP {e.code}")
    except Exception as e:
        dt = (time.perf_counter() - t0) * 1000
        return ("ERR", 0, target, kursi, "", dt, f"{type(e).__name__}: {e}")

def jalankan(judul, studio, jadwal, kursi_list, expected_ok, expected_conflict):
    n = len(kursi_list)
    barrier = threading.Barrier(n)
    with concurrent.futures.ThreadPoolExecutor(max_workers=n) as ex:
        futs = [ex.submit(kirim, i, studio, jadwal, kursi_list[i], barrier) for i in range(n)]
        hasil = [f.result() for f in futs]

    ok = [h for h in hasil if h[0] == "OK"]
    conflict = [h for h in hasil if h[0] == "CONFLICT"]
    err = [h for h in hasil if h[0] == "ERR"]
    lulus = (len(ok) == expected_ok and len(conflict) == expected_conflict and len(err) == 0)

    print(f"\n=== {judul} ===")
    print(f"Total: {n} | Sukses(200): {len(ok)} | Ditolak(409): {len(conflict)} | Error lain: {len(err)} | STATUS: {'LULUS' if lulus else 'PERLU CEK'}")
    for h in ok:
        print(f"  [SUKSES]   {h[2]} kursi={h[3]} id={h[4]} ({h[5]:.1f} ms)")
    for h in conflict[:5]:
        print(f"  [DITOLAK]  {h[2]} kursi={h[3]} HTTP {h[1]} ({h[5]:.1f} ms) - {h[6]}")
    if len(conflict) > 5:
        print(f"  ... (+{len(conflict) - 5} penolakan 409 lainnya)")
    for h in err:
        print(f"  [ERROR]    {h[2]} kursi={h[3]} HTTP {h[1]} ({h[5]:.1f} ms) - {h[6]}")

print(f"Waktu uji (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}")
print(f"Endpoint uji   : {BASE[0]} (Manager) & {BASE[1]} (Worker)")

jalankan("SKENARIO 1: 2 Pembeli Serentak - Kursi Sama (S4 21:30 J19)", "4", "21:30", ["J19", "J19"], 1, 1)
jalankan("SKENARIO 2: 20 Pembeli Serentak - Kursi Sama (S4 21:30 J20)", "4", "21:30", ["J20"] * 20, 1, 19)
jalankan("SKENARIO 3: 2 Pembeli Serentak - Kursi Beda (S4 21:30 J17 vs J18)", "4", "21:30", ["J17", "J18"], 2, 0)
