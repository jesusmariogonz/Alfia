"""
AQR — proveedor de cómputo Modal (compute/modal/app.py)
========================================================
Implementación real de la Compute Provider Interface que define
lib/aqr/compute/modal.js en el lado de Next.js. Este archivo está
listo para desplegarse — ver docs/aqr/04-compute-provider.md para los
pasos exactos de activación (incluye el workflow de GitHub Actions
.github/workflows/deploy-modal.yml, para no depender de una terminal
local).

Las tres rutas viven bajo UNA sola app de FastAPI montada con
@modal.asgi_app(), así que las tres comparten una única URL pública
(https://<workspace>--aqr-compute-api.modal.run) — si cada función se
expusiera por separado con @modal.fastapi_endpoint, Modal le asignaría
a cada una su propio subdominio distinto, lo cual no calzaría con
lib/aqr/compute/modal.js (que espera una sola MODAL_ENDPOINT_URL base
con /submit, /status y /cancel como rutas).

Contrato HTTP que implementa (debe calzar con lib/aqr/compute/modal.js):
  POST {base}/submit  body: {"tipo": "backtest"|"training", "payload": {...}}
    -> {"jobId": "<call_id>", "estado": "CORRIENDO"}
  GET  {base}/status?jobId=...
    -> {"jobId", "estado": "CORRIENDO"|"COMPLETADO"|"ERROR",
        "resultado": {...} | null, "error": str | null,
        "duracionMs": int | null, "costoUsd": float}
  POST {base}/cancel  body: {"jobId": "..."}
    -> {"ok": bool}

Autenticación: header "Authorization: Bearer <secreto>", el secreto vive
en un modal.Secret (no en el código ni en el repo) — ver sección de
activación en los docs.

Recursos: CPU únicamente (cpu=1, memory=2048 MB, timeout=1500s para
backtest) — nunca GPU permanente, acorde al presupuesto del piloto
(<= $50/mes). El timeout subió de 900s a 1500s el 28-dic-2026: AQR-024
(autoencoder entrenado a mano, 100 tickers, 4 bloques) agotó los 900s
con el job todavía corriendo (no fallando), sin que la cuenta de Modal
registrara costo (costo_usd=0 en todos los jobs reales corridos ese
día) -- sigue siendo cpu=1, nunca GPU, así que no cambia el perfil de
costo del piloto, solo le da más margen de reloj a una hipótesis
computacionalmente pesada.
"""

import time

import modal
from fastapi import FastAPI, Header, HTTPException

image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "fastapi[standard]",
        "pandas",
        "numpy",
        "scipy",
        "yfinance",
        "scikit-learn",
        "lightgbm",
    )
    .add_local_python_source("backtest", "training", "macro_data", "extras", "validacion", "sp1500",
                             "cot_data", "fundamentales", "cik_sp1500")
)

app = modal.App("aqr-compute", image=image)

# El secreto se crea una sola vez con:
#   modal secret create aqr-webhook-secret AQR_WEBHOOK_SECRET=<valor-largo-aleatorio>
# (el workflow de GitHub Actions ya lo hace solo, con --force, en cada corrida)
# y ese mismo valor va en Vercel como MODAL_WEBHOOK_SECRET (ver docs/aqr/04-compute-provider.md).
WEBHOOK_SECRET = modal.Secret.from_name("aqr-webhook-secret")

# Mismo patrón, para que DEVELOP pueda usar datos macro point-in-time
# además de precio/volumen (ver macro_data.py): api_key gratuita de FRED,
# el workflow de GitHub Actions crea este secreto solo a partir del repo
# secret FRED_API_KEY (con --force, igual que el de arriba) -- incluso si
# ese repo secret todavía no se configuró (valor vacío), el secreto de
# Modal se crea igual con valor vacío; construir_macro() revisa
# FRED_API_KEY en runtime y simplemente no trae datos macro si está
# vacío, nunca rompe el backtest.
FRED_SECRET = modal.Secret.from_name("aqr-fred-key")


def _autorizado(authorization: str | None) -> bool:
    import os
    esperado = os.environ.get("AQR_WEBHOOK_SECRET")
    if not esperado or not authorization:
        return False
    return authorization.removeprefix("Bearer ").strip() == esperado


@app.function(cpu=1, memory=2048, timeout=1500, secrets=[FRED_SECRET])
def run_backtest(payload: dict) -> dict:
    from backtest import ejecutar
    return ejecutar(payload)


@app.function(cpu=1, memory=4096, timeout=1800)
def run_training(payload: dict) -> dict:
    from training import ejecutar
    return ejecutar(payload)


web_app = FastAPI()


@web_app.post("/submit")
async def submit(item: dict, authorization: str | None = Header(default=None)):
    if not _autorizado(authorization):
        raise HTTPException(status_code=401, detail="No autorizado.")

    tipo = item.get("tipo")
    payload = item.get("payload", {})
    if tipo == "backtest":
        call = run_backtest.spawn(payload)
    elif tipo == "training":
        call = run_training.spawn(payload)
    else:
        raise HTTPException(status_code=400, detail=f"Tipo de job desconocido: {tipo}")

    return {"jobId": call.object_id, "estado": "CORRIENDO"}


@web_app.get("/status")
async def status(jobId: str, authorization: str | None = Header(default=None)):
    if not _autorizado(authorization):
        raise HTTPException(status_code=401, detail="No autorizado.")

    inicio = time.time()
    fc = modal.FunctionCall.from_id(jobId)
    try:
        resultado = fc.get(timeout=0)
        return {
            "jobId": jobId, "estado": "COMPLETADO", "resultado": resultado,
            "error": None, "duracionMs": int((time.time() - inicio) * 1000),
            "costoUsd": resultado.get("costoUsd", 0) if isinstance(resultado, dict) else 0,
        }
    except TimeoutError:
        return {"jobId": jobId, "estado": "CORRIENDO", "resultado": None, "error": None, "duracionMs": None, "costoUsd": 0}
    except Exception as err:  # el job falló al correr
        return {"jobId": jobId, "estado": "ERROR", "resultado": None, "error": str(err), "duracionMs": None, "costoUsd": 0}


@web_app.post("/cancel")
async def cancel(item: dict, authorization: str | None = Header(default=None)):
    if not _autorizado(authorization):
        raise HTTPException(status_code=401, detail="No autorizado.")
    try:
        modal.FunctionCall.from_id(item["jobId"]).cancel()
        return {"ok": True}
    except Exception:
        return {"ok": False}


@app.function(secrets=[WEBHOOK_SECRET])
@modal.concurrent(max_inputs=20)
@modal.asgi_app()
def api():
    return web_app
