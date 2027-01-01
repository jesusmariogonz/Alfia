"""
Posicionamiento en futuros (reporte COT de la CFTC) -- compute/modal/cot_data.py
===================================================================
Serie por mercado: (largos - cortos) de los especuladores ("non-commercial",
reporte legacy de solo futuros) entre el interés abierto. Va de -1 a 1.
API pública y sin clave: https://publicreporting.cftc.gov (dataset 6dca-aqww).

POINT-IN-TIME: el reporte es la foto del martes y se publica el viernes por la
tarde. Aquí un dato solo existe 6 días después de su fecha (el lunes
siguiente), y los atrasos por cierres del gobierno de EE.UU. se respetan. Llegar
tarde solo le quita frescura a la señal; llegar antes sería mirar al futuro.
"""

import json
import urllib.parse
import urllib.request

import pandas as pd

API = "https://publicreporting.cftc.gov/resource/6dca-aqww.json"

# Debe coincidir con lib/aqr/engine/catalogoMacro.js del repo Alfia.
MERCADOS = {
    "COT_SP500": "13874A",
    "COT_NASDAQ100": "209742",
    "COT_RUSSELL2000": "239742",
    "COT_UST10Y": "043602",
    "COT_UST30Y": "020601",
    "COT_GOLD": "088691",
    "COT_SILVER": "084691",
    "COT_COPPER": "085692",
    "COT_WTI": "067651",
    "COT_NATGAS": "023651",
    "COT_EUR": "099741",
    "COT_JPY": "097741",
    "COT_MXN": "095741",
    "COT_VIX": "1170E1",
}

# (primera y última fecha de reporte afectada, cuándo quedó al día el atraso).
# Fechas holgadas a propósito.
CIERRES_GOBIERNO = (
    ("2013-10-01", "2013-10-29", "2013-11-11"),
    ("2018-12-18", "2019-02-26", "2019-03-11"),
    ("2025-09-30", "2025-12-23", "2026-01-30"),
)


def disponible_desde(fechas_reporte: pd.Series) -> pd.Series:
    disponible = fechas_reporte + pd.Timedelta(days=6)
    for inicio, fin, al_dia in CIERRES_GOBIERNO:
        atrasados = (fechas_reporte >= inicio) & (fechas_reporte <= fin)
        disponible = disponible.where(~(atrasados & (disponible < al_dia)), pd.Timestamp(al_dia))
    return disponible


def alinear(reportes: pd.DataFrame, fechas_backtest: pd.DatetimeIndex) -> pd.Series:
    """reportes: columnas fecha (del reporte) y valor. Para cada fecha del
    backtest, el reporte más reciente que ya se había publicado."""
    if reportes.empty:
        return pd.Series(index=fechas_backtest, dtype=float)
    r = reportes.sort_values("fecha").copy()
    r["desde"] = disponible_desde(r["fecha"]).astype("datetime64[ns]")
    # Varios reportes atrasados pueden salir juntos: manda el más nuevo.
    r = r.sort_values(["desde", "fecha"]).drop_duplicates("desde", keep="last")
    dias = pd.DatetimeIndex(fechas_backtest).tz_localize(None).normalize().astype("datetime64[ns]")
    unidos = pd.merge_asof(
        pd.DataFrame({"dia": dias.unique().sort_values()}), r[["desde", "valor"]],
        left_on="dia", right_on="desde", direction="backward",
    ).set_index("dia")["valor"]
    return pd.Series(unidos.reindex(dias).to_numpy(), index=fechas_backtest)


def _descargar(codigo: str) -> pd.DataFrame:
    consulta = urllib.parse.urlencode({
        "cftc_contract_market_code": codigo,
        "$select": "report_date_as_yyyy_mm_dd,noncomm_positions_long_all,noncomm_positions_short_all,open_interest_all",
        "$order": "report_date_as_yyyy_mm_dd",
        "$limit": "50000",
    })
    with urllib.request.urlopen(f"{API}?{consulta}", timeout=60) as resp:
        filas = json.load(resp)
    datos = []
    for f in filas:
        try:
            abierto = float(f["open_interest_all"])
            neto = float(f["noncomm_positions_long_all"]) - float(f["noncomm_positions_short_all"])
            if abierto > 0:
                datos.append({"fecha": pd.Timestamp(f["report_date_as_yyyy_mm_dd"][:10]), "valor": neto / abierto})
        except (KeyError, ValueError):
            continue
    return pd.DataFrame(datos, columns=["fecha", "valor"])


def serie_cot(serie_id: str, fechas_backtest: pd.DatetimeIndex) -> pd.Series:
    return alinear(_descargar(MERCADOS[serie_id]), fechas_backtest)
