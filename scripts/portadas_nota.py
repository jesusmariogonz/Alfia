#!/usr/bin/env python3
"""
Makes the two images of an Alfia note and uploads them: the cover (title baked in)
and the social card. The spec comes on stdin:

  ALFIA_CRON_KEY=... python3 scripts/portadas_nota.py --out-dir <dir> [--no-upload] < spec.json

spec: {"tipo": "weekly-review" | ... | "daily", "periodoInicio": "YYYY-MM-DD",
       "titulo", "categoria", "escena": "scene for the cover, in English",
       "dek", "cuerpo", "datos", "tesis", "otras"}   // see scripts/social_card.py
"""
import base64
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import portada_ia  # noqa: E402
import portada_titulo  # noqa: E402
import social_card  # noqa: E402

UPLOAD_URL = "https://www.alfia.app/api/cron/pulso-reports/portada"
FALLBACK_PHOTO = os.path.join(HERE, "..", "public", "marketing", "hero-bg.jpg")


def main():
    out = sys.argv[sys.argv.index("--out-dir") + 1]
    os.makedirs(out, exist_ok=True)
    spec = json.load(sys.stdin)
    name = f"{spec['tipo']}-{spec['periodoInicio']}"
    cover = os.path.join(out, f"{name}.jpg")
    card = os.path.join(out, f"{name}-social.jpg")

    if "--reuse-cover" not in sys.argv or not os.path.exists(cover):
        try:
            portada_ia.generar(cover, spec["titulo"], spec["categoria"], spec["escena"])
        except Exception as err:  # noqa: BLE001 — never publish a bare photo: bake the title on the fallback too
            print(f"OpenAI failed, using the fallback photo: {err}", file=sys.stderr)
            portada_titulo.generar(FALLBACK_PHOTO, cover, spec["titulo"], spec["categoria"])
    social_card.generar(spec, card)
    if "--no-upload" in sys.argv:
        return

    def read(path):
        with open(path, "rb") as f:
            return base64.b64encode(f.read()).decode()

    body = {"tipo": spec["tipo"], "periodoInicio": spec["periodoInicio"], "socialBase64": read(card)}
    if spec["tipo"] != "daily":
        body["imagenBase64"] = read(cover)
    request = urllib.request.Request(
        UPLOAD_URL,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {os.environ['ALFIA_CRON_KEY']}", "User-Agent": "alfia-routine"},
    )
    with urllib.request.urlopen(request, timeout=90) as res:
        print(res.read().decode())


if __name__ == "__main__":
    main()
