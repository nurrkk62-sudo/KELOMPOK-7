require('dotenv').config();
const express = require('express');
const os = require('os');
const menu = require('./data/menu.json');
const { simpan, daftar, ambil, BUCKET } = require('./lib/storage');

const app = express();
require('./lib/auth')(app, { brand: 'Bioskop Layar Mas', warna: '#b42318', slogan: '4 studio, kursi empuk, popcorn hangat.', loginBg: '', aksi: {'/simpan':'Menyimpan transaksi'} });
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname + '/public'));
const PORT = process.env.APP_PORT || 3001;
const HOST = process.env.APP_HOST || '0.0.0.0';
const REPLIKA = os.hostname();
const rp = n => 'Rp ' + Number(n).toLocaleString('id-ID');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function halaman(isi, aktif, pesan = '') {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Bioskop Layar Mas</title><link rel="stylesheet" href="/style.css"></head><body>
  <div class="bar"><div><b>Bioskop Layar Mas</b> &middot; Loket tiket <code>${esc(REPLIKA)}</code></div>
  <nav><a href="/" class="${aktif === 'baru' ? 'on' : ''}">Loket</a><a href="/riwayat" class="${aktif === 'riwayat' ? 'on' : ''}">Riwayat</a></nav></div>
  ${aktif === 'baru' ? `<section class="hero"><div class="hin"><div><h2>Sedang Tayang Minggu Ini</h2><p>4 studio, kursi empuk, popcorn hangat.</p><div class="chips"><span>Studio 1&ndash;4</span><span>Jam tayang 12.00&ndash;23.00</span><span>Promo Senin: Rp 35.000</span></div></div><svg viewBox="0 0 150 150"><path d="M15 45h120v20a12 12 0 0 0 0 24v20H15V89a12 12 0 0 0 0-24z"/><path d="M95 45v64" stroke="rgba(0,0,0,.3)" stroke-width="4" stroke-dasharray="6 5"/></svg></div></section>` : ''}${pesan}${isi}</body></html>`;
}

app.get('/', (req, res) => {
  const kartu = menu.map(p => `<div class="item" data-harga="${p.harga}" data-nama="${esc(p.nama)}">
    <span class="kode">${p.kode}</span><span class="nm">${esc(p.nama)}</span><span class="hg">${rp(p.harga)}</span>
    <div class="qty"><button type="button" data-d="-1">&minus;</button><input name="q_${p.kode}" value="0" inputmode="numeric"><button type="button" data-d="1">+</button></div></div>`).join('');
  const pesan = req.query.id ? `<div class="msg">Tersimpan &mdash; <a href="/nota/${esc(req.query.id)}">lihat nota ${esc(req.query.id)}</a></div>` : '';
  res.send(halaman(`<form method="post" action="/simpan"><div class="wrap"><div class="grid">${kartu}</div>
    <div class="receipt"><h2>BIOSKOP LAYAR MAS</h2><div class="c">Mall Panakkukang Lt. 3</div><hr>
    <label>Nama pembeli<input name="pelanggan" required></label><hr>
    <div id="isi"></div><hr><div class="l tot"><span>TOTAL</span><span id="total">Rp 0</span></div><hr>
    <button>CETAK TIKET</button></div></div></form><script src="/kasir.js"></script>`, 'baru', pesan));
});

app.post('/simpan', async (req, res) => {
  const item = menu.map(p => ({ ...p, qty: parseInt(req.body['q_' + p.kode] || 0, 10) })).filter(p => p.qty > 0);
  if (!item.length) return res.status(400).send(halaman('<div class="msg err">Belum ada item dipilih. <a href="/">Kembali</a></div>', 'baru'));
  const id = 'TKT-' + Date.now() + '-' + require('crypto').randomUUID().slice(0, 6);
  const nota = { id, waktu: new Date().toISOString(), replika: REPLIKA, pelanggan: req.body.pelanggan, item, total: item.reduce((t, p) => t + p.harga * p.qty, 0) };
  try {
    await simpan(`nota/${id}.json`, JSON.stringify(nota, null, 2), 'application/json');
    res.redirect('/?id=' + id);
  } catch (e) {
    res.status(500).send(halaman(`<div class="msg err">Nota gagal disimpan ke arsip (${esc(BUCKET)}). ${esc(e.name || '')}: ${esc(e.message)}</div>`, 'baru'));
  }
});

app.get('/riwayat', async (req, res) => {
  try {
    const objek = await daftar('nota/');
    const baris = objek.slice(0, 50).map(o => { const id = o.Key.slice(5, -5);
      return `<tr><td><a href="/nota/${id}">${id}</a></td><td>${new Date(o.LastModified).toLocaleString('id-ID')}</td></tr>`; }).join('')
      || '<tr><td colspan="2">Belum ada transaksi.</td></tr>';
    res.send(halaman(`<div class="page"><h3>Riwayat &middot; ${objek.length} transaksi</h3><table><tr><th>No. Nota</th><th>Waktu</th></tr>${baris}</table></div>`, 'riwayat'));
  } catch (e) {
    res.status(500).send(halaman(`<div class="msg err">Arsip tidak dapat dibaca. ${esc(e.name || '')}: ${esc(e.message)}</div>`, 'riwayat'));
  }
});

app.get('/nota/:id', async (req, res) => {
  try {
    const o = await ambil(`nota/${req.params.id}.json`);
    const s = JSON.parse(await o.Body.transformToString());
    const b = s.item.map(i => `<div class="l"><span>${i.qty} x ${esc(i.nama)}</span><span>${rp(i.harga * i.qty)}</span></div>`).join('');
    res.send(halaman(`<div class="page" style="max-width:380px"><div class="receipt"><h2>BIOSKOP LAYAR MAS</h2>
      <div class="c">${esc(s.id)}<br>${new Date(s.waktu).toLocaleString('id-ID')}<br>Nama pembeli: ${esc(s.pelanggan)}<br>Dilayani: ${esc(s.replika)}</div><hr>
      ${b}<hr><div class="l tot"><span>TOTAL</span><span>${rp(s.total)}</span></div><hr><div class="c">Selamat menonton</div></div>
      <p><a href="/riwayat">&larr; Riwayat</a></p></div>`, 'riwayat'));
  } catch (e) { res.status(404).send(halaman('<div class="msg err">Nota tidak ditemukan.</div>', 'riwayat')); }
});

app.get('/health', (req, res) => res.json({ status: 'ok', replika: REPLIKA }));
app.listen(PORT, HOST, () => console.log(`Bioskop Layar Mas berjalan di http://${HOST}:${PORT}`));
