// Los desplegables con el aspecto de la app. El <select> de verdad sigue ahí, oculto y con sus eventos: quien lo usa no se entera.
const add = (tag, className) => {
  const node = document.createElement(tag);
  node.className = className;
  return node;
};

export function dressSelect(select, name = select.getAttribute('aria-label') || '') {
  const button = add('button', 'hab-select'), label = add('span', '');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'listbox');
  button.append(label);
  const sync = () => {
    label.textContent = select.selectedOptions[0]?.textContent ?? '';
    button.setAttribute('aria-label', name + ': ' + label.textContent);
    button.disabled = select.disabled;
  };
  // Un cambio hecho por código (o unas opciones nuevas) también se ve en el botón.
  const native = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(select, 'value', { configurable: true, get: () => native.get.call(select), set: value => { native.set.call(select, value); sync(); } });
  new MutationObserver(sync).observe(select, { childList: true, attributes: true, attributeFilter: ['disabled'] });
  select.addEventListener('change', sync);
  select.classList.add('hab-select-native');
  select.after(button);
  // La etiqueta apunta al <select> oculto: tocarla abre el menú.
  for (const text of select.labels ?? []) text.addEventListener('click', event => {
    if (event.target.closest('button')) return;
    event.preventDefault();
    button.focus();
  });
  button.addEventListener('click', () => open(select, button, name));
  button.addEventListener('keydown', event => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    open(select, button, name);
  });
  sync();
  return button;
}

function open(select, button, name) {
  openMenu(button, [...select.options].filter(option => !option.hidden).map(option => ({
    label: option.textContent, selected: option.selected, disabled: option.disabled,
    action() {
      if (select.value === option.value) return;
      select.value = option.value;
      for (const type of ['input', 'change']) select.dispatchEvent(new Event(type, { bubbles: true }));
    }
  })), { name, choice: true });
}

// Un menú pegado a su botón: opciones que elegir (con su marca) o acciones, con icono y color de peligro si hace falta.
export function openMenu(button, items, { name = '', choice = false } = {}) {
  const menu = add('dialog', 'hab-options'), list = add('div', '');
  list.setAttribute('role', choice ? 'listbox' : 'menu');
  list.setAttribute('aria-label', name);
  const options = items.map(entry => {
    const item = add('button', entry.danger ? 'is-danger' : '');
    item.type = 'button';
    item.setAttribute('role', choice ? 'option' : 'menuitem');
    if (choice) item.setAttribute('aria-selected', String(!!entry.selected));
    if (entry.icon) item.append(entry.icon);
    item.append(entry.label);
    item.disabled = !!entry.disabled;
    item.addEventListener('click', () => {
      menu.close();
      entry.action();
    });
    return item;
  });
  list.append(...options);
  menu.append(list);
  menu.addEventListener('click', event => { if (event.target === menu) menu.close(); });
  menu.addEventListener('keydown', event => {
    const at = options.indexOf(document.activeElement), last = options.length - 1;
    const to = { ArrowDown: Math.min(at + 1, last), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    options[to].focus();
  });
  const close = () => menu.close();
  menu.addEventListener('close', () => {
    removeEventListener('resize', close);
    button.setAttribute('aria-expanded', 'false');
    menu.remove();
    if (button.isConnected) button.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(menu);
  menu.showModal();
  addEventListener('resize', close);
  button.setAttribute('aria-expanded', 'true');

  // Junto al botón: debajo si cabe y, si no, hacia el lado con más sitio.
  const edge = 10, box = button.getBoundingClientRect(), wide = document.documentElement.clientWidth, tall = innerHeight;
  const below = tall - box.bottom - edge * 2, above = box.top - edge * 2, height = Math.min(menu.scrollHeight, 360), down = below >= height || below >= above;
  const width = Math.min(Math.max(choice ? box.width : 0, menu.offsetWidth, 180), wide - edge * 2);
  menu.style.width = width + 'px';
  menu.style.maxHeight = Math.min(down ? below : above, 360) + 'px';
  menu.style.left = Math.max(edge, Math.min(box.right - width, wide - width - edge)) + 'px';
  if (down) menu.style.top = box.bottom + 6 + 'px';
  else { menu.style.top = 'auto'; menu.style.bottom = tall - box.top + 6 + 'px'; }
  menu.style.transformOrigin = down ? 'top right' : 'bottom right';
  const current = options.find(item => item.getAttribute('aria-selected') === 'true') || options[0];
  current?.focus({ preventScroll: true });
  current?.scrollIntoView({ block: 'nearest' });
}
