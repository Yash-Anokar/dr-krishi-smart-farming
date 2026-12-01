'use client';
/** Browser-side helpers for the ESP32 / ML backend (via the /api/ml proxy). */
import { useCallback, useEffect, useRef, useState } from 'react';

export type Actuator = 'water' | 'nitrogen' | 'phosphorus' | 'potassium' | 'pesticide';

export type Recommendation = {
  action: string;
  confidence: number;
  nutrients: string[];
  advice: string;
  inputs?: { crop: string; soil_color: string; temperature: number; ph: number };
  error?: string;
} | null;

export type DeviceState = {
  reading: {
    age_sec: number;
    nitrogen: number | null;
    phosphorus: number | null;
    potassium: number | null;
    moisture: number | null;
    relays: Record<string, number> | null;
    recommendation: Recommendation;
  } | null;
  device_online: boolean;
  settings: {
    mode: 'auto' | 'manual';
    auto_water: boolean;
    moisture_low: number;
    water_seconds: number;
    crop: string;
    soil_color: string;
  };
  pending_commands: number;
  recent_commands: { id: number; actuator: string; on: boolean; duration_sec: number; source: string; delivered: boolean }[];
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/ml/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === 'error') throw new Error(json.message || `Request failed (${res.status})`);
  return json as T;
}

export const controlActuator = (actuator: Actuator, on: boolean, durationSec?: number) =>
  api('control', { method: 'POST', body: JSON.stringify({ actuator, on, duration_sec: durationSec }) });

export const saveSettings = (values: Record<string, unknown>) =>
  api('settings', { method: 'POST', body: JSON.stringify(values) });

export const fetchOptions = () => api<{ crops: string[]; soil_colors: string[] }>('options');

/** Polls the backend for the latest ESP32 reading. */
export function useDevice(intervalMs = 4000) {
  const [state, setState] = useState<DeviceState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const s = await api<DeviceState>('sensors/latest');
      if (alive.current) {
        setState(s);
        setError(null);
      }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'offline');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    refresh();
    const id = setInterval(refresh, intervalMs);
    return () => {
      alive.current = false;
      clearInterval(id);
    };
  }, [refresh, intervalMs]);

  return { state, error, refresh };
}
