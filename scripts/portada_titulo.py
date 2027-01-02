#!/usr/bin/env python3
"""
Bakes the note's title, category and the "alfia.app" mark onto a 1200x675 cover.
Adapted from jgonzalez.app (scripts/portada_titulo.py).

  python3 scripts/portada_titulo.py <in.jpg> <out.jpg> "Note title" "Category"
"""
import sys
import textwrap
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ANCHO, ALTO = 1200, 675  # relación 16:9 — suficiente para cualquier card del sitio;
# antes era 1600x900 a calidad 90, lo que generaba archivos de ~250-900KB cada uno
# y disparó el uso de Deployment Storage de Vercel (425 portadas × ese peso, en
# cada deployment retenido). 1200x675 a calidad 80 se ve igual de nítido en
# pantalla y pesa una fracción.

FUENTE_TITULO = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FUENTE_TAG = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

ACENTO = (53, 228, 143)  # Alfia green


def color_categoria(categoria):
    return ACENTO


def recortar_cubrir(img, ancho, alto):
    """Recorta la imagen al centro para llenar ancho x alto sin deformarla."""
    ratio_objetivo = ancho / alto
    w, h = img.size
    ratio = w / h
    if ratio > ratio_objetivo:
        nuevo_w = int(h * ratio_objetivo)
        x0 = (w - nuevo_w) // 2
        img = img.crop((x0, 0, x0 + nuevo_w, h))
    else:
        nuevo_h = int(w / ratio_objetivo)
        y0 = (h - nuevo_h) // 2
        img = img.crop((0, y0, w, y0 + nuevo_h))
    return img.resize((ancho, alto), Image.LANCZOS)


def envolver_titulo(draw, texto, fuente, ancho_max):
    """Envuelve el título en líneas que quepan en ancho_max px."""
    palabras = texto.split()
    lineas, actual = [], ""
    for palabra in palabras:
        prueba = f"{actual} {palabra}".strip()
        if draw.textlength(prueba, font=fuente) <= ancho_max:
            actual = prueba
        else:
            if actual:
                lineas.append(actual)
            actual = palabra
    if actual:
        lineas.append(actual)
    return lineas


def generar(entrada, salida, titulo, categoria):
    base = Image.open(entrada).convert("RGB")
    tratar_imagen(base, salida, titulo, categoria)


def tratar_imagen(base, salida, titulo, categoria):
    """Igual que generar(), pero recibe una imagen PIL ya abierta en vez de
    una ruta — la usa también scripts/portada_ia.py sobre la imagen que
    acaba de generar OpenAI, sin tener que guardarla y reabrirla primero."""
    base = base.convert("RGB")
    base = recortar_cubrir(base, ANCHO, ALTO)

    # Degradado oscuro de abajo hacia arriba, para que el texto blanco
    # siempre sea legible sin importar qué tan clara sea la foto. Acotado
    # al cuarto inferior (antes cubría el 65% de la imagen hasta casi
    # negro, lo que hacía ver las portadas muy oscuras en general).
    degradado = Image.new("L", (1, ALTO), color=0)
    for y in range(ALTO):
        t = max(0, (y - ALTO * 0.55) / (ALTO * 0.45))
        degradado.putpixel((0, y), int(190 * (t ** 1.1)))
    degradado = degradado.resize((ANCHO, ALTO))
    overlay = Image.new("RGBA", (ANCHO, ALTO), (10, 12, 18, 0))
    overlay.putalpha(degradado)
    base = base.convert("RGBA")
    base = Image.alpha_composite(base, overlay)

    draw = ImageDraw.Draw(base)

    # Alfia shows covers at 16:9, uncropped.
    margen = 80
    ancho_texto = ANCHO - margen * 2

    # Título, en 2-4 líneas según longitud (se calcula primero para poder
    # colocar la etiqueta de categoría arriba, sin encimarse).
    tam_fuente = 64
    fuente_titulo = ImageFont.truetype(FUENTE_TITULO, tam_fuente)
    lineas = envolver_titulo(draw, titulo, fuente_titulo, ancho_texto)
    while len(lineas) > 4 and tam_fuente > 36:
        tam_fuente -= 4
        fuente_titulo = ImageFont.truetype(FUENTE_TITULO, tam_fuente)
        lineas = envolver_titulo(draw, titulo, fuente_titulo, ancho_texto)

    alto_linea = int(tam_fuente * 1.2)
    bloque_titulo = alto_linea * len(lineas)
    y_titulo = ALTO - 80 - bloque_titulo

    acento = color_categoria(categoria)

    # Etiqueta de categoría, siempre arriba del bloque de título con margen fijo.
    fuente_tag = ImageFont.truetype(FUENTE_TAG, 30)
    tag_y = y_titulo - 56
    draw.text((margen, tag_y), categoria.upper(), font=fuente_tag, fill=(*acento, 255))

    y = y_titulo
    for linea in lineas:
        draw.text((margen, y), linea, font=fuente_titulo, fill=(255, 255, 255, 255))
        y += alto_linea

    # Marca "alfia.app" en la esquina superior derecha. Antes era una
    # placa sólida color ámbar — se veía como un botón pegado encima de la
    # foto. Ahora: fondo oscuro translúcido (solo para legibilidad, no un
    # bloque de color) + una línea vertical de acento (el mismo color que
    # la etiqueta de categoría) al lado del texto, en vez de encerrarlo.
    fuente_marca = ImageFont.truetype(FUENTE_TAG, 36)
    marca = "alfia.app"
    ancho_marca = draw.textlength(marca, font=fuente_marca)
    pad_x, pad_y = 22, 14
    linea_ancho, linea_gap = 4, 16

    placa_x1 = ANCHO - 40
    placa_y1 = 40
    placa_alto = 36 + pad_y * 2
    placa_ancho = linea_ancho + linea_gap + ancho_marca + pad_x * 2
    placa_x0 = placa_x1 - placa_ancho
    placa_y0 = placa_y1

    draw.rounded_rectangle(
        (placa_x0, placa_y0, placa_x1, placa_y0 + placa_alto),
        radius=10,
        fill=(10, 12, 18, 150),
    )
    linea_x0 = placa_x0 + pad_x
    draw.rectangle(
        (linea_x0, placa_y0 + 10, linea_x0 + linea_ancho, placa_y0 + placa_alto - 10),
        fill=(*acento, 255),
    )
    marca_x = linea_x0 + linea_ancho + linea_gap
    marca_y = placa_y0 + pad_y
    draw.text((marca_x, marca_y), marca, font=fuente_marca, fill=(255, 255, 255, 255))

    base.convert("RGB").save(salida, quality=80, optimize=True)
    print(f"OK: {salida} ({len(lineas)} líneas, fuente {tam_fuente}px)")


if __name__ == "__main__":
    if len(sys.argv) != 5:
        print(__doc__)
        sys.exit(1)
    generar(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4])
