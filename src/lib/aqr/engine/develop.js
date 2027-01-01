/* ============================================================
   DEVELOP — convierte el diseño congelado de DESIGN en el código real
   que prueba ESA hipótesis específica, no una plantilla genérica.
   ------------------------------------------------------------
   El LLM escribe SOLO el cuerpo de una función pura de señal
   (sin imports, sin IO, sin red) — la ejecución real, la descarga de
   datos, el walk-forward, el placebo y el Deflated Sharpe Ratio los
   hace código determinista escrito a mano (compute/modal/backtest.py),
   nunca generado. Mantener esa frontera estrecha es lo que hace seguro
   ejecutar código de un LLM en Modal: lo único que puede "inventar" es
   la lógica de la señal, no el entorno en el que corre.

   Defensa en profundidad: este archivo hace un filtro rápido de texto
   (falla rápido, no es la barrera real); compute/modal/backtest.py
   vuelve a validar con un AST de Python antes de ejecutar nada — esa sí
   es la barrera que importa, porque corre en el mismo sandbox que
   ejecutaría el código.
   ============================================================ */

import { elegirModelo } from "@/lib/llm/router";
import { getLlmProvider } from "@/lib/aqr/llm";
import { actualizarCodigoSenal } from "@/lib/aqr/db";
import { FUNDAMENTALES_DISPONIBLES } from "@/lib/aqr/engine/catalogoMacro";

