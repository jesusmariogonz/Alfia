"""
Protocolo de validación del Learning Engine -- compute/modal/validacion.py
===================================================================
Reglas, en este orden:

1. Periodo intocable: las hipótesis probadas por primera vez entre
   HOLDOUT_DESDE y HOLDOUT_HASTA no entran al entrenamiento ni a la
   validación. Es una ventana cerrada: lo anterior y lo posterior sí
   entran, para que la muestra pueda seguir creciendo.
2. Una fila por hipótesis (llega así desde Node).
3. Walk-forward por fecha: cada bloque se predice solo con filas
   anteriores, con purga de la misma hipótesis y un embargo de días.
4. La línea base es predecir la tasa de éxito observada en el pasado.
5. Prueba de permutación: el mismo procedimiento con etiquetas barajadas.
6. Promoción: como máximo a SOMBRA, y solo si supera a la línea base con
   margen y la permutación es significativa. Nunca a ACTIVO.

El modelo es una regresión logística con penalización fuerte sobre pocas
variables conocidas ANTES del backtest. Con decenas de filas no se
justifica nada más expresivo.
"""

import json
from datetime import datetime, timedelta

import numpy as np

HOLDOUT_DESDE = "2027-04-01"
HOLDOUT_HASTA = "2027-07-01"  # exclusivo
# Solo variables que existen antes de correr el backtest.
FEATURES = ["n_universo", "n_parametros", "usa_ml_complejo", "es_trade_level", "tiene_macro", "comparacion_requerida"]
MINIMO_FILAS = 60
MINIMO_POSITIVOS = 20
MINIMO_NEGATIVOS = 20
MINIMO_TRAIN = 30
BLOQUES = 5
EMBARGO_DIAS = 3
PENALIZACION = 5.0
MEJORA_MINIMA = 0.05  # reducción relativa del error de Brier contra la línea base
P_PERMUTACION_MAXIMA = 0.05
N_PERMUTACIONES = 1000


def _fecha(texto: str) -> datetime:
    return datetime.fromisoformat(str(texto)[:10])


def separar_holdout(filas: list[dict]) -> tuple[list[dict], int]:
    desde, hasta = _fecha(HOLDOUT_DESDE), _fecha(HOLDOUT_HASTA)
    desarrollo = [f for f in filas if not desde <= _fecha(f["fecha"]) < hasta]
    return sorted(desarrollo, key=lambda f: (_fecha(f["fecha"]), str(f["grupo"]))), len(filas) - len(desarrollo)


def cortes_walk_forward(filas: list[dict]):
    """Genera (indices_train, indices_test). `filas` viene ordenada por fecha.
    Purga: fuera del train toda fila de un grupo presente en el test.
    Embargo: fuera las filas a menos de EMBARGO_DIAS del inicio del test.
    Un mismo día nunca queda a los dos lados."""
    n = len(filas)
    if n <= MINIMO_TRAIN:
        return
    for bloque in np.array_split(np.arange(MINIMO_TRAIN, n), BLOQUES):
        if len(bloque) == 0:
            continue
        inicio = _fecha(filas[bloque[0]]["fecha"])
        grupos_test = {filas[i]["grupo"] for i in bloque}
        train = [
            i for i in range(bloque[0])
            if filas[i]["grupo"] not in grupos_test
            and _fecha(filas[i]["fecha"]) < inicio - timedelta(days=EMBARGO_DIAS)
        ]
        yield train, list(bloque)


def _matriz(filas: list[dict]) -> np.ndarray:
    return np.array([[float(f["features"].get(c) or 0) for c in FEATURES] for f in filas], dtype=float)


def ajustar_logistica(X: np.ndarray, y: np.ndarray) -> dict:
    """Newton-Raphson con penalización L2 (el intercepto no se penaliza).
    La estandarización usa SOLO las filas de ajuste."""
    media = X.mean(axis=0)
    escala = np.where(X.std(axis=0) > 0, X.std(axis=0), 1.0)
    Z = np.column_stack([np.ones(len(X)), (X - media) / escala])
    penal = np.diag([0.0] + [PENALIZACION] * X.shape[1])
    beta = np.zeros(Z.shape[1])
    for _ in range(50):
        p = 1 / (1 + np.exp(-np.clip(Z @ beta, -30, 30)))
        gradiente = Z.T @ (y - p) - penal @ beta
        hessiano = (Z * (p * (1 - p))[:, None]).T @ Z + penal + np.eye(Z.shape[1]) * 1e-9
        paso = np.linalg.solve(hessiano, gradiente)
        beta = beta + paso
        if np.abs(paso).max() < 1e-8:
            break
    return {"intercepto": float(beta[0]), "coeficientes": [float(b) for b in beta[1:]],
            "media": media.tolist(), "escala": escala.tolist()}


