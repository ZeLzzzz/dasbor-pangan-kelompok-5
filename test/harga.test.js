import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../server/app.js';

let server;
let base;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('GET /api/harga menolak komoditas selain beras-medium dengan status 400', async () => {
  const res = await fetch(`${base}/api/harga?komoditas=cabai-merah&provinsi=dki-jakarta`);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'mutu lain tidak dicampur');
});

test('GET /api/harga mengembalikan hasil valid dan memuat jumlah pasar', async () => {
  const res = await fetch(`${base}/api/harga?komoditas=beras-medium&provinsi=dki-jakarta`);
  assert.equal(res.status, 200);
  const body = await res.json();

  const jumlahPasar =
    body.pasar_sama?.n_pasar ??
    body.data?.[0]?.n_pasar;

  assert.equal(typeof jumlahPasar, 'number');
  assert.ok(Array.isArray(body.data) && body.data.length > 0);
});