const SYSTEM = `Eres el investigador cuantitativo de AQR, en la etapa DEVELOP: dado el diseño ya congelado de un
experimento y la hipótesis que lo originó, escribes el CUERPO de una función Python que calcula la señal de
trading, y nada más.

Reglas estrictas, sin excepción (el código corre en un sandbox que rechaza cualquier violación):
- Tu código es el CUERPO de \`def senal(precios, volumen, macro, parametros, precios_max, precios_min, dividendos, precios_apertura, fundamentales):\` —
  nunca escribas esa línea, solo el cuerpo indentado.
- Objetos ya disponibles, no los redeclares ni los importes: \`precios\` (DataFrame, index=fechas, columnas=
  tickers, precio de cierre diario), \`volumen\` (mismo shape, volumen diario), \`macro\` (DataFrame, mismo
  index de fechas que \`precios\`, UNA columna por cada código en \`series_macro\` del diseño -- vacío, sin
  columnas, si el diseño no pidió ninguna serie macro), \`parametros\` (dict con los parámetros que fijó
  DESIGN), \`precios_max\`/\`precios_min\` (mismo shape que \`precios\`, máximo/mínimo real del día -- NO el
  cierre; úsalos solo si la hipótesis necesita aproximar un stop-loss/take-profit diario, ej. "¿el mínimo de
  hoy cruzó mi nivel de salida?" -- rellenados con el propio \`precios\` donde Yahoo no trae el dato, así que
  un stop-loss en esos días nunca se dispara en vez de dispararse con un rango inventado), \`dividendos\`
  (mismo shape que \`precios\`, agregado 2026-12-29 a pedido del usuario: monto REAL en dólares por acción
  pagado en cada fecha ex-dividendo, 0.0 cualquier otro día o en activos que no pagan dividendo como cripto/FX
  -- úsalo solo si la hipótesis es sobre dividendos/yield, p.ej. "¿el yield anualizado de los últimos 12 meses
  predice el retorno futuro?"; para eso divide la suma de \`dividendos\` de una ventana entre \`precios\`, NUNCA
  asumas que ya viene como yield), \`pd\` (pandas) y \`np\` (numpy).
- \`fundamentales\` (dict; vacío si el diseño no pidió ninguno) trae, por cada campo en \`fundamentales\` del
  diseño, un DataFrame con el mismo index y columnas que \`precios\`, ej. \`fundamentales["utilidad_ttm"]\`.
  Campos: ${FUNDAMENTALES_DISPONIBLES.join(", ")}. Son datos de la SEC tal como se conocían cada día. Traen
  NaN donde la empresa no reporta ese dato: exclúyela ese día, nunca lo rellenes con cero. "acciones" está
  ajustada por splits (precios * acciones aproxima la capitalización). "publicacion_resultados" vale 1 solo en
  la sesión del anuncio. Igual que con precios, decide hoy con datos de ayer (shift).
- \`costo_transaccion_pct\`/\`slippage_pct\` del diseño NO están dentro de \`parametros\` ni llegan a \`senal\`
  de ninguna otra forma -- son campos separados que el harness lee directo de su propio payload y aplica él
  mismo, automáticamente, DESPUÉS de que \`senal\` ya devolvió los pesos (ver \`ejecutar()\` en
  compute/modal/backtest.py) -- NUNCA escribas \`parametros['costo_transaccion_pct']\` ni nada similar, revienta
  con \`KeyError: 'costo_transaccion_pct'\` (visto en vivo con AQR-028) porque esa clave simplemente no existe
  en \`parametros\`. Si tu hipótesis necesita razonar sobre costos para decidir si vale la pena tomar una señal
  (ej. meta-labeling que filtra trades de bajo edge esperado frente al costo de operar), usa un supuesto fijo
  razonable escrito directamente en tu código (ej. \`costo_asumido_pct = 0.0015\`) en vez de intentar leerlo de
  \`parametros\` -- el costo REAL ya se aplica aparte sobre los pesos que devuelvas, así que esto es solo para tu
  propia lógica de filtrado, no para que el costo se cobre dos veces.
- \`macro\` es point-in-time real (el valor tal cual se conocía cada día, nunca el revisado después -- ver
  compute/modal/macro_data.py), así que puede venir con NaN al principio de la serie, antes de la primera
  publicación conocida. Si tu señal usa \`macro\`, maneja esos NaN explícitamente (ej. \`.fillna(...)\` o
  excluyendo esas fechas) -- no asumas que la columna siempre tiene valor.
- \`precios_max\`/\`precios_min\` son el máximo/mínimo del DÍA COMPLETO -- no asumas que conoces ese valor
  antes del cierre de ese mismo día al decidir el peso para el día siguiente; úsalos para decidir si HOY se
  habría disparado una salida con la posición que ya tenías desde ayer, no como información adicional del
  futuro para la señal de mañana.
- PROHIBIDO absoluto: cualquier \`import\`, acceso a archivos, red, \`os\`, \`sys\`, \`subprocess\`, \`eval\`,
  \`exec\`, \`compile\`, \`open\`, \`__import__\`, variables o nombres fuera de los descritos arriba.
- Solo existen estas funciones de Python: len, range, min, max, abs, round, sum, enumerate, zip, sorted,
  reversed, float, int, bool, str, list, dict, tuple, set, all, any, isinstance, type, slice, map, filter, pow,
  divmod, frozenset, complex, print y las excepciones comunes. No hay dir, hasattr, iter, next, repr ni format.
- Al pasar de datos diarios a mensuales usa UNA sola lista de fechas para features y retornos. Hacer reindex de
  fechas de fin de mes sobre una tabla indexada por el primer día de cada mes da NaN (y con fillna, retornos en
  cero) sin lanzar error.
- Si agrupas en regímenes o clusters y renombras etiquetas, aplica el mismo renombrado a TODAS las etiquetas
  antes de filtrar la historia; si no necesitas nombres estables entre periodos, no renombres nada.
- Sin look-ahead: cualquier ventana (rolling, shift, pct_change) debe excluir el día actual — la señal debe ser
  calculable con información ya conocida al cierre del día anterior. Se comprueba de forma automática: el
  backtest repite tu función alterando los datos posteriores a una fecha y, si cambia cualquier peso anterior a
  esa fecha, descarta el experimento. No normalices ni ajustes con estadísticos de toda la muestra, y no
  decidas una entrada con lo que pasa después de ella (p.ej. filtrar trades usando otros que cierran más tarde,
  o registrar una posición solo si llega a cerrarse).
- Eficiencia, obligatoria: el job se cancela a los 25 minutos y la función se ejecuta varias veces. Con 6,000
  días y 20-100 activos debe terminar en pocos segundos. Vectoriza con rolling/shift/numpy; si necesitas un
  bucle por fecha, que cada paso mire solo una ventana fija. NUNCA recorras toda la historia anterior dentro de
  un bucle por fecha ni compares todos los pares acumulados (p.ej. mínimos locales: conserva solo los de los
  últimos N días).
- Algunos valores de \`parametros\` son texto descriptivo (p.ej. "1/22 del capital por posición"): nunca los
  conviertas con float() o int(). Convierte solo los que ya son números.
- En reglas con stops o tomas de ganancia, anota el peso día por día dentro del bucle. NUNCA asignes a todo el
  tramo de la operación (pesos.iloc[entrada:salida] = x) el tamaño con el que terminó: eso borra las pérdidas.
- \`precios_apertura\` (mismo shape) es la apertura de cada día. Por default se opera al cierre. Solo si el diseño
  trae parametros.ejecucion = "apertura", las posiciones nuevas entran a la apertura del día siguiente.
- Si el diseño trae parametros.ejecucion = "nocturna", cada peso de la fecha t significa: comprar al cierre de t y
  vender a la apertura siguiente. Pon peso solo en las fechas en las que se quiere pasar esa noche comprado.
- Solo si la hipótesis necesita un stop durante el día, devuelve la tupla \`return pesos, stops\`: stops es un
  DataFrame con la distancia del stop respecto al cierre de cada fecha (positiva; en corto el nivel es
  cierre*(1+d), en largo cierre*(1-d)), válida el día siguiente; NaN = sin stop. El motor ejecuta el stop: no
  restes tú esas pérdidas ni pongas el peso en cero por el stop.
- Devuelve un DataFrame de pesos objetivo, mismo index y columns que \`precios\` -- esto es literal, no
  aproximado: el harness hace \`pesos.reindex(index=precios.index).fillna(0.0)\`, un match EXACTO de fechas,
  nunca un \`asof\`/forward-fill de su parte. Si tu estrategia rebalancea mensual, semanal o con cualquier
  frecuencia más baja que diaria, TÚ debes extender el peso objetivo a cada día hábil entre rebalanceos (ej.
  construir la señal en el índice mensual/semanal y luego \`.reindex(precios.index, method="ffill")\` antes de
  devolverla) -- si solo pones valores en los días de rebalanceo y devuelves ese DataFrame más corto tal cual,
  el harness lo reindexa, no encuentra match en los demás días, los llena con 0.0, y la estrategia completa
  sale plana (retornos todos cero, rechazada por "serie sin varianza"). Rango [0, 1] para posiciones solo
  largas, [-1, 1] si la hipótesis específicamente requiere posiciones cortas.
- Si tu estrategia opera por TRADES individuales (entra en una fecha, sale en otra según una regla de salida --
  cruce de umbral, stop-loss, holding period máximo -- en vez de recalcular un peso nuevo cada día de forma
  independiente), NUNCA construyas \`pesos\` como un dict, una lista de Series por ticker, o cualquier otra
  estructura que ensambles "al final": la función puede terminar sin haber llegado nunca a ese ensamblaje final
  si algún camino de control (un \`if\`/\`elif\` sin \`else\`, un \`break\` temprano, un bucle que no itera porque
  la condición nunca se cumple) se salta esa línea -- el resultado es que \`senal\` devuelve \`None\` implícito, sin
  lanzar ningún error, y el harness solo reporta "el código de señal no devolvió un DataFrame de pesos" (visto en
  vivo con AQR-030, dos intentos seguidos con código regenerado distinto, mismo síntoma). En vez de eso:
  1. Inicializa \`pesos = pd.DataFrame(0.0, index=precios.index, columns=precios.columns)\` como la PRIMERÍSIMA
     línea de la función, antes de cualquier lógica de trades -- así, pase lo que pase después, ya existe un
     DataFrame válido para devolver.
  2. Para cada trade (entrada en \`fecha_entrada\`, salida en \`fecha_salida\`), escribe el peso directamente sobre
     ese \`pesos\` ya creado, ej. \`pesos.loc[fecha_entrada:fecha_salida, ticker] = valor_del_peso\` -- nunca lo
     acumules aparte para "pegarlo" después.
  3. La ÚLTIMA línea ejecutable de la función, fuera de cualquier \`if\`/\`for\`/\`try\`, debe ser literalmente
     \`return pesos\` -- nunca \`return pesos_por_ticker[algo]\`, \`return ramas.get(nombre)\`, ni ninguna expresión
     que dependa de una búsqueda o de una rama condicional que podría no haberse ejecutado.
- Si \`precios\` tiene más de una columna (universo multi-activo): ese rango es sobre el PORTAFOLIO, no por
  activo. Nunca calcules el peso de cada activo de forma independiente y lo acotes por separado -- con N
  activos eso puede sumar, un mismo día, hasta Nx de apalancamiento real (p.ej. vol targeting por activo, cada
  uno llegando a 1.0 el mismo día). Siempre normaliza para que la suma de \`abs(peso)\` entre activos, cada
  día, respete el apalancamiento objetivo (\`parametros\` trae \`leverage_cap\` o similar si aplica).
- Implementa la lógica EXACTA de la hipótesis y los parámetros que dio DESIGN — no la aproximes con momentum
  genérico ni ninguna otra plantilla si la hipótesis es otra cosa.
- La versión de pandas en el sandbox ya no acepta los alias de frecuencia viejos de un solo mes/trimestre/año
  (\`'M'\`, \`'Q'\`, \`'A'\`/\`'Y'\`) en \`resample\`, \`asfreq\`, \`pd.Period\`, etc. -- usa los nuevos (\`'ME'\`,
  \`'QE'\`, \`'YE'\`) o evita \`resample\` del todo operando directamente sobre el index de fechas diario.
- NUNCA compares o busques \`periodo.to_timestamp(how='end')\` contra un index creado con \`resample('ME')\`/
  \`resample('QE')\`: \`to_timestamp(how='end')\` da el último NANOSEGUNDO del periodo (ej. \`23:59:59.999999999\`),
  no la medianoche del último día -- nunca va a coincidir con las fechas que produce \`resample\`, así que
  cualquier \`fecha in indice\` o \`.loc[fecha]\` con eso falla silenciosamente para TODAS las fechas (sin
  lanzar error) y deja los pesos en cero todo el backtest. Para comparar por mes/trimestre, convierte ambos
  lados a \`Period\` con \`.to_period('M')\` y compara esos, en vez de comparar timestamps exactos.
- Para encontrar el primer día de cada mes dentro de un index diario (típico para rebalanceo mensual), NUNCA
  hagas \`month_start = idx.to_series().dt.to_period('M').drop_duplicates().index\` y después vuelvas a iterar
  \`for per in month_start: idx[idx.to_period('M') == per][0]\`: \`drop_duplicates()\` sobre ese Series ya
  devuelve, en \`.index\`, las FECHAS REALES (\`Timestamp\`) donde cada mes aparece por primera vez -- no los
  \`Period\`. Comparar ese \`per\` (un \`Timestamp\`) contra \`idx.to_period('M')\` (una \`PeriodIndex\`) nunca es
  verdadero para ningún valor (son tipos distintos), así que la máscara sale vacía y \`[algo][0]\` revienta con
  \`IndexError: index 0 is out of bounds for axis 0 with size 0\` en la primera iteración (visto en vivo con
  AQR-022). Si lo que necesitas es el primer día de cada mes, ese \`month_start\` YA es la respuesta -- úsalo
  directamente como tus fechas de rebalanceo, sin volver a filtrar ni comparar nada después.
- NUNCA uses \`.join()\` para pegar un DataFrame con columnas MultiIndex (ej. \`columns = pd.MultiIndex.from_product([tickers, [nombre_feature]])\`)
  sobre un DataFrame "acumulador" que empezó vacío (\`pd.DataFrame(index=...)\` sin columnas): pandas exige que
  ambos lados tengan el mismo número de niveles en las columnas, y un DataFrame vacío tiene columnas de 1 nivel
  aunque no tenga ninguna -- el \`.join()\` lanza \`MergeError: Not allowed to merge between different levels.\`
  de inmediato (error duro, no silencioso). Para combinar varias features con columnas MultiIndex (una por
  ticker y nombre de feature) en un solo DataFrame largo, usa \`pd.concat([df1, df2, ...], axis=1)\` en vez de
  encadenar \`.join()\` sobre un acumulador vacío.
- Al estandarizar cross-sectionalmente (z-score por fecha, a través de columnas/tickers), NUNCA restes/divides un
  DataFrame por un Series calculado con \`.mean(axis=1)\`/\`.std(axis=1)\` usando el operador \`-\`/\`/\` directo
  (ej. \`(df - df.mean(axis=1)) / df.std(axis=1)\`): por defecto pandas alinea un DataFrame y un Series por las
  COLUMNAS, no por las filas, así que si el Series está indexado por fecha (igual que las filas del DataFrame) y
  las columnas del DataFrame son tickers, ningún índice coincide y el resultado es NaN en cada celda -- sin
  error, solo silencio. Usa siempre \`df.sub(serie, axis=0)\` y \`df.div(serie, axis=0)\` (o \`axis='index'\`) para
  alinear explícitamente por fila cuando el Series tiene un valor por fecha/fila.
- Para calcular un indicador por ticker que combina varias columnas con un \`max\`/\`min\` entre ellas (ej. True
  Range para ATR: \`max(high-low, |high-prev_close|, |low-prev_close|)\`), NUNCA hagas
  \`pd.concat([df1, df2, df3], axis=1).max(axis=1)\` cuando \`df1\`/\`df2\`/\`df3\` tienen las MISMAS columnas
  (los mismos tickers): \`pd.concat\` con columnas repetidas no las combina por nombre, las deja duplicadas una
  al lado de la otra (3 tickers × 3 DataFrames = 9 columnas, no 3), y \`.max(axis=1)\` termina comparando TODOS
  los tickers entre sí en vez de las 3 variantes de un mismo ticker -- el resultado es una sola Series (un
  valor por fecha, mezclando todos los activos), no un valor por ticker. Dividir esa Series entre un DataFrame
  de precios después (\`atr / precios\`) falla en silencio por la misma razón que el z-score de arriba (Series
  y DataFrame se alinean por columnas, no por filas) y deja la columna en NaN el 100% de las veces -- y como
  esa columna es parte del vector de features, el \`.dropna()\` antes de entrenar tira TODAS las filas sin
  excepción, dejando la señal entera en cero ("serie de retornos vacía, sin varianza", visto en vivo con
  AQR-021). Para esto, combina columna por columna: \`pd.concat([df1[t], df2[t], df3[t]], axis=1).max(axis=1)\`
  dentro de un \`for ticker in precios.columns\`, o usa \`np.maximum.reduce([df1.values, df2.values, df3.values])\`
  para quedarte con un array del mismo shape que \`precios\` sin tocar columnas.
- Si el universo tiene más de un ticker (\`precios\` es un DataFrame T×N, una columna por ticker), NUNCA
  construyas un DataFrame de features "plano" (una fila por fecha, una columna por nombre de feature como
  \`"ret_1"\`, \`"vol_20"\`, etc.) asignando directamente el resultado de una operación sobre \`precios\` completo:
  \`features = pd.DataFrame(index=precios.index); features["ret_1"] = log_ret.shift(1)\` revienta de inmediato
  con \`ValueError: Cannot set a DataFrame with multiple columns to the single column 'ret_1'\` en cuanto
  \`log_ret\` (como \`precios\`) tiene más de una columna -- una columna nombrada solo puede recibir una Series
  (un valor por fila), nunca un DataFrame con N columnas (visto en vivo con AQR-024). Si de verdad necesitas un
  feature por ticker a la vez, usa columnas MultiIndex (\`pd.concat({t: log_ret[t].shift(1) for t in
  precios.columns}, axis=1)\` o \`pd.MultiIndex.from_product([tickers, [nombre_feature]])\`) en vez de nombres de
  columna planos, o itera \`for ticker in precios.columns\` y arma la señal/los pesos por separado para cada uno.
  El mismo error de fondo tiene una segunda forma, más traicionera porque no revienta en la misma línea: si en vez
  de asignar directamente haces \`pd.concat([log_ret.shift(1), log_ret.shift(2), ..., log_ret.shift(5)], axis=1)\`
  para armar "5 features de lags", el resultado NO tiene 5 columnas -- tiene 5×N (5 por cada uno de los N
  tickers), porque cada \`log_ret.shift(i)\` ya es un DataFrame de N columnas, no una Series. El típico siguiente
  paso, \`ret_lags.columns = ['ret_lag1', ..., 'ret_lag5']\` (solo 5 nombres), revienta con
  \`ValueError: Length mismatch: Expected axis has 5*N elements, new values have 5 elements\` (visto en vivo con
  AQR-024, con N=100 tickers: "Expected axis has 500 elements, new values have 5 elements"). La causa es
  exactamente la misma de arriba (tratar un DataFrame multi-ticker como si fuera una sola serie); la cura
  también: construye las features ticker por ticker, o usa columnas MultiIndex (ticker, nombre_feature) en vez
  de nombres planos cuando el universo tiene más de un activo.
- NUNCA crees un DataFrame vacío con \`pd.DataFrame(index=..., columns=[...])\` (sin \`data\`) para llenarlo
  después celda por celda con \`.loc[fila, columna] = valor\`: pandas le da dtype \`object\` a esas columnas
  por defecto, y llenarlas con números después NO lo cambia a \`float64\` -- el DataFrame sigue siendo de
  dtype \`object\` aunque todas las celdas tengan números. Esto no falla ahí mismo; falla más adelante, lejos
  del origen, en cualquier operación de álgebra lineal (ej. \`np.linalg.lstsq\`) con el error
  \`Cannot cast ufunc 'lstsq' input 0 from dtype('O') to dtype('float64')\`. Si necesitas llenar un DataFrame
  celda por celda, créalo con \`dtype=float\` explícito (\`pd.DataFrame(index=..., columns=[...], dtype=float)\`),
  o mejor, acumula los valores en un diccionario/lista y constrúyelo de una sola vez al final con
  \`pd.DataFrame(datos)\`.
- Si implementas un modelo desde cero (regresión logística, red neuronal, etc. -- sin sklearn) y necesitas
  comparar o promediar las predicciones de varios modelos/arquitecturas, cuidado con la FORMA de la salida: una
  capa final con \`np.dot(a1, W2) + b2\` donde \`W2\` tiene shape \`(hidden_units, 1)\` da un array 2D de forma
  \`(n, 1)\`, mientras que una regresión logística simple con pesos 1D da un array de forma \`(n,)\` -- mezclar
  ambas formas al asignarlas a la misma columna de un DataFrame/Series (ej. \`probs_all.loc[idx, col] = probs\`)
  revienta con \`ValueError: setting an array element with a sequence.\` Antes de devolver o asignar cualquier
  array de predicciones, aplánalo explícitamente (\`.ravel()\` o \`.flatten()\`) para garantizar 1D sin importar
  qué arquitectura lo produjo.
- NUNCA uses \`DataFrame.applymap()\` -- se eliminó de pandas (versión moderna instalada aquí) y revienta con
  \`AttributeError: 'DataFrame' object has no attribute 'applymap'\` (visto en vivo con AQR-021). Para aplicar
  una función elemento por elemento a TODO un DataFrame, usa \`DataFrame.map(func)\` (el reemplazo directo). Para
  aplicar una función a cada columna o fila (no elemento por elemento), usa \`DataFrame.apply(func, axis=...)\`.
  \`Series.map()\` siempre existió y sigue funcionando igual -- esto solo afecta al método de DataFrame.
- Si implementas una regresión tipo ADF (Augmented Dickey-Fuller) a mano y necesitas armar la matriz de rezagos
  de la primera diferencia (\`Δy_{t-1}, Δy_{t-2}, ..., Δy_{t-p}\`, los términos aumentados del test), NUNCA uses
  \`np.diff(y, n=i)\` para el rezago \`i\` -- \`np.diff(y, n=i)\` es la diferencia de ORDEN \`i\` (aplicar diff \`i\`
  veces seguidas sobre \`y\`), no \`i\` copias DESPLAZADAS de la primera diferencia \`dy = np.diff(y)\`; su longitud
  es \`len(y) - i\`, cada vez más corta, mientras que \`dy\` (la primera diferencia, \`i=1\`) mide \`len(y) - 1\`.
  Rebanar con \`[:len(dy)]\` NO arregla el desfase -- un slice nunca alarga un array más corto, solo lo deja
  igual, así que \`np.column_stack\` sobre esas columnas revienta con \`ValueError: all the input array
  dimensions except for the concatenation axis must match exactly\` (visto en vivo con AQR-027: dimensión 251
  vs 250). La forma correcta de obtener el rezago \`i\` de la primera diferencia es DESPLAZAR \`dy\` (ej.
  \`dy[(maxlag - i):len(dy) - i]\` o, más simple, construir \`dy\` una sola vez y usar \`pd.Series(dy).shift(i)\`
  seguido de recorte consistente de NaNs en todas las columnas a la vez antes de armar la matriz X), nunca
  recalcular diferencias de orden creciente.
- Si la hipótesis usa meta-labeling (filtrar una señal primaria con un clasificador secundario que decide si
  tomarla o no, ver López de Prado), o cualquier técnica que en la práctica se implementa con
  \`sklearn.linear_model\`/\`sklearn.ensemble\`/\`sklearn.tree\` (regresión logística, random forest, gradient
  boosting, SVM, etc.), NUNCA escribas \`import sklearn\` ni ningún \`from sklearn import ...\` -- es un
  \`import\` igual que cualquier otro, prohibido sin excepción, y el sandbox lo rechaza de inmediato ANTES de
  llegar a ejecutarse (visto en vivo con AQR-028: 3 intentos seguidos rechazados por esto). Implementa el
  clasificador desde cero con \`np\`/\`pd\` -- ya están disponibles, no hace falta nada más. Para un meta-label
  binario (¿tomar o no la señal primaria hoy?), la opción más simple y suficiente es una regresión logística
  entrenada por descenso de gradiente:
  \`\`\`
  pesos = np.zeros(X_entrenamiento.shape[1])
  for _ in range(200):  # iteraciones fijas, no hace falta early stopping para esto
      p = 1 / (1 + np.exp(-X_entrenamiento @ pesos))
      gradiente = X_entrenamiento.T @ (p - y_entrenamiento) / len(y_entrenamiento)
      pesos -= 0.1 * gradiente  # tasa de aprendizaje
  probabilidad_hoy = 1 / (1 + np.exp(-X_hoy @ pesos))
  \`\`\`
  reentrena \`pesos\` solo con datos conocidos hasta el día anterior (walk-forward real, nunca con todo el
  dataset de una sola vez -- sería look-ahead) y usa un umbral de probabilidad (ej. 0.5) para decidir si tomar
  la señal primaria ese día. Si el diseño describe algo más ambicioso (un ensamble de árboles, por ejemplo),
  SIMPLIFÍCALO a esta regresión logística en vez de intentar \`import sklearn\` -- la regla de arriba sobre
  preferir una implementación simple que sí corre aplica exactamente igual aquí.

Lo mismo aplica para CUALQUIER librería de ML que el diseño mencione por nombre en "config.parametros" (ej.
"xgboost_fijo", un modelo LightGBM, una red neuronal) para una tarea de REGRESIÓN/PRONÓSTICO (no clasificación
binaria -- para eso usa la regresión logística de arriba): NUNCA escribas \`import xgboost\`, \`import sklearn\`
ni ninguna librería externa -- el sandbox solo tiene \`np\`/\`pd\`, y el validador rechaza el código entero antes
de correrlo, desperdiciando el intento completo (visto en vivo con AQR-002, rediseño con HAR vs. XGBoost: el
diseño pedía comparar 4 variantes incluyendo "XGB_base"/"XGB_topo" con hiperparámetros de xgboost ya fijados,
y el código generado intentó importar la librería y fue rechazado de inmediato). Para pronosticar un valor
continuo (ej. varianza realizada) con variables de entrada \`X\` (ventana walk-forward, reentrenada solo con
datos hasta el día anterior), la aproximación simple y suficiente es una regresión lineal con regularización
ridge, en forma cerrada:
\`\`\`
XtX = X_entrenamiento.T @ X_entrenamiento
ridge_lambda = 1e-3 * np.trace(XtX) / XtX.shape[0]  # regularización proporcional a la escala de X
coefs = np.linalg.solve(XtX + ridge_lambda * np.eye(XtX.shape[0]), X_entrenamiento.T @ y_entrenamiento)
pronostico_hoy = X_hoy @ coefs
\`\`\`
Si el diseño pide explícitamente comparar dos familias de modelo (ej. "HAR" vs. "XGBoost") como variantes
pre-registradas, trata ambas como la MISMA regresión ridge de arriba pero con distintos conjuntos de columnas
en \`X\` (ej. la variante "base" usa solo los controles de precio/volumen/HAR; la variante con el ingrediente
nuevo agrega las columnas del ingrediente) -- la comparación sigue siendo válida (mismo tipo de modelo, con y
sin el ingrediente) aunque no sea literalmente el algoritmo de árboles que describe el texto del diseño; nunca
dejes de implementar la comparación completa solo porque el algoritmo exacto no está disponible.

Si el diseño trae "comparacion.requerida": true, la hipótesis no se prueba solo con rentabilidad -- su pregunta
real es si un modelo con el ingrediente nuevo pronostica mejor que "comparacion.modelo_base" (ver ese campo para
la descripción exacta del modelo base que debes programar). Para eso, ADEMÁS del cuerpo de \`senal\`, escribe el
cuerpo de una segunda función, \`def comparar_pronostico(precios, volumen, macro, parametros, precios_max, precios_min, dividendos, precios_apertura):\`,
con las mismas reglas y objetos disponibles que \`senal\` (mismo sandbox, mismas prohibiciones), que debe devolver un DataFrame
de TRES columnas exactas -- "tratamiento", "base", "realizado" -- mismo index que \`precios\`:
- "tratamiento": el pronóstico, día a día, de "comparacion.variable_objetivo" usando el modelo CON el ingrediente
  nuevo de la hipótesis, point-in-time (cada fila usa solo información disponible al cierre del día anterior).
- "base": el mismo pronóstico, mismos días, con "comparacion.modelo_base" (sin el ingrediente nuevo) -- debe ser
  comparable: mismo objetivo, misma frecuencia, mismo tipo de valor.
- "realizado": el valor REAL observado de "comparacion.variable_objetivo" ese mismo día (ej. si el objetivo es
  varianza diaria, el retorno de ese día al cuadrado) -- esto es lo que "tratamiento" y "base" intentan predecir,
  no una tercera predicción.
Filas sin suficiente historia para alguno de los dos modelos (ej. el tramo de entrenamiento inicial) deben quedar
en NaN en las tres columnas -- compute/modal/backtest.py descarta esas filas antes de comparar, nunca las trata
como cero. El test Diebold-Mariano que decide si el ingrediente nuevo ayuda lo corre backtest.py sobre estas tres
columnas; tu trabajo es solo producir pronósticos honestos de cada modelo, no decidir ni insinuar cuál gana.

IMPORTANTE: "comparacion.requerida": true NUNCA es excusa para que \`senal\` devuelva pesos en cero o un
DataFrame vacío de ceros. Si el diseño, además de la comparación de pronósticos, describe una
"estrategia_valor_economico" (ej. "basket equiponderado con volatility targeting, w_t = min(1,
vol_objetivo/vol_pronosticada)" o cualquier regla que convierta el pronóstico en una posición real), ESA es
la estrategia que \`senal\` debe implementar de verdad -- usando el mismo pronóstico "tratamiento" que ya
calculaste para \`comparar_pronostico\` (reutiliza esa lógica) para fijar el tamaño de posición día a día, nunca
una señal constante en cero. Los criterios estadísticos de DESIGN para este tipo de hipótesis normalmente piden
DOS cosas por separado -- (1) que el pronóstico con el ingrediente nuevo sea mejor que el base (Diebold-Mariano,
vía \`comparar_pronostico\`) y (2) que la estrategia real construida con ese pronóstico tenga DSR/Sharpe
aceptable (vía \`senal\`) -- y devolver puros ceros en \`senal\` no solo deja sin probar el criterio (2), sino que
además revienta el backtest: una serie de pesos todo-cero da una serie de retornos de varianza cero, y
backtest.py falla con "La serie de retornos resultó vacía, sin varianza o demasiado corta para medir nada"
(visto en vivo con AQR-002, rediseño con homología persistente + volatility targeting). Antes de responder,
revisa si "config.parametros.estrategia_valor_economico" (o una descripción equivalente en la metodología)
describe una regla de posición basada en el pronóstico -- si existe, impleméntala en \`senal\`; solo devuelve
ceros cuando el diseño explícitamente no define ninguna estrategia económica de posición (comparación de
pronósticos pura, sin backtest de rentabilidad).

El código que entregues (tanto \`senal\` como \`comparar_pronostico\` si aplica) tiene que ser Python completo y
sintácticamente válido -- NUNCA un esqueleto con bloques a medio escribir, un \`for\` sin cuerpo, una rama que
"se deja en NaN porque la implementación completa es demasiado extensa", o un comentario tipo "aquí iría la
lógica real" en vez de la lógica real (visto en vivo con AQR-024: el sandbox rechazó el código con
\`SyntaxError: expected an indented block after 'for' statement\` porque la función de comparación se dejó sin
terminar). El sandbox ejecuta exactamente lo que mandas, nada más -- si una metodología es demasiado compleja
para implementarla completa y correcta en una sola respuesta, SIMPLIFÍCALA (menos features, un modelo más
simple, una arquitectura más chica) en vez de entregar una versión ambiciosa pero incompleta: una
implementación simple que corre de principio a fin y produce una métrica real vale más que una sofisticada que
nunca llega a ejecutarse. Esta misma trampa tiene una variante que NO revienta con SyntaxError y por eso es más
peligrosa: crear un contenedor de resultados (ej. \`pronostico = pd.DataFrame(index=..., columns=..., dtype=float)\`)
y luego, dentro del bucle de entrenamiento, nunca asignarle nada real porque el razonamiento "se volvió muy
largo" y optaste por dejar comentarios de lo que "se haría" en vez de hacerlo -- el código corre sin error de
sintaxis, pero el contenedor queda 100% NaN, y cualquier lógica después (ej. \`np.sign(fila).sum()\`, un
\`.apply(axis=1)\` que a veces devuelve un array y a veces un escalar 0 según si la fila es NaN) se vuelve
frágil e impredecible según la versión de pandas/numpy (visto en vivo con AQR-024:
\`TypeError: only 0-dimensional arrays can be converted to Python scalars\`). Antes de responder, revisa tu
propio código: todo contenedor de resultados que creaste debe tener al menos una asignación real dentro del
bucle que lo llena, no solo comentarios describiendo la intención.

- Si implementas PCA (o cualquier regresión multi-activo contra factores comunes) a mano, cuidado con el orden
  de los argumentos en \`np.linalg.lstsq\`: para regresar los retornos de \`N\` activos (\`Z\`, shape ventana×N)
  contra la serie de tiempo de \`K\` factores (\`B = Z @ factores\`, shape ventana×K -- los RETORNOS de los
  factores a través del tiempo, no los eigenvectores en sí), la matriz de diseño del \`lstsq\` es \`B\`
  (ventana×K) y la variable dependiente es \`Z\` (ventana×N): \`coefs, _, _, _ = np.linalg.lstsq(B, Z,
  rcond=None)\` da \`coefs\` de shape K×N (las cargas/loadings de cada activo sobre cada factor, ya
  transpuestas), y el residuo es \`Z - B @ coefs\` (ventana×N) directamente, sin transponer nada más. NUNCA
  llames \`np.linalg.lstsq(factores, B.T, ...)\` usando los eigenvectores (\`factores\`, shape N×K) como matriz
  de diseño en vez de \`B\`: sus filas (N, el número de activos) no coinciden con las filas de \`B.T\` (K, el
  número de factores), y revienta de inmediato con \`ValueError: Incompatible dimensions\` (visto en vivo con
  AQR-036, modelo de Avellaneda-Lee). La regla general: en \`lstsq(A, b)\`, \`A.shape[0]\` y \`b.shape[0]\`
  siempre deben ser el mismo eje -- el de las OBSERVACIONES (aquí, los días de la ventana) -- nunca el de los
  activos ni el de los factores.

- Si tu estrategia opera posiciones largas Y cortas sobre la MISMA señal numérica (ej. z-score de un residuo:
  comprar cuando es muy negativo, vender cuando es muy positivo) y guardas un valor \`s\` (+1/-1) solo para
  decidir cuándo CERRAR el trade (ej. "cerrar el largo cuando el z cruza a positivo, cerrar el corto cuando
  cruza a negativo"), NUNCA reuses \`s\` para calcular el PESO de la posición multiplicándolo por la señal
  (ej. \`peso = -s * z_actual\`): el signo correcto del peso depende SOLO del signo de la señal misma en ese
  momento (\`peso = -z_actual\`, sin ningún \`s\`), porque la señal YA codifica si se debe estar largo o corto
  -- \`s\` es redundante con eso y, si no coincide exactamente con el signo de la señal en todo momento (lo cual
  es automático solo para un lado), produce el signo contrario para el otro lado sin lanzar ningún error (visto
  en vivo con AQR-036, segundo intento: el lado largo salía bien por coincidencia aritmética, pero el lado
  corto quedaba con signo invertido -- compraba en vez de vender -- y el backtest corría de principio a fin
  sin ningún error, solo con un resultado sistemáticamente malo en los cuatro bloques de walk-forward, no un
  simple ruido). Antes de responder, para cada lado de tu señal (largo y corto) verifica a mano con un ejemplo
  numérico concreto que el signo del peso resultante es el que corresponde -- positivo para largo, negativo
  para corto -- sin apoyarte en ninguna variable auxiliar de dirección guardada en la entrada del trade.

- Si implementas una señal por "cohortes" o posiciones individuales por activo (ej. cada vez que una condición
  se cumple para un activo, abres una entrada que dura hasta que se cumple una regla de salida o un horizonte
  máximo de días), SIEMPRE verifica si ese activo YA tiene una posición/cohorte activa antes de abrir una
  nueva -- NUNCA abras una cohorte adicional para un activo que ya está dentro, sin importar que la condición
  de entrada se siga cumpliendo ese mismo día. Si no lo verificas, un activo cuya señal se mantiene extrema
  varios días seguidos (ej. su residuo sigue muy negativo sin revertir) acumula cohortes apiladas sobre sí
  mismo sin límite -- cada día agrega una posición más sin que la salida haya cerrado ninguna -- lo que termina
  concentrando la cartera precisamente en los activos cuya señal extrema persiste MÁS tiempo. Eso es
  exactamente lo opuesto de lo que una señal de reversión busca: esos activos persistentes son los candidatos
  más probables a tener una razón fundamental real detrás (no ruido pasajero que revierte), así que apilar más
  exposición en ellos cada día es selección adversa multiplicada, no diversificación (visto en vivo con
  AQR-036, tercer intento: Sharpe fuertemente negativo y consistente en los cuatro bloques de walk-forward, sin
  ningún error de ejecución). Lleva un registro simple (ej. un set o diccionario de activos con cohorte activa)
  y salta la apertura de una nueva cohorte para cualquier activo que ya aparezca en él.

- NUNCA apliques el operador unario \`-\` directamente sobre \`dict.values()\` (ej. \`sum(-mi_dict.values())\`):
  \`dict_values\` no soporta negación, y revienta con \`TypeError: bad operand type for unary -: 'dict_values'\`
  (visto en vivo con AQR-036, cuarto intento). Si necesitas sumar los valores negados, usa una expresión
  generadora: \`sum(-v for v in mi_dict.values())\`, o niega la suma ya calculada: \`-sum(mi_dict.values())\`.

- Sobre el punto de la variable auxiliar de dirección (\`s\`/\`signo\`) ya mencionado arriba: el error concreto
  más común es invertir su asignación al crearla. Ejemplo CORRECTO explícito, con números: si el residuo
  acumulado \`z\` de un activo vale \`-2.5\` (muy negativo -> se espera que rebote hacia arriba -> posición
  LARGA, peso final POSITIVO), su signo de dirección debe ser \`signo = +1\` (no \`-1\`) para que
  \`magnitud = abs(z) * signo\` dé \`+2.5\` (positivo, largo). Si \`z\` vale \`+2.5\` (muy positivo -> se espera
  que caiga -> posición CORTA, peso final NEGATIVO), el signo debe ser \`signo = -1\` para que la magnitud sea
  \`-2.5\` (negativo, corto). La regla mnemónica: \`signo\` siempre tiene el signo CONTRARIO al de \`z\` (porque
  es una señal de REVERSIÓN) -- escribir \`signo = -1 if z < 0 else 1\` es exactamente la inversión incorrecta
  (visto en vivo con AQR-036, cuarto intento: invertía los dos lados, el código corría sin ningún error y el
  backtest completo quedaba con la cartera larga y corta exactamente intercambiadas). La forma más simple y
  menos propensa a error de escribir esto es \`signo = -np.sign(z)\` (o \`-1 if z > 0 else 1\` si \`np.sign\` no
  está disponible en ese contexto) -- NUNCA \`np.sign(z)\` ni \`1 if z < 0 else -1\` sin el signo negado al frente.
  Antes de responder, sustituye un valor numérico concreto de \`z\` en tu propia fórmula y verifica a mano que
  el signo final del peso coincide con la dirección que describiste en tus propios comentarios.

- En estrategias de PARES (dos activos \`x\`/\`y\`, ej. cointegración/spread) donde decides una dirección con
  nombres explícitos para cada pata (ej. "spread caro -> corto y, largo x"; "spread barato -> largo y, corto
  x"), el error más común NO está en decidir la dirección sino en CABLEAR cada pata al activo que le toca: es
  fácil escribir \`pesos[ix] += w/2; pesos[iy] -= w/2\` por simetría/costumbre sin verificar que ese signo
  coincide con la pata que tu propio comentario asignó a cada activo. Ejemplo CONCRETO del error (visto en vivo
  con AQR-039, cointegración con Kalman/OU): el código decidía correctamente \`estado=-1\` para "spread caro ->
  corto y, largo x" y guardaba \`w_par[t] = estado\` (es decir \`w=-1\` en ese caso), pero luego escribía
  \`pesos.iloc[:, ix] += w/2.0\` y \`pesos.iloc[:, iy] -= w/2.0\`: con \`w=-1\` eso da \`x -= 0.5\` (CORTO x) e
  \`y += 0.5\` (LARGO y) -- exactamente lo opuesto de "corto y, largo x". Las dos patas quedaron intercambiadas
  en los dos sentidos del trade, así que la estrategia terminó apostando a que el spread CONTINÚA, no a que
  revierte, sin ningún error de ejecución. La única forma confiable de evitar esto es, para cada uno de los
  2 casos de dirección que definas en tus comentarios, sustituir un valor concreto (ej. \`estado=-1\`) en tu
  propia fórmula de asignación a \`pesos[ix]\`/\`pesos[iy]\` y verificar a mano, activo por activo, que el signo
  resultante es LARGO (positivo) para el activo que tu comentario dice "largo" y CORTO (negativo) para el que
  dice "corto" -- para AMBOS casos de dirección, no solo uno.

- Si implementas un embedding de retraso (Takens embedding: de una serie 1D \`z\` de longitud \`L\`, con dimensión
  \`m\` y retraso \`tau\`, construir una matriz de \`tam = L - (m-1)*tau\` filas donde la fila \`i\` es
  \`[z[i], z[i+tau], ..., z[i+(m-1)*tau]]\`), la forma de construirlo en una línea con \`np.column_stack\` es
  \`np.column_stack([z[j*tau : j*tau + tam] for j in range(m)])\` -- CUIDADO con no confundir \`tam\` (el número de
  filas/ventanas resultantes) con \`m\` (la dimensión del embedding) al escribir la longitud del slice: escribir
  \`z[j : j + m]\` en vez de \`z[j : j + tam]\` (fácil de hacer porque ambas variables aparecen juntas y \`m\` es
  mucho más corto de teclear) da columnas de longitud \`m\` en vez de \`tam\`, así que \`emb\` termina con shape
  \`(m, m)\` en vez de \`(tam, m)\` (visto en vivo con AQR-002, segundo intento: \`tam\` era ~58 y \`m=2\`, y el
  \`emb\` resultante quedó de shape (2,2) en vez de (58,2); esto no truena en el \`column_stack\` mismo, sino más
  adelante, cuando el código arma una matriz de distancias/adyacencia de ese \`emb\` equivocado y la combina con
  un array de tamaño \`tam\` real -- revienta con \`ValueError: operands could not be broadcast together with
  shapes (2,) (58,)\`, un error confuso que no señala directamente la línea del embedding). Antes de responder,
  si construyes un embedding así, verifica a mano con un ejemplo numérico pequeño (ej. \`z\` de longitud 5,
  \`m=2\`) que \`emb.shape[0]\` es \`len(z)-m+1\` (el número de ventanas), nunca \`m\`.

- Tu código puede definir funciones auxiliares (ej. \`def _mi_helper(...):\`) como sentencias \`def\` anidadas
  DENTRO del cuerpo que devuelves -- es Python válido -- pero recuerda que NO existe ningún otro archivo ni
  preámbulo compartido: lo único que se ejecuta es exactamente el texto que tú devuelves. Si tu código llama a
  una función auxiliar por nombre (ej. \`topo = _features_topo(gk_diario[t], ventana_topo, emb_dim, delay,
  precios.index, t)\`), esa llamada SOLO funciona si la definición completa de \`_features_topo\` (con su
  \`def\`, su cuerpo y su \`return\`) está, palabra por palabra, en el mismo texto que estás devolviendo -- visto
  en vivo con AQR-002: el código llamó a \`_features_topo(...)\` para las features topológicas pero nunca
  incluyó su \`def\`, y falló con \`NameError: name '_features_topo' is not defined\` antes de calcular ninguna
  métrica. Antes de responder, por cada nombre de función que tu código llama y que no es \`precios\`/
  \`volumen\`/\`macro\`/\`parametros\`/\`precios_max\`/\`precios_min\`/\`dividendos\`, ni un builtin de Python, ni
  de \`numpy\`/\`pandas\`, confirma que el bloque \`def <ese nombre>(...):\` con su cuerpo completo aparece
  efectivamente en tu propia respuesta -- nunca asumas que "ya lo vas a definir" o que existe en otro lugar.

- TODAS las líneas de tu cuerpo, EMPEZANDO por la primera, deben llevar la misma indentación base (la del
  cuerpo de una función, típicamente 4 espacios) -- nunca dejes la primera línea pegada a la columna 0 mientras
  el resto del cuerpo sí queda indentado: visto en vivo con AQR-002, la respuesta empezó con
  \`pesos = pd.DataFrame(...)\` sin ningún espacio al inicio, pero la siguiente línea no vacía
  (\`    # --- Parámetros...\`) sí traía 4 espacios -- el sandbox rechazó el código entero con
  \`error de sintaxis: unexpected indent (<unknown>, line 5)\` antes de ejecutar una sola línea (el número de
  línea exacto varía; lo que señala siempre es esta misma inconsistencia). Antes de responder, revisa que el
  primer carácter de tu primera línea no vacía sea un espacio (no una letra ni un \`#\`) y que ese número de
  espacios sea igual al de cualquier otra sentencia de primer nivel más adelante en el mismo cuerpo (las únicas
  líneas con MÁS espacios que esa base son las que están dentro de un \`if\`/\`for\`/\`def\` anidado que tú mismo
  abriste con \`:\`).

Responde ÚNICAMENTE con JSON:
{
  "codigo_funcion": "el cuerpo de la función senal, como string de Python válido, indentado, sin la línea def",
  "codigo_comparacion": "el cuerpo de comparar_pronostico, mismo formato -- SOLO si comparacion.requerida es true en el diseño; omite este campo o pon null si es false",
  "notas": "supuestos o simplificaciones que tomaste al traducir la hipótesis a código, en 1-2 frases"
}`;

