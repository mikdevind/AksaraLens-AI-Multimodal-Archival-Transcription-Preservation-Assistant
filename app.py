"""AksaraLens AI — FastAPI Backend for Manuscript Analysis & Conservation Diagnostics."""

from __future__ import annotations

import asyncio
import os
import time
from pathlib import Path
from typing import Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
TEMPLATES_DIR = BASE_DIR / "templates"
STATIC_DIR = BASE_DIR / "static"

MODEL_NAME = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

MODE_MAP = {
    "transcription": {
        "key": "transcription",
        "label": "Transkripsi & Translasi",
        "focus": (
            "Prioritaskan ketelitian transkripsi karakter/aksara asli baris demi baris, "
            "transliterasi ke aksara Latin (jika aksara daerah/kuno), dan terjemahan "
            "ke Bahasa Indonesia modern yang setia pada makna historis."
        ),
    },
    "context": {
        "key": "context",
        "label": "Analisis Konteks & Entitas",
        "focus": (
            "Prioritaskan ekstraksi entitas historis (nama tokoh, jabatan, toponim/lokasi, "
            "penanggalan kalender Masehi/Saka/Hijriah, istilah administratif/budaya) serta "
            "rekonstruksi konteks sejarah dan signifikansi arsip."
        ),
    },
    "preservation": {
        "key": "preservation",
        "label": "Audit Kerusakan Fisik & Rekomendasi Preservasi",
        "focus": (
            "Prioritaskan audit patologi material (iron-gall ink corrosion, foxing, "
            "jamur/biodegradasi, kerapuhan serat kertas/lontar, sobekan, lipatan, pudarnya tinta), "
            "penentuan tingkat risiko kerusakan, serta protokol konservasi dan digitalisasi arsip."
        ),
    },
}

MODE_ALIASES = {
    "transcription": "transcription",
    "transkripsi": "transcription",
    "transkripsi & translasi": "transcription",
    "context": "context",
    "konteks": "context",
    "analisis konteks & entitas": "context",
    "preservation": "preservation",
    "preservasi": "preservation",
    "audit kerusakan fisik & rekomendasi preservasi": "preservation",
}


class EntityItem(BaseModel):
    name: str = Field(description="Nama tokoh, lokasi, tanggal, atau istilah penting.")
    category: str = Field(description="Kategori entitas: Tokoh, Lokasi, Tanggal, Organisasi, atau Istilah.")
    significance: str = Field(description="Peran atau makna singkat entitas dalam dokumen.")


class TranscriptionSection(BaseModel):
    script_type: str = Field(description="Jenis aksara, bahasa, dan gaya penulisan yang teridentifikasi.")
    original_text: str = Field(description="Hasil transkripsi atau pembacaan teks asli naskah.")
    translation: str = Field(description="Terjemahan atau alih bahasa ke Bahasa Indonesia modern.")
    legibility_notes: str = Field(description="Catatan keterbacaan, karakter ambigu, atau bagian yang hilang.")


class ContextSection(BaseModel):
    era_and_origin: str = Field(description="Perkiraan kurun waktu, asal wilayah, dan jenis dokumen arsip.")
    historical_summary: str = Field(description="Ringkasan komprehensif isi dan konteks sejarah dokumen.")
    entities: list[EntityItem] = Field(description="Daftar entitas kunci yang ditemukan dalam dokumen.")


class DamageRiskSection(BaseModel):
    risk_level: Literal["Rendah", "Sedang", "Tinggi", "Kritis"] = Field(
        description="Tingkat risiko kerusakan fisik keseluruhan."
    )
    risk_headline: str = Field(description="Ringkasan status risiko konservasi dalam satu kalimat.")
    observed_conditions: list[str] = Field(
        description="Daftar temuan kondisi fisik atau degradasi material yang teramati."
    )
    diagnostic_notes: str = Field(
        description="Penjelasan teknis mengenai penyebab degradasi dan urgensi penanganan."
    )


