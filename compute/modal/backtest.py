"""
Backtest real por hipótesis — compute/modal/backtest.py
===================================================================
EXPERIMENT corre esto dentro del contenedor de Modal, nunca en Vercel.

A diferencia de la plantilla v1 (momentum fijo para toda hipótesis),
este archivo ejecuta el CÓDIGO DE SEÑAL que generó DEVELOP para esta
hipótesis específica (ver lib/aqr/engine/develop.js), dentro de un
sandbox que solo le da acceso a pandas/numpy y a los datos -- nunca a
red, archivos, ni al resto del proceso. El AST se valida aquí, en el
mismo sandbox que ejecutaría el código: es la barrera real, no el
filtro de texto que ya corrió del lado de Node (defensa en
profundidad, no la única defensa).

Sobre lo que SÍ calcula este archivo (determinista, nunca generado):
  - Retornos netos (con costos de transacción y slippage)
  - Walk-forward: Sharpe por bloques contiguos, para ver si el efecto
    es consistente o lo explica un solo sub-periodo.
  - Placebo: compara el Sharpe real contra N variantes con el mismo
    número de operaciones pero en fechas aleatorizadas -- si el
    resultado no supera a la mayoría de esos placebos, no se distingue
    de ruido con la misma estructura de costos.
  - Deflated Sharpe Ratio (Bailey & López de Prado, 2014), corregido
    por cuántas hipótesis van probadas en el laboratorio (no solo las
    variantes de esta hipótesis) -- así nunca se corrige de menos.

VALIDATE (lib/aqr/engine/validate.js) es quien decide el veredicto
final comparando estos números contra los umbrales que DESIGN
pre-registró -- este archivo solo mide, nunca declara "validado".
"""

import ast
import copy
import math
import time

import numpy as np
import pandas as pd
import yfinance as yf
from scipy import stats

import extras
import sp1500
from fundamentales import construir_fundamentales
from macro_data import construir_macro

# ---------- Sandbox para el código de señal generado por DEVELOP ----------

_IDENTIFICADORES_PROHIBIDOS = {
    "os", "sys", "subprocess", "socket", "shutil", "importlib", "builtins",
    "eval", "exec", "compile", "open", "__import__", "globals", "locals",
    "getattr", "setattr", "delattr", "vars", "exit", "quit", "input",
    "ctypes", "pickle", "marshal", "requests", "urllib", "http",
}

_BUILTINS_SEGUROS = {
    "len": len, "range": range, "min": min, "max": max, "abs": abs,
    "round": round, "sum": sum, "enumerate": enumerate, "zip": zip,
    "sorted": sorted, "reversed": reversed, "float": float, "int": int,
    "bool": bool, "str": str, "list": list, "dict": dict, "tuple": tuple,
    "set": set, "all": all, "any": any, "isinstance": isinstance, "type": type,
    "True": True, "False": False, "None": None,
    "ValueError": ValueError, "TypeError": TypeError, "KeyError": KeyError,
    "IndexError": IndexError, "ZeroDivisionError": ZeroDivisionError,
    # OJO: esto NO abre un hueco para que el código generado importe nada --
    # el AST de _validar_codigo_senal ya rechaza cualquier ast.Import/ImportFrom
    # y cualquier ast.Name literal "__import__" en el código del usuario, antes
    # de que esto exista siquiera. Pero numpy/pandas internamente, al ejecutar
    # ciertas operaciones (confirmado con np.ndarray.mean(axis=...), muy probable
    # en más reducciones con eje), resuelven el builtin __import__ a través del
    # frame que las llama -- con __builtins__ como un dict restringido que no
    # trae esa clave, eso truena con KeyError('__import__') en OPERACIONES
    # NUMÉRICAS NORMALES que no tienen nada que ver con importar código.
    "__import__": __import__,
    # print es inofensivo de verdad (solo escribe a stdout, que Modal ya
    # captura/descarta; no toca disco, red ni procesos) y DEVELOP lo usa
    # por costumbre de depuración -- confirmado en vivo con AQR-021:
    # "name 'print' is not defined" tumbó un backtest entero por algo
    # que no es ni remotamente un riesgo de seguridad.
    "print": print,
    # slice es un tipo del lenguaje (slice(1,5) == el objeto que arr[1:5]
    # usa por dentro), puro cómputo, cero riesgo -- confirmado en vivo con
    # AQR-024 (6to intento, tras arreglar el filtro de patrones y el
    # timeout): "name 'slice' is not defined". Se agregan junto con otros
    # builtins del mismo tipo (puro cómputo, sin I/O/reflexión/proceso) en
    # vez de esperar a que cada uno tumbe un backtest por separado.
    "slice": slice, "map": map, "filter": filter, "pow": pow,
    "divmod": divmod, "frozenset": frozenset, "complex": complex,
    "Exception": Exception, "StopIteration": StopIteration,
    "RuntimeError": RuntimeError, "AttributeError": AttributeError,
    "NotImplementedError": NotImplementedError, "OverflowError": OverflowError,
    "ArithmeticError": ArithmeticError, "FloatingPointError": FloatingPointError,
    "NameError": NameError,
}


def _validar_codigo_senal(codigo_fuente: str):
    """Recorre el AST y rechaza cualquier cosa fuera del subconjunto
    seguro. Esta es la barrera real -- corre en el mismo proceso que
    ejecutaría el código, no del otro lado de una llamada de red."""
    try:
        arbol = ast.parse(codigo_fuente)
    except SyntaxError as e:
        return f"error de sintaxis: {e}"

    for nodo in ast.walk(arbol):
        if isinstance(nodo, (ast.Import, ast.ImportFrom)):
            return "contiene un import (prohibido)"
        if isinstance(nodo, ast.Name) and nodo.id in _IDENTIFICADORES_PROHIBIDOS:
            return f"usa el identificador prohibido '{nodo.id}'"
        if isinstance(nodo, ast.Attribute) and nodo.attr.startswith("__"):
            return f"accede al atributo prohibido '{nodo.attr}'"
        if isinstance(nodo, (ast.Global, ast.Nonlocal)):
            return "usa global/nonlocal (prohibido)"
    return None