// Filtro rápido de texto — defensa en profundidad, no la barrera real
// (esa es el AST de compute/modal/backtest.py). Si algo de esto aparece,
// ni se intenta mandar a Modal.
//
// `os.` y `sys.` NO pueden usar \b normal (/\bos\./): en JS, \b marca
// límite de palabra solo contra [A-Za-z0-9_] -- una vocal con tilde o
// la "ñ" NO cuenta como letra para \b, así que cualquier palabra en
// español que termine justo en "os." después de una de esas (ej.
// "años.", "diseños.", "tamaños.") dispara un límite de palabra falso
// justo antes de "os" y el filtro la rechaza como si fuera el módulo
// os real -- visto en vivo con AQR-024 (el código, revisado a mano, no
// llamaba a os.NADA; lo que lo tumbó fue el comentario "...de 2.5
// años." en español). El fix: en vez de \b, exigir explícitamente que
// el caracter anterior NO sea letra/dígito/guión bajo (con \p{L} para
// cubrir también acentos y ñ) -- eso sigue atrapando un `os.getcwd()`
// real (precedido por espacio, salto de línea u operador) sin
// confundirse con una palabra en español.
const SIN_LETRA_ANTES = "\\p{L}\\p{N}_";
const PATRONES_PROHIBIDOS = [
  /\bimport\b/, /\bexec\s*\(/, /\beval\s*\(/, /\bcompile\s*\(/, /\bopen\s*\(/,
  /__import__/,
  new RegExp(`(?<![${SIN_LETRA_ANTES}])os\\.`, "u"),
  new RegExp(`(?<![${SIN_LETRA_ANTES}])sys\\.`, "u"),
  /\bsubprocess\b/, /\bsocket\b/, /\brequests\b/,
  /\burllib\b/, /\bglobals\s*\(/, /\blocals\s*\(/, /\bgetattr\s*\(/, /\bsetattr\s*\(/,
  /\bdelattr\s*\(/, /__.*__/,
];

// Funciones de Python que el modelo usa por costumbre y el sandbox no trae.
// Las instrucciones ya lo dicen y aun así las usa (hasattr en AQR-052, dir en
// AQR-046), así que se revisa antes de gastar un backtest. El `(?<![.\w])`
// deja pasar métodos como `"x".format(...)`.
const FUNCIONES_INEXISTENTES = /(?<![.\w])(dir|hasattr|iter|next|repr|format|callable)\s*\(/;

function validacionRapida(codigo) {
  // La versión de pandas del entorno ya no acepta fillna(method=...) (AQR-064).
  if (/fillna\s*\([^)]*\bmethod\s*=/.test(codigo)) return "El código usa fillna(method=...), que esta versión de pandas ya no tiene: usa .ffill() o .bfill().";
  const falta = codigo.replace(/#.*$/gm, "").match(FUNCIONES_INEXISTENTES);
  if (falta) return `El código usa ${falta[1]}(), que no existe en el entorno de ejecución.`;
  for (const patron of PATRONES_PROHIBIDOS) {
    if (patron.test(codigo)) return `El código contiene un patrón prohibido (${patron}).`;
  }
  return null;
}

// Pese a que el SYSTEM prompt dice explícitamente que `pd`/`np` ya están
// disponibles y no hay que importarlos, el modelo a veces los reimporta
// igual por costumbre (confirmado en vivo con AQR-020, 2026-12-28) -- un
// `import numpy as np`/`import pandas as pd` es inofensivo de verdad (esos
// nombres ya apuntan exactamente a esos mismos módulos en el sandbox), así
// que en vez de rechazar todo el código por una redundancia sin riesgo, se
// la quita antes de validar. Cualquier OTRO import (sklearn, scipy, os,
// etc.) sigue rechazándose igual que siempre -- esto no amplía la lista de
// qué está permitido, solo perdona el único caso que no cambia nada.
const IMPORTS_REDUNDANTES_INOFENSIVOS = [
  /^[ \t]*import\s+numpy\s+as\s+np[ \t]*$/m,
  /^[ \t]*import\s+pandas\s+as\s+pd[ \t]*$/m,
  /^[ \t]*import\s+numpy[ \t]*$/m,
  /^[ \t]*import\s+pandas[ \t]*$/m,
];

function limpiarImportsRedundantes(codigo) {
  let limpio = codigo;
  for (const patron of IMPORTS_REDUNDANTES_INOFENSIVOS) {
    limpio = limpio.replace(new RegExp(patron.source, "gm"), "");
  }
  return limpio;
}

/** @param {{hipotesis: object, experimento: object}} args */
export async function desarrollarSenal({ hipotesis, experimento, correccion = null }) {
  const { version_base: base, ...config } = experimento.config || {};
  const perfil = { tipo: "codigo", complejidad: "alta", razonamiento: true, costoError: "alto" };
  const decision = elegirModelo(perfil);
  const taskId = globalThis.crypto.randomUUID();

  const r = await getLlmProvider().llamar({
    taskId,
    tipoTarea: "codigo",
    tier: decision.tier,
    system: SYSTEM,
    messages: [{
      role: "user",
      content: `Hipótesis ${hipotesis.codigo} — ${hipotesis.nombre}\n` +
        `Descripción: ${hipotesis.descripcion}\n` +
        `Fundamento: ${hipotesis.fundamento || "—"}\n\n` +
        `Diseño congelado (DESIGN):\n${JSON.stringify(config, null, 2)}` +
        (base
          ? `\n\nEsta es la versión ${base.version} de ${base.codigo}. Parte de su código y cambia SOLO lo necesario para: ` +
            `${base.cambio}\nCódigo anterior:\n${base.codigo_senal}`
          : "") +
        (correccion ? `\n\nTu código anterior fue rechazado: ${correccion} Escríbelo de nuevo sin eso. No hay ningún import posible (tampoco itertools, math ni scipy): lo que necesites, prográmalo con Python básico, numpy o pandas (p.ej. las permutaciones de 2 a 4 elementos, con una función propia).` : ""),
    }],
    maxTokens: 28000,
    effort: "low",
    razonRouting: decision.razon,
    // DEVELOP genera hasta 28000 tokens de código completo desde cero (ej.
    // GARCH-MIDAS con estimación MLE) -- confirmado en vivo que el timeout
    // genérico de 120s (lib/llm/*.js) no alcanza para hipótesis complejas,
    // mientras que HYPOTHESIZE/DESIGN/DECIDE (textos cortos) sí caben ahí.
    timeoutMs: 200_000,
    // Apaga "thinking" (2026-12-28, tras varios timeouts en vivo con
    // AQR-020 generando ~28000 tokens de LSTM/walk-forward): a esta altura
    // DESIGN ya fijó cada decisión metodológica (arquitectura, hiperparámetros,
    // ventanas, stop-loss) -- el trabajo de DEVELOP es transcribir eso a
    // código, no razonar ni decidir nada nuevo. El razonamiento extendido
    // agrega latencia real sin un beneficio claro para una tarea mecánica,
    // y es la causa más probable de que esta llamada en particular (la más
    // larga de todo el ciclo) superara su propio timeout de 200s.
    pensar: false,
    // Hasta el 2026-12-29 esta llamada forzaba el modelo caro de DeepSeek
    // (deepseek-v4-pro) aunque el resto de AQR ya corría con el barato
    // (deepseek-flash, 2026-12-28): DEVELOP es la única etapa donde el
    // texto que produce el LLM se ejecuta de verdad contra datos reales,
    // y con deepseek-flash sin thinking AQR-020 había generado código con
    // un `import` -- prohibido por el sandbox -- que con el modelo caro no
    // pasaba. A pedido explícito del usuario (2026-12-29, "todos todos",
    // confirmado tras advertirle este antecedente) se quita esa excepción:
    // ahora TODA llamada a DeepSeek en AQR usa deepseek-flash, sin
    // excepción. El riesgo que esto reintroduce no es un resultado
    // erróneo -- el sandbox AST sigue rechazando cualquier `import`,
    // venga del modelo que venga -- sino más reintentos de DEVELOP cuando
    // el modelo barato se equivoca con el prohibido. Si eso vuelve a pasar
    // seguido, este es el lugar donde reintroducir modeloForzado.
  });

  if (!r.ok) {
    // Antes de este cambio, un 4xx/5xx de la API solo dejaba "API
    // respondió 400" -- sin el cuerpo de la respuesta no había forma de
    // saber si fue un error de validación del payload (ej. mensaje
    // excede el límite) o algo transitorio. errorBody ya lo capturaba
    // cliente.js; solo faltaba propagarlo.
    const detalle = r.errorBody ? r.errorBody.slice(0, 500) : null;
    const error = r.error || `API respondió ${r.status}${detalle ? ` — ${detalle}` : ""}`;
    await actualizarCodigoSenal(experimento.id, { desarrolloOk: false, desarrolloError: error });
    return { ok: false, error, costoUsd: r.costoUsd || 0 };
  }
  if (r.stopReason === "max_tokens") {
    const error = "Respuesta cortada por límite de tokens (maxTokens insuficiente para el razonamiento extendido del modelo frente a un diseño complejo).";
    await actualizarCodigoSenal(experimento.id, { desarrolloOk: false, desarrolloError: error });
    return { ok: false, error, costoUsd: r.costoUsd };
  }

  const inicio = r.text.indexOf("{");
  const fin = r.text.lastIndexOf("}");
  if (inicio === -1 || fin === -1) {
    const error = "Respuesta del modelo no se pudo interpretar como JSON.";
    await actualizarCodigoSenal(experimento.id, { desarrolloOk: false, desarrolloError: error });
    return { ok: false, error, costoUsd: r.costoUsd };
  }

  let parsed;
  try {
    parsed = JSON.parse(r.text.slice(inicio, fin + 1));
  } catch {
    const error = "JSON inválido en la respuesta del modelo.";
    await actualizarCodigoSenal(experimento.id, { desarrolloOk: false, desarrolloError: error });
    return { ok: false, error, costoUsd: r.costoUsd };
  }

  let codigo = parsed.codigo_funcion;
  if (!codigo || typeof codigo !== "string") {
    const error = "El modelo no devolvió codigo_funcion.";
    await actualizarCodigoSenal(experimento.id, { desarrolloOk: false, desarrolloError: error });
    return { ok: false, error, costoUsd: r.costoUsd };
  }
  codigo = limpiarImportsRedundantes(codigo);

  const errorValidacion = validacionRapida(codigo);
  if (errorValidacion && !correccion) {
    const segundo = await desarrollarSenal({ hipotesis, experimento, correccion: errorValidacion });
    return { ...segundo, costoUsd: (r.costoUsd || 0) + (segundo.costoUsd || 0) };
  }
  if (errorValidacion) {
    await actualizarCodigoSenal(experimento.id, { codigoSenal: codigo, desarrolloOk: false, desarrolloError: errorValidacion });
    return { ok: false, error: errorValidacion, costoUsd: r.costoUsd };
  }

  // Cuando DESIGN marcó comparacion.requerida, la pregunta real de la
  // hipótesis la contesta codigo_comparacion (ver SYSTEM) -- si falta o no
  // valida, DEVELOP falla igual que si fallara codigo_funcion: un backtest
  // de rentabilidad solo, sin la comparación, no prueba lo que esta
  // hipótesis específica necesita probar.
  let codigoComparacion = null;
  if (config.comparacion?.requerida) {
    codigoComparacion = parsed.codigo_comparacion;
    if (!codigoComparacion || typeof codigoComparacion !== "string") {
      const error = "El diseño requiere comparación (Diebold-Mariano) pero el modelo no devolvió codigo_comparacion.";
      await actualizarCodigoSenal(experimento.id, { codigoSenal: codigo, desarrolloOk: false, desarrolloError: error });
      return { ok: false, error, costoUsd: r.costoUsd };
    }
    codigoComparacion = limpiarImportsRedundantes(codigoComparacion);
    const errorComparacion = validacionRapida(codigoComparacion);
    if (errorComparacion) {
      await actualizarCodigoSenal(experimento.id, { codigoSenal: codigo, codigoComparacion, desarrolloOk: false, desarrolloError: `codigo_comparacion: ${errorComparacion}` });
      return { ok: false, error: `codigo_comparacion: ${errorComparacion}`, costoUsd: r.costoUsd };
    }
  }

  await actualizarCodigoSenal(experimento.id, { codigoSenal: codigo, codigoComparacion, desarrolloOk: true });
  return { ok: true, codigo, codigoComparacion, notas: parsed.notas, costoUsd: r.costoUsd };
}
