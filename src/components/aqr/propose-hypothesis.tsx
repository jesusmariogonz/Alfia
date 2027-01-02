"use client";

import { useState } from "react";

type Resultado = {
  yaProbada: { codigo: string; nombre: string; veredicto: string; explicacion: string } | null;
  esHipotesisUtilizable: boolean;
  elementosFaltantes: string[];
  respuesta: string;
};

const FALTANTE_LABEL: Record<string, string> = {
  universo: "which assets",
  horizonte: "over what horizon",
  metrica_exito: "how to measure whether it worked",
  fundamento: "why that effect would exist",
};

export function ProposeHypothesis() {
  const [texto, setTexto] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  async function enviar() {
    if (!texto.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResultado(null);
    try {
      const res = await fetch("/api/aqr/proponer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: texto.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }
      setResultado(data);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="text-xs text-text-muted">Have an idea of your own? Write it in plain language and the lab checks whether something similar was already tested.</p>
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder='e.g. "I think the stocks that rise most on a Friday fall the following Monday"'
        rows={3}
        maxLength={1500}
        className="mt-2 w-full resize-none rounded-lg border border-border bg-surface p-3 text-sm text-text placeholder:text-text-muted/60 focus:border-primary focus:outline-none"
      />
      <button
        type="button"
        onClick={enviar}
        disabled={loading || !texto.trim()}
        className="mt-2 min-h-9 rounded-full border border-primary bg-primary/20 px-4 text-xs font-semibold text-text disabled:opacity-40"
      >
        {loading ? "Checking..." : "Check my hypothesis"}
      </button>

      {error && <p className="mt-3 text-xs text-data-down">{error}</p>}

      {resultado && (
        <div className="aqr-enter mt-4 rounded-xl border border-primary/40 bg-bg/60 p-4">
          <p className="whitespace-pre-line text-sm leading-relaxed text-text">{resultado.respuesta}</p>

          {resultado.yaProbada && (
            <p className="mt-3 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-muted">
              <span className="font-data text-green-bright">{resultado.yaProbada.codigo}</span>{" "}
              <span className="font-semibold text-text">{resultado.yaProbada.veredicto}</span>: {resultado.yaProbada.nombre}
            </p>
          )}

          {!resultado.esHipotesisUtilizable && resultado.elementosFaltantes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {resultado.elementosFaltantes.map((f) => (
                <span key={f} className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[11px] text-gold">
                  Missing: {FALTANTE_LABEL[f] || f}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
