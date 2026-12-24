import express from 'express';
import { KOMODITAS, PROVINSI, BULAN, SUMBER } from '../lib/harga.js';

export const app = express();
app.use(express.json());

const KOMODITAS_DIDUKUNG = 'beras-medium';
const SET_KOMODITAS = new Set(KOMODITAS.map((item) => item.id));
const SET_PROVINSI = new Set(PROVINSI.map((item) => item.id));

// Contoh route: daftar id komoditas, provinsi, dan bulan untuk mengisi form.
app.get('/api/referensi', (req, res) => {
  res.json({ komoditas: KOMODITAS, provinsi: PROVINSI, bulan: BULAN, sumber: SUMBER });
});

app.get('/api/harga', (req, res) => {
  try {
    const komoditas = String(req.query.komoditas ?? '').trim().toLowerCase();
    const provinsi = String(req.query.provinsi ?? '').trim().toLowerCase();

    if (!komoditas) {
      return res.status(400).json({ error: 'Parameter komoditas wajib diisi.' });
    }
    if (!SET_KOMODITAS.has(komoditas) || komoditas !== KOMODITAS_DIDUKUNG) {
      return res.status(400).json({ error: 'mutu lain tidak dicampur' });
    }

    if (!provinsi || !SET_PROVINSI.has(provinsi)) {
      return res.status(400).json({ error: 'Provinsi tidak dikenal.' });
    }

    const cekPeriode = parsePeriode(req.query.periode);
    if (!cekPeriode.valid) {
      return res.status(400).json({ error: cekPeriode.pesan });
    }

    const hasil = ambilHarga({
      komoditas,
      provinsi,
      ...(cekPeriode.dari ? { dari: cekPeriode.dari } : {}),
      ...(cekPeriode.sampai ? { sampai: cekPeriode.sampai } : {})
    });

    const persenPerubahan = hitungPersenPerubahan(hasil.pasar_sama);

    return res.status(200).json({
      ...hasil,
      persen_perubahan: persenPerubahan,
      SUMBER
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  }
});

// TODO kelompok (Sesi 7): GET /api/harga?komoditas=…&provinsi=…&periode=YYYY-MM:YYYY-MM
//   - Komoditas tidak dikenal (mutu lain) -> 400 dengan pesan "mutu lain tidak dicampur".
//   - Provinsi tidak dikenal, periode salah format, atau bulan awal setelah bulan akhir -> 400.
//   - Ambil data dengan ambilHarga() dari ../lib/harga.js (sudah berisi pasar_sama dan volatilitas).
//   - Hitung persen perubahan dengan fungsi buatan kelompok, misalnya di server/hitung.js,
//     dari pasar_sama.rata_awal dan pasar_sama.rata_akhir. Nol atau kosong -> null, bukan dibagi.
//   - Kirim hasilnya sebagai JSON beserta SUMBER (atribusi).

// TODO kelompok (Sesi 7–8): CRUD /api/pantauan
//   - Simpan lewat createStore('pantauan') dari ../lib/adapter.js (lihat README).
//   - Field: provinsi, catatan, status. Validasi semuanya di server, jangan hanya di form.
//   - GET /api/pantauan -> 200 berisi daftar.
//   - POST -> 201 kalau berhasil; 400 + pesan per field kalau tidak valid (termasuk body kosong).
//   - PUT /api/pantauan/:id -> 200; 400 kalau tidak valid; 404 kalau id tidak ada.
//   - DELETE /api/pantauan/:id -> 204; 404 kalau id tidak ada.
//   - Simpan hanya field yang diizinkan; jangan langsung menyimpan seluruh req.body.