def _compilar_funcion(codigo_fuente: str, nombre_funcion: str):
    # OJO: el cuerpo que manda DEVELOP ya viene indentado (así se le pide en el
    # prompt), así que validar codigo_fuente *suelto* con ast.parse() fallaría
    # siempre con "unexpected indent" -- un bloque indentado sin la línea `def`
    # que lo abra nunca es un módulo Python válido. Hay que envolverlo primero
    # y validar la fuente completa (el AST de la validación igual recorre el
    # cuerpo de la función, así que no se pierde ninguna protección).
    #
    # `macro` es el 4to parámetro, agregado para datos point-in-time además de
    # precio/volumen (ver macro_data.py) -- código viejo que no lo usa sigue
    # funcionando igual, Python solo deja ese nombre disponible sin tocarlo.
    #
    # Genérico desde que existe `comparar_pronostico` (ver design.js
    # config.comparacion / develop.js): misma firma, mismo sandbox, solo
    # cambia el nombre de la función que DEVELOP escribió.
    #
    # `precios_max`/`precios_min` (High/Low diario real, agregado
    # 2026-12-28) y `dividendos` (monto real pagado por fecha ex-
    # dividendo, agregado 2026-12-29) van al FINAL de la firma a
    # propósito: así todo el código de señal ya generado y congelado
    # antes de cada uno de estos cambios sigue corriendo exactamente
    # igual (nunca los nombra, Python no se queja de params extra que el
    # cuerpo no usa) -- solo una hipótesis NUEVA puede optar por usarlos
    # (ej. aproximar un stop-loss diario real con precios_max/min, o una
    # señal de yield con dividendos), algo que antes era imposible de
    # contestar con solo el cierre.
    # `fundamentales` (dict de DataFrames de la SEC, ver fundamentales.py) va
    # al final y es opcional, por la misma razón que los anteriores.
    cuerpo_indentado = "\n".join("    " + linea for linea in codigo_fuente.splitlines()) or "    pass"
    fuente_completa = f"def {nombre_funcion}(precios, volumen, macro, parametros, precios_max, precios_min, dividendos, precios_apertura, fundamentales):\n{cuerpo_indentado}\n"
    error = _validar_codigo_senal(fuente_completa)
    if error:
        raise ValueError(error)
    globales = {"pd": pd, "np": np, "__builtins__": dict(_BUILTINS_SEGUROS)}
    locales = {}
    codigo_compilado = compile(fuente_completa, f"<{nombre_funcion}_generada_por_develop>", "exec")
    exec(codigo_compilado, globales, locales)  # noqa: S102 -- sandbox validado arriba
    return locales[nombre_funcion]


def _compilar_senal(codigo_fuente: str):
    return _compilar_funcion(codigo_fuente, "senal")


def _compilar_comparacion(codigo_fuente: str):
    return _compilar_funcion(codigo_fuente, "comparar_pronostico")


# ---------- Métricas (todo determinista, nunca generado) ----------

def _calcular_metricas(retorno_neto: pd.Series, periodos_por_anio: float = 252) -> dict:
    dias_por_anio = periodos_por_anio
    cagr = (1 + retorno_neto).prod() ** (dias_por_anio / len(retorno_neto)) - 1
    vol_anualizada = retorno_neto.std() * np.sqrt(dias_por_anio)
    sharpe = (retorno_neto.mean() * dias_por_anio) / vol_anualizada if vol_anualizada > 0 else 0.0
    curva = (1 + retorno_neto).cumprod()
    max_drawdown = ((curva / curva.cummax()) - 1).min()
    return {
        "cagr": round(float(cagr), 4),
        "vol_anualizada": round(float(vol_anualizada), 4),
        "sharpe_sin_ajustar": round(float(sharpe), 4),
        "max_drawdown": round(float(max_drawdown), 4),
        "n_dias": int(len(retorno_neto)),
    }


