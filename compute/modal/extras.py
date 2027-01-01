"""
Mediciones adicionales del backtest -- compute/modal/extras.py
===================================================================
Todo aquí es INFORMATIVO y en paralelo: nada de esto lo lee VALIDATE, el
Policy Engine ni DECIDE. Ninguna función modifica las métricas que ya
existían.

- Referencia "comprar y mantener" sobre el mismo universo y ventana.
- Descripción del régimen de mercado de la ventana evaluada.
- Huella de los datos y del código, para saber si dos corridas son
  comparables.
- Series diarias comprimidas (retornos y posiciones), que no se pueden
  reconstruir después: Yahoo ajusta su historia con el tiempo.
"""

import base64
import gzip
import hashlib
import json
import math
import time

import numpy as np
import pandas as pd

# 2.1: trades/profit factor alineados con el retorno de cartera y prueba de
# mirar al futuro.
VERSION_BACKTEST = "2.5"
# Costo total por operación (comisión + deslizamiento) para la sensibilidad.
COSTOS_SENSIBILIDAD = (0.0005, 0.0015, 0.0025)
# Tope por serie comprimida: una señal que cambia a diario sobre 100
# activos puede pesar varios MB; se omiten las posiciones antes que
# arriesgar la escritura del resultado completo.
MAX_BYTES_COMPRIMIDOS = 3_000_000
# Prueba de mirar al futuro: a partir de cuántos segundos por corrida se usa
# una muestra, su tamaño y el máximo que puede tardar antes de desistir.
SEGUNDOS_SENAL_LENTA = 60
FRACCION_MUESTRA = 0.35
MINIMO_FILAS_MUESTRA = 750
SEGUNDOS_MAXIMOS_MUESTRA = 150


def _resumen(retornos: pd.Series, periodos_por_anio: float) -> dict:
    vol = retornos.std() * math.sqrt(periodos_por_anio)
    curva = (1 + retornos).cumprod()
    return {
        "sharpe": round(float(retornos.mean() * periodos_por_anio / vol), 4) if vol > 0 else 0.0,
        "cagr": round(float(curva.iloc[-1] ** (periodos_por_anio / len(retornos)) - 1), 4),
        "vol_anualizada": round(float(vol), 4),
        "max_drawdown": round(float((curva / curva.cummax() - 1).min()), 4),
    }


def retornos_comprar_y_mantener(precios: pd.DataFrame, costo: float) -> tuple[pd.Series, int]:
    """Mismo monto en cada activo el primer día y no se vuelve a tocar (los
    pesos derivan con el precio). Los activos que todavía no cotizaban al
    inicio de la ventana se excluyen -- incluirlos sería comprar algo que
    no existía. Devuelve (retornos diarios, número de activos usados)."""
    disponibles = precios.columns[precios.iloc[0].notna() & (precios.iloc[0] > 0)]
    if len(disponibles) == 0:
        return pd.Series(dtype=float), 0
    p = precios[disponibles].ffill()
    valor = (p / p.iloc[0]).mean(axis=1)
    retornos = valor.pct_change().fillna(0.0)
    retornos.iloc[0] = -costo
    return retornos, len(disponibles)


def comparar_con_referencia(estrategia: pd.Series, precios: pd.DataFrame, costo: float,
                            periodos_por_anio: float) -> dict | None:
    referencia, n = retornos_comprar_y_mantener(precios, costo)
    if n == 0:
        return None
    referencia = referencia.reindex(estrategia.index).fillna(0.0)
    diferencia = estrategia - referencia
    var_ref = float(referencia.var())
    beta = float(estrategia.cov(referencia) / var_ref) if var_ref > 0 else 0.0
    desv_dif = float(diferencia.std())
    mia = _resumen(estrategia, periodos_por_anio)
    ref = _resumen(referencia, periodos_por_anio)
    return {
        **ref,
        "n_activos": int(n),
        "beta": round(beta, 4),
        "alfa_anualizada": round(float((estrategia.mean() - beta * referencia.mean()) * periodos_por_anio), 4),
        "exceso_sharpe": round(mia["sharpe"] - ref["sharpe"], 4),
        "ratio_informacion": round(float(diferencia.mean() / desv_dif * math.sqrt(periodos_por_anio)), 4) if desv_dif > 0 else 0.0,
    }


def cambios_de_posicion(pesos: pd.DataFrame, nocturna: bool = False) -> pd.Series:
    """Cuánto se compra y vende cada día. En la ejecución nocturna cada posición
    se abre al cierre y se cierra en la siguiente apertura: dos operaciones por
    día en posición, aunque el peso no cambie."""
    if nocturna:
        return 2 * pesos.shift(1).abs().sum(axis=1).fillna(0.0)
    return pesos.diff().abs().sum(axis=1).fillna(0.0)


