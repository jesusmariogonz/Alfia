# AQR — Compute Provider Interface y activación de Modal

FASE 3. Documenta cómo EXPERIMENT (y, más adelante, el entrenamiento del
Learning Engine) ejecuta trabajo pesado sin acoplar el Research Engine
ni el Learning Engine a un proveedor de cómputo específico.

## 1. La interfaz

`lib/aqr/compute/index.js` expone `getComputeProvider()`. El Research
Engine (`lib/aqr/engine/ciclo.js`) y el Learning Engine
(`lib/aqr/engine/learning.js`) **solo** llaman a lo que esa función
devuelve — nunca importan un proveedor concreto directamente. Contrato
que cumple cualquier proveedor:

```js
nombre: string
disponible: boolean                 // false si falta configuración — nunca lanza al importar
submitJob({tipo, payload}): Promise<{jobId, estado}>
getJobStatus(jobId): Promise<{jobId, estado, resultado, error, duracionMs, costoUsd}>
cancelJob(jobId): Promise<{ok}>
```

Cambiar de proveedor es: implementar este contrato en un archivo nuevo
bajo `lib/aqr/compute/`, registrarlo en `PROVEEDORES` dentro de
`index.js`, y seleccionarlo con `AQR_COMPUTE_PROVIDER=<nombre>`. Nada
más cambia.

## 2. Proveedor mock (activo hoy, sin configuración)

`lib/aqr/compute/mock.js`. Resuelve cualquier job de inmediato con
`simulado: true` y **sin ninguna métrica** (`metricas: null`) — existe
solo para probar que enviar/consultar/leer funciona de punta a punta.
La interfaz (Control Center, Experiment Lab, Model Intelligence)
siempre lo marca como **SIMULADO** y nunca lo presenta como un backtest
o entrenamiento real. Es el proveedor por defecto (`AQR_COMPUTE_PROVIDER`
sin definir, o definido como `mock`).

## 3. Proveedor Modal (código listo, sin desplegar)

`lib/aqr/compute/modal.js` (lado Next.js, habla HTTP) +
`compute/modal/app.py` (lado Modal: App, imagen Docker-equivalente,
límites de recursos, los tres endpoints HTTP, y el despacho a
`compute/modal/backtest.py` / `training.py`). `disponible` es `false`
mientras no exista `MODAL_ENDPOINT_URL` — el selector cae a mock sin
fallar.

### Qué hace falta para activarlo (en orden)

1. **Crear la cuenta de Modal** — https://modal.com, plan gratuito
   alcanza para el piloto (créditos gratis mensuales; CPU-only aquí,
   nunca se pide GPU).
2. **Instalar el CLI localmente** (en tu máquina, no en este repo de
   Vercel): `pip install modal` y `modal setup` (abre el navegador,
   vincula la cuenta — genera un token que vive en tu máquina, nunca en
   el repo).
3. **Crear el secreto que protege los endpoints:**
   ```bash
   modal secret create aqr-webhook-secret AQR_WEBHOOK_SECRET=<valor-largo-aleatorio>
   ```
   Genera `<valor-largo-aleatorio>` tú mismo (ej. `openssl rand -hex 32`)
   — es un secreto compartido que tú inventas, no una credencial de la
   cuenta de Modal.
4. **Desplegar:**
   ```bash
   modal deploy compute/modal/app.py
   ```
   La salida imprime las URLs de `submit`, `status` y `cancel` (algo
   como `https://<usuario>--aqr-compute-submit.modal.run`). Todas
   comparten el mismo dominio base salvo el sufijo de función.
5. **Configurar las variables en Vercel** (Project Settings →
   Environment Variables, igual que el resto de secretos del sitio):
   - `MODAL_ENDPOINT_URL` = la base común de esas URLs (sin el sufijo
     `-submit`/`-status`/`-cancel`; `lib/aqr/compute/modal.js` arma
     `${MODAL_ENDPOINT_URL}/submit` etc. — si Modal genera una URL por
     función en vez de rutas bajo una sola base, ajustar
     `lib/aqr/compute/modal.js` para usar las tres URLs completas en
     vez de una base + sufijo).
   - `MODAL_WEBHOOK_SECRET` = el mismo valor que `AQR_WEBHOOK_SECRET`
     del paso 3.
   - `AQR_COMPUTE_PROVIDER=modal` para que el selector deje de usar
     mock.
6. **Redeploy del sitio** en Vercel para que tome las variables nuevas.
7. **Verificar:** correr un ciclo manual desde el Control Center y
   confirmar en Experiment Lab que el resultado aparece como **REAL
   (modal)**, no SIMULADO.

### Qué NO hace falta

- No se necesita ninguna credencial de bróker ni dinero real — Modal
  solo ejecuta cómputo, nunca coloca órdenes (ver blueprint, plan de
  seguridad: "no credenciales de trading innecesarias").
- No se necesita GPU — `compute/modal/app.py` fija `cpu`/`memory` en
  las funciones, nunca pide un acelerador.

## 4. Límites y costos

Cada función en `app.py` trae `timeout` explícito (600s para backtest,
1800s para training) para que un job colgado no siga consumiendo. El
Control Center (`presupuesto_mensual_usd`, `limite_experimentos_mes`)
sigue siendo el control real de gasto — `lib/aqr/engine/ciclo.js` nunca
manda un job nuevo si esos límites ya se agotaron, sin importar qué
proveedor esté activo.
