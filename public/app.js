const $ = (id) => document.getElementById(id);

const ui = {
  fCari: $("fCari"),
  sProv: $("sProv"),
  sFrom: $("sFrom"),
  sTo: $("sTo"),
  eCari: $("eCari"),
  simErr: $("simErr"),

  pesanAwal: $("pesan-awal"),
  memuat: $("memuat"),
  dataKosong: $("data-kosong"),
  error: $("error"),
  pesanError: $("pesan-error"),
  retry: $("retry"),
  hasil: $("hasil"),

  persen: $("persen"),
  harga: $("harga"),
  pasar: $("pasar"),
  cakupan: $("cakupan"),
  cv: $("cv"),
  tabel: $("tabel"),
  terakhir: $("terakhir"),
  kosong: $("kosong"),

  fPantau: $("fPantau"),
  fTitle: $("fTitle"),
  pProv: $("pProv"),
  pStatus: $("pStatus"),
  pNote: $("pNote"),
  bSave: $("bSave"),
  bCancel: $("bCancel"),
  ePantau: $("ePantau"),
  daftar: $("daftar"),
  pantauKosong: $("pantau-kosong"),

  modal: $("modal"),
  mText: $("mText"),
  mNo: $("mNo"),
  mYes: $("mYes"),
};

const KOMODITAS_DEFAULT = "beras-medium";

let daftarProvinsi = [];
let lastQuery = null;
let editingId = null;
let pendingDeleteId = null;
let chartInstance = null;

function setHidden(el, hidden) {
  if (!el) return;
  el.classList.toggle("hidden", Boolean(hidden));
}

function showHargaState({ awal = false, memuat = false, kosong = false, error = false, hasil = false }) {
  setHidden(ui.pesanAwal, !awal);
  setHidden(ui.memuat, !memuat);
  setHidden(ui.dataKosong, !kosong);
  setHidden(ui.error, !error);
  setHidden(ui.hasil, !hasil);
}

function toSlug(val) {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
}

function resolveProvinsiId(val) {
  const raw = String(val ?? "").trim();
  if (!raw) return "";

  const found = daftarProvinsi.find(
    (p) =>
      String(p.id).toLowerCase() === raw.toLowerCase() ||
      String(p.label).toLowerCase() === raw.toLowerCase() ||
      toSlug(p.label) === toSlug(raw)
  );
  return found ? String(found.id) : toSlug(raw);
}

function resolveProvinsiLabel(val) {
  const raw = String(val ?? "").trim();
  if (!raw) return "";

  const found = daftarProvinsi.find(
    (p) =>
      String(p.id).toLowerCase() === raw.toLowerCase() ||
      String(p.label).toLowerCase() === raw.toLowerCase() ||
      toSlug(p.label) === toSlug(raw)
  );
  return found ? String(found.label) : raw;
}

function formatRupiah(num) {
  if (typeof num !== "number" || !Number.isFinite(num)) return "Rp —";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num);
}

async function muatReferensi() {
  try {
    const res = await fetch("api/referensi");
    if (!res.ok) return;
    const ref = await res.json();

    if (Array.isArray(ref?.provinsi) && ref.provinsi.length > 0) {
      daftarProvinsi = ref.provinsi;

      for (const [selectEl, placeholder] of [
        [ui.sProv, "Pilih provinsi"],
        [ui.pProv, "-- Pilih Provinsi --"],
      ]) {
        if (!selectEl) continue;
        const prevVal = selectEl.value;
        selectEl.innerHTML = "";

        const optDefault = document.createElement("option");
        optDefault.value = "";
        optDefault.textContent = placeholder;
        selectEl.appendChild(optDefault);

        for (const p of ref.provinsi) {
          const opt = document.createElement("option");
          opt.value = String(p.id);
          opt.textContent = String(p.label ?? p.id);
          selectEl.appendChild(opt);
        }

        if (prevVal) {
          const mapped = resolveProvinsiId(prevVal);
          if ([...selectEl.options].some((o) => o.value === mapped)) {
            selectEl.value = mapped;
          }
        }
      }
    }

    if (Array.isArray(ref?.bulan) && ref.bulan.length > 0) {
      const minBln = ref.bulan[0];
      const maxBln = ref.bulan[ref.bulan.length - 1];
      if (ui.sFrom) {
        ui.sFrom.min = minBln;
        ui.sFrom.max = maxBln;
        if (!ui.sFrom.value) ui.sFrom.value = minBln;
      }
      if (ui.sTo) {
        ui.sTo.min = minBln;
        ui.sTo.max = maxBln;
        if (!ui.sTo.value) ui.sTo.value = maxBln;
      }
    }
  } catch (_) {}
}

