/**
 * Cliente server-side hacia el motor AQR que corre en jgonzalez.app.
 * Nunca se llama desde el navegador — el secreto compartido
 * (AQR_CONTROL_SECRET) solo vive en variables de entorno del servidor.
 */

const BASE_URL = process.env.AQR_SITE_URL || "https://jgonzalez.app";

function secret(): string {
  const value = process.env.AQR_CONTROL_SECRET;
  if (!value) throw new Error("Falta AQR_CONTROL_SECRET en las variables de entorno.");
  return value;
}

async function aqrFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { "x-admin-secret": secret(), ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`AQR (${path}) respondió ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.json();
}

export type AqrExperimentoResumen = {
  experimentoId: number;
  hipotesisId: number;
  codigo: string;
  nombre: string;
  universo: string[] | null;
  nUniverso: number | null;
  seriesMacro: string[] | null;
  clasificacion: string | null;
  clasificacionRazon: string | null;
  metricas: Record<string, unknown> | null;
  creadoEl: string;
};

export async function getAqrResumenExperimentos(): Promise<AqrExperimentoResumen[]> {
  const data = await aqrFetch("/api/aqr/control?resumenExperimentos=1");
  return data.resumen ?? [];
}

export type AqrStatus = {
  config: Record<string, unknown>;
  consumoMes: Record<string, unknown>;
  sesionesPorEstado: Record<string, unknown>;
  jobsRecientes: unknown[];
  saldoRealDeepSeek: unknown;
  proveedoresComputo: unknown;
  proveedoresLlm: unknown;
  proveedorLlmActivo: string;
};

export async function getAqrStatus(): Promise<AqrStatus> {
  return aqrFetch("/api/aqr/control");
}

export async function setAqrPausado(pausado: boolean): Promise<void> {
  await aqrFetch("/api/aqr/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pausado }),
  });
}

export async function dispararCicloAqr(): Promise<unknown> {
  return aqrFetch("/api/aqr/ciclo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
}
