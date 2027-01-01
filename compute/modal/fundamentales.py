"""
Fundamentales por empresa (SEC EDGAR) -- compute/modal/fundamentales.py
===================================================================
Entrega al código de señal un dict {campo: DataFrame fechas x tickers} con los
datos de los reportes 10-Q/10-K y los días de anuncio de resultados (8-K,
inciso 2.02). API pública y sin clave: https://data.sec.gov.

POINT-IN-TIME: un dato solo existe a partir del día hábil siguiente a la fecha
en que se presentó. Si la empresa reformula una cifra, la versión nueva aplica
desde que se presentó la reformulación, nunca hacia atrás.

Limitaciones: solo acciones del S&P 500, 400 y 600 (las de la lista actual);
XBRL empieza alrededor de 2009-2011; bancos y aseguradoras suelen no traer
"ingresos". Lo que falta queda en NaN, nunca se rellena.
"""

import json
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

from cik_sp1500 import CIK

API = "https://data.sec.gov"
# La SEC permite hasta 10 solicitudes por segundo; se usa bastante menos.
PAUSA = 0.15
MAXIMO_TICKERS = 500
# Un dato cuyo periodo terminó hace más que esto ya no se considera vigente.
VIGENCIA = pd.Timedelta(days=550)

# Debe coincidir con lib/aqr/engine/catalogoMacro.js del repo Alfia.
CAMPOS = (
    "ingresos_ttm", "utilidad_ttm", "flujo_operativo_ttm",
    "activos", "capital", "acciones", "publicacion_resultados",
)