function validasiFormCari() {
  const provRaw = ui.sProv?.value.trim() ?? "";
  const dari = ui.sFrom?.value.trim() ?? "";
  const sampai = ui.sTo?.value.trim() ?? "";

  if (!provRaw) {
    if (ui.eCari) {
      ui.eCari.textContent = "Silakan pilih provinsi terlebih dahulu.";
      setHidden(ui.eCari, false);
    }
    return null;
  }

  if (dari && sampai && dari > sampai) {
    if (ui.eCari) {
      ui.eCari.textContent = "Bulan awal tidak boleh melebihi bulan akhir.";
      setHidden(ui.eCari, false);
    }
    return null;
  }

  if (ui.eCari) {
    ui.eCari.textContent = "";
    setHidden(ui.eCari, true);
  }

  return {
    komoditas: KOMODITAS_DEFAULT,
    provinsi: resolveProvinsiId(provRaw),
    dari,
    sampai,
  };
}

function buatUrlHarga({ komoditas, provinsi, dari, sampai }) {
  const params = new URLSearchParams();
  params.set("komoditas", komoditas);
  params.set("provinsi", provinsi);

  const periode = dari && sampai
    ? `${dari}:${sampai}`
    : (dari || sampai || "").trim();

  if (periode) {
    params.set("periode", periode);
  }

  return `api/harga?${params.toString()}`;
}

function renderChart(payload) {
  if (!ui.cv || typeof Chart === "undefined") return;
  if (chartInstance) chartInstance.destroy();

  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const bulanKosong = Array.isArray(payload?.bulan_tanpa_data) ? payload.bulan_tanpa_data : [];

  const petaHarga = new Map();
  for (const r of rows) {
    if (r?.bulan) {
      const val = typeof r.rata_rata === "number" && Number.isFinite(r.rata_rata) ? r.rata_rata : null;
      petaHarga.set(String(r.bulan), val);
    }
  }

  for (const bln of bulanKosong) {
    const namaBulan = typeof bln === "string" ? bln : bln?.bulan;
    if (namaBulan && !petaHarga.has(String(namaBulan))) {
      petaHarga.set(String(namaBulan), null);
    }
  }

  const labels = Array.from(petaHarga.keys()).sort();
  const values = labels.map((label) => petaHarga.get(label) ?? null);

  chartInstance = new Chart(ui.cv.getContext("2d"), {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Rata-rata harga/kg (Rp)",
          data: values,
          spanGaps: false,
          borderWidth: 2,
          tension: 0.25,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
    },
  });
}

function renderTabel(rows) {
  if (!ui.tabel) return;
  ui.tabel.innerHTML = "";

  for (const row of rows) {
    const tr = document.createElement("tr");
    tr.className = "*:px-3 *:py-2";

    const tdBulan = document.createElement("td");
    tdBulan.textContent = String(row.bulan ?? "—");

    const tdHarga = document.createElement("td");
    tdHarga.textContent =
      typeof row.rata_rata === "number" && Number.isFinite(row.rata_rata)
        ? `${formatRupiah(row.rata_rata)}/kg`
        : "—";

    const tdPasar = document.createElement("td");
    const adaPasar = row.n_pasar !== undefined && row.n_pasar !== null;
    const adaPanel = row.n_pasar_panel !== undefined && row.n_pasar_panel !== null;
    if (adaPasar && adaPanel) {
      tdPasar.textContent = `${row.n_pasar} dari ${row.n_pasar_panel}`;
    } else if (adaPasar) {
      tdPasar.textContent = String(row.n_pasar);
    } else if (adaPanel) {
      tdPasar.textContent = String(row.n_pasar_panel);
    } else {
      tdPasar.textContent = "—";
    }

    tr.append(tdBulan, tdHarga, tdPasar);
    ui.tabel.appendChild(tr);
  }
}

