import concurrent.futures
import http.cookiejar
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter

BASE = ["http://192.168.1.28:3001", "http://192.168.1.27:3001"]
TOTAL = 300
CONC = 50  # ubah ke 300 jika ingin semua koneksi serentak penuh

# 1x login untuk mengambil cookie sid (valid lintas node/replika)
cj = http.cookiejar.CookieJar()
login_op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
login_data = urllib.parse.urlencode({"username": "user", "sandi": "user123"}).encode()
login_op.open(urllib.request.Request(f"{BASE[0]}/login", data=login_data), timeout=10).read()
cookie_hdr = "; ".join(f"{c.name}={c.value}" for c in cj)
assert "sid=" in cookie_hdr, f"Login gagal, cookie: {cookie_hdr!r}"

def beli(i):
    url = f"{BASE[i % len(BASE)]}/simpan"
    data = urllib.parse.urlencode({"pelanggan": f"Stress-{i:03d}", "q_S1": "1"}).encode()
    req = urllib.request.Request(url, data=data, headers={"Cookie": cookie_hdr})
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = r.read().decode("utf-8", "ignore")
            final_url = r.geturl()
            code = r.status
    except urllib.error.HTTPError as e:
        return (False, e.code, None, f"HTTP {e.code}", time.perf_counter() - t0)
    except Exception as e:
        return (False, 0, None, f"{type(e).__name__}: {e}", time.perf_counter() - t0)

    dt = time.perf_counter() - t0
    if "/login" in final_url:
        return (False, code, None, "redirect ke /login", dt)
    m = re.search(r"TKT-[0-9A-Za-z-]+", body)
    if m and "Nota gagal" not in body:
        return (True, code, m.group(0), "", dt)
    err = re.search(r"Nota gagal[^<]*", body)
    return (False, code, None, err.group(0).strip() if err else "ID TKT tidak ditemukan", dt)

t_start = time.perf_counter()
with concurrent.futures.ThreadPoolExecutor(max_workers=CONC) as ex:
    hasil = list(ex.map(beli, range(1, TOTAL + 1)))
elapsed = time.perf_counter() - t_start

sukses = [h for h in hasil if h[0]]
gagal = [h for h in hasil if not h[0]]
ids = [h[2] for h in sukses]
dts = sorted(h[4] for h in hasil)

print(f"Total: {TOTAL} | Konkurensi: {CONC} | Waktu: {elapsed:.2f}s | RPS: {TOTAL/elapsed:.2f}")
print(f"Sukses: {len(sukses)} | Gagal: {len(gagal)} | ID TKT unik: {len(set(ids))}")
print(f"Latensi (ms): p50={dts[int(len(dts)*0.50)]*1000:.1f} | p95={dts[int(len(dts)*0.95)]*1000:.1f} | max={dts[-1]*1000:.1f}")
if gagal:
    print("Rincian error:", Counter(h[3] for h in gagal).most_common(10))
