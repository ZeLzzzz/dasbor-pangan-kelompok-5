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
  if (dari && sampai) {
    params.set("periode", `${dari}:${sampai}`);
    params.set("dari", dari);
    params.set("sampai", sampai);
  }
  return `api/harga?${params.toString()}`;
}

function renderChart(rows) {
  if (!ui.cv || typeof Chart === "undefined") return;
  if (chartInstance) chartInstance.destroy();

  const labels = rows.map((r) => String(r.bulan ?? ""));
  const values = rows.map((r) =>
    typeof r.rata_rata === "number" && Number.isFinite(r.rata_rata) ? r.rata_rata : null
  );

  chartInstance = new Chart(ui.cv.getContext("2d"), {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Rata-rata harga/kg (Rp)",
          data: values,
          spanGaps: true,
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
    const jmlPasar = row.n_pasar_panel ?? row.n_pasar;
    tdPasar.textContent = jmlPasar !== undefined && jmlPasar !== null ? String(jmlPasar) : "—";

    tr.append(tdBulan, tdHarga, tdPasar);
    ui.tabel.appendChild(tr);
  }
}

function renderHasil(payload) {
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const ps = payload?.pasar_sama ?? {};
  const validRows = rows.filter(
    (r) => typeof r.rata_rata === "number" && Number.isFinite(r.rata_rata)
  );

  const awal =
    typeof ps.rata_awal === "number" && Number.isFinite(ps.rata_awal)
      ? ps.rata_awal
      : validRows[0]?.rata_rata;

  const akhir =
    typeof ps.rata_akhir === "number" && Number.isFinite(ps.rata_akhir)
      ? ps.rata_akhir
      : validRows.at(-1)?.rata_rata;

  if (ui.persen) {
    const pctBackend =
      typeof payload?.persen_perubahan === "number" && Number.isFinite(payload.persen_perubahan)
        ? payload.persen_perubahan
        : null;

    const pct =
      pctBackend !== null
        ? pctBackend
        : typeof awal === "number" && typeof akhir === "number" && awal !== 0
          ? ((akhir - awal) / awal) * 100
          : null;

    if (pct !== null) {
      const tanda = pct > 0 ? "+" : "";
      ui.persen.textContent = `${tanda}${pct.toFixed(2)}%`;
    } else {
      ui.persen.textContent = "tidak dapat dihitung";
    }
  }

  if (ui.harga) {
    ui.harga.textContent = `${formatRupiah(awal)} → ${formatRupiah(akhir)}`;
  }

  if (ui.pasar) {
    const jmlPasar =
      ps.n_pasar ?? ps.jumlah_pasar ?? validRows.at(-1)?.n_pasar_panel ?? validRows.at(-1)?.n_pasar;
    ui.pasar.textContent = jmlPasar !== undefined && jmlPasar !== null ? String(jmlPasar) : "—";
  }

  if (ui.cakupan) {
    const cakupanRow = rows.find((r) => r.cakupan)?.cakupan ?? payload?.cakupan ?? "";
    const isBaik =
      String(cakupanRow).toLowerCase() === "baik" ||
      String(cakupanRow).toLowerCase() === "hijau";
    ui.cakupan.textContent = isBaik ? "Cakupan baik" : "Cakupan terbatas";
    ui.cakupan.dataset.cakupan = isBaik ? "hijau" : "kuning";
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
  renderChart(rows);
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

function resetFormPantau() {
  editingId = null;
  ui.fPantau?.reset();
  if (ui.fTitle) ui.fTitle.textContent = "Tambah Pantauan";
  if (ui.bSave) ui.bSave.textContent = "Simpan";
  setHidden(ui.bCancel, true);
  if (ui.ePantau) {
    ui.ePantau.textContent = "";
    setHidden(ui.ePantau, true);
  }
}

function isiFormPantau(item) {
  editingId = item.id;
  if (ui.fTitle) ui.fTitle.textContent = "Ubah Pantauan";
  if (ui.bSave) ui.bSave.textContent = "Perbarui";
  setHidden(ui.bCancel, false);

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
    if (!res.ok) throw new Error("Gagal memuat pantauan.");
    const data = await res.json();
    const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];

    [...ui.daftar.children].forEach((child) => {
      if (child.id !== "pantau-kosong") child.remove();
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

      const topDiv = document.createElement("div");
      topDiv.className = "flex justify-between gap-2";

      const bProv = document.createElement("b");
      bProv.textContent = resolveProvinsiLabel(item.provinsi);

      const spanStatus = document.createElement("span");
      spanStatus.className =
        "rounded-full bg-amber-100 px-2.5 text-xs font-bold leading-6 text-amber-900";
      spanStatus.textContent = String(item.status ?? "");

      topDiv.append(bProv, spanStatus);

      const pCatatan = document.createElement("p");
      pCatatan.className = "mt-2 text-sm text-muted";
      pCatatan.textContent = String(item.catatan ?? "");

      const actionDiv = document.createElement("div");
      actionDiv.className = "mt-4 flex justify-end gap-2 border-t border-line pt-3 text-xs font-semibold";

      const btnUbah = document.createElement("button");
      btnUbah.type = "button";
      btnUbah.className = "card px-3 py-1";
      btnUbah.textContent = "Ubah";
      btnUbah.addEventListener("click", () => isiFormPantau(item));

      const btnHapus = document.createElement("button");
      btnHapus.type = "button";
      btnHapus.className = "rounded-lg bg-red-100 px-3 py-1 text-red-900";
      btnHapus.textContent = "Hapus";
      btnHapus.addEventListener("click", () => {
        pendingDeleteId = item.id;
        if (ui.mText) {
          ui.mText.textContent = `Apakah Anda yakin ingin menghapus pantauan ${resolveProvinsiLabel(item.provinsi)}?`;
        }
        if (typeof ui.modal?.showModal === "function") {
          ui.modal.showModal();
        } else if (typeof ui.modal?.showPopover === "function") {
          ui.modal.showPopover();
        }
      });

      actionDiv.append(btnUbah, btnHapus);
      li.append(topDiv, pCatatan, actionDiv);
      ui.daftar.appendChild(li);
    }
  } catch (_) {
    if (ui.pantauKosong) {
      ui.pantauKosong.textContent = "Belum ada provinsi yang dipantau.";
      setHidden(ui.pantauKosong, false);
    }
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

ui.bCancel?.addEventListener("click", resetFormPantau);

ui.mYes?.addEventListener("click", async () => {
  if (!pendingDeleteId) return;
  const idHapus = pendingDeleteId;
  pendingDeleteId = null;

  try {
    const res = await fetch(`api/pantauan/${idHapus}`, { method: "DELETE" });
    if (res.ok) {
      if (editingId === idHapus) resetFormPantau();
      muatPantauan();
    }
  } catch (_) {}
});

ui.fPantau?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (ui.ePantau) {
    ui.ePantau.textContent = "";
    setHidden(ui.ePantau, true);
  }

  const payload = {
    provinsi: resolveProvinsiId(ui.pProv?.value ?? ""),
    status: ui.pStatus?.value.trim() ?? "",
    catatan: ui.pNote?.value.trim() ?? "",
  };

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
      if (ui.ePantau) {
        ui.ePantau.textContent = data?.error || data?.message || "Validasi form pantauan gagal.";
        setHidden(ui.ePantau, false);
      }
      return;
    }

    resetFormPantau();
    muatPantauan();
  } catch (err) {
    if (ui.ePantau) {
      ui.ePantau.textContent = err?.message || "Gagal menyimpan pantauan.";
      setHidden(ui.ePantau, false);
    }
  }
});

showHargaState({ awal: true });
muatReferensi();
muatPantauan();