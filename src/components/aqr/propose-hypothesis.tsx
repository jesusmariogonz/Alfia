"use client";

import { useState } from "react";

type Resultado = {
  yaProbada: { codigo: string; nombre: string; veredicto: string; explicacion: string } | null;
  esHipotesisUtilizable: boolean;
  elementosFaltantes: string[];
  respuesta: string;
};

const FALTANTE_LABEL: Record<string, string> = {
  universo: "qué activos",
  horizonte: "en qué plazo",
  metrica_exito: "cómo medir si funcionó",
  fundamento: "por qué existiría ese efecto",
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
        setError(data.error || "Algo salió mal.");
        return;
      }
      setResultado(data);
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="text-xs text-text-muted">¿Tienes tu propia idea? Escríbela en lenguaje libre -- el laboratorio revisa si algo parecido ya se probó.</p>
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder='Ej. "Creo que las acciones que más suben un viernes bajan el lunes siguiente"'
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
        {loading ? "Revisando..." : "Revisar mi hipótesis"}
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
                  Falta: {FALTANTE_LABEL[f] || f}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