class TechnicalRecommendationsSection(BaseModel):
    immediate_actions: list[str] = Field(
        description="Langkah penanganan konservasi fisik dan stabilisasi yang disarankan."
    )
    digitization_specs: str = Field(
        description="Spesifikasi teknis digitalisasi (resolusi DPI, pencahayaan, format arsip)."
    )
    storage_environment: str = Field(
        description="Parameter lingkungan penyimpanan ideal (suhu, kelembapan relatif RH, wadah bebas asam)."
    )


class AnalysisOutput(BaseModel):
    transcription_result: TranscriptionSection
    context_summary: ContextSection
    damage_risk: DamageRiskSection
    technical_recommendations: TechnicalRecommendationsSection


app = FastAPI(
    title="AksaraLens AI",
    description="Platform analisis, transkripsi, dan diagnostik konservasi digital naskah kuno berbasis Multimodal AI.",
    version="1.0.0",
)

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def resolve_mode(raw_mode: str) -> dict[str, str]:
    normalized = (raw_mode or "transcription").strip().lower()
    canonical = MODE_ALIASES.get(normalized, "transcription")
    return MODE_MAP[canonical]


def build_system_instruction(mode_info: dict[str, str]) -> str:
    return (
        "Anda adalah AksaraLens AI, pakar kodikologi, paleografi, sejarah arsip, dan konservator "
        "manuskrip internasional. Analisis citra manuskrip/dokumen bersejarah dari tradisi atau wilayah mana pun "
        "dan/atau teks mentah secara objektif, ilmiah, dan terstruktur dalam Bahasa Indonesia. "
        f"Mode aktif saat ini: {mode_info['label']}. {mode_info['focus']} "
        "Acuan standar internasional wajib yang harus diterapkan secara konsisten: "
        "(1) Transkripsi & Deskripsi: terapkan prinsip transkripsi diplomatik TEI P5 (msDesc) dan struktur metadata arsip ISAD(G) "
        "termasuk identifikasi aksara, bahasa, media tulis (rag paper, perkamen/vellum, papirus, daun lontar, atau kertas pulp kayu), dan catatan lakuna. "
        "(2) Penilaian Kondisi Fisik: gunakan klasifikasi 4 tingkat mengacu protokol IFLA & RCE: "
        "Rendah (Kategori 1/Good: tinta tajam, media stabil), Sedang (Kategori 2/Fair: halo kecokelatan/foxing lokal tanpa hilangnya teks), "
        "Tinggi (Kategori 3/Poor: kerapuhan serat, retak di sepanjang garis tinta, penanganan terbatas), "
        "Kritis (Kategori 4/Bad: perforasi/hilangnya integritas kertas akibat korosi tinta iron-gall atau biodegradasi aktif). "
        "(3) Rekomendasi Teknis: cantumkan protokol digitalisasi mengacu ISO 19264-1 / FADGI / Metamorfoze (400–600 PPI, TIFF lossless, kalibrasi target warna, pencahayaan dingin bebas UV/IR) "
        "serta parameter ruang simpan mengacu ISO 11799 & ISO/TR 19815 (suhu 16–20 °C, kelembapan relatif 40–50% RH dengan fluktuasi harian <= ±5%, wadah bebas asam ISO 9706). "
        "Jika hanya teks mentah tanpa gambar yang diberikan, jelaskan secara jujur pada bagian diagnostik fisik bahwa inspeksi visual material belum tersedia."
    )


@app.get("/", include_in_schema=False)
async def serve_dashboard() -> FileResponse:
    index_path = TEMPLATES_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Halaman dashboard tidak ditemukan.")
    return FileResponse(str(index_path), media_type="text/html; charset=utf-8")


@app.get("/favicon.ico", include_in_schema=False)
async def serve_favicon() -> FileResponse:
    logo_path = STATIC_DIR / "logo.svg"
    if not logo_path.exists():
        raise HTTPException(status_code=404, detail="Logo tidak ditemukan.")
    return FileResponse(str(logo_path), media_type="image/svg+xml")


