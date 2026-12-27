import express from 'express';
import { KOMODITAS, PROVINSI, BULAN, SUMBER, ambilHarga } from '../lib/harga.js';
import { createStore } from '../lib/adapter.js';
import { hitungPersenPerubahan, parsePeriode } from './hitung.js';

export const app = express();
app.use(express.json());

const KOMODITAS_DIDUKUNG = 'beras-medium';
const SET_KOMODITAS = new Set(KOMODITAS.map((item) => item.id));
const SET_PROVINSI = new Set(PROVINSI.map((item) => item.id));

// Route: daftar id komoditas, provinsi, dan bulan untuk mengisi form.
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
      sumber: SUMBER
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  }
});

// === CRUD /api/pantauan ===
let pantauanStore;
function getPantauanStore() {
  if (!pantauanStore) pantauanStore = createStore('pantauan');
  return pantauanStore;
}
const ALLOWED_STATUS = ['Normal', 'Waspada', 'Prioritas'];

function validatePantauan(body) {
  const errors = {};

  if (!body || typeof body !== 'object') {
    return { errors: { body: 'Data tidak boleh kosong.' } };
  }

  const provinsi = typeof body.provinsi === 'string' ? body.provinsi.trim().toLowerCase() : '';
  const status = typeof body.status === 'string' ? body.status.trim() : '';
  const catatan = typeof body.catatan === 'string' ? body.catatan.trim() : '';

  if (!provinsi || !SET_PROVINSI.has(provinsi)) {
    errors.provinsi = 'Provinsi tidak dikenal atau wajib diisi.';
  }
  if (!status || !ALLOWED_STATUS.includes(status)) {
    errors.status = 'Status harus Normal, Waspada, atau Prioritas.';
  }
  if (body.catatan !== undefined && typeof body.catatan !== 'string') {
    errors.catatan = 'Catatan harus berupa teks.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  return { data: { provinsi, status, catatan } };
}

// 1. GET /api/pantauan -> 200 berisi daftar
app.get('/api/pantauan', async (req, res) => {
  try {
    const items = await getPantauanStore().list();
    return res.status(200).json(items);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal mengambil daftar pantauan.' });
  }
});

// 2. POST /api/pantauan -> 201 kalau berhasil; 400 kalau tidak valid
app.post('/api/pantauan', async (req, res) => {
  try {
    const { errors, data } = validatePantauan(req.body);
    if (errors) {
      return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
    }

    const created = await getPantauanStore().create(data);
    return res.status(201).json(created);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal menambahkan pantauan.' });
  }
});

// 3. PUT /api/pantauan/:id -> 200; 400 kalau tidak valid; 404 kalau id tidak ada
app.put('/api/pantauan/:id', async (req, res) => {
  try {
    const { errors, data } = validatePantauan(req.body);
    if (errors) {
      return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
    }

    const updated = await getPantauanStore().update(req.params.id, data);
    if (!updated) {
      return res.status(404).json({ error: 'Data pantauan tidak ditemukan.' });
    }

    return res.status(200).json(updated);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal mengubah pantauan.' });
  }
});

// 4. DELETE /api/pantauan/:id -> 204; 404 kalau id tidak ada
app.delete('/api/pantauan/:id', async (req, res) => {
  try {
    const deleted = await getPantauanStore().remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Data pantauan tidak ditemukan.' });
    }

    return res.status(204).end();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal menghapus pantauan.' });
  }
});