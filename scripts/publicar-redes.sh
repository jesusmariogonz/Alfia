#!/usr/bin/env bash
# Publica una nota de Alfia en Facebook y LinkedIn vía jgonzalez.app.
# Uso: publicar-redes.sh [--dry-run] <url-nota> <url-imagen> <edicion> <archivo-caption>
# La clave sale de NEWSLETTER_NOTIFY_SECRET y nunca se imprime ni va en argumentos.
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
[ -n "${NEWSLETTER_NOTIFY_SECRET:-}" ] || { echo "Falta NEWSLETTER_NOTIFY_SECRET" >&2; exit 1; }

# Un solo intento: si falla se reporta, no se repite.
respuesta=$(jq -n --arg i "$imagen" --rawfile c "$caption" --arg e "$edicion" \
  '{secret: env.NEWSLETTER_NOTIFY_SECRET, imagen: $i, caption: $c, edicion: $e}' |
  curl -sS -m 90 -w '\n%{http_code}' -H 'Content-Type: application/json' -d @- \
    https://jgonzalez.app/api/newsletter/weekly-digest)
code=${respuesta##*$'\n'} cuerpo=${respuesta%$'\n'*}
echo "HTTP $code $cuerpo"
[ "$code" = 200 ] || exit 1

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
