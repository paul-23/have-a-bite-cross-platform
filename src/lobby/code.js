// «Tengo un código»: se entra a una sala desde el lobby sin saber de qué juego es. Con las seis letras se busca sola.
const length = 6, valid = /^[A-HJ-NP-Z2-9]{6}$/;

// Acepta el código suelto o el enlace entero de una invitación.
function readCode(text) {
  const linked = /[?&]room=([A-Za-z0-9]{6})\b/.exec(text);
  return (linked ? linked[1] : text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, length);
}

export function createCodeEntry({ dialog, trigger, mobile, client, tr, title }) {
  const input = dialog.querySelector('#code-input'), status = dialog.querySelector('#code-status'), tiles = [...dialog.querySelectorAll('.code-tiles i')];
  let request = 0;

  function paint() {
    const { value } = input;
    tiles.forEach((tile, i) => {
      tile.textContent = value[i] ?? '';
      tile.classList.toggle('is-next', i === value.length);
    });
  }
  function say(text = '', state = '') {
    status.textContent = text;
    dialog.dataset.state = state;
  }
  async function find() {
    const code = input.value, seq = ++request;
    if (!valid.test(code)) return say(tr('Ese código no puede ser: no usamos ni O, ni I, ni ceros, ni unos.'), 'error');
    say(tr('Buscando la mesa…'), 'busy');
    try {
      const { game } = await client.api('/rooms/' + code);
      if (seq !== request || !dialog.open) return;
      say(tr('Es una sala de {game}. Entrando…').replace('{game}', title(game)), 'found');
      mobile.feedback?.('unlock');
      // Lo justo para leer a qué juego se entra.
      setTimeout(() => {
        if (seq !== request || !dialog.open) return;
        dialog.close();
        mobile.openRoom(game, code, false, true);
      }, 650);
    } catch (error) {
      if (seq !== request) return;
      say(error.message, 'error');
      mobile.feedback?.('ah-miss');
    }
  }
  input.addEventListener('input', () => {
    request++;
    input.value = readCode(input.value);
    paint();
    say();
    if (input.value.length === length) void find();
  });
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (dialog.dataset.state === 'busy' || dialog.dataset.state === 'found') return;
    if (input.value.length < length) say(tr('Faltan letras: el código tiene seis.'), 'error');
    else void find();
  });
  dialog.querySelector('#code-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { request++; });
  trigger.addEventListener('click', () => {
    input.value = '';
    say();
    paint();
    dialog.showModal();
    input.focus();
  });
  return { get isOpen() { return dialog.open; } };
}