def _walk_forward(retorno_neto: pd.Series, n_bloques_pedidos: int, periodos_por_anio: float = 252) -> list:
    n_bloques = max(2, min(int(n_bloques_pedidos or 4), len(retorno_neto) // 30))
    cortes = np.array_split(retorno_neto, n_bloques)
    bloques = []
    for i, bloque in enumerate(cortes):
        if len(bloque) < 5 or bloque.std() == 0:
            bloques.append({"bloque": i + 1, "n_dias": int(len(bloque)), "sharpe": None})
            continue
        sh = (bloque.mean() * periodos_por_anio) / (bloque.std() * np.sqrt(periodos_por_anio))
        bloques.append({"bloque": i + 1, "n_dias": int(len(bloque)), "sharpe": round(float(sh), 4)})
    return bloques


def _placebo_test(pesos: pd.DataFrame, retornos_diarios: pd.DataFrame,
                   costo_pct: float, slippage_pct: float, sharpe_observado: float,
                   n_simulaciones: int = 2000, semilla: int = 42, periodos_por_anio: float = 252,
                   simular=None, nocturna: bool = False) -> float:
    """Corrimiento circular en el tiempo: desplaza toda la matriz de
    pesos un número aleatorio de días (con vuelta al principio), así
    que la cartera que se sostiene cada día -- cuántos activos, con qué
    peso, con qué turnover -- es exactamente la misma que la real, solo
    aplicada a otra fecha. Eso aísla la pregunta correcta ('¿este
    resultado depende de CUÁNDO se aplicó la señal, o se repite pase lo
    que pase?') sin introducir un sesgo de diversificación como haría
    barajar cada activo por separado. El p-valor es la fracción de esos
    corrimientos que iguala o supera al Sharpe real.

    n_simulaciones=2000 (subido de 200): con 200 corridas, el error
    estándar de un p-valor cercano a 0.05-0.10 es ~0.02, un intervalo de
    confianza al 95% de ancho ~0.07 -- demasiado ancho para distinguir si
    el verdadero p-valor está arriba o abajo del umbral. Con 2000 el
    error estándar baja a ~1/3, estrechando el intervalo sin tocar el
    umbral ni el criterio: es más precisión sobre el mismo número, no
    una segunda oportunidad para el resultado que ya salió."""
    rng = np.random.default_rng(semilla)
    n_dias = len(pesos)
    valores_pesos = pesos.to_numpy()
    n_corridas = min(n_simulaciones, max(n_dias - 1, 1))
    offsets = rng.choice(np.arange(1, n_dias), size=n_corridas, replace=False) if n_dias > 1 else []

    sharpes_placebo = []
    for offset in offsets:
        if simular is not None:
            retorno_bruto, cambio_posicion = simular(offset)
        else:
            pesos_placebo = pd.DataFrame(np.roll(valores_pesos, offset, axis=0), index=pesos.index, columns=pesos.columns)
            retorno_bruto = (pesos_placebo.shift(1).fillna(0) * retornos_diarios).sum(axis=1)
            cambio_posicion = extras.cambios_de_posicion(pesos_placebo, nocturna)
        costo_total = cambio_posicion * (costo_pct + slippage_pct)
        retorno_neto = (retorno_bruto - costo_total).dropna()
        if retorno_neto.empty or retorno_neto.std() == 0:
            continue
        sh = (retorno_neto.mean() * periodos_por_anio) / (retorno_neto.std() * np.sqrt(periodos_por_anio))
        sharpes_placebo.append(sh)

    if not sharpes_placebo:
        return 1.0  # sin distribución nula -- no informativo, se trata como el peor caso
    arr = np.array(sharpes_placebo)
    return float((arr >= sharpe_observado).mean())


def _trades_y_profit_factor(pesos: pd.DataFrame, retornos_diarios: pd.DataFrame,
                             costo_pct: float, slippage_pct: float, nocturna: bool = False) -> dict:
    """No hay un blotter de operaciones discretas -- este backtest es de
    pesos de portafolio rebalanceados, no de entradas/salidas con ticket.
    Se reconstruye el "trade" más parecido: un tramo contiguo en el que el
    peso objetivo de un activo mantiene el mismo signo.

    Alineado con el retorno de cartera (retorno_t = peso_{t-1} * r_t - costo
    del cambio en t): un tramo con pesos en los días a..b gana los retornos
    a+1..b+1 y paga la entrada en a, los ajustes intermedios y la salida en
    b+1. Antes se agrupaba por el signo del día, lo que dejaba fuera el
    último retorno y la salida (una posición de un día aparecía siempre como
    pérdida).
    profit_factor = ganancias brutas / |pérdidas brutas|; si no hay ningún
    trade perdedor se reporta None (no infinito: JSON no lo representa, y
    "sin pérdidas todavía" no es lo mismo que "ventaja infinita")."""
    costo = costo_pct + slippage_pct
    matriz_pesos = pesos.fillna(0).to_numpy(dtype=float)
    matriz_retornos = np.nan_to_num(retornos_diarios.reindex(index=pesos.index, columns=pesos.columns).to_numpy(dtype=float))
    n = len(matriz_pesos)

    pnl_trades = []
    if nocturna:
        # Cada noche en posición es una operación completa.
        ganancia = matriz_pesos[:-1] * matriz_retornos[1:] - 2 * costo * np.abs(matriz_pesos[:-1])
        pnl_trades = [float(p) for p in ganancia[matriz_pesos[:-1] != 0]]
    for j in range(0 if nocturna else matriz_pesos.shape[1]):
        w, r = matriz_pesos[:, j], matriz_retornos[:, j]
        signo = np.sign(w)
        inicios = np.flatnonzero(np.diff(signo, prepend=0.0) != 0)
        for k, a in enumerate(inicios):
            if signo[a] == 0:
                continue  # tramo plano, sin posición -- no es un trade
            fin = inicios[k + 1] if k + 1 < len(inicios) else n  # primer día fuera
            pnl = float(np.sum(w[a:min(fin, n - 1)] * r[a + 1:min(fin, n - 1) + 1]))
            pnl -= costo * (abs(w[a]) + float(np.sum(np.abs(np.diff(w[a:fin])))))
            if fin < n:
                pnl -= costo * abs(w[fin - 1])
            pnl_trades.append(float(pnl))

    ganancias = sum(p for p in pnl_trades if p > 0)
    perdidas = sum(p for p in pnl_trades if p < 0)
    profit_factor = round(ganancias / abs(perdidas), 4) if perdidas != 0 else None
    return {"n_trades": len(pnl_trades), "profit_factor": profit_factor}


def _n_efectiva(retorno_neto: pd.Series) -> int:
    """Tamaño de muestra EFECTIVO, corregido por autocorrelación de orden 1
    -- fórmula estándar para series AR(1): n_eff = n*(1-rho)/(1+rho).
    Agregado 2026-12-28 al habilitar frecuencia horaria: los retornos de
    mayor frecuencia que diaria están mucho más autocorrelacionados, y el
    DSR estándar asume retornos ~independientes -- sin esto, una hipótesis
    horaria se vería artificialmente MÁS significativa solo por tener más
    observaciones no independientes (n más grande, sigma_sr más chico).
    Para retornos diarios normales rho suele ser chico y esto casi no
    cambia nada -- el ajuste es automático, no depende de la frecuencia
    explícitamente."""
    n = len(retorno_neto)
    if n < 10:
        return n
    rho = retorno_neto.autocorr(lag=1)
    if rho is None or not np.isfinite(rho) or abs(rho) >= 0.999:
        return n
    # Con rho negativo la fórmula puede dar n_eff > n -- correcto en teoría
    # (observaciones que se alternan dan más información que i.i.d.), pero
    # el propósito de este ajuste es SOLO conservador: corregir cuando se
    # sobrecuenta independencia (rho positivo), nunca volverse más
    # indulgente que el conteo crudo. Por eso el tope en n.
    return max(min(int(n * (1 - rho) / (1 + rho)), n), 10)


def _deflated_sharpe_ratio(retorno_neto: pd.Series, sharpe_observado: float, n_pruebas: int) -> float:
    """Bailey & López de Prado (2014), 'The Deflated Sharpe Ratio'.
    n_pruebas es el número de hipótesis ya probadas en el laboratorio
    (lib/aqr/db.js: contarPruebasParaDsr), no solo variantes de esta."""
    n = _n_efectiva(retorno_neto)
    if n < 10:
        return 0.0
    skew = float(stats.skew(retorno_neto))
    kurt = float(stats.kurtosis(retorno_neto, fisher=False))  # normal = 3

    var_sr = (1 - skew * sharpe_observado + ((kurt - 1) / 4) * sharpe_observado ** 2) / max(n - 1, 1)
    if var_sr <= 0:
        return 0.0
    sigma_sr = math.sqrt(var_sr)

    euler_mascheroni = 0.5772156649
    n_pruebas = max(int(n_pruebas or 1), 1)
    if n_pruebas > 1:
        z1 = stats.norm.ppf(1 - 1 / n_pruebas)
        z2 = stats.norm.ppf(1 - 1 / (n_pruebas * math.e))
        sr_esperado_bajo_n = sigma_sr * ((1 - euler_mascheroni) * z1 + euler_mascheroni * z2)
    else:
        sr_esperado_bajo_n = 0.0

    return float(stats.norm.cdf((sharpe_observado - sr_esperado_bajo_n) / sigma_sr))


def _diebold_mariano(error_tratamiento: pd.Series, error_base: pd.Series) -> dict:
    """Diebold & Mariano (1995): compara qué tan bien pronostica cada modelo
    contra el mismo 'realizado' -- la pregunta de una hipótesis con
    config.comparacion.requerida=true (ver design.js/develop.js), separada
    de si la estrategia resultante es rentable (eso lo mide
    _trades_y_profit_factor/_calcular_metricas aparte, sobre `pesos`).
    Pérdida = error cuadrático (estándar en la literatura de comparación de
    pronósticos de volatilidad). Varianza de largo plazo por Newey-West
    (1994, regla de ventana 4*(n/100)^(2/9)) porque errores de pronóstico
    a 1 día pueden traer autocorrelación residual; corrección de muestra
    pequeña de Harvey, Leybourne & Newbold (1997) para h=1. Esta función
    solo mide -- no decide qué p-valor cuenta como "gana"; eso es del
    Policy Engine (lib/aqr/engine/policyEngine.js), igual que con el resto
    de las métricas de este archivo."""
    d = error_tratamiento.to_numpy() ** 2 - error_base.to_numpy() ** 2
    n = len(d)
    if n < 30:
        return {"error": f"Muestra de comparación demasiado chica ({n} días con 'tratamiento'/'base'/'realizado' presentes a la vez) para un DM test confiable (mínimo 30)."}

    d_media = float(np.mean(d))
    rezago = max(int(4 * (n / 100) ** (2 / 9)), 1)
    gamma0 = float(np.var(d, ddof=0))
    varianza_lp = gamma0
    for k in range(1, min(rezago, n - 1) + 1):
        peso = 1 - k / (rezago + 1)
        cov_k = float(np.mean((d[k:] - d_media) * (d[:-k] - d_media)))
        varianza_lp += 2 * peso * cov_k
    varianza_lp = max(varianza_lp, 1e-15)
    error_estandar = math.sqrt(varianza_lp / n)

    dm_stat = d_media / error_estandar if error_estandar > 0 else 0.0
    correccion = math.sqrt(max((n - 1) / n, 0))  # Harvey-Leybourne-Newbold, h=1
    dm_stat_corregido = dm_stat * correccion
    p_valor = float(2 * (1 - stats.t.cdf(abs(dm_stat_corregido), df=max(n - 1, 1))))

    return {
        "dm_estadistico": round(dm_stat_corregido, 4),
        "dm_p_valor": round(p_valor, 4),
        "error_cuadratico_medio_tratamiento": round(float(np.mean(error_tratamiento.to_numpy() ** 2)), 8),
        "error_cuadratico_medio_base": round(float(np.mean(error_base.to_numpy() ** 2)), 8),
        "n_obs_comparacion": int(n),
        "menor_error": "tratamiento" if d_media < 0 else ("base" if d_media > 0 else "empate"),
    }


def _comparar_pronosticos(fn_comparacion, precios, volumen, macro, parametros, precios_max, precios_min, dividendos, precios_apertura, evaluar_desde: str | None = None, fundamentales: dict | None = None) -> dict:
    """Corre comparar_pronostico (ver develop.js) y mide con Diebold-Mariano
    si 'tratamiento' pronostica mejor que 'base' sobre la misma variable
    objetivo. No usa walk-forward por bloques como el backtest de pesos --
    la pregunta aquí es sobre calidad de pronóstico en toda la muestra
    disponible, la comparación es intrínsecamente out-of-sample si el
    código de DEVELOP construyó cada pronóstico point-in-time (igual que
    se exige para `senal`). `evaluar_desde` (Fase 2, confirmación out-of-
    sample reservada): si viene, solo se mide el tramo desde esa fecha --
    el resto de la muestra sigue estando disponible para `fn_comparacion`
    por si la necesita como contexto, pero no entra al DM test."""
    try:
        resultado = fn_comparacion(precios, volumen, macro, parametros, precios_max, precios_min, dividendos, precios_apertura, fundamentales or {})
    except Exception as e:
        return {"error": f"comparar_pronostico falló al ejecutarse: {e}"}

    if not isinstance(resultado, pd.DataFrame) or not {"tratamiento", "base", "realizado"}.issubset(resultado.columns):
        return {"error": "comparar_pronostico no devolvió un DataFrame con las columnas 'tratamiento', 'base', 'realizado'."}

    df = resultado[["tratamiento", "base", "realizado"]]
    if evaluar_desde:
        df = df.loc[evaluar_desde:]
    df = df.dropna()
    if df.empty:
        return {"error": "comparar_pronostico no dejó ninguna fila sin NaN en las tres columnas -- no hay nada que comparar."}

    error_tratamiento = df["realizado"] - df["tratamiento"]
    error_base = df["realizado"] - df["base"]

    # Guarda contra un caso degenerado real (visto en AQR-018): si DEVELOP
    # define 'realizado' como literalmente igual a 'tratamiento' (o a
    # 'base'), ese lado tiene error cero en TODAS las observaciones -- no
    # porque pronostique bien, sino porque la comparación es tautológica
    # por construcción. El DM test entonces "gana" automáticamente sin
    # medir ninguna calidad de pronóstico real. 'realizado' tiene que ser
    # un valor observado de forma independiente a ambos pronósticos.
    if float(np.std(error_tratamiento.to_numpy())) < 1e-12 or float(np.std(error_base.to_numpy())) < 1e-12:
        return {"error": "comparar_pronostico es degenerado: 'realizado' es prácticamente idéntico a 'tratamiento' o a 'base' (varianza del error ~0), lo que vuelve el test de Diebold-Mariano tautológico (el lado con error cero gana sin medir pronóstico real) -- 'realizado' debe ser un valor observado de forma independiente a ambos pronósticos, nunca igual a uno de ellos."}

    return _diebold_mariano(error_tratamiento, error_base)


# ---------- Orquestación ----------

def ejecutar(payload: dict) -> dict:
    universo = payload.get("universo") or []
    pidio_sp1500 = "SP1500" in universo
    if pidio_sp1500:
        universo = list(dict.fromkeys([*sp1500.TICKERS, *(t for t in universo if t != "SP1500")]))
    inicio = payload.get("periodo_inicio")
    fin = payload.get("periodo_fin")
    # Agregado 2026-12-28: "horaria" además de diaria/semanal/etc. -- ver
    # DESIGN (lib/aqr/engine/design.js). Yahoo solo da barras de 60m hasta
    # ~730 días atrás (su propio límite, no uno nuestro); se valida abajo
    # en vez de dejar que Yahoo devuelva menos datos de los pedidos en
    # silencio.
    frecuencia = payload.get("frecuencia") or "diaria"
    parametros = payload.get("parametros") or {}
    costo_pct = float(payload.get("costo_transaccion_pct", 0.1)) / 100
    slippage_pct = float(payload.get("slippage_pct", 0.05)) / 100
    codigo_senal = payload.get("codigo_senal")
    dsr_umbral = payload.get("dsr_umbral", 0.95)
    placebo_umbral = payload.get("placebo_p_valor_umbral", 0.05)
    direccion_esperada = payload.get("direccion_esperada") or "positiva"
    n_bloques_wf = payload.get("walkforward_bloques", 4)
    n_pruebas_dsr = payload.get("n_pruebas_dsr", 1)
    series_macro = payload.get("series_macro") or []
    comparacion_cfg = payload.get("comparacion") or {}
    comparacion_requerida = bool(comparacion_cfg.get("requerida"))
    codigo_comparacion = payload.get("codigo_comparacion")
    # Fase 2 del roadmap de aplicación real (ver MESES_RESERVADOS_OOS en
    # design.js): cuando viene, periodo_inicio/periodo_fin siguen cubriendo
    # TODO el rango (para que la señal tenga el lookback con el que se
    # diseñó), pero solo se puntúa -- Sharpe, walk-forward, placebo, DSR,
    # trades, comparación -- el tramo desde esta fecha en adelante, que es
    # el tramo que ningún DESIGN pudo ver nunca. No es un backtest nuevo:
    # es el mismo código ya congelado, corrido sobre datos genuinamente
    # nunca vistos.
    evaluar_desde = payload.get("evaluar_desde")

    if not codigo_senal:
        return {"metricas": None, "nota": "Sin código de señal (DEVELOP no corrió o falló) -- no se corrió ningún backtest.", "costoUsd": 0}

    if not universo or not inicio or not fin:
        return {"metricas": None, "nota": "Config incompleta (falta universo/periodo) -- no se corrió ningún backtest.", "costoUsd": 0}

    if frecuencia == "horaria":
        dias_pedidos = (pd.Timestamp(fin) - pd.Timestamp(inicio)).days
        if dias_pedidos > 729:
            return {"metricas": None, "nota": f"frecuencia 'horaria' pidió {dias_pedidos} días de historia, pero Yahoo Finance solo da barras de 60m hasta 729 días atrás -- acorta periodo_inicio/periodo_fin o usa frecuencia diaria.", "costoUsd": 0}

    try:
        fn_senal = _compilar_senal(codigo_senal)
    except Exception as e:
        return {"metricas": None, "nota": f"Código de señal rechazado por el sandbox: {e}", "costoUsd": 0}

    # Esta hipótesis exige responder "¿el tratamiento pronostica mejor que
    # el modelo base?" (DESIGN marcó comparacion.requerida) -- si el código
    # de esa comparación no llegó o no compila, es lo mismo que si fallara
    # codigo_senal: la pregunta real de la hipótesis queda sin poder
    # contestarse, así que no tiene caso ni correr el backtest de pesos.
    fn_comparacion = None
    if comparacion_requerida and not payload.get("solo_pesos_actuales"):
        if not codigo_comparacion:
            return {"metricas": None, "nota": "El diseño requiere comparación (Diebold-Mariano) pero no hay codigo_comparacion (DEVELOP no lo generó o falló) -- no se corrió ningún backtest.", "costoUsd": 0}
        try:
            fn_comparacion = _compilar_comparacion(codigo_comparacion)
        except Exception as e:
            return {"metricas": None, "nota": f"Código de comparación rechazado por el sandbox: {e}", "costoUsd": 0}

    # actions=True agregado 2026-12-29 a pedido del usuario, para exponer
    # dividendos reales por fecha/activo (ver `dividendos` más abajo) --
    # Yahoo no los trae por default en yf.download(); con actions=True
    # suma las columnas "Dividends"/"Stock Splits" al mismo objeto
    # multi-nivel que ya da "Close"/"Volume". No cambia Close/Volume/
    # High/Low en absoluto (son splits-ajustados igual que antes), así
    # que es un no-op para cualquier hipótesis congelada que no mire
    # dividendos.
    datos = (
        yf.download(universo, start=inicio, end=fin, interval="60m", progress=False, actions=True)
        if frecuencia == "horaria"
        else yf.download(universo, start=inicio, end=fin, progress=False, actions=True)
    )
    if datos.empty:
        return {"metricas": None, "nota": f"Yahoo Finance no devolvió datos para {universo} en [{inicio}, {fin}] (frecuencia {frecuencia}).", "costoUsd": 0}

    precios = datos["Close"] if "Close" in datos else datos
    volumen = datos["Volume"] if "Volume" in datos else pd.DataFrame(0.0, index=precios.index, columns=precios.columns if isinstance(precios, pd.DataFrame) else [universo[0]])
    if isinstance(precios, pd.Series):
        precios = precios.to_frame(name=universo[0] if len(universo) == 1 else "activo")
    if isinstance(volumen, pd.Series):
        volumen = volumen.to_frame(name=precios.columns[0])

    # OHLC completo (no solo Close) -- agregado 2026-12-28 a pedido del
    # usuario para que una hipótesis pueda implementar un stop-loss
    # diario real (confirmado en vivo por AQR-020: sin esto, DEVELOP se
    # negó a simular uno porque solo con el cierre es imposible saber si
    # el precio cruzó un nivel durante el día). Si Yahoo no trae
    # High/Low para algún símbolo, se rellena con el propio Close -- un
    # stop-loss que nunca se dispara en ese símbolo es más honesto que
    # inventarle un rango.
    precios_max = datos["High"] if "High" in datos else precios
    precios_min = datos["Low"] if "Low" in datos else precios
    if isinstance(precios_max, pd.Series):
        precios_max = precios_max.to_frame(name=precios.columns[0])
    if isinstance(precios_min, pd.Series):
        precios_min = precios_min.to_frame(name=precios.columns[0])

    precios = precios.dropna(how="all")

    # Forward-fill agregado 2026-12-28 al habilitar cripto en el universo:
    # cripto opera 7 días/semana, acciones/ETFs solo 5 -- sin esto, un
    # universo mixto deja NaN en las columnas de acciones cada fin de
    # semana (el día sobrevive al dropna de arriba porque cripto sí tiene
    # dato ese día), y eso corrompe cualquier pct_change/rolling que toque
    # esas columnas. Esto es un no-op para cualquier universo que ya
    # existía (solo acciones/ETFs): sin cripto, nunca hay un día donde
    # unos activos tengan precio y otros no, así que no hay NaN que
    # rellenar y el resultado es idéntico al de antes.
    # Lista grande: si Yahoo no entregó la mayoría, es un fallo de descarga.
    if pidio_sp1500 and precios.iloc[-1].notna().mean() < 0.8:
        return {"metricas": None, "nota": f"Yahoo Finance solo devolvió {int(precios.iloc[-1].notna().sum())} de {precios.shape[1]} activos del S&P 1500.", "costoUsd": 0}

    precios = precios.ffill()
    volumen = volumen.reindex(precios.index).fillna(0.0)
    precios_max = precios_max.reindex(index=precios.index, columns=precios.columns).fillna(precios)
    precios_min = precios_min.reindex(index=precios.index, columns=precios.columns).fillna(precios)

    precios_apertura = datos["Open"] if "Open" in datos else precios
    if isinstance(precios_apertura, pd.Series):
        precios_apertura = precios_apertura.to_frame(name=precios.columns[0])
    precios_apertura = precios_apertura.reindex(index=precios.index, columns=precios.columns).fillna(precios)

    # Dividendos -- agregado 2026-12-29 a pedido del usuario (ver
    # actions=True arriba): monto REAL pagado por acción en cada fecha
    # ex-dividendo, 0.0 cualquier otro día. Es la misma unidad que Close
    # (dólares por acción, no ajustada retroactivamente), así que una
    # hipótesis que quiera yield anualizado la divide entre `precios`.
    # Si Yahoo no trae "Dividends" para el universo (ej. cripto/FX, que
    # no pagan dividendo), se rellena con puro 0.0 -- nunca se inventa un
    # pago que no ocurrió.
    dividendos = datos["Dividends"] if "Dividends" in datos else pd.DataFrame(0.0, index=precios.index, columns=precios.columns)
    if isinstance(dividendos, pd.Series):
        dividendos = dividendos.to_frame(name=precios.columns[0])
    dividendos = dividendos.reindex(index=precios.index, columns=precios.columns).fillna(0.0)

    # periodos_por_anio ya no es un 252 fijo -- se infiere de los datos
    # reales (cuántas barras hay por día en promedio), así que funciona
    # igual para acciones (horario de mercado, ~6-7 barras/día en
    # horaria) que para cripto/FX (~24 barras/día) sin tener que
    # hardcodear el calendario de cada tipo de activo. Para diaria sigue
    # dando exactamente 252 -- cero cambio para cualquier hipótesis ya
    # congelada.
    dias_unicos = pd.Series(precios.index).dt.normalize().nunique()
    barras_por_dia = len(precios) / max(dias_unicos, 1)
    periodos_por_anio = barras_por_dia * 252

    if precios.empty or dias_unicos < 60:
        return {"metricas": None, "nota": f"No hay suficientes datos reales de mercado para {universo} en [{inicio}, {fin}] (frecuencia {frecuencia}).", "costoUsd": 0}

    # Solo llama a FRED si la hipótesis de verdad pidió alguna serie macro
    # (la mayoría no) -- sin eso, cero llamadas de red adicionales, cero
    # riesgo nuevo para el camino existente.
    macro = construir_macro(series_macro, precios.index) if series_macro else pd.DataFrame(index=precios.index)

    try:
        fundamentales = construir_fundamentales(payload.get("fundamentales") or [], precios)
    except ValueError as e:
        return {"metricas": None, "nota": f"No se pudieron construir los fundamentales: {e}.", "costoUsd": 0}
    nombres_fund = sorted(fundamentales)

    # Corre ANTES de que `precios` se recorte al tramo con posición (más
    # abajo, para el backtest de pesos) -- la comparación de pronósticos
    # tiene su propio criterio de qué filas usar (dropna de las 3 columnas
    # dentro de _comparar_pronosticos) y no depende de cuándo la ESTRATEGIA
    # DE TRADING empieza a operar.
    # Se salta por completo cuando solo se piden los pesos de hoy (Fase 4)
    # -- esa llamada no mide nada, no tiene sentido pagar el costo de
    # correr la comparación de pronósticos para un resultado que de
    # todas formas no se va a devolver.
    comparacion_resultado = (
        _comparar_pronosticos(fn_comparacion, precios, volumen, macro, parametros, precios_max, precios_min, dividendos, precios_apertura, evaluar_desde=evaluar_desde, fundamentales={n: x.copy() for n, x in fundamentales.items()})
        if fn_comparacion is not None and not payload.get("solo_pesos_actuales")
        else None
    )

    # Los fundamentales van al final de los insumos para que la prueba de mirar
    # al futuro también los altere.
    insumos = (precios, volumen, macro, precios_max, precios_min, dividendos, precios_apertura,
               *[fundamentales[n] for n in nombres_fund])

    def correr(datos):
        # Copias: la señal no puede alterar los datos que usa el resto.
        p_, v_, m_, mx_, mn_, d_, a_, *f_ = (x.copy() for x in datos)
        salida = fn_senal(p_, v_, m_, copy.deepcopy(parametros), mx_, mn_, d_, a_, dict(zip(nombres_fund, f_)))
        # La señal devuelve pesos, o (pesos, distancias de stop).
        return salida if isinstance(salida, tuple) and len(salida) == 2 else (salida, None)

    def generar(datos):
        return correr(datos)[0]

    try:
        inicio_senal = time.monotonic()
        pesos, stops = correr(insumos)
        segundos_senal = time.monotonic() - inicio_senal
    except Exception as e:
        return {"metricas": None, "nota": f"El código de señal generado falló al ejecutarse: {e}", "costoUsd": 0}

    if not isinstance(pesos, pd.DataFrame):
        return {"metricas": None, "nota": "El código de señal no devolvió un DataFrame de pesos.", "costoUsd": 0}

    pesos = pesos.reindex(index=precios.index, columns=precios.columns).fillna(0.0).clip(-1, 1)
    if stops is not None:
        if not isinstance(stops, pd.DataFrame):
            return {"metricas": None, "nota": "El código de señal devolvió stops que no son un DataFrame.", "costoUsd": 0}
        stops = stops.reindex(index=precios.index, columns=precios.columns).astype(float)

    # Control de validez, no un criterio: si la señal usa datos posteriores,
    # sus métricas no significan nada y se descarta como fallo técnico.
    prueba_futuro = None
    if not payload.get("solo_pesos_actuales"):
        prueba_futuro = extras.prueba_mirar_al_futuro(generar, insumos, pesos, segundos_una_corrida=segundos_senal)
        if prueba_futuro["veredicto"] == "mira_al_futuro":
            return {"metricas": None, "nota": f"El código de señal mira al futuro: {prueba_futuro['razon']}. Cada peso debe poder calcularse solo con datos hasta esa fecha (sin shift negativo, sin estadísticos de la muestra completa y sin decidir una entrada con lo que pasa después de ella).", "costoUsd": 0}
        if stops is not None:
            def generar_stops(datos):
                return correr(datos)[1].reindex(index=datos[0].index, columns=precios.columns).astype(float).fillna(0.987)

            prueba_stops = extras.prueba_mirar_al_futuro(generar_stops, insumos, stops.fillna(0.987).clip(-1, 1), segundos_una_corrida=segundos_senal)
            if prueba_stops["veredicto"] == "mira_al_futuro":
                return {"metricas": None, "nota": f"El código de señal mira al futuro en los stops: {prueba_stops['razon']}.", "costoUsd": 0}

    # Red de seguridad de exposición de portafolio: el clip de arriba solo
    # acota cada peso POR ACTIVO a [-1, 1] -- con un universo de N activos,
    # una señal que calcula cada peso de forma independiente (p.ej. vol
    # targeting por activo, cada uno acotado a [0,1] por separado) puede
    # sumar hasta Nx de apalancamiento bruto real sin que el código de la
    # señal lo sepa ni lo quiera. Pasó en AQR-002: 13 ETFs, cada uno dentro
    # de su rango individual, sumaron hasta 13x en días de baja volatilidad
    # simultánea (drawdown -99%, vol anualizada 116%). Esto escala TODO el
    # día hacia abajo si la suma de |peso| excede leverage_cap (o 1.0 si no
    # se declaró), preservando la asignación relativa entre activos --
    # nunca escala hacia arriba.
    tope_exposicion_bruta = float(parametros.get("leverage_cap", 1.0)) if isinstance(parametros, dict) else 1.0
    exposicion_bruta = pesos.abs().sum(axis=1)
    factor_escala = (tope_exposicion_bruta / exposicion_bruta).clip(upper=1.0).fillna(1.0)
    pesos = pesos.mul(factor_escala, axis=0)

    # Fase 4 del roadmap de aplicación real (paper trading): no corre
    # ningún backtest ni mide nada -- misma descarga de datos, mismo
    # código de señal ya congelado, mismo tope de apalancamiento, pero en
    # vez de puntuar una serie histórica, solo se quiere "¿qué posición
    # tendría la estrategia HOY con datos reales hasta el cierre más
    # reciente?". Por diseño, nunca ejecuta nada por sí solo -- devuelve
    # el objetivo para que quien llamó (lib/aqr/engine/paperTrading.js)
    # decida qué proponer, y un humano apruebe cada operación antes de
    # que se mande a cualquier bróker.
    if payload.get("solo_pesos_actuales"):
        ultima_fila = pesos.iloc[-1]
        return {
            "metricas": None,
            "pesos_actuales": {col: round(float(v), 6) for col, v in ultima_fila.items()},
            "fecha_pesos": str(pesos.index[-1].date()),
            # Las últimas sesiones, para anotar también las que no tuvieron corrida.
            "pesos_recientes": {str(f.date()): {col: round(float(v), 6) for col, v in fila.items()} for f, fila in pesos.tail(10).iterrows()},
            "nota": "Pesos objetivo del día más reciente con datos reales -- no se corrió ningún backtest ni se ejecutó ninguna operación.",
            "costoUsd": 0,
        }

    # Recortar el tramo inicial sin operar: muchas hipótesis necesitan años de
    # historia solo para entrenar (walk-forward con ventana expansiva, ej. 60
    # meses antes del primer bloque out-of-sample) -- precios/volumen cubren
    # ese tramo porque la señal lo necesita como insumo, pero la cartera no
    # tiene ninguna posición ahí (pesos en cero todos los días). Si se puntúa
    # el Sharpe/walk-forward/placebo sobre TODO el rango descargado, ese
    # tramo plano diluye el Sharpe real, puede dejar un bloque entero de
    # walk-forward con varianza cero (confundido con un fallo técnico) y le
    # da al placebo una ventana circular más ancha en la que un corrimiento
    # al azar puede aterrizar por suerte en un régimen favorable del activo
    # -- un sesgo real, encontrado comparando AQR-007 (bloque 1 con varianza
    # cero, exactamente del tamaño del entrenamiento inicial) contra
    # hipótesis sin ese entrenamiento previo. La puntuación debe empezar
    # desde el primer día en que la cartera de verdad tiene una posición.
    dias_con_posicion = pesos[exposicion_bruta > 0].index
    if len(dias_con_posicion) > 0:
        primer_dia_activo = dias_con_posicion[0]
        pesos = pesos.loc[primer_dia_activo:]
        precios = precios.loc[primer_dia_activo:]

    retornos_diarios = precios.pct_change()

    # Entrada a la apertura y/o stop durante el día (extras.aplicar_ejecucion).
    # Sin ninguno de los dos, nada cambia respecto a la medición de siempre.
    al_abrir = isinstance(parametros, dict) and parametros.get("ejecucion") == "apertura"
    # "nocturna": comprar al cierre y vender en la siguiente apertura.
    nocturna = isinstance(parametros, dict) and parametros.get("ejecucion") == "nocturna"
    if nocturna and stops is not None:
        return {"metricas": None, "nota": "La ejecución nocturna no admite stops: la posición solo dura de un cierre a la siguiente apertura.", "costoUsd": 0}
    pesos_pedidos, ohlc = None, None
    if al_abrir or stops is not None:
        ohlc = [x.reindex(precios.index) for x in (precios_apertura, precios_max, precios_min, precios)]
        stops = None if stops is None else stops.reindex(precios.index)
        pesos_pedidos = pesos
        efectivos, propios = extras.aplicar_ejecucion(
            pesos.to_numpy(dtype=float), *(x.to_numpy(dtype=float) for x in ohlc),
            None if stops is None else stops.to_numpy(dtype=float), al_abrir)
        pesos = pd.DataFrame(efectivos, index=precios.index, columns=precios.columns)
        retornos_diarios = pd.DataFrame(propios, index=precios.index, columns=precios.columns)
    elif nocturna:
        retornos_diarios = precios_apertura.reindex(precios.index) / precios.shift(1) - 1

    retorno_bruto = (pesos.shift(1).fillna(0) * retornos_diarios).sum(axis=1)
    cambio_posicion = extras.cambios_de_posicion(pesos, nocturna)
    costo_total = cambio_posicion * (costo_pct + slippage_pct)
    retorno_neto = (retorno_bruto - costo_total).dropna()

    # Los mínimos de abajo están en "días de cobertura", no en barras --
    # escalados por barras_por_dia para que signifiquen lo mismo en
    # horaria (varias barras por día) que en diaria (una barra por día,
    # donde esto no cambia nada: barras_por_dia == 1).
    if retorno_neto.empty or retorno_neto.std() == 0 or len(retorno_neto) < 60 * barras_por_dia:
        return {"metricas": None, "nota": "La serie de retornos resultó vacía, sin varianza o demasiado corta para medir nada.", "costoUsd": 0}

    # Fase 2: si viene evaluar_desde, cambio_posicion/retorno_neto de arriba
    # ya están calculados contra el día ANTERIOR real (nunca contra "cero"),
    # así que recortar aquí no inventa un costo de "entrada en falso" al
    # principio de la ventana reservada -- es justo lo que se quiere: el
    # mismo código, el mismo libro de pesos, solo que ahora se puntúa nada
    # más el tramo que nunca existió cuando se diseñó ni cuando se corrió
    # el backtest original.
    if evaluar_desde:
        pesos_eval = pesos.loc[evaluar_desde:]
        retornos_diarios_eval = retornos_diarios.loc[evaluar_desde:]
        retorno_neto_eval = retorno_neto.loc[evaluar_desde:]
        minimo_dias_eval = 40 * barras_por_dia
    else:
        pesos_eval = pesos
        retornos_diarios_eval = retornos_diarios
        retorno_neto_eval = retorno_neto
        minimo_dias_eval = 60 * barras_por_dia

    if retorno_neto_eval.empty or retorno_neto_eval.std() == 0 or len(retorno_neto_eval) < minimo_dias_eval:
        return {"metricas": None, "nota": "La ventana a evaluar (evaluar_desde) resultó vacía, sin varianza o demasiado corta para medir nada.", "costoUsd": 0}

    metricas_base = _calcular_metricas(retorno_neto_eval, periodos_por_anio)
    bloques = _walk_forward(retorno_neto_eval, n_bloques_wf, periodos_por_anio)
    simular, n_placebo = None, 2000
    if pesos_pedidos is not None:
        # El placebo desplaza las órdenes (pesos y stops) y las vuelve a
        # ejecutar contra los precios de esas otras fechas.
        desde = pesos_eval.index[0]
        usados = pesos_pedidos.loc[desde:].columns[(pesos_pedidos.loc[desde:] != 0).any()]
        w_ = pesos_pedidos.loc[desde:, usados].to_numpy(dtype=float)
        s_ = None if stops is None else stops.loc[desde:, usados].to_numpy(dtype=float)
        precios_ = [x.loc[desde:, usados].to_numpy(dtype=float) for x in ohlc]
        if w_.size > 500_000:
            n_placebo = 1000

        def simular(offset):
            efectivos, propios = extras.aplicar_ejecucion(
                np.roll(w_, offset, axis=0), *precios_,
                None if s_ is None else np.roll(s_, offset, axis=0), al_abrir)
            bruto = np.zeros(len(w_))
            bruto[1:] = (efectivos[:-1] * propios[1:]).sum(axis=1)
            cambio = np.zeros(len(w_))
            cambio[1:] = np.abs(np.diff(efectivos, axis=0)).sum(axis=1)
            return pd.Series(bruto, index=pesos_eval.index), pd.Series(cambio, index=pesos_eval.index)

    placebo_p = _placebo_test(pesos_eval, retornos_diarios_eval, costo_pct, slippage_pct, metricas_base["sharpe_sin_ajustar"], n_simulaciones=n_placebo, periodos_por_anio=periodos_por_anio, simular=simular, nocturna=nocturna)
    dsr = _deflated_sharpe_ratio(retorno_neto_eval, metricas_base["sharpe_sin_ajustar"], n_pruebas_dsr)
    signo_observado = "positiva" if metricas_base["sharpe_sin_ajustar"] > 0 else "negativa"
    trades = _trades_y_profit_factor(pesos_eval, retornos_diarios_eval, costo_pct, slippage_pct, nocturna=nocturna)

    # ---------- Mediciones en paralelo (ver extras.py) ----------
    # Ninguna sustituye a las de arriba ni la lee VALIDATE. Si algo aquí
    # fallara, el backtest real se devuelve igual, con el error anotado.
    paralelas, series = {}, None
    try:
        # DSR con unidades consistentes: la fórmula pide el Sharpe POR
        # PERIODO porque `n` cuenta periodos; `dsr` (arriba) le pasa el
        # anualizado. Se publica al lado, sin reemplazarlo.
        sharpe_por_periodo = metricas_base["sharpe_sin_ajustar"] / math.sqrt(periodos_por_anio)
        costo_entrada = costo_pct + slippage_pct
        precios_eval = precios.loc[evaluar_desde:] if evaluar_desde else precios
        paralelas = {
            "dsr_v2": round(_deflated_sharpe_ratio(retorno_neto_eval, sharpe_por_periodo, n_pruebas_dsr), 4),
            "n_efectiva": int(_n_efectiva(retorno_neto_eval)),
            "asimetria": round(float(stats.skew(retorno_neto_eval)), 4),
            "curtosis": round(float(stats.kurtosis(retorno_neto_eval, fisher=False)), 4),
            "periodos_por_anio": round(float(periodos_por_anio), 2),
            "referencia": extras.comparar_con_referencia(retorno_neto_eval, precios_eval, costo_entrada, periodos_por_anio),
            "regimen": extras.describir_regimen(precios_eval, periodos_por_anio),
            "sensibilidad_costos": extras.sensibilidad_costos(retorno_neto_eval, pesos_eval, costo_pct + slippage_pct, periodos_por_anio, nocturna=nocturna),
            "misma_exposicion": extras.comparar_misma_exposicion(retorno_neto_eval, precios_eval, pesos_eval, periodos_por_anio, retornos_propios=retornos_diarios_eval if nocturna else None),
            "version_backtest": extras.VERSION_BACKTEST,
            "prueba_futuro": prueba_futuro,
            "huella_datos": extras.huella_datos(precios_eval),
            "huella_codigo": extras.huella_codigo(codigo_senal, codigo_comparacion),
        }
        pesos_serie = pesos_eval.reindex(retorno_neto_eval.index)
        if pesos_serie.shape[1] > 300:
            pesos_serie = pesos_serie.loc[:, (pesos_serie != 0).any()]
        series = extras.empaquetar_series(retorno_neto_eval, precios_eval, pesos_serie, costo_entrada)
    except Exception as e:
        paralelas["error_mediciones_paralelas"] = str(e)

    return {
        "series": series,
        "metricas": {
            **paralelas,
            **metricas_base,
            "dsr": round(float(dsr), 4),
            "placebo_p_valor": round(float(placebo_p), 4),
            "walkforward_bloques": bloques,
            "n_pruebas_usado_dsr": int(n_pruebas_dsr or 1),
            "signo_observado": signo_observado,
            "n_trades": trades["n_trades"],
            "profit_factor": trades["profit_factor"],
            "dsr_umbral": dsr_umbral,
            "placebo_p_valor_umbral": placebo_umbral,
            "direccion_esperada": direccion_esperada,
            "comparacion_requerida": comparacion_requerida,
            "comparacion": comparacion_resultado,
            "evaluar_desde": evaluar_desde,
            "n_dias_eval": int(len(retorno_neto_eval)),
        },
        "nota": (
            "Confirmación out-of-sample sobre la ventana reservada (Fase 2): mismo código de señal ya congelado, "
            "corrido con lookback completo pero puntuado solo desde evaluar_desde en adelante -- datos que nunca "
            "existieron cuando se diseñó ni cuando corrió el backtest original."
            if evaluar_desde else
            "Backtest real con el código de señal generado para esta hipótesis (DEVELOP), datos reales de Yahoo "
            "Finance, walk-forward y placebo calculados aquí. El veredicto final (VALIDATED/REJECTED/INCONCLUSIVE/"
            "MIXED) lo decide VALIDATE comparando estos números contra los umbrales que DESIGN fijó antes de ver "
            "ningún resultado."
        ),
        "costoUsd": 0,  # Modal cobra por tiempo de CPU/memoria; se calcula en la capa de facturación de Modal, no aquí.
    }
