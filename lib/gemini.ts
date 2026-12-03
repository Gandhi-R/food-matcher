import { GoogleGenAI, ThinkingLevel } from "@google/genai";

type GenerateParams = Parameters<GoogleGenAI["models"]["generateContent"]>[0];

// Total waktu untuk semua percobaan. Harus lebih kecil dari maxDuration (30 detik) di route.
const TOTAL_BUDGET_MS = 27_000;
// Jika ada model cadangan, model utama diberi waktu terbatas supaya cadangan sempat dicoba.
const PRIMARY_WITH_FALLBACK_MS = 16_000;

// Error sementara yang layak dicoba ulang
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

// Opsional: GEMINI_THINKING_LEVEL (minimal, low, medium, high) untuk mempercepat model "thinking".
const THINKING_LEVELS: Record<string, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

function getStatus(error: unknown): number | undefined {
  return (error as { status?: number }).status;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(Object.assign(new Error("Gemini timeout"), { status: 504 }));
    }, ms);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Memanggil Gemini dengan model utama (GEMINI_MODEL). Kalau gagal karena sibuk, kuota, atau
 * terlalu lambat, coba lagi dengan GEMINI_FALLBACK_MODEL (opsional). Tanpa model cadangan,
 * model utama dicoba sekali lagi.
 */
export async function generateWithFallback(apiKey: string, params: Omit<GenerateParams, "model">) {
  const primary = process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const hasFallback = Boolean(fallback) && fallback !== primary;
  const models = [primary, hasFallback ? (fallback as string) : primary];

  const thinkingLevel = THINKING_LEVELS[(process.env.GEMINI_THINKING_LEVEL ?? "").trim().toLowerCase()];
  let useThinking = thinkingLevel !== undefined;

  const ai = new GoogleGenAI({ apiKey });
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let lastError: unknown;

  for (let attempt = 0; attempt < models.length; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 3_000) break;

    const isFirst = attempt === 0;
    const timeoutMs = isFirst && hasFallback ? Math.min(PRIMARY_WITH_FALLBACK_MS, remaining) : remaining;

    const config = useThinking
      ? { ...params.config, thinkingConfig: { ...params.config?.thinkingConfig, thinkingLevel } }
      : params.config;

    try {
      return await withTimeout(
        ai.models.generateContent({ ...params, config, model: models[attempt] }),
        timeoutMs,
      );
    } catch (error) {
      lastError = error;
      const status = getStatus(error);

      // Model yang tidak mendukung pengaturan thinking menolak dengan 400: ulangi tanpa pengaturan itu.
      if (status === 400 && useThinking) {
        console.error(`Gemini (${models[attempt]}) menolak GEMINI_THINKING_LEVEL, mencoba tanpa pengaturan itu.`);
        useThinking = false;
        attempt -= 1;
        continue;
      }

      console.error(`Gemini attempt ${attempt + 1} (${models[attempt]}) failed:`, status ?? error);
      if (status === undefined || !RETRYABLE.has(status)) throw error;
    }
  }

  throw lastError ?? Object.assign(new Error("Gemini timeout"), { status: 504 });
}