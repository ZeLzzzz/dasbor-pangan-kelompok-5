const POLA_BULAN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function parsePeriode(periode) {
  if (periode === undefined || periode === null || String(periode).trim() === '') {
    return { valid: true, dari: undefined, sampai: undefined };
  }

  const raw = String(periode).trim();
  const bagian = raw.split(':');

  if (bagian.length === 1) {
    const [bulan] = bagian;
    if (!POLA_BULAN.test(bulan)) {
      return {
        valid: false,
        pesan: 'Format periode tidak valid. Gunakan YYYY-MM atau YYYY-MM:YYYY-MM.'
      };
    }
    return { valid: true, dari: bulan, sampai: bulan };
  }

  if (bagian.length === 2) {
    const [dari, sampai] = bagian;
    if (!POLA_BULAN.test(dari) || !POLA_BULAN.test(sampai)) {
      return {
        valid: false,
        pesan: 'Format rentang periode tidak valid. Gunakan YYYY-MM:YYYY-MM.'
      };
    }
    if (dari > sampai) {
      return {
        valid: false,
        pesan: 'Bulan awal tidak boleh setelah bulan akhir.'
      };
    }
    return { valid: true, dari, sampai };
  }

  return {
    valid: false,
    pesan: 'Format periode tidak valid. Gunakan YYYY-MM atau YYYY-MM:YYYY-MM.'
  };
}

export function hitungPersenPerubahan(pasarSama) {
  if (!pasarSama || typeof pasarSama !== 'object') {
    return null;
  }

  const { rata_awal: rataAwal, rata_akhir: rataAkhir } = pasarSama;

  if (
    rataAwal === null ||
    rataAwal === undefined ||
    rataAwal === '' ||
    rataAkhir === null ||
    rataAkhir === undefined ||
    rataAkhir === ''
  ) {
    return null;
  }

  const awal = Number(rataAwal);
  const akhir = Number(rataAkhir);

  if (Number.isNaN(awal) || Number.isNaN(akhir) || awal === 0) {
    return null;
  }

  return Math.round(((akhir - awal) / awal) * 10000) / 100;
}