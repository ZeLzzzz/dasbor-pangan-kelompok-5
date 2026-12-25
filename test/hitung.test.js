import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungPersenPerubahan, parsePeriode } from '../server/hitung.js';

test('kenaikan 10.000 ke 12.000 menghasilkan 20%', () => {
  assert.equal(hitungPersenPerubahan({ rata_awal: 10000, rata_akhir: 12000 }), 20);
});

test('harga awal nol atau kosong mengembalikan null', () => {
  assert.equal(hitungPersenPerubahan({ rata_awal: 0, rata_akhir: 12000 }), null);
  assert.equal(hitungPersenPerubahan({ rata_awal: null, rata_akhir: 12000 }), null);
  assert.equal(hitungPersenPerubahan({ rata_awal: '', rata_akhir: 12000 }), null);
});

test('validasi periode rentang, satu bulan, kosong, dan urutan salah', () => {
  assert.deepEqual(parsePeriode('2023-01:2024-01'), {
    valid: true,
    dari: '2023-01',
    sampai: '2024-01'
  });
  assert.deepEqual(parsePeriode('2023-06'), {
    valid: true,
    dari: '2023-06',
    sampai: '2023-06'
  });
  assert.deepEqual(parsePeriode(''), {
    valid: true,
    dari: undefined,
    sampai: undefined
  });
  assert.equal(parsePeriode('2024-05:2023-01').valid, false);
  assert.equal(parsePeriode('bukan-format').valid, false);
});