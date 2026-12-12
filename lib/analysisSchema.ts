import { Type } from "@google/genai";

export type AnalysisModeKey = "transcription" | "context" | "preservation";

export interface ModeDefinition {
  key: AnalysisModeKey;
  label: string;
  focus: string;
}

export interface EntityItem {
  name: string;
  category: string;
  significance: string;
}

export interface StructuredAnalysis {
  transcription_result: {
    script_type: string;
    original_text: string;
    translation: string;
    legibility_notes: string;
  };
  context_summary: {
    era_and_origin: string;
    historical_summary: string;
    entities: EntityItem[];
  };
  damage_risk: {
    risk_level: "Rendah" | "Sedang" | "Tinggi" | "Kritis";
    risk_headline: string;
    observed_conditions: string[];
    diagnostic_notes: string;
  };
  technical_recommendations: {
    immediate_actions: string[];
    digitization_specs: string;
    storage_environment: string;
  };
}

export const MODEL_NAME = "gemini-4-hydrogen";
export const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const MODE_MAP: Record<AnalysisModeKey, ModeDefinition> = {
  transcription: {
    key: "transcription",
    label: "Transkripsi & Translasi",
    focus:
      "Prioritaskan ketelitian transkripsi karakter/aksara asli baris demi baris, transliterasi ke aksara Latin (jika aksara daerah/kuno), dan terjemahan ke Bahasa Indonesia modern yang setia pada makna historis.",
  },
  context: {
    key: "context",
    label: "Analisis Konteks & Entitas",
    focus:
      "Prioritaskan ekstraksi entitas historis (nama tokoh, jabatan, toponim/lokasi, penanggalan kalender Masehi/Saka/Hijriah, istilah administratif/budaya) serta rekonstruksi konteks sejarah dan signifikansi arsip.",
  },
  preservation: {
    key: "preservation",
    label: "Audit Kerusakan Fisik & Rekomendasi Preservasi",
    focus:
      "Prioritaskan audit patologi material (iron-gall ink corrosion, foxing, jamur/biodegradasi, kerapuhan serat kertas/lontar, sobekan, lipatan, pudarnya tinta), penentuan tingkat risiko kerusakan, serta protokol konservasi dan digitalisasi arsip.",
  },
};

const MODE_ALIASES: Record<string, AnalysisModeKey> = {
  transcription: "transcription",
  transkripsi: "transcription",
  "transkripsi & translasi": "transcription",
  context: "context",
  konteks: "context",
  "analisis konteks & entitas": "context",
  preservation: "preservation",
  preservasi: "preservation",
  "audit kerusakan fisik & rekomendasi preservasi": "preservation",
};

export function resolveMode(rawMode: string | undefined | null): ModeDefinition {
  const normalized = (rawMode ?? "transcription").trim().toLowerCase();
  const canonical = MODE_ALIASES[normalized] ?? "transcription";
  return MODE_MAP[canonical];
}

export function validateAnalyzeInput(params: {
  hasFile: boolean;
  mimeType?: string | null;
  sizeBytes?: number;
  prompt?: string | null;
}): { ok: true; cleanedPrompt: string } | { ok: false; status: number; detail: string } {
  const cleanedPrompt = (params.prompt ?? "").trim();

  if (!params.hasFile && !cleanedPrompt) {
    return {
      ok: false,
      status: 400,
      detail: "Unggah gambar naskah (JPG/PNG/WebP) atau masukkan teks mentah terlebih dahulu.",
    };
  }

  if (params.hasFile) {
    const mime = (params.mimeType ?? "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      return {
        ok: false,
        status: 400,
        detail: "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.",
      };
    }

    const size = params.sizeBytes ?? 0;
    if (size <= 0) {
      return {
        ok: false,
        status: 400,
        detail: "File gambar kosong atau tidak valid.",
      };
    }
    if (size > MAX_UPLOAD_BYTES) {
      return {
        ok: false,
        status: 400,
        detail: "Ukuran gambar melebihi batas maksimum 10 MB.",
      };
    }
  }

  return { ok: true, cleanedPrompt };
}

export function buildSystemInstruction(modeInfo: ModeDefinition): string {
  return (
    "Anda adalah AksaraLens AI, pakar kodikologi, paleografi, sejarah arsip, dan konservator " +
    "manuskrip internasional. Analisis citra manuskrip/dokumen bersejarah dari tradisi atau wilayah mana pun " +
    "dan/atau teks mentah secara objektif, ilmiah, dan terstruktur dalam Bahasa Indonesia. " +
    `Mode aktif saat ini: ${modeInfo.label}. ${modeInfo.focus} ` +
    "Acuan standar internasional wajib yang harus diterapkan secara konsisten: " +
    "(1) Transkripsi & Deskripsi: terapkan prinsip transkripsi diplomatik TEI P5 (msDesc) dan struktur metadata arsip ISAD(G) " +
    "termasuk identifikasi aksara, bahasa, media tulis (rag paper, perkamen/vellum, papirus, daun lontar, atau kertas pulp kayu), dan catatan lakuna. " +
    "(2) Penilaian Kondisi Fisik: gunakan klasifikasi 4 tingkat mengacu protokol IFLA & RCE (Rijksdienst voor het Cultureel Erfgoed): " +
    "Rendah (Kategori 1/Good: tinta tajam, media stabil), Sedang (Kategori 2/Fair: halo kecokelatan/foxing lokal tanpa hilangnya teks), " +
    "Tinggi (Kategori 3/Poor: kerapuhan serat, retak di sepanjang garis tinta, penanganan terbatas), " +
    "Kritis (Kategori 4/Bad: perforasi/hilangnya integritas kertas akibat korosi tinta iron-gall atau biodegradasi aktif). " +
    "(3) Rekomendasi Teknis: cantumkan protokol digitalisasi mengacu ISO 19264-1 / FADGI / Metamorfoze (400–600 PPI, TIFF lossless, kalibrasi target warna, pencahayaan dingin bebas UV/IR) " +
    "serta parameter ruang simpan mengacu ISO 11799 & ISO/TR 19815 (suhu 16–20 °C, kelembapan relatif 40–50% RH dengan fluktuasi harian <= ±5%, wadah bebas asam ISO 9706). " +
    "Jika hanya teks mentah tanpa gambar yang diberikan, jelaskan secara jujur pada bagian diagnostik fisik bahwa inspeksi visual material belum tersedia."
  );
}

