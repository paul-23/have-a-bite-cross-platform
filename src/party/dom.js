// Utilidades de dibujo que comparten los tableros.
export function make(tag, cls, ...children) {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  item.append(...children.flat().filter(child => child || child === 0));
  return item;
}

// Cada zona de la mesa se rehace solo si cambia lo que muestra: así ni las animaciones ni lo que se escribe se cortan.
const painted = new WeakMap();
export function region(node, key, build) {
  const next = JSON.stringify(key);
  if (painted.get(node) === next) return false;
  painted.set(node, next);
  node.replaceChildren(...[build()].flat().filter(Boolean));
  return true;
}

// Texto con huecos: «{a} va a la izquierda de {b}». Cada hueco puede ser texto o un elemento.
export function filled(text, values) {
  return text.split(/(\{\w+\})/).filter(Boolean).map(part => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return name && Object.hasOwn(values, name) ? values[name] : part;
  });
}