@app.get("/health")
async def health_check() -> JSONResponse:
    api_key_configured = bool(os.environ.get("GEMINI_API_KEY", "").strip())
    return JSONResponse(
        status_code=200,
        content={
            "status": "ok",
            "service": "aksaralens-ai",
            "model": MODEL_NAME,
            "api_key_configured": api_key_configured,
        },
    )


@app.post("/api/analyze")
async def analyze_manuscript(
    file: Optional[UploadFile] = File(default=None),
    prompt: str = Form(default=""),
    mode: str = Form(default="transcription"),
) -> JSONResponse:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY belum dikonfigurasi pada environment server.",
        )

    cleaned_prompt = prompt.strip()
    has_image = file is not None and bool(file.filename)

    if not has_image and not cleaned_prompt:
        raise HTTPException(
            status_code=400,
            detail="Unggah gambar naskah (JPG/PNG/WebP) atau masukkan teks mentah terlebih dahulu.",
        )

    mode_info = resolve_mode(mode)
    contents: list[object] = []
    image_meta: dict[str, object] = {
        "has_image": False,
        "filename": None,
        "mime_type": None,
        "size_bytes": 0,
    }

    if has_image and file is not None:
        content_type = (file.content_type or "").lower()
        if content_type not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=400,
                detail="Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.",
            )

        image_bytes = await file.read()
        if len(image_bytes) == 0:
            raise HTTPException(status_code=400, detail="File gambar kosong atau tidak valid.")
        if len(image_bytes) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=400,
                detail="Ukuran gambar melebihi batas maksimum 10 MB.",
            )

        contents.append(types.Part.from_bytes(data=image_bytes, mime_type=content_type))
        image_meta = {
            "has_image": True,
            "filename": file.filename,
            "mime_type": content_type,
            "size_bytes": len(image_bytes),
        }

    user_instruction_parts = [f"Mode Analisis: {mode_info['label']}."]
    if cleaned_prompt:
        user_instruction_parts.append(f"Catatan / Teks Masukan Pengguna:\n{cleaned_prompt}")
    else:
        user_instruction_parts.append(
            "Lakukan inspeksi penuh terhadap citra dokumen/naskah yang terlampir."
        )
    contents.append("\n\n".join(user_instruction_parts))

    started_at = time.perf_counter()
    try:
        client = genai.Client(api_key=api_key)
        response = None
        for attempt in range(1, 4):
            try:
                response = client.models.generate_content(
                    model=MODEL_NAME,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=build_system_instruction(mode_info),
                        response_mime_type="application/json",
                        response_schema=AnalysisOutput,
                        temperature=0.2,
                    ),
                )
                break
            except genai_errors.APIError as exc:
                if exc.code in {429, 503} and attempt < 3:
                    await asyncio.sleep(attempt * 0.9)
                    continue
                raise
    except genai_errors.APIError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gagal memanggil Gemini API ({exc.code}): {exc.message}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Terjadi kesalahan internal saat memproses naskah: {str(exc)}",
        ) from exc

    latency_ms = int((time.perf_counter() - started_at) * 1000)

    parsed_output = getattr(response, "parsed", None)
    if parsed_output is not None and isinstance(parsed_output, BaseModel):
        analysis_dict = parsed_output.model_dump()
    else:
        raw_text = (response.text or "").strip()
        if not raw_text:
            raise HTTPException(
                status_code=502,
                detail="Model mengembalikan respons kosong. Silakan coba lagi.",
            )
        try:
            analysis_dict = AnalysisOutput.model_validate_json(raw_text).model_dump()
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Format JSON keluaran model tidak sesuai skema: {str(exc)}",
            ) from exc

    return JSONResponse(
        status_code=200,
        content={
            "status": "success",
            "mode": mode_info["key"],
            "mode_label": mode_info["label"],
            "model": MODEL_NAME,
            "model_status": "Terhubung · Siap",
            "latency_ms": latency_ms,
            "input_summary": {
                **image_meta,
                "has_text": bool(cleaned_prompt),
            },
            "analysis": analysis_dict,
        },
    )


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8080"))
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=False)
