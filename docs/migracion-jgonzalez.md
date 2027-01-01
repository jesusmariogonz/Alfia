# Salida de jgonzalez.app

Alcance decidido (1-ene-2027): **solo lo que Alfia usa**. Sin fecha límite: cada pieza se apaga
en jgonzalez.app únicamente cuando su reemplazo funcione aquí.

## 1. Cómputo de AQR (Modal)
Código ya en `compute/modal`, con `.github/workflows/deploy-modal.yml`.

Falta, en GitHub → Alfia → Settings → Secrets and variables → Actions:
`MODAL_TOKEN_ID`, `MODAL_TOKEN_SECRET`, `AQR_WEBHOOK_SECRET` (mismo valor que `MODAL_WEBHOOK_SECRET`
en Vercel), `FRED_API_KEY` (opcional).

Después: correr el workflow, comprobar un ciclo y borrar `compute/modal` y su workflow de jesus-site.
La URL de Modal no cambia.

## 2. Facebook y LinkedIn
Ruta ya en `/api/cron/social`. Falta, en Vercel → alfia → Environment Variables:
`FB_PAGE_ID`, `FB_PAGE_ACCESS_TOKEN`, `LINKEDIN_PERSON_URN`, `LINKEDIN_ACCESS_TOKEN`,
`LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, y volver a desplegar.
En la app de LinkedIn, agregar la URL de redirección `https://www.alfia.app/api/linkedin/setup`.

Si Vercel no deja ver un valor guardado, hay que generar uno nuevo (LinkedIn: abrir la ruta de
setup; Facebook: token de página desde Meta). Al estar completas, `scripts/publicar-redes.sh`
usa Alfia sin más cambios.

## 3. Lo que todavía mira hacia jesus-site
- `/research/resumen-semanal` lee `lib/resumen-semanal/*.json` del **repositorio** jesus-site. Sigue
  funcionando mientras exista el repo; si se va a borrar, hay que mover esos archivos y la rutina
  que los escribe.
- Las fuentes internas de AQR (decisiones del motor de trading) enlazan a la bitácora de
  jgonzalez.app; esos enlaces quedarán rotos.

## Se pierde al apagar jgonzalez.app (decisión tomada: no se migra)
Blog, CV, proyectos, boletín, dashboards de trading y The Toolkit. **Antes de apagar:** quienes
compraron en The Toolkit perderán sus enlaces de descarga; y las rutinas de otras sesiones que
publican notas o snapshots en jesus-site deben desactivarse.