def sensibilidad_costos(retorno_neto: pd.Series, pesos: pd.DataFrame, costo_usado: float,
                        periodos_por_anio: float, nocturna: bool = False) -> list:
    """La misma estrategia con otros costos: mismos pesos, solo cambia lo que
    se paga por cada cambio de posición."""
    cambio = cambios_de_posicion(pesos, nocturna).reindex(retorno_neto.index).fillna(0.0)
    return [
        {"costo": c, **_resumen(retorno_neto + cambio * (costo_usado - c), periodos_por_anio)}
        for c in COSTOS_SENSIBILIDAD
    ]


def comparar_misma_exposicion(estrategia: pd.Series, precios: pd.DataFrame, pesos: pd.DataFrame,
                              periodos_por_anio: float, retornos_propios: pd.DataFrame | None = None) -> dict | None:
    """El mercado (el universo, equiponderado) solo cuando la estrategia está
    invertida y en la misma proporción, sin costos. Separa lo que aporta
    elegir activos y posiciones de lo que aporta simplemente estar dentro."""
    mercado, n = retornos_comprar_y_mantener(precios, 0.0)
    if n == 0:
        return None
    expuesto = pesos.sum(axis=1).shift(1).reindex(estrategia.index).fillna(0.0)
    # Ejecución nocturna: el mercado comparable es el del mismo tramo (noche).
    if retornos_propios is not None:
        mercado = retornos_propios.mean(axis=1)
    igualado = mercado.reindex(estrategia.index).fillna(0.0) * expuesto
    ref = _resumen(igualado, periodos_por_anio)
    mia = _resumen(estrategia, periodos_por_anio)
    return {
        **ref,
        "exposicion_neta_media": round(float(expuesto.mean()), 4),
        "exposicion_bruta_media": round(float(pesos.abs().sum(axis=1).mean()), 4),
        "exceso_sharpe": round(mia["sharpe"] - ref["sharpe"], 4),
        "exceso_cagr": round(mia["cagr"] - ref["cagr"], 4),
    }


def describir_regimen(precios: pd.DataFrame, periodos_por_anio: float) -> dict | None:
    """Cómo fue el mercado (el propio universo, equiponderado) durante la
    ventana evaluada. Describe el periodo; no es una señal."""
    referencia, n = retornos_comprar_y_mantener(precios, 0.0)
    if n == 0 or len(referencia) < 60:
        return None
    curva = (1 + referencia).cumprod()
    media = curva.rolling(200, min_periods=200).mean()
    validos = media.notna()
    return {
        "desde": str(referencia.index[0].date()),
        "hasta": str(referencia.index[-1].date()),
        **{f"mercado_{k}": v for k, v in _resumen(referencia, periodos_por_anio).items()},
        "fraccion_sobre_media_200": round(float((curva[validos] > media[validos]).mean()), 4) if validos.any() else None,
    }


def huella_datos(precios: pd.DataFrame) -> str:
    base = precios.sort_index(axis=1).round(6)
    h = hashlib.sha256()
    h.update(",".join(map(str, base.columns)).encode())
    h.update(",".join(map(str, base.index)).encode())
    h.update(np.ascontiguousarray(base.to_numpy(dtype="float64")).tobytes())
    return h.hexdigest()


def huella_codigo(*fuentes: str | None) -> str:
    return hashlib.sha256("\x00".join(f or "" for f in fuentes).encode()).hexdigest()


def _comprimir(obj) -> str:
    return base64.b64encode(gzip.compress(json.dumps(obj, separators=(",", ":")).encode(), 6)).decode()


def empaquetar_series(retorno_neto: pd.Series, precios: pd.DataFrame, pesos: pd.DataFrame,
                      costo: float) -> dict:
    """Retornos de la estrategia y de la referencia, y posiciones guardadas
    solo en las fechas donde cambian (la primera fila siempre)."""
    referencia, _ = retornos_comprar_y_mantener(precios, costo)
    referencia = referencia.reindex(retorno_neto.index).fillna(0.0)
    formato = "%Y-%m-%dT%H:%M" if retorno_neto.index.normalize().duplicated().any() else "%Y-%m-%d"
    retornos = _comprimir({
        "fechas": list(retorno_neto.index.strftime(formato)),
        "estrategia": [round(float(v), 8) for v in retorno_neto],
        "referencia": [round(float(v), 8) for v in referencia],
    })
    redondeados = pesos.round(4)
    cambia = redondeados.ne(redondeados.shift(1)).any(axis=1)
    filas = redondeados[cambia]
    posiciones = _comprimir({
        "activos": [str(c) for c in filas.columns],
        "fechas": list(filas.index.strftime(formato)),
        "pesos": filas.to_numpy().tolist(),
    })
    return {
        "formato": "gzip+base64+json",
        "retornos": retornos if len(retornos) <= MAX_BYTES_COMPRIMIDOS else None,
        "posiciones": posiciones if len(posiciones) <= MAX_BYTES_COMPRIMIDOS else None,
        "posiciones_omitidas_por_tamano": len(posiciones) > MAX_BYTES_COMPRIMIDOS,
    }


