// Código QR de Have a Bite en SVG: puntos redondeados, esquinas suaves y el triángulo de la marca en el centro.
// Corrección de errores alta (H): el logotipo tapa menos del 5 % de los módulos y el código se sigue leyendo.
import QRCode from 'qrcode/lib/core/qrcode.js';

const ink = '#151322', eye = '#4b31d8', mark = '#d8fa65';

export function qrSvg(text, { label = '' } = {}) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const size = modules.size, quiet = 2, total = size + quiet * 2;
  // Hueco central impar y proporcional, nunca encima de los ojos.
  const hole = Math.min(9, Math.max(5, Math.round(size * 0.22) | 1));
  const start = (size - hole) / 2, end = start + hole;
  const inEye = (x, y) => (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8);
  const inHole = (x, y) => x >= start && x < end && y >= start && y < end;
  let dots = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!modules.get(y, x) || inEye(x, y) || inHole(x, y)) continue;
      // Módulos como píldoras: los vecinos horizontales se unen para que el dibujo respire sin perder lectura.
      let run = 1;
      while (x + run < size && modules.get(y, x + run) && !inEye(x + run, y) && !inHole(x + run, y)) run++;
      dots += `M${x + quiet + .5} ${y + quiet + .04}h${run - 1}a.46 .46 0 0 1 0 .92h-${run - 1}a.46 .46 0 0 1 0-.92z`;
      x += run - 1;
    }
  }
  const eyeAt = (x, y) => {
    const cx = x + quiet, cy = y + quiet;
    return `<rect x="${cx + .5}" y="${cy + .5}" width="6" height="6" rx="2" fill="none" stroke="${ink}"/>`
      + `<rect x="${cx + 2}" y="${cy + 2}" width="3" height="3" rx="1" fill="${eye}"/>`;
  };
  const c = quiet + size / 2, r = hole / 2 - .35;
  const logo = `<rect x="${c - r}" y="${c - r}" width="${r * 2}" height="${r * 2}" rx="${r * .42}" fill="${ink}"/>`
    + `<path d="M${c} ${c - r * .5}L${c + r * .5} ${c + r * .38}H${c - r * .5}Z" fill="none" stroke="${mark}" stroke-width="${r * .17}" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="geometricPrecision" role="img"${label ? ` aria-label="${label.replace(/[&<>"]/g, '')}"` : ''}>`
    + `<rect width="${total}" height="${total}" fill="#fff"/><path d="${dots}" fill="${ink}"/>`
    + eyeAt(0, 0) + eyeAt(size - 7, 0) + eyeAt(0, size - 7) + logo + '</svg>';
}

export const qrImage = (text, label) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrSvg(text, { label }));
