import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveMode,
  validateAnalyzeInput,
  normalizeAnalysisOutput,
  MAX_UPLOAD_BYTES,
} from "./analysisSchema";

test("resolveMode maps canonical and Indonesian alias strings accurately", () => {
  assert.equal(resolveMode("transcription").key, "transcription");
  assert.equal(resolveMode("Analisis Konteks & Entitas").key, "context");
  assert.equal(resolveMode("Audit Kerusakan Fisik & Rekomendasi Preservasi").key, "preservation");
  assert.equal(resolveMode("unknown_mode").key, "transcription");
});

test("validateAnalyzeInput rejects empty image and empty prompt", () => {
  const res = validateAnalyzeInput({ hasFile: false, prompt: "   " });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 400);
  }
});

test("validateAnalyzeInput rejects unsupported mime types and oversized uploads", () => {
  const badMime = validateAnalyzeInput({
    hasFile: true,
    mimeType: "application/pdf",
    sizeBytes: 1024,
  });
  assert.equal(badMime.ok, false);

  const oversized = validateAnalyzeInput({
    hasFile: true,
    mimeType: "image/png",
    sizeBytes: MAX_UPLOAD_BYTES + 1,
  });
  assert.equal(oversized.ok, false);
});

test("validateAnalyzeInput accepts valid PNG image or raw text prompt", () => {
  const withText = validateAnalyzeInput({ hasFile: false, prompt: "  Pupuh Dhandhanggula  " });
  assert.equal(withText.ok, true);
  if (withText.ok) {
    assert.equal(withText.cleanedPrompt, "Pupuh Dhandhanggula");
  }

  const withFile = validateAnalyzeInput({
    hasFile: true,
    mimeType: "image/webp",
    sizeBytes: 2048,
    prompt: "",
  });
  assert.equal(withFile.ok, true);
});

test("normalizeAnalysisOutput enforces valid risk_level and fills defaults safely", () => {
  const normalized = normalizeAnalysisOutput({
    damage_risk: { risk_level: "UnknownLevel", risk_headline: "Kertas rapuh" },
    context_summary: {
      era_and_origin: "1884 · Surabaya",
      historical_summary: "Arsip irigasi",
      entities: [{ name: "Kali Mas", category: "Lokasi", significance: "Kanal utama" }],
    },
  });

  assert.equal(normalized.damage_risk.risk_level, "Sedang");
  assert.equal(normalized.context_summary.entities.length, 1);
  assert.equal(normalized.context_summary.entities[0].name, "Kali Mas");
  assert.ok(normalized.technical_recommendations.digitization_specs.includes("ISO 19264-1"));
});
