"""Saca de Anybody los contornos de letra con los que están hechos los dibujos de la portada (src/lobby/letters.js).

Uso, solo si cambia la fuente o hace falta otra letra: pip install fonttools brotli && python3 scripts/letter-shapes.py
Cada nombre es la letra y su forma: «n» estrecha, «m» normal, «w» ancha; en minúscula, la negra, y en mayúscula, la seminegra.
"""
from pathlib import Path
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parent.parent
wanted = ('_w Dm Sn Cm Tw Uw 1m OW Lm Am 3w Qw !m .m .w UW )n Ww Em Ow om Cw Zw *m (w Vw *w ?n +m 8w ?m Jm On Aw :m )m').split()
widths, scale = {'n': 50, 'm': 100, 'w': 150}, .1
fonts, rows = {}, []
for name in wanted:
    letter, form = name
    if form not in fonts:
        font = TTFont(root / 'src/fonts/anybody-latin.woff2')
        fonts[form] = instantiateVariableFont(font, {'wght': 600 if form.isupper() else 900, 'wdth': widths[form.lower()]})
    glyphs, glyph = fonts[form].getGlyphSet(), fonts[form].getBestCmap()[ord(letter)]
    bounds = BoundsPen(glyphs)
    glyphs[glyph].draw(bounds)
    left, low, right, high = bounds.bounds
    pen = SVGPathPen(glyphs, ntos=lambda value: f'{value:.1f}'.rstrip('0').rstrip('.') or '0')
    glyphs[glyph].draw(TransformPen(pen, (scale, 0, 0, -scale, -left * scale, high * scale)))
    rows.append(f"  '{name}': [{round((right - left) * scale)}, {round((high - low) * scale)}, '{pen.getCommands()}']")
(root / 'src/lobby/letters.js').write_text('// Generado por scripts/letter-shapes.py: ancho, alto y contorno de cada letra.\nexport const letters = {\n' + ',\n'.join(rows) + '\n};\n')
