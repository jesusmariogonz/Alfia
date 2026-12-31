---
titulo: "AQR: un pipeline autónomo y pre-registrado para probar hipótesis cuantitativas"
tituloOriginal: "AQR: An Autonomous, Pre-Registered Pipeline for Quantitative Hypothesis Testing — A Cross-Sectional Analysis of 35 Experiments"
fecha: "2026-12-29"
autores: "Jesús González Siller"
estado: "preprint"
pdf: "/research/papers/aqr-pipeline-analysis-2026-12.pdf"
fuenteRepo: "https://github.com/jesusmariogonz/aqr-open-research/tree/main/preprints"
resumen: "Análisis transversal de los primeros 35 experimentos que produjo AQR (31 hipótesis, acciones/ETFs/FX/cripto, corridas entre el 26 y el 29 de diciembre de 2026): el test de placebo, no el Sharpe deflactado ni la estabilidad walk-forward, es el que de verdad separa una señal real de un artefacto genérico del periodo de la muestra."
hallazgos:
  - "7 experimentos pasan Sharpe deflactado (DSR≥0.95), dirección esperada y los 4 bloques walk-forward — y los 7 fallan el test de placebo por un margen amplio (MIXED)."
  - "AQR-018: un resultado VALIDATED probaba la afirmación absoluta equivocada; la comparación relativa que sí correspondía a la hipótesis fue REJECTED."
  - "AQR-021, el único pase estadístico limpio del corpus (placebo p=0.0018), se apoyaba en solo 7 operaciones (bajo el mínimo propio de 30) y no sobrevivió su propia confirmación out-of-sample."
  - "Tres hipótesis contrarian/mean-reversion no relacionadas fallan con la misma firma: signo contrario al esperado + rotación alta."
  - "Más complejidad de modelo y universos más amplios correlacionaron con peores resultados, no mejores."
  - "Se documenta un modo de fallo real de código generado por LLM (retorno implícito None en lógica de trade) y el fix a nivel de prompt que lo resolvió."
---

## Qué es este documento

