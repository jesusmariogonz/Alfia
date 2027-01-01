#!/usr/bin/env bash
# Publica una nota de Alfia en Facebook y LinkedIn.
# Uso: publicar-redes.sh [--dry-run] <url-nota> <url-imagen> <edicion> <archivo-caption>
# Primero intenta con Alfia (clave de cron en la variable ALFIA_CRON_KEY). Si
# Alfia aún no tiene las credenciales de las redes, usa jgonzalez.app, donde el
# proxy de red agrega la clave (encabezado X-Newsletter-Secret).
set -euo pipefail

dry=0
if [ "${1:-}" = "--dry-run" ]; then dry=1; shift; fi
[ $# -eq 4 ] || { echo "Uso: $0 [--dry-run] <url-nota> <url-imagen> <edicion> <archivo-caption>" >&2; exit 2; }
nota=$1 imagen=$2 edicion=$3 caption=$4

for url in "$nota" "$imagen"; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' -m 40 "$url")
  [ "$code" = 200 ] || { echo "No se publica: $url respondió $code" >&2; exit 1; }
done
grep -qF "$nota" "$caption" || { echo "No se publica: el caption no incluye el enlace a la nota" >&2; exit 1; }

if [ "$dry" = 1 ]; then echo "OK (sin enviar): $edicion"; exit 0; fi

# Un solo intento: si falla se reporta, no se repite.
pedido=$(jq -n --arg i "$imagen" --rawfile c "$caption" --arg e "$edicion" \
  '{imagen: $i, caption: $c, edicion: $e}')
enviar() { # <url> [encabezado]
  printf '%s' "$pedido" | curl -sS -m 90 -w '\n%{http_code}' -H 'Content-Type: application/json' ${2:+-H "$2"} -d @- "$1"
}

respuesta="" code=""
if [ -n "${ALFIA_CRON_KEY:-}" ]; then
  respuesta=$(enviar https://www.alfia.app/api/cron/social "Authorization: Bearer $ALFIA_CRON_KEY")
  code=${respuesta##*$'\n'}
fi
# Solo se cambia de vía cuando Alfia seguro no envió nada: sin ruta o sin credenciales.
if [ -z "$code" ] || [ "$code" = 404 ] || { [ "$code" = 503 ] && [[ $respuesta == *sin_credenciales* ]]; }; then
  echo "Vía jgonzalez.app (Alfia aún no publica por sí sola)"
  respuesta=$(enviar https://jgonzalez.app/api/newsletter/weekly-digest)
fi
code=${respuesta##*$'\n'} cuerpo=${respuesta%$'\n'*}
if [ "$code" != 200 ]; then
  grep -q 'Vercel Security Checkpoint' <<<"$cuerpo" && cuerpo="bloqueado por la verificación anti-bots de Vercel; no llegó al endpoint"
  echo "HTTP $code ${cuerpo:0:300}" >&2
  exit 1
fi
echo "HTTP $code $cuerpo"

for canal in facebook linkedin; do
  if jq -e --arg k "$canal" '.canales_enviados | index($k)' <<<"$cuerpo" >/dev/null; then
    echo "$canal: publicado"
  elif jq -e --arg k "$canal" '.canales_omitidos_por_duplicado | index($k)' <<<"$cuerpo" >/dev/null; then
    echo "$canal: ya estaba publicado"
  else
    echo "$canal: NO se publicó" >&2; fallo=1
  fi
done
exit "${fallo:-0}"
