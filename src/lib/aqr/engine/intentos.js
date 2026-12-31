/* ============================================================
   Registro de intentos (aqr.intentos): qué se sabía antes de cada
   backtest, qué variante era y cómo terminó. Es bitácora -- ninguna de
   estas funciones lanza, para no tumbar nunca un ciclo real.
   ============================================================ */

import { createHash } from "node:crypto";
import { crearIntento, cerrarIntentoAbierto } from "@/lib/aqr/db";
import { POLICY_VERSION } from "@/lib/aqr/engine/policyEngine";
import { clasificarFamilia, clasificarFalla, variablesPrevias } from "@/lib/aqr/engine/memoria";

const sha = (texto) => createHash("sha256").update(texto).digest("hex");

export async function anotarIntento({ hipotesis, experimento, codigoSenal = null, errorDevelop = null }) {
  try {
    const textoHipotesis = [hipotesis.nombre, hipotesis.descripcion, hipotesis.fundamento].filter(Boolean).join(" ");
    await crearIntento({
      experimentId: experimento.id,
      hypothesisId: hipotesis.id,
      familia: clasificarFamilia(textoHipotesis),
      variablesPrevias: variablesPrevias({ config: experimento.config, textoHipotesis }),
      huellaConfig: sha(JSON.stringify(experimento.config || {})),
      huellaCodigo: codigoSenal ? sha(codigoSenal) : null,
      policyVersion: POLICY_VERSION,
      tipoFalla: errorDevelop ? "develop" : null,
      detalle: errorDevelop ? String(errorDevelop).slice(0, 500) : null,
    });
  } catch (err) {
    console.error("AQR: no se anotó el intento", err.message || err);
  }
}

export async function anotarFinDeIntento({ experimentId, resultado = null, error = null }) {
  try {
    const sinMetricas = !resultado?.metricas;
    const texto = error || resultado?.veredicto || "";
    await cerrarIntentoAbierto({
      experimentId,
      resultadoId: resultado?.id ?? null,
      tipoFalla: sinMetricas ? clasificarFalla(texto) : null,
      detalle: sinMetricas ? String(texto).slice(0, 500) : null,
    });
  } catch (err) {
    console.error("AQR: no se cerró el intento", err.message || err);
  }
}
