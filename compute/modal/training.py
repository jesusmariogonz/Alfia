"""
Entrenamiento del Learning Engine -- compute/modal/training.py
===================================================================
Llamado por lib/aqr/engine/learning.js con una fila por hipótesis
(variables previas al backtest, etiqueta en paralelo, fecha). Todo el
protocolo -- periodo intocable, walk-forward con purga y embargo,
permutación y promoción solo a SOMBRA -- vive en validacion.py.
"""

from validacion import ejecutar  # noqa: F401 -- app.py llama training.ejecutar
