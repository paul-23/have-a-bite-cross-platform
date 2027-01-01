// Botones de cristal: una lente de verdad, calculada punto a punto. El centro es plano y transparente; en el canto el vidrio se
// curva y enseña, apretado, lo que tiene alrededor. Como lo de alrededor es el cartel, su color y sus letras se doblan por el borde.
const bevel = 17, bend = 112, grain = 2;

// Una copia del cartel en píxeles: el fondo, las líneas de la frase y el dibujo, cada cosa donde está.
async function photograph(card, { colors, pen }) {
  const width = card.offsetWidth, height = card.offsetHeight, sheet = document.createElement('canvas');
  // Medidas sin transformaciones: la carta puede estar encogida por el dedo y las líneas, a medio entrar.
  const place = node => ({ x: node.offsetLeft, y: node.offsetTop, w: node.offsetWidth, h: node.offsetHeight });
  sheet.width = Math.round(width * grain);
  sheet.height = Math.round(height * grain);
  const ink = sheet.getContext('2d', { willReadFrequently: true });
  ink.scale(grain, grain);
  const fill = ink.createLinearGradient(width * .3, 0, width * .7, height);
  fill.addColorStop(0, colors[0]);
  fill.addColorStop(1, colors[1]);
  ink.fillStyle = fill;
  ink.fillRect(0, 0, width, height);
  ink.fillStyle = pen;
  ink.textBaseline = 'alphabetic';
  for (const line of card.querySelectorAll('.hello-line')) {
    const { x, y, w, h } = place(line), text = line.textContent, size = parseFloat(getComputedStyle(line).fontSize);
    ink.font = `900 ${size}px Anybody, "Arial Black", sans-serif`;
    // El lienzo no sabe estirar la letra como la web: se dibuja normal y se ajusta al ancho.
    ink.save();
    ink.translate(x, y + h / 2 + size * .36);
    ink.scale(w / (ink.measureText(text).width || 1), 1);
    ink.fillText(text, 0, 0);
    ink.restore();
  }
  const drawing = card.querySelector('.hello-art svg');
  if (drawing) {
    const { x, y, w, h } = place(drawing.parentNode), copy = drawing.cloneNode(true), image = new Image();
    copy.setAttribute('width', Math.max(1, w));
    copy.setAttribute('height', Math.max(1, h));
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    try {
      await image.decode();
      ink.drawImage(image, x, y, w, h);
    } catch { /* Sin dibujo también hay cristal. */ }
  }
  return ink.getImageData(0, 0, sheet.width, sheet.height);
}

// Solo se calcula el canto de arriba: el resto del vidrio es transparente y su tinte lo pone la hoja de estilos.
function lens({ data, width: pw, height: ph }, { width, height, left, top, ratio }) {
  const w = Math.round(width * ratio), h = Math.round(height * ratio), image = new ImageData(w, h), out = image.data, radius = height / 2, sum = [0, 0, 0];
  // Cuatro miradas por punto, en rombo, para que las letras no salgan con dientes.
  const looks = [[.125, .375], [.375, .875], [.625, .125], [.875, .625]], prism = [.985, 1, 1.015];
  for (let py = 0; py < radius * ratio; py++) for (let px = 0; px < w; px++) {
    sum[0] = sum[1] = sum[2] = 0;
    let alpha = 0;
    for (const [sx, sy] of looks) {
      const x = (px + sx) / ratio, y = (py + sy) / ratio, dx = x < radius ? x - radius : x > width - radius ? x - width + radius : 0, dy = y - radius;
      const far = Math.sqrt(dx * dx + dy * dy), depth = radius - far;
      if (depth <= 0 || depth >= bevel) continue;
      // Cuanto más plano es el vidrio, menos devuelve: hacia el centro se apaga.
      const slope = 1 - depth / bevel, turned = Math.min(1, (slope - .2) / .36);
      if (turned <= 0) continue;
      const push = bend * slope * (.55 + .45 * slope) / far, share = turned * turned * (3 - 2 * turned) * .96;
      if (y + dy * push >= top + ph / grain - 1) continue;
      for (let c = 0; c < 3; c++) {
        // Cada color se dobla un poco distinto, como en un prisma. Por los lados el cartel sigue: si no, en las puntas se cortaría en seco.
        const u = Math.min(pw - 1.01, Math.max(0, (x + dx * push * prism[c] - left) * grain - .5)), v = Math.min(ph - 1.01, Math.max(0, (y + dy * push * prism[c] - top) * grain - .5));
        const i0 = u | 0, j0 = v | 0, s = u - i0, t = v - j0, i = (j0 * pw + i0) * 4 + c, j = i + pw * 4;
        sum[c] += ((data[i] * (1 - s) + data[i + 4] * s) * (1 - t) + (data[j] * (1 - s) + data[j + 4] * s) * t) * share;
      }
      alpha += share;
    }
    if (!alpha) continue;
    const i = (py * w + px) * 4;
    for (let c = 0; c < 3; c++) out[i + c] = sum[c] / alpha;
    out[i + 3] = alpha / 4 * 255;
  }
  return image;
}

// Sin contar transformaciones: los botones entran animados y encogen al pulsarlos.
function between(from, to) {
  const spot = node => { let x = 0, y = 0; for (let n = node; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [x, y]; };
  const [ax, ay] = spot(from), [bx, by] = spot(to);
  return [bx - ax, by - ay];
}

export function createGlass(card, buttons, still) {
  let turn = 0;
  return async look => {
    const mine = ++turn, photo = await photograph(card, look);
    if (mine !== turn) return;
    // Con dos puntos por píxel basta: más no se aprecia y en un móvil modesto se nota al tocar.
    const ratio = 2;
    for (const button of buttons) {
      const width = button.offsetWidth, height = button.offsetHeight;
      if (!width) continue;
      button.style.setProperty('--tint', look.colors[0]);
      // Desde el sitio del botón, dónde empieza el cartel.
      const [left, top] = between(button, card), sheet = document.createElement('canvas');
      const image = lens(photo, { width, height, left, top, ratio }), old = button.querySelectorAll('.glass');
      sheet.width = image.width;
      sheet.height = image.height;
      sheet.className = 'glass';
      sheet.setAttribute('aria-hidden', 'true');
      sheet.getContext('2d').putImageData(image, 0, 0);
      if (!old.length || still.matches) {
        old.forEach(layer => layer.remove());
        button.prepend(sheet);
        continue;
      }
      old[old.length - 1].after(sheet);
      old.forEach(layer => layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease', fill: 'forwards' }).finished.then(() => layer.remove()).catch(() => {}));
      sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease' });
    }
  };
}