# En orden de preferencia: las empresas cambian de etiqueta con los años.
FLUJOS = {
    "ingresos_ttm": ("RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
                     "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueGoodsNet"),
    "utilidad_ttm": ("NetIncomeLoss", "ProfitLoss"),
    "flujo_operativo_ttm": ("NetCashProvidedByUsedInOperatingActivities",
                            "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"),
}
SALDOS = {
    "activos": (("us-gaap", "Assets"),),
    "capital": (("us-gaap", "StockholdersEquity"),
                ("us-gaap", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest")),
    "acciones": (("dei", "EntityCommonStockSharesOutstanding"), ("us-gaap", "CommonStockSharesOutstanding"),
                 ("us-gaap", "WeightedAverageNumberOfDilutedSharesOutstanding")),
}

_candado = threading.Lock()
_ultima = [0.0]


def _pedir(ruta: str) -> dict:
    with _candado:
        espera = _ultima[0] + PAUSA - time.monotonic()
        if espera > 0:
            time.sleep(espera)
        _ultima[0] = time.monotonic()
    pedido = urllib.request.Request(API + ruta, headers={"User-Agent": "research-client/1.0"})
    with urllib.request.urlopen(pedido, timeout=60) as resp:
        return json.load(resp)


def _hechos(datos: dict, taxonomia: str, etiqueta: str) -> list:
    unidades = datos.get("facts", {}).get(taxonomia, {}).get(etiqueta, {}).get("units", {})
    return unidades.get("USD") or unidades.get("shares") or []


def _doce_meses(conocidos: dict):
    """conocidos: {(inicio, fin): valor} ya presentados. Devuelve (valor de los
    últimos doce meses, fin del periodo) o None si no se puede armar."""
    if not conocidos:
        return None
    fin = max(f for _, f in conocidos)
    duraciones = {(f - i).days: (i, f) for i, f in conocidos if f == fin}
    anual = [d for d in duraciones if 350 <= d <= 380]
    if anual:
        return conocidos[duraciones[anual[0]]], fin
    acumulado = max((d for d in duraciones if d < 350), default=None)
    if acumulado is None:
        return None
    inicio, _ = duraciones[acumulado]
    # Año anterior completo + lo que va de este - lo mismo del año pasado.
    previo_anual = next((v for (i, f), v in conocidos.items()
                         if 350 <= (f - i).days <= 380 and abs((inicio - f).days) <= 12), None)
    previo_parcial = next((v for (i, f), v in conocidos.items()
                           if abs((f - i).days - acumulado) <= 12 and abs((fin - f).days - 365) <= 12), None)
    if previo_anual is None or previo_parcial is None:
        return None
    return previo_anual + conocidos[(inicio, fin)] - previo_parcial, fin


def _historia_flujo(datos: dict, etiquetas: tuple) -> list:
    """[(presentado, valor_12m, fin_del_periodo)] en orden de presentación."""
    entradas = []
    for preferencia, etiqueta in enumerate(etiquetas):
        for h in _hechos(datos, "us-gaap", etiqueta):
            if h.get("start") and h.get("filed"):
                entradas.append((pd.Timestamp(h["filed"]), preferencia,
                                 (pd.Timestamp(h["start"]), pd.Timestamp(h["end"])), float(h["val"])))
    entradas.sort(key=lambda e: e[0])
    conocidos, preferencias, salida = {}, {}, []
    for n, (presentado, preferencia, periodo, valor) in enumerate(entradas):
        if preferencia <= preferencias.get(periodo, 99):
            conocidos[periodo], preferencias[periodo] = valor, preferencia
        if n + 1 < len(entradas) and entradas[n + 1][0] == presentado:
            continue
        resultado = _doce_meses(conocidos)
        if resultado:
            salida.append((presentado, *resultado))
    return salida


def _historia_saldo(datos: dict, etiquetas: tuple) -> list:
    entradas = []
    for preferencia, (taxonomia, etiqueta) in enumerate(etiquetas):
        for h in _hechos(datos, taxonomia, etiqueta):
            if h.get("filed"):
                entradas.append((pd.Timestamp(h["filed"]), preferencia, pd.Timestamp(h["end"]), float(h["val"])))
    entradas.sort(key=lambda e: (e[0], e[2], -e[1]))
    mejor, salida = None, []
    for presentado, preferencia, fin, valor in entradas:
        # Manda el periodo más reciente; a igualdad, la etiqueta preferida.
        if mejor is None or fin > mejor[0] or (fin == mejor[0] and preferencia <= mejor[1]):
            mejor = (fin, preferencia)
            salida.append((presentado, valor, fin))
    return salida


def _anuncios(cik: int, desde: pd.Timestamp) -> list:
    """Días en que el mercado conoció cada anuncio de resultados. Después de
    las 16:00 de Nueva York cuenta para la sesión siguiente."""
    envio = _pedir(f"/submissions/CIK{cik:010d}.json")["filings"]
    bloques = [envio["recent"]]
    for archivo in envio.get("files", []):
        if pd.Timestamp(archivo["filingTo"]) >= desde:
            bloques.append(_pedir(f"/submissions/{archivo['name']}"))
    dias = []
    for bloque in bloques:
        for forma, incisos, aceptado in zip(bloque["form"], bloque["items"], bloque["acceptanceDateTime"]):
            if forma == "8-K" and "2.02" in (incisos or ""):
                local = pd.Timestamp(aceptado).tz_convert("America/New_York")
                dia = local.tz_localize(None).normalize()
                dias.append(dia + pd.offsets.BDay(1) if local.hour >= 16 else dia)
    return sorted(set(dias))


def serie_point_in_time(historia: list, dias: pd.DatetimeIndex, factor=None) -> pd.Series:
    """historia: [(presentado, valor, fin_del_periodo)]. El valor aplica desde
    el día hábil siguiente a su presentación."""
    vacia = pd.Series(index=dias, dtype=float)
    if not historia:
        return vacia
    tabla = pd.DataFrame(historia, columns=["presentado", "valor", "fin"])
    tabla["desde"] = (tabla["presentado"] + pd.offsets.BDay(1)).astype("datetime64[ns]")
    if factor is not None:
        tabla["valor"] = [v * factor(f) for v, f in zip(tabla["valor"], tabla["fin"])]
    tabla = tabla.sort_values("desde", kind="stable").drop_duplicates("desde", keep="last")
    unidos = pd.merge_asof(pd.DataFrame({"dia": dias}), tabla, left_on="dia", right_on="desde", direction="backward")
    valores = unidos["valor"].where(unidos["dia"] - unidos["fin"] <= VIGENCIA)
    return pd.Series(valores.to_numpy(), index=dias)


def factor_de_splits(splits: pd.Series | None):
    """Yahoo ajusta los precios por todos los splits; las acciones reportadas
    no. Multiplicar por los splits posteriores al periodo las deja en la misma
    unidad que el precio (capitalización = precios * acciones)."""
    if splits is None or len(splits) == 0:
        return None
    fechas = pd.DatetimeIndex(splits.index).tz_localize(None).normalize()
    razones = splits.to_numpy(dtype=float)
    return lambda fin: float(razones[(fechas > fin) & (razones > 0)].prod())


def _de_un_ticker(ticker: str, campos: list, dias: pd.DatetimeIndex, splits_de) -> dict:
    cik = CIK.get(ticker.upper().replace(".", "-"))
    if cik is None:
        return {}
    salida = {}
    if "publicacion_resultados" in campos:
        conocidos = _anuncios(cik, dias[0])
        marcas = pd.Series(0.0, index=dias)
        for dia in conocidos:
            i = dias.searchsorted(dia)
            if i < len(dias) and dia >= dias[0]:
                marcas.iloc[i] = 1.0
        # Antes del primer anuncio registrado no hay dato: NaN, no "no hubo".
        salida["publicacion_resultados"] = marcas.where(dias >= conocidos[0]) if conocidos else marcas * float("nan")
    contables = [c for c in campos if c != "publicacion_resultados"]
    if contables:
        datos = _pedir(f"/api/xbrl/companyfacts/CIK{cik:010d}.json")
        for campo in contables:
            if campo in FLUJOS:
                salida[campo] = serie_point_in_time(_historia_flujo(datos, FLUJOS[campo]), dias)
            else:
                factor = factor_de_splits(splits_de(ticker)) if campo == "acciones" else None
                salida[campo] = serie_point_in_time(_historia_saldo(datos, SALDOS[campo]), dias, factor)
    return salida


def _splits_yahoo(ticker: str):
    import yfinance as yf
    return yf.Ticker(ticker).splits


def construir_fundamentales(campos: list, precios: pd.DataFrame, splits_de=_splits_yahoo) -> dict:
    """{campo: DataFrame con el mismo index y columnas que `precios`}. Lanza
    ValueError si no hay nada que entregar: un backtest sin sus datos no mide
    la hipótesis."""
    campos = [c for c in (campos or []) if c in CAMPOS]
    if not campos:
        return {}
    tickers = [str(t) for t in precios.columns]
    if len(tickers) > MAXIMO_TICKERS:
        raise ValueError(f"los fundamentales admiten hasta {MAXIMO_TICKERS} activos y el diseño pide {len(tickers)}")
    dias = pd.DatetimeIndex(precios.index).tz_localize(None).normalize().astype("datetime64[ns]")

    if dias.has_duplicates:
        raise ValueError("los fundamentales solo se usan con barras diarias o más largas")

    def uno(ticker):
        try:
            return _de_un_ticker(ticker, campos, dias, splits_de)
        except Exception:
            return {}

    with ThreadPoolExecutor(max_workers=6) as grupo:
        por_ticker = dict(zip(precios.columns, grupo.map(uno, tickers)))
    con_datos = sum(1 for d in por_ticker.values() if any(s.notna().any() for s in d.values()))
    if con_datos < max(1, len(tickers) // 2):
        raise ValueError(f"la SEC solo dio fundamentales de {con_datos} de {len(tickers)} activos "
                         "(solo hay para acciones del S&P 500, 400 y 600)")
    salida = {}
    for campo in campos:
        columnas = {
            t: (d[campo].to_numpy() if campo in d else float("nan")) for t, d in por_ticker.items()
        }
        salida[campo] = pd.DataFrame(columnas, index=precios.index, columns=precios.columns, dtype=float)
    return salida