export const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcription_result: {
      type: Type.OBJECT,
      properties: {
        script_type: { type: Type.STRING },
        original_text: { type: Type.STRING },
        translation: { type: Type.STRING },
        legibility_notes: { type: Type.STRING },
      },
      required: ["script_type", "original_text", "translation", "legibility_notes"],
    },
    context_summary: {
      type: Type.OBJECT,
      properties: {
        era_and_origin: { type: Type.STRING },
        historical_summary: { type: Type.STRING },
        entities: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              category: { type: Type.STRING },
              significance: { type: Type.STRING },
            },
            required: ["name", "category", "significance"],
          },
        },
      },
      required: ["era_and_origin", "historical_summary", "entities"],
    },
    damage_risk: {
      type: Type.OBJECT,
      properties: {
        risk_level: { type: Type.STRING },
        risk_headline: { type: Type.STRING },
        observed_conditions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        diagnostic_notes: { type: Type.STRING },
      },
      required: ["risk_level", "risk_headline", "observed_conditions", "diagnostic_notes"],
    },
    technical_recommendations: {
      type: Type.OBJECT,
      properties: {
        immediate_actions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        digitization_specs: { type: Type.STRING },
        storage_environment: { type: Type.STRING },
      },
      required: ["immediate_actions", "digitization_specs", "storage_environment"],
    },
  },
  required: [
    "transcription_result",
    "context_summary",
    "damage_risk",
    "technical_recommendations",
  ],
};

export function normalizeAnalysisOutput(raw: unknown): StructuredAnalysis {
  const data = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<StructuredAnalysis>;
  const tr = data.transcription_result ?? ({} as StructuredAnalysis["transcription_result"]);
  const ctx = data.context_summary ?? ({} as StructuredAnalysis["context_summary"]);
  const dmg = data.damage_risk ?? ({} as StructuredAnalysis["damage_risk"]);
  const rec = data.technical_recommendations ?? ({} as StructuredAnalysis["technical_recommendations"]);

  const rawRisk = String(dmg.risk_level ?? "Sedang").trim();
  const validLevels = new Set(["Rendah", "Sedang", "Tinggi", "Kritis"]);
  const normalizedRisk = validLevels.has(rawRisk)
    ? (rawRisk as StructuredAnalysis["damage_risk"]["risk_level"])
    : "Sedang";

  return {
    transcription_result: {
      script_type: String(tr.script_type || "Tidak teridentifikasi"),
      original_text: String(tr.original_text || "Tidak ada teks terbaca."),
      translation: String(tr.translation || "Tidak ada terjemahan tersedia."),
      legibility_notes: String(tr.legibility_notes || "Tidak ada catatan tambahan."),
    },
    context_summary: {
      era_and_origin: String(ctx.era_and_origin || "Memerlukan penelusuran arsip lanjutan"),
      historical_summary: String(ctx.historical_summary || "Ringkasan konteks tidak tersedia."),
      entities: Array.isArray(ctx.entities)
        ? ctx.entities.map((e) => ({
            name: String(e?.name || "—"),
            category: String(e?.category || "Entitas"),
            significance: String(e?.significance || ""),
          }))
        : [],
    },
    damage_risk: {
      risk_level: normalizedRisk,
      risk_headline: String(dmg.risk_headline || "Evaluasi kondisi fisik diperlukan."),
      observed_conditions: Array.isArray(dmg.observed_conditions)
        ? dmg.observed_conditions.map((c) => String(c))
        : [],
      diagnostic_notes: String(dmg.diagnostic_notes || "Tidak ada catatan diagnostik tambahan."),
    },
    technical_recommendations: {
      immediate_actions: Array.isArray(rec.immediate_actions)
        ? rec.immediate_actions.map((a) => String(a))
        : [],
      digitization_specs: String(
        rec.digitization_specs ||
          "ISO 19264-1 / FADGI 4-Star: 400–600 PPI, Master Uncompressed TIFF 24-bit, kalibrasi target warna, pencahayaan dingin bebas UV/IR."
      ),
      storage_environment: String(
        rec.storage_environment ||
          "ISO 11799 & ISO/TR 19815: Suhu 16–20 °C, kelembapan relatif 40–50% RH (fluktuasi harian ≤ ±5%), map bebas asam ISO 9706."
      ),
    },
  };
}
