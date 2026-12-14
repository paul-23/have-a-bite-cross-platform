export function node(tag, value, classes) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  if (classes) item.className = classes;
  return item;
}

export function figure(markup) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = markup;
  return svg;
}