function renderHasil(payload) {
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const ps = payload?.pasar_sama ?? null;
  const validRows = rows.filter(
    (r) => typeof r.rata_rata === "number" && Number.isFinite(r.rata_rata)
  );

  const rataAwal =
    ps && typeof ps.rata_awal === "number" && Number.isFinite(ps.rata_awal)
      ? ps.rata_awal
      : null;

  const rataAkhir =
    ps && typeof ps.rata_akhir === "number" && Number.isFinite(ps.rata_akhir)
      ? ps.rata_akhir
      : null;

  const persenServer =
    payload?.persen_perubahan !== null &&
    payload?.persen_perubahan !== undefined &&
    Number.isFinite(Number(payload.persen_perubahan))
      ? Number(payload.persen_perubahan)
      : null;

  if (ui.persen) {
    const bisaHitung =
      ps !== null &&
      rataAwal !== null &&
      rataAwal !== 0 &&
      rataAkhir !== null &&
      persenServer !== null;

    if (bisaHitung) {
      const tanda = persenServer > 0 ? "+" : "";
      ui.persen.textContent = `${tanda}${persenServer.toFixed(2)}%`;
    } else {
      ui.persen.textContent = "tidak dapat dihitung";
    }
  }

  if (ui.harga) {
    ui.harga.textContent = `${formatRupiah(rataAwal)} → ${formatRupiah(rataAkhir)}`;
  }

  if (ui.pasar) {
    const jmlPasar =
      ps?.n_pasar ?? ps?.jumlah_pasar ?? validRows.at(-1)?.n_pasar ?? validRows.at(-1)?.n_pasar_panel;
    ui.pasar.textContent = jmlPasar !== undefined && jmlPasar !== null ? String(jmlPasar) : "—";
  }

  if (ui.cakupan) {
    const rawCakupan = rows.find((r) => r.cakupan !== undefined && r.cakupan !== null)?.cakupan ?? payload?.cakupan;
    const nilaiCakupan = Number(rawCakupan);
    const isBaik = Number.isFinite(nilaiCakupan) && nilaiCakupan >= 0.8;

    ui.cakupan.textContent = isBaik ? "Cakupan baik" : "Cakupan terbatas";
    ui.cakupan.dataset.cakupan = isBaik ? "hijau" : "kuning";
    ui.cakupan.classList.remove("text-green-600", "text-yellow-600");
    ui.cakupan.classList.add(isBaik ? "text-green-600" : "text-yellow-600");
  }

  if (ui.terakhir) {
    ui.terakhir.textContent = String(
      payload?.bulan_terakhir_seri ?? validRows.at(-1)?.bulan ?? "—"
    );
  }

  if (ui.kosong) {
    const blnKosong = Array.isArray(payload?.bulan_tanpa_data) ? payload.bulan_tanpa_data : [];
    ui.kosong.textContent = blnKosong.length > 0 ? blnKosong.join(", ") : "—";
  }

  renderTabel(rows);
  renderChart(payload);
}

async function ambilDataHarga(queryObj) {
  showHargaState({ memuat: true });
  if (ui.memuat) ui.memuat.textContent = "Memuat…";

  try {
    if (ui.simErr?.checked) {
      throw new Error("Simulasi error API diaktifkan.");
    }

    const res = await fetch(buatUrlHarga(queryObj));
    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(body?.error || body?.message || `Gagal memuat data (status ${res.status}).`);
    }

    const rows = Array.isArray(body?.data) ? body.data : [];
    const adaDataHarga = rows.some(
      (r) => typeof r.rata_rata === "number" && Number.isFinite(r.rata_rata)
    );

    if (!adaDataHarga && body?.pasar_sama?.rata_awal == null) {
      showHargaState({ kosong: true });
      return;
    }

    renderHasil(body);
    showHargaState({ hasil: true });
  } catch (err) {
    if (ui.pesanError) {
      ui.pesanError.textContent = err?.message || "Gagal memuat data. Periksa koneksi lalu coba lagi.";
    }
    showHargaState({ error: true });
  }
}

ui.fCari?.addEventListener("submit", (event) => {
  event.preventDefault();
  const valid = validasiFormCari();
  if (!valid) return;
  lastQuery = valid;
  ambilDataHarga(valid);
});

ui.retry?.addEventListener("click", () => {
  const target = lastQuery || validasiFormCari();
  if (target) {
    lastQuery = target;
    ambilDataHarga(target);
  }
});

// === BAGIAN CRUD PROVINSI YANG SAYA PANTAU (VERSI BARU) ===

const WARNA_STATUS = {
  Normal: "bg-green-100 text-green-900",
  Waspada: "bg-amber-100 text-amber-900",
  Prioritas: "bg-red-100 text-red-900",
};

function tampilkanErrorPantau(pesan) {
  if (!ui.ePantau) return;
  ui.ePantau.textContent = pesan;
  setHidden(ui.ePantau, false);
}

function sembunyikanErrorPantau() {
  if (!ui.ePantau) return;
  ui.ePantau.textContent = "";
  setHidden(ui.ePantau, true);
}

function resetFormPantau() {
  editingId = null;
  ui.fPantau?.reset();
  if (ui.fTitle) ui.fTitle.textContent = "Tambah Pantauan";
  if (ui.bSave) ui.bSave.textContent = "Simpan";
  setHidden(ui.bCancel, true);
  sembunyikanErrorPantau();
}

function isiFormPantau(item) {
  editingId = item.id;
  if (ui.fTitle) ui.fTitle.textContent = "Ubah Pantauan";
  if (ui.bSave) ui.bSave.textContent = "Simpan perubahan";
  setHidden(ui.bCancel, false);
  sembunyikanErrorPantau();

  if (ui.pProv) {
    const idProv = resolveProvinsiId(item.provinsi);
    ui.pProv.value = [...ui.pProv.options].some((o) => o.value === idProv)
      ? idProv
      : item.provinsi ?? "";
  }
  if (ui.pStatus) ui.pStatus.value = item.status ?? "";
  if (ui.pNote) ui.pNote.value = item.catatan ?? "";
}

