import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import {
  ANALYSIS_RESPONSE_SCHEMA,
  MODEL_NAME,
  buildSystemInstruction,
  normalizeAnalysisOutput,
  resolveMode,
  validateAnalyzeInput,
} from "./lib/analysisSchema.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const STATIC_DIR = path.resolve(__dirname, "static");
const TEMPLATE_INDEX = path.resolve(__dirname, "templates", "index.html");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const app = express();

app.use("/static", express.static(STATIC_DIR));

app.get("/favicon.ico", (_req, res) => {
  res.sendFile(path.resolve(STATIC_DIR, "logo.svg"));
});

app.get("/", (_req, res) => {
  res.sendFile(TEMPLATE_INDEX);
});

app.get("/health", (_req, res) => {
  const apiKeyConfigured = Boolean((process.env.GEMINI_API_KEY ?? "").trim());
  res.status(200).json({
    status: "ok",
    service: "aksaralens-ai",
    model: MODEL_NAME,
    api_key_configured: apiKeyConfigured,
  });
});

app.post("/api/analyze", (req, res) => {
  upload.single("file")(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ detail: `Gagal mengunggah berkas: ${uploadErr.message}` });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
    if (!apiKey) {
      res.status(500).json({
        detail: "GEMINI_API_KEY belum dikonfigurasi pada environment server.",
      });
      return;
    }

    const file = req.file;
    const rawPrompt = typeof req.body?.prompt === "string" ? req.body.prompt : "";
    const rawMode = typeof req.body?.mode === "string" ? req.body.mode : "transcription";

    const validation = validateAnalyzeInput({
      hasFile: Boolean(file),
      mimeType: file?.mimetype,
      sizeBytes: file?.size,
      prompt: rawPrompt,
    });

    if (!validation.ok) {
      res.status(validation.status).json({ detail: validation.detail });
      return;
    }

    const modeInfo = resolveMode(rawMode);
    const parts: Array<Record<string, unknown>> = [];

    if (file) {
      parts.push({
        inlineData: {
          mimeType: file.mimetype,
          data: file.buffer.toString("base64"),
        },
      });
    }

    const promptSegments = [`Mode Analisis: ${modeInfo.label}.`];
    if (validation.cleanedPrompt) {
      promptSegments.push(`Catatan / Teks Masukan Pengguna:\n${validation.cleanedPrompt}`);
    } else {
      promptSegments.push("Lakukan inspeksi penuh terhadap citra dokumen/naskah yang terlampir.");
    }
    parts.push({ text: promptSegments.join("\n\n") });

    const startedAt = performance.now();
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      let response;
      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: { parts },
            config: {
              systemInstruction: buildSystemInstruction(modeInfo),
              responseMimeType: "application/json",
              responseSchema: ANALYSIS_RESPONSE_SCHEMA,
            },
          });
          break;
        } catch (err) {
          const errText = err instanceof Error ? err.message : String(err);
          const isTransient = errText.includes("503") || errText.includes("UNAVAILABLE") || errText.includes("429");
          if (!isTransient || attempt === maxAttempts) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, attempt * 900));
        }
      }
      if (!response) {
        throw new Error("Respons model tidak tersedia.");
      }

      const latencyMs = Math.round(performance.now() - startedAt);
      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({
          detail: "Model mengembalikan respons kosong. Silakan coba lagi.",
        });
        return;
      }

      const parsedJson = JSON.parse(rawText);
      const normalized = normalizeAnalysisOutput(parsedJson);

      res.status(200).json({
        status: "success",
        mode: modeInfo.key,
        mode_label: modeInfo.label,
        model: MODEL_NAME,
        model_status: "Terhubung · Siap",
        latency_ms: latencyMs,
        input_summary: {
          has_image: Boolean(file),
          filename: file?.originalname ?? null,
          mime_type: file?.mimetype ?? null,
          size_bytes: file?.size ?? 0,
          has_text: Boolean(validation.cleanedPrompt),
        },
        analysis: normalized,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(502).json({
        detail: `Gagal memanggil Gemini API: ${message}`,
      });
    }
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AksaraLens AI server listening on http://0.0.0.0:${PORT}`);
});