def prueba_mirar_al_futuro(generar, insumos: tuple, pesos: pd.DataFrame, tolerancia: float = 1e-6,
                           segundos_una_corrida: float = 0.0, semilla: int = 7) -> dict:
    """Un peso de un día no puede cambiar porque cambien los datos
    POSTERIORES. Se alteran los datos a partir de un corte (sin cambiar el
    largo ni las fechas, para no confundir bordes de la serie con fugas), una
    vez hacia arriba y otra hacia abajo, y se compara todo lo anterior.
    `generar(insumos)` corre la señal; `pesos` es la corrida original.
    Veredictos:
      "sin_diferencias"  pasó (en los cortes probados, no es una garantía)
      "mira_al_futuro"   los pesos pasados dependen de datos posteriores
      "no_concluyente"   la señal no es determinista o falla con datos alterados
    Las señales lentas se prueban sobre una muestra: las primeras filas de la
    historia, corridas primero sin alterar para tener con qué comparar."""
    def correr(datos):
        filas = datos[0].index
        return generar(datos).reindex(index=filas, columns=pesos.columns).fillna(0.0).clip(-1, 1)

    muestra = None
    if segundos_una_corrida > SEGUNDOS_SENAL_LENTA and len(pesos) > 2 * MINIMO_FILAS_MUESTRA:
        # Muchas señales lentas crecen con el cuadrado del largo: un 35% de la
        # historia cuesta cerca de una octava parte.
        # Con señales extremas (cerca del límite del job) la muestra es mínima.
        muestra = 1000 if segundos_una_corrida > 400 else max(MINIMO_FILAS_MUESTRA, int(len(insumos[0]) * FRACCION_MUESTRA))
        insumos = tuple(x.iloc[:muestra] for x in insumos)
        inicio = time.monotonic()
        try:
            base = correr(insumos)
        except Exception as e:
            return {"veredicto": "no_concluyente", "razon": f"la señal falló con una muestra: {e}"}
        segundos_una_corrida = time.monotonic() - inicio
        # La historia evaluada puede empezar después de la primera fila de
        # datos; se compara desde donde empieza `pesos`.
        pesos = base.loc[base.index >= pesos.index[0]]
        if segundos_una_corrida > SEGUNDOS_MAXIMOS_MUESTRA or pesos.empty:
            return {"veredicto": "no_concluyente", "razon": "la señal es demasiado lenta para probarla", "filas_muestra": muestra}

    n = len(pesos)
    rng = np.random.default_rng(semilla)
    # Una fuga poco frecuente solo se ve si el corte cae cerca de ella: se
    # prueban tantos cortes como permita la velocidad de la señal, sin
    # agotar el tiempo del job.
    if segundos_una_corrida <= 1.5:
        fracciones = (0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95)
    elif segundos_una_corrida <= 6:
        fracciones = (0.45, 0.65, 0.8, 0.9)
    elif segundos_una_corrida <= 30:
        fracciones = (0.65, 0.9)
    else:
        fracciones = (0.8,)
    # Además, cortes justo después de abrir posiciones: una regla que decide el
    # tamaño de una operación con cómo termina solo se delata cortando mientras
    # sigue abierta (AQR-035 pasó la prueba sin estos cortes).
    posiciones = [int(n * f) for f in fracciones]
    if segundos_una_corrida <= 30:
        abierta = pesos.to_numpy() != 0
        aperturas = np.flatnonzero((abierta[1:] & ~abierta[:-1]).any(axis=1)) + 1
        cuantas = 6 if segundos_una_corrida <= 6 else 2
        if len(aperturas):
            elegidas = np.unique(np.linspace(0, len(aperturas) - 1, cuantas).astype(int))
            posiciones += [int(aperturas[i]) + 3 for i in elegidas]
    cortes = 0
    for corte in posiciones:
        if corte < 1 or corte >= n:
            continue
        # Todo hacia arriba, todo hacia abajo y, si hay tiempo, un camino
        # aleatorio (cambia también qué operaciones ganan y cuándo cierran).
        for direccion in (5.0, 0.2, None) if segundos_una_corrida <= 6 else (5.0, 0.2):
            alterados = []
            for x in insumos:
                y = x.astype(float).copy()
                if y.shape[1]:
                    desde = y.index.searchsorted(pesos.index[corte - 1], side="right")
                    forma = (len(y) - desde, y.shape[1])
                    if direccion is None:
                        factor = np.exp(np.cumsum(rng.normal(0.0, 0.04, forma), axis=0))
                    else:
                        factor = direccion * np.exp(rng.normal(0.0, 0.05, forma))
                    y.iloc[desde:] = y.iloc[desde:].to_numpy() * factor
                alterados.append(y)
            try:
                diferencia = (correr(tuple(alterados)).loc[pesos.index[:corte]] - pesos.iloc[:corte]).abs().max(axis=1)
            except Exception as e:
                return {"veredicto": "no_concluyente", "razon": f"la señal falló con datos alterados: {e}"}
            distintos = diferencia[diferencia > tolerancia]
            if distintos.empty:
                continue
            try:
                repetida = (correr(insumos).loc[pesos.index] - pesos).abs().to_numpy().max()
            except Exception as e:
                return {"veredicto": "no_concluyente", "razon": f"la señal falló al repetirse: {e}"}
            if repetida > tolerancia:
                return {"veredicto": "no_concluyente", "razon": "la señal no es determinista: dos corridas con los mismos datos dan pesos distintos"}
            return {
                "veredicto": "mira_al_futuro",
                "razon": f"al cambiar los datos posteriores al {pesos.index[corte - 1].date()} cambiaron los pesos de {len(distintos)} fechas anteriores (la primera, {distintos.index[0].date()})",
            }
        cortes += 1
    resultado = {"veredicto": "sin_diferencias" if cortes else "no_concluyente", "cortes": cortes}
    if muestra:
        resultado["filas_muestra"] = muestra
    return resultado