async function muatPantauan() {
  if (!ui.daftar) return;

  try {
    const res = await fetch("api/pantauan");
    if (!res.ok) throw new Error(`Gagal memuat data (status ${res.status})`);
    const data = await res.json();
    const items = Array.isArray(data) ? data : data?.items ?? [];

    // Bersihkan kartu lama selain #pantau-kosong
    [...ui.daftar.children].forEach((el) => {
      if (el.id !== "pantau-kosong") el.remove();
    });

    if (items.length === 0) {
      if (ui.pantauKosong) {
        ui.pantauKosong.textContent = "Belum ada provinsi yang dipantau.";
        setHidden(ui.pantauKosong, false);
      }
      return;
    }

    setHidden(ui.pantauKosong, true);

    for (const item of items) {
      const li = document.createElement("li");
      li.className = "card p-4";

      const header = document.createElement("div");
      header.className = "flex justify-between gap-2";

      const namaProv = document.createElement("b");
      namaProv.textContent = resolveProvinsiLabel(item.provinsi);

      const badgeStatus = document.createElement("span");
      const warna = WARNA_STATUS[item.status] || "bg-soft text-muted";
      badgeStatus.className = `rounded-full px-2.5 text-xs font-bold leading-6 ${warna}`;
      badgeStatus.textContent = String(item.status ?? "");

      header.append(namaProv, badgeStatus);

      // Wajib textContent agar aman
      const catatanEl = document.createElement("p");
      catatanEl.className = "mt-2 text-sm text-muted";
      catatanEl.textContent = item.catatan ? String(item.catatan) : "-";

      const actions = document.createElement("div");
      actions.className = "mt-4 flex justify-end gap-2 border-t border-line pt-3 text-xs font-semibold";

      const btnUbah = document.createElement("button");
      btnUbah.type = "button";
      btnUbah.className = "card px-3 py-1";
      btnUbah.textContent = "Ubah";
      btnUbah.addEventListener("click", () => isiFormPantau(item));

      const btnHapus = document.createElement("button");
      btnHapus.type = "button";
      btnHapus.setAttribute("popovertarget", "modal");
      btnHapus.className = "rounded-lg bg-red-100 px-3 py-1 text-red-900";
      btnHapus.textContent = "Hapus";
      btnHapus.addEventListener("click", () => {
        pendingDeleteId = item.id;
        if (ui.mText) {
          ui.mText.textContent = `Apakah Anda yakin ingin menghapus ${resolveProvinsiLabel(item.provinsi)}?`;
        }
      });

      actions.append(btnUbah, btnHapus);
      li.append(header, catatanEl, actions);
      ui.daftar.appendChild(li);
    }
  } catch (err) {
    if (ui.pantauKosong) {
      ui.pantauKosong.textContent = err?.message || "Gagal memuat daftar pantauan.";
      setHidden(ui.pantauKosong, false);
    }
  }
}

ui.bCancel?.addEventListener("click", resetFormPantau);

ui.mYes?.addEventListener("click", async () => {
  if (!pendingDeleteId) return;
  const id = pendingDeleteId;
  pendingDeleteId = null;

  try {
    const res = await fetch(`api/pantauan/${id}`, { method: "DELETE" });
    if (!res.ok) {
      tampilkanErrorPantau("Gagal menghapus data pantauan.");
      return;
    }
    if (editingId === id) resetFormPantau();
    muatPantauan();
  } catch {
    tampilkanErrorPantau("Gagal terhubung ke server.");
  }
});

ui.fPantau?.addEventListener("submit", async (event) => {
  event.preventDefault();
  sembunyikanErrorPantau();

  const payload = {
    provinsi: resolveProvinsiId(ui.pProv?.value ?? ""),
    status: ui.pStatus?.value.trim() ?? "",
    catatan: ui.pNote?.value.trim() ?? "",
  };

  if (!payload.provinsi) {
    tampilkanErrorPantau("Pilih provinsi terlebih dahulu.");
    return;
  }
  if (!payload.status) {
    tampilkanErrorPantau("Pilih status terlebih dahulu.");
    return;
  }

  const url = editingId ? `api/pantauan/${editingId}` : "api/pantauan";
  const method = editingId ? "PUT" : "POST";

  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      tampilkanErrorPantau(data?.error || data?.message || "Gagal menyimpan data pantauan.");
      return;
    }

    resetFormPantau();
    muatPantauan();
  } catch {
    tampilkanErrorPantau("Gagal terhubung ke server.");
  }
});

showHargaState({ awal: true });
muatReferensi();
muatPantauan();