Este es el primer *preprint* formal que produce el proceso de síntesis
semanal de AQR (Autonomous Quant Researcher): no es la bitácora de una
hipótesis individual (eso vive en cada [`strategies/AQR-NNN.md`](https://github.com/jesusmariogonz/aqr-open-research/tree/main/strategies)
del repositorio abierto), sino un **paper de métodos** que analiza el
patrón visible *a través de* los primeros 35 experimentos del pipeline.
Está en inglés (como todo lo que se publica en el repositorio abierto)
y pensado para eventualmente subirse a arXiv y/o SSRN como *working
paper* — la decisión y el trámite de someterlo son manuales, por ahora
solo existe el registro aquí.

**Transparencia total, sin rodeos:** cada hipótesis, cada línea de
código de señal y la síntesis detrás de este mismo paper fueron
producidas por modelos de lenguaje (DeepSeek para las etapas propias
del pipeline; Claude, operando la sesión supervisora, para esta
síntesis y este documento) bajo supervisión humana — no por intuición
de dominio aplicada directamente a cada decisión. Todo el dataset
analizado abajo se generó entre el **26 y el 29 de diciembre de 2026**:
menos de cuatro días de operación. Este paper se lee como un reporte
metodológico sobre un proceso de investigación autónomo y sus modos de
fallo, **no** como una afirmación de alfa descubierta.

## El problema que ataca

La investigación cuantitativa que circula públicamente sufre casi
siempre de sesgo de supervivencia: alguien prueba cincuenta variantes
de una idea y publica la que funcionó, sin que el lector pueda
reconstruir los cuarenta y nueve intentos descartados para juzgar qué
tan afortunado fue el resultado publicado. Eso se agrava cuando el
backtest se ajusta después de ver su propio resultado ("backtest
overfitting"). AQR intenta eliminar ambos problemas de forma
estructural, no por disciplina: congela la configuración del
experimento *antes* de que exista código que la implemente
(pre-registro), un segundo paso independiente escribe ese código, el
backtest corre una sola vez contra datos reales, y un motor de
políticas **determinístico** (no un LLM) clasifica el resultado contra
umbrales fijados de antemano. Se publica todo lo que llega a un
veredicto real, rechazos incluidos.

## Arquitectura del pipeline

Seis etapas fijas, en orden, donde ninguna etapa puede revisar una
decisión que una etapa anterior ya congeló:

1. **DISCOVER** — consulta las APIs públicas de arXiv, OpenAlex,
   Crossref y Semantic Scholar. OpenAlex y Crossref indexan SSRN/NBER
   por su propio prefijo DOI, así que esa cobertura es indirecta pero
   real, aunque AQR no tenga un conector dedicado a SSRN.
2. **HYPOTHESIZE** — un LLM convierte una fuente en una afirmación
   específica y falsable, o la rechaza si el paper depende de datos que
   AQR no tiene (microestructura de order book, fundamentales antes del
   anuncio, etc.). Las fuentes rechazadas quedan documentadas con su
   razón en `papers-reviewed/`, aunque nunca haya corrido un backtest.
3. **DESIGN** — congela la configuración completa del experimento
   (universo, frecuencia, regla de entrada/salida, cortes walk-forward,
   umbrales estadísticos) **antes de escribir una sola línea de código
   de señal**. Este es el mecanismo de pre-registro: nada después de
   este punto se puede ajustar en respuesta a un resultado, porque
   todavía no existe ningún resultado.
4. **DEVELOP** — una segunda llamada LLM, independiente, escribe el
   código de señal que implementa el diseño congelado, validado por un
   sandbox de árbol de sintaxis abstracta (rechaza acceso a red,
   imports arbitrarios, etc.).
5. **EXPERIMENT** — el código corre una sola vez contra datos reales
   diarios: cortes walk-forward, un test de placebo/permutación y,
   cuando el diseño especifica una afirmación relativa, una comparación
   Diebold–Mariano contra una base ingenua.
6. **VALIDATE** — un motor de políticas determinístico clasifica el
   resultado como `VALIDATED`, `MIXED` o `REJECTED` contra los umbrales
   que DESIGN ya fijó. Ninguna decisión subjetiva ocurre en este paso.

Solo un resultado que llega al paso 6 por razones sustantivas —nunca
por un fallo técnico (un crash, un timeout, un backtest malformado)— se
reporta como veredicto. Un fallo técnico se registra, el código roto se
descarta, y la hipótesis vuelve al backlog de DESIGN para un nuevo
intento de DEVELOP.

## Metodología estadística

- **Sharpe Ratio Deflactado (DSR)**: ajusta la significancia del Sharpe
  observado por el número de pruebas independientes implícitas, el
  largo de la muestra y los momentos superiores (asimetría, curtosis)
  de la distribución de retornos. El perfil exploratorio ("DISCOVERY")
  de AQR exige DSR ≥ 0.8.
- **Test de placebo**: 1,000 permutaciones que aleatorizan/desplazan
  circularmente el *timing* de las operaciones de la señal preservando
  sus demás propiedades estadísticas — da un valor p de qué tan
  probable es que el desempeño observado hubiera salido de una variante
  igual de plausible pero sin mecanismo real de la misma regla. El
  perfil DISCOVERY exige p ≤ 0.2.
- **Validación walk-forward** en cuatro bloques contiguos sin
  traslape, exigiendo que al menos el 50% de los bloques coincida con
  la dirección esperada pre-especificada de la hipótesis.
- **Comparación Diebold–Mariano** contra una base ingenua, solo para
  hipótesis cuyo DESIGN especifica explícitamente una afirmación
  relativa ("X le gana a Y"); la mayoría de las hipótesis de este
  dataset especifican una afirmación absoluta y no requieren este test.

`VALIDATED` exige pasar todo lo anterior a la vez; `MIXED` es un
resultado que pasa algunas pruebas (típicamente DSR y walk-forward)
pero falla otras (en este dataset, casi siempre el placebo);
`REJECTED` es un resultado que falla la dirección o el DSR de plano.

## Los datos analizados

Todo experimento que AQR había producido al 29-dic-2026, obtenido vía
la propia API administrativa del sistema: **31 hipótesis distintas y
35 experimentos completados** (cuatro hipótesis se re-corrieron tras un
fallo técnico inicial o una especificación refinada). Los universos van
de estudios de un solo activo (3 casos) a un estudio cross-sectional de
143 acciones, y abarcan acciones de EE.UU., ETFs sectoriales y macro,
seis pares FX mayores, y BTC/ETH/SOL. Una hipótesis (`AQR-027`) todavía
no tenía veredicto al momento de escribirse y queda excluida del
análisis cuantitativo, aunque se discute de forma cualitativa.

## Resultados

### El test de placebo es el discriminador dominante, no la dirección ni la estabilidad

De los experimentos que lograron DSR ≥ 0.95, coincidieron con la
dirección esperada y se sostuvieron en los 4 bloques walk-forward,
**7 cumplen las tres condiciones — y los 7 fallan el test de placebo
por un margen amplio**, cayendo en `MIXED`:

| Código | DSR | Walk-forward | Placebo p | Veredicto |
|---|---|---|---|---|
| AQR-022 | 1.00 | 4/4 | 1.0000 | MIXED |
| AQR-009 | 1.00 | 4/4 | 0.9390 | MIXED |
| AQR-015 | 1.00 | 4/4 | 0.7860 | MIXED |
| AQR-001 | 1.00 | 4/4 | 0.5410 | MIXED |
| AQR-031 | 1.00 | 4/4 | 0.4705 | MIXED |
| AQR-004 | 1.00 | 4/4 | 0.2880 | MIXED |
| AQR-003 | 1.00 | 4/4 | 0.0640 | MIXED |

El DSR y el walk-forward responden juntos "¿esto se ve mejor que el
azar, corrigiendo por cuántas variantes se probaron en efecto, y eso se
sostiene entre subperiodos?" — condiciones necesarias, pero aquí
evidentemente no suficientes. El test de placebo pregunta en cambio si
el mismo resultado saldría igual de una versión aleatorizada de la
misma regla, y en este dataset es la prueba que de verdad separa señal
de una propiedad genérica de la muestra: la mayoría de los mecanismos
candidatos de arriba son reglas de sesgo largo o de tendencia evaluadas
en un periodo en que el mercado amplio subió, así que la dirección
suele salir bien y los bloques walk-forward suelen ser estables por una
razón que no tiene nada que ver con el mecanismo que el paper original
afirma. Una vez que el test de placebo quita ese componente genérico,
en la mayoría de estos casos no queda nada. Un veredicto `MIXED` en
este corpus se lee mejor como "una señal débil y genérica,
indistinguible de otras dieciocho iguales", no como "cerca de un borde
real".

### Un resultado validado puede estar probando la afirmación equivocada

`AQR-018` planteaba que expandir un universo de ETFs de 13 a 26 nombres
mejora el retorno ajustado por riesgo. Corrieron dos experimentos: el
primero probó el portafolio absoluto de 26 ETFs en igual ponderación de
forma aislada, y salió `VALIDATED` (DSR=1, placebo p=0, walk-forward
4/4, profit factor 238.1). El segundo probó la afirmación comparativa
real: un portafolio *long-short*, largo en los 13 nombres adicionales y
corto en los 13 originales — la única construcción que aísla si la
diversificación *adicional* en sí aportó algo. Ese experimento fue
`REJECTED` de plano (DSR=0, solo 1 de 4 bloques walk-forward en la
dirección esperada, signo observado negativo contra uno positivo
esperado).

Ambos experimentos son estadísticamente limpios en sus propios
términos; solo el segundo prueba de verdad la hipótesis tal como se
planteó. El primero solo confirma que un portafolio diversificado y
solo-largo ganó dinero en el periodo de la muestra — algo que nunca
estuvo en duda — y no dice nada sobre si 26 nombres superan a 13. Esto
generaliza: para cualquier afirmación relativa ("X mejora a Y"), un
test *absoluto* que pasa sobre X no prueba nada por sí solo; el test de
spread al estilo Diebold–Mariano es el único que de verdad habla sobre
la afirmación.

### El pase estadístico más limpio del corpus falló su propia prueba out-of-sample

`AQR-021` (señales direccionales de machine learning sobre BTC, ETH y
SOL) produjo el resultado de placebo más decisivo de todo el corpus,
**p = 0.0018**, varios órdenes de magnitud más significativo que
cualquier otro experimento aquí reportado, y se clasificó `VALIDATED`.
Es también, junto con el primer experimento de `AQR-018`, uno de los
dos únicos pases inequívocos del dataset. Sin embargo, el backtest de
fondo produjo solo **7 operaciones** — por debajo del mínimo propio del
pipeline de 30 — y una confirmación out-of-sample posterior, corrida
sobre datos del 2025-12-28 al 2026-12-29 que el backtest original nunca
vio, no se sostuvo. El único resultado de este dataset con un pase
estadístico inequívoco de todas formas falló al revisarse contra datos
genuinamente no vistos, y la propia advertencia del pipeline sobre bajo
número de operaciones ya había señalado la fragilidad de ese pase en el
momento en que se produjo.

### Las señales contrarian/mean-reversion fallan de forma consistente y específica

Tres hipótesis, sin relación entre sí por clase de activo, paper fuente
o mecanismo afirmado, comparten una firma de fallo idéntica:
`AQR-019` (RSI(2) mean-reversion, 100 acciones de EE.UU.: profit factor
0.169, placebo p=0, 54,939 operaciones), `AQR-025` (efecto MAX
overnight en ETFs smart-beta: profit factor 0.838, placebo p=0.19) y
`AQR-030` (persistencia de mean-reversion en FX, seis pares mayores:
profit factor 0.818, placebo p=0.521, 987 operaciones). En todos los
casos el signo observado es el contrario al esperado por la hipótesis,
y la rotación es alta (cientos a decenas de miles de operaciones). Una
cuarta, `AQR-027` (mean-reversion en FX condicionada a un filtro de
régimen ADF/Hurst), no tenía veredicto al momento de escribirse pero
pertenece a la misma familia por construcción. Signo equivocado
combinado con rotación alta es la firma de un efecto que ya se arbitró
en los datos actuales, o que se lo come el costo de transacción de
operarlo a la frecuencia que la regla exige; tres instancias
independientes de "el mercado es contrarian aquí" colapsando de la
misma forma es más informativo que cualquier instancia aislada.

### Más complejidad correlaciona con peores resultados, no mejores

Las hipótesis con más maquinaria de modelado en los universos más
amplios produjeron los peores resultados por un margen claro:
`AQR-024` (regime gating con autoencoder, 100 acciones: CAGR -11.1%,
máximo drawdown -68.2%, 60,715 operaciones), `AQR-029` (selección de
hiperparámetros robusta a régimen con un ensemble XGBoost/TabNet, 143
acciones más tres series macro: CAGR -4.1%, profit factor 0), y
`AQR-028` (filtro de meta-labeling sobre entradas técnicas anticipatorias,
114 acciones: discrepancia de dirección pese a que 2 de 4 bloques
walk-forward coincidieron y un profit factor apenas arriba de 1).
Ninguno de estos fue un fallo técnico — cada backtest corrió hasta el
final y produjo números limpios, aunque pobres. Dentro de este dataset,
las hipótesis más simples y de universo más chico (`AQR-001`–`AQR-004`,
`AQR-031`) son las que más se acercan a un pase real; más sofisticación
de modelo y universos más amplios correlacionan con peores resultados,
no mejores. Es evidencia débil pero consistente contra usar "modelo más
sofisticado" como prior por defecto de qué probar después, al menos
dentro de lo que este pipeline ha probado hasta ahora.

### Una limitación de alcance: las hipótesis pueden pedir más de lo que la capa de datos puede dar

El primer intento de `AQR-016` especificaba un universo
metodológicamente cuidadoso y libre de sesgo de supervivencia —
membresía point-in-time del S&P 1500 incluyendo nombres delistados—,
escrito como descripción en prosa en vez de una lista de tickers. El
motor de backtest le pasó esa descripción al proveedor de datos de
precios como si fuera un solo símbolo, no recibió datos, y el
experimento terminó sin clasificación. Un segundo intento, especificado
en cambio como una lista estática de 60 tickers, corrió con
normalidad y fue legítimamente `REJECTED`. No es tanto un bug como un
límite de alcance documentado: el pipeline solo puede resolver
hipótesis expresadas como listas de tickers estáticas y explícitas, así
que una hipótesis cuya prueba correcta depende específicamente de la
membresía point-in-time de un índice o del historial de nombres
delistados —a menudo la forma metodológicamente más sólida de evitar
sesgo de supervivencia— o falla en silencio o se aproxima con un
sustituto estático, sin que esa sustitución se marque como una
desviación de la hipótesis tal como se planteó.

### Una nota de confiabilidad de implementación: fallos silenciosos de generación de código

Aparte de los resultados estadísticos de arriba, se documenta un modo
de fallo de software en la etapa DEVELOP que probablemente generaliza
más allá de este pipeline. Dos intentos independientes de generación de
código para `AQR-030` devolvieron una función de señal que no lanzaba
ninguna excepción pero tampoco devolvía un DataFrame de pesos válido —
un retorno implícito `None` alcanzable por una ruta de código
condicional que el código generado no llegaba a ejecutar en todas las
entradas. Ambos fallos ocurrieron específicamente en una estrategia **a
nivel de operación** (eventos discretos de entrada/salida con periodo
de tenencia variable), no en una estrategia **vectorizada diaria** (un
peso calculado de forma independiente por fila); esta última clase no
tiene una ruta de código equivalente que pueda saltarse el `return`,
porque no hay flujo de control que saltar. El arreglo no fue una
validación en tiempo de ejecución —ya existía una, y fue la que
destapó el fallo— sino una instrucción a nivel de prompt que exige al
LLM inicializar el DataFrame de salida como la primera instrucción de
la función, escribir los pesos de cada operación directamente sobre esa
estructura ya existente, y terminar con un `return` incondicional,
eliminando la ruta de código que podía omitir el retorno. Tras este
cambio, la misma hipótesis completó DEVELOP, EXPERIMENT y VALIDATE con
éxito en el siguiente intento. Esto se documenta porque generaliza más
allá de AQR: un LLM al que se le pide generar código con un valor de
retorno obligatorio es más confiable cuando el contrato se impone de
forma estructural (inicializar-y-mutar) que cuando solo se enuncia como
requisito a cumplir al final de la función.

## Una hipótesis derivada del propio patrón, sometida a un veredicto real

El patrón de la sección del test de placebo sugiere un siguiente paso
específico: en vez de buscar un mecanismo nuevo, probar si combinar
varias señales de régimen que ya individualmente pasan todos los
filtros menos el placebo reduce justo el componente de ruido genérico
que ese test detecta. Se sometió una hipótesis, `AQR-032`, que combina
tres indicadores de régimen ya probados (la coordenada de estrés de
mercado de `AQR-003`, el clasificador de régimen de
volatilidad/correlación de `AQR-004`, y el overlay de conteo de
tendencia/amplitud de `AQR-031`) sobre un universo compartido de 12
ETFs multi-activo, a la secuencia normal DESIGN/DEVELOP/EXPERIMENT/VALIDATE
del pipeline. **Al momento de escribirse, `AQR-032` no tiene
veredicto**; este paper documenta solo la propuesta y su razonamiento.
Si se produce un veredicto, se reportará con la misma política de
publicación incondicional que cualquier otra hipótesis de este dataset,
ganadoras y perdedoras por igual. Se señalan dos riesgos explícitos en
esta propuesta: sus tres señales componentes se eligieron *porque* ya
sobrevivieron otros filtros en este mismo dataset, lo que carga un
riesgo real de componer grados de libertad del investigador en vez de
lograr una reducción de ruido genuina; y las tres señales derivan, en
el fondo, de volatilidad y correlación agregada del mercado, así que
podrían compartir una fuente común de varianza que un ensemble no
puede remover.

## Limitaciones (declaradas en el propio paper)

- **Procedencia LLM completa.** Cada hipótesis, cada línea de código de
  señal, el diseño inicial de los umbrales estadísticos y la síntesis
  detrás de este paper fueron producidos por modelos de lenguaje
  (DeepSeek para las etapas propias del pipeline; Claude, operando la
  sesión supervisora, para esta síntesis y este documento) bajo
  supervisión humana — no por experiencia de dominio humana aplicada
  directamente a cada decisión. El rol del autor fue construir,
  depurar y supervisar el pipeline, aprobar cambios de arquitectura y
  escribir la información de autoría final de este documento — no
  originar ni validar ninguna hipótesis individual.
- **Marco temporal.** Todo el dataset analizado aquí —31 hipótesis, 35
  experimentos— se produjo entre el 26 y el 29 de diciembre de 2026:
  menos de cuatro días de operación. Los patrones reportados deben
  leerse como tempranos y provisionales, no como conclusiones de un
  programa de investigación establecido y de largo plazo.
- **Sistema de un solo operador, un solo pipeline.** No hay replicación
  independiente de ningún veredicto individual por un segundo sistema
  o un segundo investigador; el determinismo del motor de políticas
  quita el juicio subjetivo en el paso de clasificación, pero no
  sustituye la replicación independiente.
- **Alcance del proveedor de datos.** Precio, volumen y dividendos
  vienen de un solo proveedor comercial de datos retail; las series
  macroeconómicas se limitan a un catálogo fijo de FRED/ALFRED
  alineado point-in-time. Se documenta un caso concreto (`AQR-016`)
  donde este alcance limitó en silencio lo que una hipótesis podía
  probar de verdad.
- **Comparaciones múltiples a nivel de todo el corpus.** El Sharpe
  deflactado corrige por pruebas dentro del propio espacio de diseño de
  cada hipótesis, pero los 35 experimentos aquí reportados salieron de
  una búsqueda más amplia e informal sobre papers candidatos; este
  paper no intenta una corrección de comparaciones múltiples a nivel
  de todo el corpus, solo dentro de cada hipótesis.
- **El propio riesgo de `AQR-032`** de componer grados de libertad del
  investigador, discutido arriba.

## Trabajo futuro

Dos seguimientos concretos salen directo de este análisis. Primero, el
veredicto de `AQR-032`, una vez producido, debe publicarse y analizarse
en sus propios términos sin importar el resultado, consistente con la
política de "se publica todo" de este proyecto. Segundo, el pipeline no
tenía forma de distinguir, por el código de la hipótesis, una hipótesis
que viene de DISCOVER (prueba una afirmación que un paper ya existente
hizo) de una hipótesis derivada de síntesis como `AQR-032` (prueba una
afirmación que existe solo porque los resultados acumulados de este
propio proyecto la sugirieron); la procedencia solo se podía recuperar
leyendo el campo de razonamiento en texto libre de cada hipótesis. El
paper propone un namespace de código reservado (`SYN-NNN`) para
hipótesis derivadas de síntesis, para que esa distinción sea durable y
para que importe específicamente si una de esas hipótesis algún día se
valida, porque constituiría un hallazgo original de este proyecto, no
un intento de réplica.

> **Nota de esta sección en jgonzalez.app (29-dic-2026):** esta
> sugerencia ya se implementó en el código real de AQR — el namespace
> `SYN-NNN`, con numeración propia e independiente de `AQR-NNN`, está
> disponible para cualquier hipótesis que la síntesis interpretativa
> semanal someta al pipeline a partir de ahora.

## Conclusión

A través de los primeros 35 experimentos producidos por un pipeline de
investigación autónomo y pre-registrado, el test de placebo —no el
Sharpe deflactado, no la estabilidad walk-forward, no la concordancia
de dirección— es el único chequeo que separa de forma confiable un
artefacto genérico plausible del periodo de la muestra de un resultado
que podría reflejar algo más cercano al mecanismo que un paper fuente
afirma de verdad. También se encuentra que un test absoluto que pasa
formalmente puede esconder uno relativo que falla, que el pase
estadístico más limpio del corpus no sobrevivió una ventana
out-of-sample genuinamente no vista, que las estrategias contrarian
fallan de forma específica y repetible, y que más complejidad de
modelado ha correlacionado hasta ahora con peores resultados, no
mejores. Nada de esto es una afirmación de alfa descubierta; es un
reporte temprano y completamente transparente de cómo se ve, leído con
honestidad, el propio resultado de un proceso de investigación
autónomo operado por LLMs — fallos incluidos.

## Tabla completa de experimentos

| Código | DSR | Placebo p | Walk-forward | Operaciones | Profit factor | Veredicto |
|---|---|---|---|---|---|---|
| AQR-001 | 1.00 | 0.541 | 4/4 | — | — | MIXED |
| AQR-002 | 1.00 | 0.172 | 4/4 | — | — | MIXED |
| AQR-003 | 1.00 | 0.064 | 4/4 | — | — | MIXED |
| AQR-004 | 1.00 | 0.288 | 4/4 | — | — | MIXED |
| AQR-005 | 1.00 | 0.192 | 4/4 | — | — | REJECTED |
| AQR-006 (exp. A) | 0.00 | 0.991 | 4/4 | — | — | REJECTED |
| AQR-006 (exp. B) | 1.00 | 0.056 | 4/4 | — | — | MIXED |
| AQR-007 | 1.00 | 0.629 | 4/4 | — | — | MIXED |
| AQR-008 | 1.00 | 0.112 | 4/4 | — | — | MIXED |
| AQR-009 | 1.00 | 0.939 | 4/4 | 209 | 1.79 | MIXED |
| AQR-010 | 1.00 | 0.523 | 4/4 | 186 | 1.27 | MIXED |
| AQR-011 (exp. A) | 1.00 | 0.170 | 4/4 | 1 | — | MIXED |
| AQR-011 (exp. B) | 1.00 | 0.054 | 4/4 | 1 | — | MIXED |
| AQR-012 | 1.00 | 0.253 | 4/4 | 930 | 1.15 | MIXED |
| AQR-013 | 0.00 | 0.996 | 4/4 | 10476 | 0.00 | REJECTED |
| AQR-014 | 1.00 | 0.418 | 4/4 | 22 | 3.92 | MIXED |
| AQR-015 | 1.00 | 0.786 | 4/4 | 57 | 5.29 | MIXED |
| AQR-016 (exp. 18) | — | — | — | — | — | fallo técnico |
| AQR-016 (exp. 19) | 0.00 | 0.999 | 4/4 | 4857 | 0.97 | REJECTED |
| AQR-017 | 0.00 | 0.331 | 4/4 | 10205 | 0.00 | REJECTED |
| AQR-018 (exp. 21) | 1.00 | 0.000 | 4/4 | 26 | 238.07 | VALIDATED* |
| AQR-018 (exp. 23) | 0.00 | 0.000 | 1/4 | 26 | 0.37 | REJECTED |
| AQR-019 | 0.00 | 0.000 | 4/4 | 54939 | 0.17 | REJECTED |
| AQR-020 | 1.00 | 0.414 | 4/4 | 201 | 1.73 | MIXED |
| AQR-021 | 1.00 | 0.002 | 4/4 | 7 | 1.98 | VALIDATED† |
| AQR-022 | 1.00 | 1.000 | 4/4 | 12 | — | MIXED |
| AQR-023 | 0.00 | 0.378 | 4/4 | 896 | 0.00 | REJECTED |
| AQR-024 | 0.00 | 0.230 | 4/4 | 60715 | 0.85 | REJECTED |
| AQR-025 | 0.00 | 0.193 | 4/4 | 3161 | 0.84 | REJECTED |
| AQR-026 | 1.00 | 0.308 | 4/4 | 126 | 1.60 | MIXED |
| AQR-027 | — | — | — | — | — | pendiente |
| AQR-028 | 0.00 | 0.519 | 2/4 | 4629 | 1.02 | REJECTED |
| AQR-029 | 0.00 | 0.472 | 4/4 | 3417 | 0.00 | REJECTED |
| AQR-030 | 0.00 | 0.521 | 4/4 | 987 | 0.82 | REJECTED |
| AQR-031 | 1.00 | 0.4705 | 4/4 | 1000 | 2.20 | MIXED |

\* Prueba solo una afirmación absoluta; no valida la hipótesis tal como se planteó (ver sección correspondiente arriba).
† Basado en 7 operaciones, bajo el mínimo propio del pipeline de 30; no se sostuvo en datos out-of-sample posteriores.

## Referencias

- Bailey, D. H. y López de Prado, M. (2014). *The deflated Sharpe ratio: correcting for selection bias, backtest overfitting, and non-normality.* The Journal of Portfolio Management, 40(5):94–107.
- Harvey, C. R., Liu, Y. y Zhu, H. (2016). *…and the cross-section of expected returns.* The Review of Financial Studies, 29(1):5–68.
- McLean, R. D. y Pontiff, J. (2016). *Does academic research destroy stock return predictability?* The Journal of Finance, 71(1):5–32.
- White, H. (2000). *A reality check for data snooping.* Econometrica, 68(5):1097–1126.