def aplicar_ejecucion(pesos: np.ndarray, apertura: np.ndarray, maximo: np.ndarray, minimo: np.ndarray,
                      cierre: np.ndarray, stops: np.ndarray | None, al_abrir: bool):
    """Traduce los pesos a lo que de verdad se habría ganado cuando la entrada
    es a la apertura y/o hay stop durante el día. Devuelve (pesos efectivos,
    retornos por activo) con la misma convención del resto del backtest
    (ganancia_t = pesos_{t-1} * retorno_t), así que todo lo demás se mide igual.

    - La fila t de `pesos` se decide con datos hasta el cierre de t y se tiene
      el día t+1. Con `al_abrir`, una posición nueva entra a la apertura de
      t+1; las salidas son siempre al cierre.
    - La fila t de `stops` es la distancia del stop respecto al cierre de t,
      válida el día t+1: en un corto el nivel es cierre*(1+d), en un largo
      cierre*(1-d); NaN = sin stop. Si la apertura ya lo rebasa se llena a la
      apertura. Una vez detenida, la posición queda fuera hasta que su peso
      vuelva a cero."""
    n_dias = len(pesos)
    tenido = np.zeros_like(pesos, dtype=float)
    tenido[1:] = pesos[:-1]
    signo = np.sign(tenido)
    antes = np.zeros_like(signo)
    antes[1:] = signo[:-1]
    nuevo = (signo != 0) & (signo != antes)

    previo = np.full_like(cierre, np.nan, dtype=float)
    previo[1:] = cierre[:-1]
    referencia = np.where(nuevo, apertura, previo) if al_abrir else previo
    with np.errstate(invalid="ignore", divide="ignore"):
        retornos = cierre / referencia - 1

    if stops is not None:
        distancia = np.full_like(cierre, np.nan, dtype=float)
        distancia[1:] = stops[:-1]
        nivel = previo * (1 - signo * distancia)
        with np.errstate(invalid="ignore"):
            toca = ((signo < 0) & (maximo >= nivel)) | ((signo > 0) & (minimo <= nivel))
            llenado = np.where(signo < 0, np.maximum(apertura, nivel), np.minimum(apertura, nivel))
        cuenta = np.cumsum(toca, axis=0)
        base = np.maximum.accumulate(np.where(nuevo, cuenta - toca, 0), axis=0)
        detenido = (cuenta - toca - base) > 0
        golpe = toca & ~detenido
        with np.errstate(invalid="ignore", divide="ignore"):
            retornos = np.where(golpe, llenado / referencia - 1, retornos)
        tenido = np.where(detenido, 0.0, tenido)

    efectivos = np.zeros((n_dias, pesos.shape[1]))
    efectivos[:-1] = tenido[1:]
    efectivos[-1] = pesos[-1]
    return efectivos, np.nan_to_num(retornos, posinf=0.0, neginf=0.0)
