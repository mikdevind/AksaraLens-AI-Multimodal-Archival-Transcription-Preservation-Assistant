# AksaraLens AI

Platform analisis, transkripsi, dan diagnostik konservasi digital untuk naskah kuno maupun dokumen arsip bersejarah berbasis **Multimodal AI (`gemini-4-hydrogen` / Gemini API)**.

Dibangun untuk submisi **Mini Hackathon GDG DevFest Surabaya 2026**.

---

## Arsitektur Sistem

```
+-------------------------------------------------------------+
| Frontend (Native HTML5 + CSS3 + Vanilla JS)                 |
|  - templates/index.html                                     |
|  - static/style.css                                         |
|  - static/app.js                                            |
+------------------------------+------------------------------+
                               | multipart/form-data (file, prompt, mode)
                               v
+-------------------------------------------------------------+
| Backend (Python 3.11 + FastAPI + Uvicorn)                   |
|  - app.py                                                   |
|    * GET  /             -> Render Dashboard                 |
|    * POST /api/analyze  -> Multimodal Gemini API            |
|    * GET  /health       -> Cloud Run Health Check           |
+------------------------------+------------------------------+
                               | google-genai SDK + GEMINI_API_KEY
                               v
+-------------------------------------------------------------+
| Google Gemini API (gemini-4-hydrogen, Structured JSON)      |
|  1. Hasil Transkripsi & Translasi                           |
|  2. Ringkasan Konteks & Ekstraksi Entitas                   |
|  3. Tingkat Risiko Kerusakan Fisik                          |
|  4. Rekomendasi Teknis Konservasi & Digitalisasi            |
+-------------------------------------------------------------+
```

---

## Struktur Direktori

```text
.
├── app.py                  # Server FastAPI + integrasi Google GenAI SDK
├── requirements.txt        # Dependensi Python 3.11
├── Dockerfile              # Container image production-ready untuk Cloud Run
├── README.md               # Dokumentasi arsitektur & deployment
├── .gitignore              # Mengecualikan .env dan __pycache__
├── templates/
│   └── index.html          # Halaman utama Dashboard (HTML5 murni)
└── static/
    ├── style.css           # Stylesheet Dashboard (CSS3 murni tanpa framework)
    └── app.js              # Logika UI, preset contoh kasus, dan fetch API
```

---

## Fitur Utama

1. **Panel Input Multimodal**: Mendukung unggah citra naskah/dokumen (`JPG`, `PNG`, `WebP` hingga 10 MB) secara drag-and-drop maupun input teks arsip mentah untuk berbagai jenis media (kertas rag, perkamen/vellum, papirus, daun lontar, hingga arsip cetak).
2. **Tiga Mode Diagnostik Berstandar Internasional**:
   - **Transkripsi & Translasi**: Pembacaan aksara mengacu prinsip transkripsi diplomatik **TEI P5 (`msDesc`)** dan terjemahan kontekstual.
   - **Analisis Konteks & Entitas**: Identifikasi periode historis, tokoh, lokasi, penanggalan, dan struktur metadata arsip **ISAD(G)**.
   - **Audit Kerusakan Fisik & Rekomendasi Preservasi**: Penilaian 4 kategori kondisi **IFLA / RCE** (*Kategori 1–4*), spesifikasi digitalisasi **ISO 19264-1 / FADGI / Metamorfoze**, serta parameter penyimpanan **ISO 11799 & ISO/TR 19815**.
3. **Muat Contoh Kasus (Sample Preset)**: Memuat faksimili manuskrip representatif secara instan untuk pengujian cepat tanpa perlu menyiapkan berkas lokal.
4. **Panel Hasil Terstruktur**: Menampilkan 4 kartu keluaran independen lengkap dengan indikator waktu proses (`latency_ms`) dan status model aktif.

---

## Menjalankan Secara Lokal (Python 3.11 + FastAPI)

1. **Buat virtual environment dan pasang dependensi**:
   ```bash
   python3.11 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. **Konfigurasi environment variable**:
   ```bash
   export GEMINI_API_KEY="AIzaSy...kunci_api_gemini_anda"
   export PORT=8080
   ```

3. **Jalankan server Uvicorn**:
   ```bash
   uvicorn app:app --host 0.0.0.0 --port 8080 --reload
   ```

4. **Buka di browser**:
   - Dashboard: `http://localhost:8080`
   - Health Check: `http://localhost:8080/health`

---

## Deployment ke Google Cloud Run

Pastikan `gcloud` CLI sudah terautentikasi dan project Google Cloud aktif:

```bash
gcloud config set project PROJECT_ID_ANDA

gcloud run deploy aksaralens-ai \
  --source . \
  --platform managed \
  --region asia-southeast2 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY="AIzaSy...kunci_api_gemini_anda" \
  --memory 512Mi \
  --cpu 1
```

Atau bangun dan jalankan container Docker secara lokal terlebih dahulu:

```bash
docker build -t aksaralens-ai .
docker run --rm -p 8080:8080 -e PORT=8080 -e GEMINI_API_KEY="AIzaSy..." aksaralens-ai
```