def predecir(modelo: dict, X: np.ndarray) -> np.ndarray:
    z = (X - np.array(modelo["media"])) / np.array(modelo["escala"])
    lineal = modelo["intercepto"] + z @ np.array(modelo["coeficientes"])
    return 1 / (1 + np.exp(-np.clip(lineal, -30, 30)))


def _errores(X: np.ndarray, y: np.ndarray, cortes: list) -> tuple[float, float, int]:
    """(Brier del modelo, Brier de la línea base, n evaluadas) fuera de muestra."""
    modelo_err, base_err = [], []
    for train, test in cortes:
        if len(train) < MINIMO_TRAIN // 2 or len(set(y[train])) < 2:
            continue
        p = predecir(ajustar_logistica(X[train], y[train]), X[test])
        modelo_err.extend((p - y[test]) ** 2)
        base_err.extend((y[train].mean() - y[test]) ** 2)
    if not modelo_err:
        return float("nan"), float("nan"), 0
    return float(np.mean(modelo_err)), float(np.mean(base_err)), len(modelo_err)


def ejecutar(payload: dict, n_permutaciones: int = N_PERMUTACIONES, semilla: int = 42) -> dict:
    filas, n_holdout = separar_holdout(payload.get("filas") or [])
    y = np.array([int(f["label"]) for f in filas], dtype=float)
    positivos, negativos = int(y.sum()), int(len(y) - y.sum())
    base = {"arquitectura": "logistica-l2", "n_desarrollo": len(filas), "n_holdout_intocado": n_holdout,
            "positivos": positivos, "negativos": negativos, "costoUsd": 0,
            "supera_baseline": False, "modelo_texto": None, "columnas_modelo": None}
    if len(filas) < MINIMO_FILAS or positivos < MINIMO_POSITIVOS or negativos < MINIMO_NEGATIVOS:
        return {**base, "error": (
            f"Muestra insuficiente: {len(filas)} hipótesis de desarrollo ({positivos} positivas / {negativos} negativas); "
            f"se requieren {MINIMO_FILAS}, con {MINIMO_POSITIVOS} positivas y {MINIMO_NEGATIVOS} negativas. No se ajustó ningún modelo.")}

    X = _matriz(filas)
    cortes = list(cortes_walk_forward(filas))
    brier, brier_base, n_eval = _errores(X, y, cortes)
    if n_eval == 0 or brier_base == 0:
        return {**base, "error": "El walk-forward no dejó ningún bloque evaluable (fechas demasiado concentradas o una sola clase en el pasado)."}
    mejora = (brier_base - brier) / brier_base

    rng = np.random.default_rng(semilla)
    iguales_o_mejores = 0
    for _ in range(n_permutaciones):
        m, b, _n = _errores(X, rng.permutation(y), cortes)
        if b > 0 and (b - m) / b >= mejora:
            iguales_o_mejores += 1
    p_perm = (iguales_o_mejores + 1) / (n_permutaciones + 1)

    supera = bool(mejora >= MEJORA_MINIMA and p_perm <= P_PERMUTACION_MAXIMA)
    modelo_texto = None
    if supera:
        modelo_texto = json.dumps({"tipo": "logistica", "features": FEATURES, **ajustar_logistica(X, y)})
    return {
        **base,
        "supera_baseline": supera,
        "modelo_texto": modelo_texto,
        "columnas_modelo": FEATURES if supera else None,
        "hiperparametros": {"penalizacion_l2": PENALIZACION, "bloques": BLOQUES, "embargo_dias": EMBARGO_DIAS,
                            "holdout_desde": HOLDOUT_DESDE, "holdout_hasta": HOLDOUT_HASTA},
        "metricas_val": {"brier": round(brier, 4), "brier_base": round(brier_base, 4),
                         "mejora_relativa": round(mejora, 4), "p_permutacion": round(p_perm, 4), "n_evaluadas": n_eval},
        "nota": ("Supera a la línea base con margen: se registra en SOMBRA." if supera
                 else "No supera a la línea base con el margen y la significancia exigidos: no se crea ningún modelo."),
    }
