/* AksaraLens AI — Pure Vanilla JavaScript Dashboard Controller */

(() => {
  "use strict";

  const MODE_LABELS = {
    transcription: "Transkripsi & Translasi",
    context: "Analisis Konteks & Entitas",
    preservation: "Audit Kerusakan Fisik & Rekomendasi Preservasi",
  };

  const SAMPLE_CASES = {
    surabaya_1884: {
      id: "surabaya_1884",
      filename: "arsip_keresidenan_soerabaia_1884.png",
      defaultMode: "preservation",
      title: "Besluit Keresidenan Soerabaia 1884",
      prompt:
        "Dokumen surat resmi pemerintahan Keresidenan Soerabaia bertanggal 14 Oktober 1884 mengenai pengaturan irigasi kanal Brantas dan penyimpanan arsip pelabuhan Tanjung Perak. Kondisi kertas Eropa berserat kapas tampak menguning dengan bercak foxing dan korosi tinta gall besi pada tanda tangan Residen.",
      canvasLines: [
        "RESIDENTIE SOERABAIA — NO. 418 / A",
        "14 October 1884",
        "Betreffende: Onderhoud van het Brantas-Kanaal",
        "Aan den Regent van Soerabaia en den Havenmeester.",
        "De inspectie van de sluizen bij Kali Mas zal",
        "aanvangen op Maandag den 20sten October des morgens.",
        "Getekend: De Resident van Soerabaia.",
      ],
      paperTone: "#e9dec6",
      inkTone: "#3c281a",
      accentType: "colonial_seal",
    },
    babad_jawa: {
      id: "babad_jawa",
      filename: "fragmen_serat_babad_nusantara.png",
      defaultMode: "transcription",
      title: "Fragmen Serat Babad Nusantara (Abad XIX)",
      prompt:
        "Fragmen naskah Jawa beraksara Carakan dengan metrum tembang Macapat Dhandhanggula yang mencatat silsilah penguasa pesisir timur Jawa. Terdapat noda lembap di tepi kanan serta lubang serangga kecil (ngengat buku) di bagian margin bawah.",
      canvasLines: [
        "Pupuh III — Dhandhanggula (Bait 12)",
        "Hanacaraka Datasawala Padhajayanya",
        "Kawruh utama ing praja Surabaya,",
        "Mangkana kacarita ing taun Saka 1758,",
        "Para nayaka sami ngrembag tata tentrem,",
        "Amrih rahayuning nagari lan kawula alit.",
      ],
      paperTone: "#e2d1b0",
      inkTone: "#2b1d12",
      accentType: "manuscript_border",
    },
    lontar_bali: {
      id: "lontar_bali",
      filename: "lontar_usada_taru_pramana.png",
      defaultMode: "context",
      title: "Lontar Usada Taru Pramana",
      prompt:
        "Lembaran daun lontar Bali (Borassus flabellifer) berukuran 38 x 3.5 cm berisi teks pengobatan tradisional Taru Pramana dengan guratan pisau pangrupak yang dihitamkan jelaga kemiri. Serat daun mulai mengering dan menunjukkan retakan halus di sekitar lubang tali pengikat tengah.",
      canvasLines: [
        "|| Om Awighnam Astu Nama Siddham ||",
        "Iti Usada Taru Pramana, kawi kawit saking",
        "Lontar kaweruhan tamba lara panas ring raga,",
        "Sehananing taru maweh pawarah daging usada:",
        "Cendana, kunyit warangan, lan kulit pule.",
      ],
      paperTone: "#d9c296",
      inkTone: "#1f1812",
      accentType: "lontar_holes",
    },
  };

  const state = {
    selectedMode: "transcription",
    selectedFile: null,
    previewUrl: null,
    isLoading: false,
    lastReport: null,
  };

  const dom = {
    form: document.getElementById("analysisForm"),
    modeButtons: Array.from(document.querySelectorAll(".mode-btn")),
    fileInput: document.getElementById("fileInput"),
    dropzone: document.getElementById("dropzone"),
    dropzoneEmpty: document.getElementById("dropzoneEmpty"),
    previewContainer: document.getElementById("previewContainer"),
    imagePreview: document.getElementById("imagePreview"),
    previewFilename: document.getElementById("previewFilename"),
    previewFilesize: document.getElementById("previewFilesize"),
    removeFileBtn: document.getElementById("removeFileBtn"),
    promptInput: document.getElementById("promptInput"),
    sampleSelect: document.getElementById("sampleSelect"),
    loadSampleBtn: document.getElementById("loadSampleBtn"),
    topLoadSampleBtn: document.getElementById("topLoadSampleBtn"),
    emptySampleBtn: document.getElementById("emptySampleBtn"),
    analyzeBtn: document.getElementById("analyzeBtn"),
    resetBtn: document.getElementById("resetBtn"),
    copyResultBtn: document.getElementById("copyResultBtn"),

    metaModel: document.getElementById("metaModel"),
    metaStatus: document.getElementById("metaStatus"),
    metaLatency: document.getElementById("metaLatency"),
    metaMode: document.getElementById("metaMode"),

    errorBanner: document.getElementById("errorBanner"),
    errorMessage: document.getElementById("errorMessage"),
    emptyState: document.getElementById("emptyState"),
    loadingState: document.getElementById("loadingState"),
    resultsGrid: document.getElementById("resultsGrid"),

    resScriptType: document.getElementById("resScriptType"),
    resOriginalText: document.getElementById("resOriginalText"),
    resTranslation: document.getElementById("resTranslation"),
    resLegibilityNotes: document.getElementById("resLegibilityNotes"),

    resEraOrigin: document.getElementById("resEraOrigin"),
    resHistoricalSummary: document.getElementById("resHistoricalSummary"),
    resEntitiesList: document.getElementById("resEntitiesList"),

    resRiskStatus: document.getElementById("resRiskStatus"),
    resRiskHeadline: document.getElementById("resRiskHeadline"),
    resConditionsList: document.getElementById("resConditionsList"),
    resDiagnosticNotes: document.getElementById("resDiagnosticNotes"),

    resActionsList: document.getElementById("resActionsList"),
    resDigitizationSpecs: document.getElementById("resDigitizationSpecs"),
    resStorageEnv: document.getElementById("resStorageEnv"),
  };

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return "0 KB";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function setMode(mode) {
    if (!MODE_LABELS[mode]) return;
    state.selectedMode = mode;
    dom.modeButtons.forEach((btn) => {
      const isSelected = btn.dataset.mode === mode;
      btn.classList.toggle("is-active", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });
    dom.metaMode.textContent = MODE_LABELS[mode];
  }

  function showError(message) {
    dom.errorMessage.textContent = message;
    dom.errorBanner.classList.remove("is-hidden");
  }

  function clearError() {
    dom.errorMessage.textContent = "";
    dom.errorBanner.classList.add("is-hidden");
  }

  function setViewState(view) {
    dom.emptyState.classList.toggle("is-hidden", view !== "empty");
    dom.loadingState.classList.toggle("is-hidden", view !== "loading");
    dom.resultsGrid.classList.toggle("is-hidden", view !== "results");
  }

  function setFilePreview(file) {
    if (state.previewUrl) {
      URL.revokeObjectURL(state.previewUrl);
      state.previewUrl = null;
    }

    if (!file) {
      state.selectedFile = null;
      dom.fileInput.value = "";
      dom.imagePreview.removeAttribute("src");
      dom.dropzoneEmpty.classList.remove("is-hidden");
      dom.previewContainer.classList.add("is-hidden");
      return;
    }

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      showError("Format gambar tidak didukung. Pilih berkas JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showError("Ukuran gambar melebihi batas maksimum 10 MB.");
      return;
    }

    clearError();
    state.selectedFile = file;
    state.previewUrl = URL.createObjectURL(file);
    dom.imagePreview.src = state.previewUrl;
    dom.previewFilename.textContent = file.name;
    dom.previewFilesize.textContent = formatBytes(file.size);
    dom.dropzoneEmpty.classList.add("is-hidden");
    dom.previewContainer.classList.remove("is-hidden");
  }

  function createManuscriptSampleFile(sample) {
    return new Promise((resolve) => {
      const canvas = document.createElement("canvas");
      canvas.width = 920;
      canvas.height = 580;
      const ctx = canvas.getContext("2d");

      // Aged paper / lontar base
      ctx.fillStyle = sample.paperTone;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle paper fiber and foxing spots
      for (let i = 0; i < 42; i += 1) {
        const x = ((i * 197) % 860) + 30;
        const y = ((i * 131) % 520) + 30;
        const r = (i % 5) * 4 + 3;
        ctx.fillStyle = i % 3 === 0 ? "rgba(122, 74, 34, 0.14)" : "rgba(92, 62, 30, 0.08)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Moisture stain edge
      const grad = ctx.createRadialGradient(840, 90, 20, 840, 90, 210);
      grad.addColorStop(0, "rgba(116, 72, 28, 0.28)");
      grad.addColorStop(1, "rgba(116, 72, 28, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Ornamental frame or lontar binding holes
      ctx.strokeStyle = "rgba(80, 52, 28, 0.45)";
      ctx.lineWidth = 2;
      if (sample.accentType === "lontar_holes") {
        ctx.strokeRect(24, 96, canvas.width - 48, canvas.height - 192);
        [240, 460, 680].forEach((hx) => {
          ctx.fillStyle = "#5c4228";
          ctx.beginPath();
          ctx.arc(hx, canvas.height / 2, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(60, 35, 18, 0.7)";
          ctx.beginPath();
          ctx.arc(hx, canvas.height / 2, 18, 0, Math.PI * 2);
          ctx.stroke();
        });
      } else {
        ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);
        ctx.strokeRect(46, 46, canvas.width - 92, canvas.height - 92);
      }

      // Manuscript text lines
      ctx.fillStyle = sample.inkTone;
      ctx.font = "bold 24px Georgia, serif";
      ctx.fillText(sample.title, 76, 118);

      ctx.font = "italic 21px Georgia, serif";
      sample.canvasLines.forEach((line, idx) => {
        const y = 180 + idx * 50;
        ctx.fillText(line, 76, y);
        ctx.strokeStyle = "rgba(70, 48, 30, 0.14)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(72, y + 12);
        ctx.lineTo(canvas.width - 72, y + 12);
        ctx.stroke();
      });

      // Official colonial stamp or archival seal
      if (sample.accentType === "colonial_seal") {
        ctx.save();
        ctx.strokeStyle = "rgba(138, 42, 26, 0.62)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(740, 435, 62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = "bold 13px Georgia, serif";
        ctx.fillStyle = "rgba(138, 42, 26, 0.72)";
        ctx.textAlign = "center";
        ctx.fillText("RESIDENTIE", 740, 428);
        ctx.fillText("SOERABAIA 1884", 740, 448);
        ctx.restore();
      }

      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        resolve(new File([blob], sample.filename, { type: "image/png" }));
      }, "image/png");
    });
  }

  async function loadSampleCase(presetId) {
    const sample = SAMPLE_CASES[presetId] || SAMPLE_CASES.surabaya_1884;
    clearError();
    dom.sampleSelect.value = sample.id;
    dom.promptInput.value = sample.prompt;
    setMode(sample.defaultMode);

    const file = await createManuscriptSampleFile(sample);
    if (file) {
      setFilePreview(file);
    }
    dom.metaStatus.textContent = "Contoh Kasus Siap Dianalisis";
  }

  function renderList(container, items, emptyMessage) {
    container.innerHTML = "";
    if (!Array.isArray(items) || items.length === 0) {
      const li = document.createElement("li");
      li.textContent = emptyMessage;
      container.appendChild(li);
      return;
    }
    items.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = String(item);
      container.appendChild(li);
    });
  }

  function renderEntities(entities) {
    dom.resEntitiesList.innerHTML = "";
    if (!Array.isArray(entities) || entities.length === 0) {
      const li = document.createElement("li");
      li.className = "entity-item";
      li.textContent = "Tidak ada entitas khusus yang terdeteksi.";
      dom.resEntitiesList.appendChild(li);
      return;
    }

    entities.forEach((entity) => {
      const li = document.createElement("li");
      li.className = "entity-item";

      const head = document.createElement("div");
      head.className = "entity-head";

      const nameEl = document.createElement("span");
      nameEl.className = "entity-name";
      nameEl.textContent = entity.name || "—";

      const catEl = document.createElement("span");
      catEl.className = "entity-category";
      catEl.textContent = entity.category || "Entitas";

      head.appendChild(nameEl);
      head.appendChild(catEl);

      const sigEl = document.createElement("p");
      sigEl.className = "entity-significance";
      sigEl.textContent = entity.significance || "";

      li.appendChild(head);
      li.appendChild(sigEl);
      dom.resEntitiesList.appendChild(li);
    });
  }

  function applyRiskClass(level) {
    const normalized = String(level || "Sedang").trim().toLowerCase();
    dom.resRiskStatus.className = "risk-indicator";
    if (normalized === "rendah") {
      dom.resRiskStatus.classList.add("risk-rendah");
      dom.resRiskStatus.textContent = "Risiko Rendah";
    } else if (normalized === "tinggi") {
      dom.resRiskStatus.classList.add("risk-tinggi");
      dom.resRiskStatus.textContent = "Risiko Tinggi";
    } else if (normalized === "kritis") {
      dom.resRiskStatus.classList.add("risk-kritis");
      dom.resRiskStatus.textContent = "Risiko Kritis";
    } else {
      dom.resRiskStatus.classList.add("risk-sedang");
      dom.resRiskStatus.textContent = "Risiko Sedang";
    }
  }

  function renderResults(payload) {
    const analysis = payload.analysis || {};
    const transcription = analysis.transcription_result || {};
    const context = analysis.context_summary || {};
    const risk = analysis.damage_risk || {};
    const rec = analysis.technical_recommendations || {};

    dom.metaModel.textContent = payload.model || "gemini-4-hydrogen";
    dom.metaStatus.textContent = payload.model_status || "Selesai";
    dom.metaLatency.textContent =
      typeof payload.latency_ms === "number" ? `${payload.latency_ms.toLocaleString("id-ID")} ms` : "—";
    dom.metaMode.textContent = payload.mode_label || MODE_LABELS[state.selectedMode];

    dom.resScriptType.textContent = transcription.script_type || "—";
    dom.resOriginalText.textContent = transcription.original_text || "—";
    dom.resTranslation.textContent = transcription.translation || "—";
    dom.resLegibilityNotes.textContent = transcription.legibility_notes || "—";

    dom.resEraOrigin.textContent = context.era_and_origin || "—";
    dom.resHistoricalSummary.textContent = context.historical_summary || "—";
    renderEntities(context.entities);

    applyRiskClass(risk.risk_level);
    dom.resRiskHeadline.textContent = risk.risk_headline || "—";
    renderList(
      dom.resConditionsList,
      risk.observed_conditions,
      "Tidak ada degradasi fisik signifikan yang tercatat."
    );
    dom.resDiagnosticNotes.textContent = risk.diagnostic_notes || "—";

    renderList(
      dom.resActionsList,
      rec.immediate_actions,
      "Lakukan penanganan standar menggunakan sarung tangan bebas bubuk."
    );
    dom.resDigitizationSpecs.textContent = rec.digitization_specs || "—";
    dom.resStorageEnv.textContent = rec.storage_environment || "—";

    state.lastReport = payload;
    dom.copyResultBtn.disabled = false;
    setViewState("results");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (state.isLoading) return;

    const promptValue = dom.promptInput.value.trim();
    if (!state.selectedFile && !promptValue) {
      showError("Unggah gambar naskah (JPG/PNG/WebP) atau masukkan teks mentah terlebih dahulu.");
      return;
    }

    clearError();
    state.isLoading = true;
    dom.analyzeBtn.disabled = true;
    dom.analyzeBtn.textContent = "Menganalisis...";
    dom.copyResultBtn.disabled = true;
    dom.metaStatus.textContent = "Memproses AI...";
    dom.metaLatency.textContent = "Menghitung...";
    setViewState("loading");

    try {
      const formData = new FormData();
      formData.append("mode", state.selectedMode);
      formData.append("prompt", promptValue);
      if (state.selectedFile) {
        formData.append("file", state.selectedFile, state.selectedFile.name);
      }

      const response = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || `Permintaan gagal dengan status HTTP ${response.status}.`);
      }

      renderResults(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kegagalan jaringan saat menghubungi server.";
      showError(msg);
      dom.metaStatus.textContent = "Gagal Memproses";
      dom.metaLatency.textContent = "—";
      setViewState(state.lastReport ? "results" : "empty");
    } finally {
      state.isLoading = false;
      dom.analyzeBtn.disabled = false;
      dom.analyzeBtn.textContent = "Analisis Naskah";
    }
  }

  function handleReset() {
    clearError();
    setFilePreview(null);
    dom.promptInput.value = "";
    state.lastReport = null;
    dom.copyResultBtn.disabled = true;
    dom.metaStatus.textContent = "Menunggu Input";
    dom.metaLatency.textContent = "—";
    setMode("transcription");
    setViewState("empty");
  }

  async function handleCopyReport() {
    if (!state.lastReport || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(state.lastReport, null, 2));
      const originalText = dom.copyResultBtn.textContent;
      dom.copyResultBtn.textContent = "Tersalin";
      window.setTimeout(() => {
        dom.copyResultBtn.textContent = originalText;
      }, 1600);
    } catch {
      showError("Gagal menyalin laporan ke clipboard browser.");
    }
  }

  async function checkBackendHealth() {
    try {
      const res = await fetch("/health");
      if (!res.ok) return;
      const health = await res.json();
      if (health.model) {
        dom.metaModel.textContent = health.model;
      }
      if (health.api_key_configured === false) {
        dom.metaStatus.textContent = "API Key Belum Terpasang";
      }
    } catch {
      // Abaikan jika health check gagal saat init
    }
  }

  function bindEvents() {
    dom.modeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        setMode(btn.dataset.mode);
      });
    });

    dom.dropzone.addEventListener("click", (event) => {
      if (event.target === dom.removeFileBtn) return;
      dom.fileInput.click();
    });

    dom.dropzone.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        dom.fileInput.click();
      }
    });

    dom.dropzone.addEventListener("dragover", (event) => {
      event.preventDefault();
      dom.dropzone.classList.add("is-dragover");
    });

    dom.dropzone.addEventListener("dragleave", () => {
      dom.dropzone.classList.remove("is-dragover");
    });

    dom.dropzone.addEventListener("drop", (event) => {
      event.preventDefault();
      dom.dropzone.classList.remove("is-dragover");
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) setFilePreview(file);
    });

    dom.fileInput.addEventListener("change", () => {
      const file = dom.fileInput.files && dom.fileInput.files[0];
      if (file) setFilePreview(file);
    });

    dom.removeFileBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      setFilePreview(null);
    });

    dom.loadSampleBtn.addEventListener("click", () => {
      loadSampleCase(dom.sampleSelect.value);
    });

    dom.topLoadSampleBtn.addEventListener("click", () => {
      loadSampleCase(dom.sampleSelect.value);
      document.getElementById("workspace").scrollIntoView({ behavior: "smooth" });
    });

    dom.emptySampleBtn.addEventListener("click", () => {
      loadSampleCase(dom.sampleSelect.value);
    });

    dom.form.addEventListener("submit", handleSubmit);
    dom.resetBtn.addEventListener("click", handleReset);
    dom.copyResultBtn.addEventListener("click", handleCopyReport);
  }

  bindEvents();
  checkBackendHealth();
})();
