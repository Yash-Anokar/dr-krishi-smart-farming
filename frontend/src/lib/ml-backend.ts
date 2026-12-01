/**
 * Server-side helpers for talking to the Flask ML/IoT backend (ml-backend/).
 * Only import this from server code (route handlers, server actions).
 */
import 'server-only';

export const ML_BACKEND_URL = (process.env.ML_BACKEND_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');

export type MlDiagnosis = {
  class_id: number;
  crop: string;
  condition: string;
  healthy: boolean;
  label: string;
  confidence: number;
  low_confidence: boolean;
  top3: { label: string; confidence: number }[];
};

export type FertilizerRecommendation = {
  action: string;
  confidence: number;
  nutrients: string[];
  advice: string;
  probabilities: Record<string, number>;
  inputs?: { crop: string; soil_color: string; temperature: number; ph: number };
  error?: string;
};

export type SensorReading = {
  ts: number;
  age_sec: number;
  device_id: string;
  nitrogen: number | null;
  phosphorus: number | null;
  potassium: number | null;
  moisture: number | null;
  moisture_raw: number | null;
  relays: Record<string, number> | null;
  recommendation: FertilizerRecommendation | null;
};

export async function mlFetch(path: string, init: RequestInit = {}, timeoutMs = 20000): Promise<Response> {
  return fetch(`${ML_BACKEND_URL}${path}`, {
    ...init,
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Classify a leaf photo (data URI) with the local CNN. Returns null if the backend is unreachable. */
export async function classifyLeaf(photoDataUri: string): Promise<MlDiagnosis | null> {
  try {
    const res = await mlFetch('/api/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: photoDataUri }),
    });
    const json = await res.json();
    return res.ok && json.status === 'success' ? (json as MlDiagnosis) : null;
  } catch (e) {
    console.warn('[ml-backend] disease model unavailable:', e instanceof Error ? e.message : e);
    return null;
  }
}

/** Latest soil-sensor reading pushed by the ESP32 (null if none / stale / backend down). */
export async function latestSensors(): Promise<{ reading: SensorReading; online: boolean } | null> {
  try {
    const res = await mlFetch('/api/sensors/latest', {}, 4000);
    const json = await res.json();
    if (!json.reading) return null;
    return { reading: json.reading as SensorReading, online: !!json.device_online };
  } catch {
    return null;
  }
}
