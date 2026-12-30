// Recuperar la contraseña y borrar la cuenta. Sin sesión: lo que permite seguir es el código del correo, que llega
// detrás de «#» y por eso no pasa por el servidor hasta que la persona pulsa.
(() => {
  const box = document.querySelector('[data-account]');
  if (!box) return;
  const kind = box.dataset.account, lang = document.documentElement.lang, home = box.dataset.home;
  const words = {
    es: { email: 'Correo de tu cuenta', wait: 'Un momento…', offline: 'No se pudo conectar. Comprueba tu conexión e inténtalo otra vez.', again: 'Pedir otro enlace',
      sent: ['Mira tu correo', 'Si esa dirección tiene una cuenta, te llegará un enlace en un par de minutos. Caduca en 30 minutos.'], other: 'Usar otro correo',
      recover: { ask: 'Enviarme el enlace', who: 'Vas a cambiar la contraseña de {account}.', field: 'Contraseña nueva', hint: 'Entre 10 y 128 caracteres.', show: 'Mostrar la contraseña', go: 'Cambiar la contraseña', done: ['Contraseña cambiada', 'Hemos cerrado la sesión en todos tus dispositivos. Ya puedes entrar con la nueva.'], next: 'Ir a Have a Bite' },
      erase: { ask: 'Enviarme el enlace para borrarla', who: 'Vas a borrar la cuenta {account} con todos sus datos. No se puede deshacer.', field: 'Escribe {account} para confirmar', go: 'Borrar la cuenta para siempre', done: ['Cuenta borrada', 'Tu cuenta y tus datos ya no están en Have a Bite.'], next: 'Volver a Have a Bite' } },
    ca: { email: 'Correu del teu compte', wait: 'Un moment…', offline: "No s'ha pogut connectar. Comprova la connexió i torna-ho a provar.", again: 'Demanar un altre enllaç',
      sent: ['Mira el teu correu', "Si aquesta adreça té un compte, t'arribarà un enllaç en un parell de minuts. Caduca en 30 minuts."], other: 'Fer servir un altre correu',
      recover: { ask: "Envia'm l'enllaç", who: 'Canviaràs la contrasenya de {account}.', field: 'Contrasenya nova', hint: 'Entre 10 i 128 caràcters.', show: 'Mostra la contrasenya', go: 'Canvia la contrasenya', done: ['Contrasenya canviada', 'Hem tancat la sessió a tots els teus dispositius. Ja pots entrar amb la nova.'], next: 'Ves a Have a Bite' },
      erase: { ask: "Envia'm l'enllaç per esborrar-lo", who: 'Esborraràs el compte {account} amb totes les seves dades. No es pot desfer.', field: 'Escriu {account} per confirmar', go: 'Esborra el compte per sempre', done: ['Compte esborrat', 'El teu compte i les teves dades ja no són a Have a Bite.'], next: 'Torna a Have a Bite' } },
    en: { email: "Your account's email address", wait: 'One moment…', offline: "We couldn't connect. Check your connection and try again.", again: 'Get a new link',
      sent: ['Check your email', "If that address has an account, you'll get a link in a couple of minutes. It expires after 30 minutes."], other: 'Use another address',
      recover: { ask: 'Send me the link', who: "You're changing the password for {account}.", field: 'New password', hint: 'Between 10 and 128 characters.', show: 'Show password', go: 'Change password', done: ['Password changed', "We've signed you out on all your devices. You can now sign in with the new one."], next: 'Go to Have a Bite' },
      erase: { ask: 'Send me the link to delete it', who: "You're deleting the account {account} and all its data. This can't be undone.", field: 'Type {account} to confirm', go: 'Delete account for good', done: ['Account deleted', 'Your account and your data are no longer on Have a Bite.'], next: 'Back to Have a Bite' } }
  }[lang];
  const mine = words[kind];
  const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

  async function send(path, body) {
    let response;
    try {
      response = await fetch('/api/' + kind + (path ? '/' + path : ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, lang }), credentials: 'omit', cache: 'no-store' });
    } catch { throw Error(words.offline); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(Error(data.error || words.offline), { gone: response.status === 410 });
    return data;
  }

  function form(action, submit, ...fields) {
    const note = make('p', { className: 'account-note', hidden: true }), button = make('button', { type: 'submit', className: 'go' }, action);
    note.setAttribute('role', 'alert');
    const node = make('form', { className: 'account-form' }, ...fields, note, button);
    node.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = words.wait;
      note.hidden = true;
      try { await submit(); } catch (error) {
        if (error.gone) return ask(error.message);
        note.textContent = error.message;
        note.hidden = false;
      }
      button.disabled = false;
      button.textContent = action;
    });
    return node;
  }
  function input(label, props) {
    const control = make('input', { required: true, ...props });
    return [control, make('label', {}, make('span', {}, label), control)];
  }
  // Cada paso esconde del resto de la página lo que ya no viene a cuento.
  const step = name => { box.parentElement.dataset.step = name; };
  function message([title, text], ...more) {
    const heading = make('h2', { tabIndex: -1 }, title);
    box.replaceChildren(heading, make('p', {}, text), ...more);
    heading.focus({ preventScroll: true });
  }

  // Sin enlace, o con uno caducado: pedir el correo.
  function ask(problem) {
    history.replaceState(null, '', location.pathname);
    step('ask');
    const [email, label] = input(words.email, { type: 'email', name: 'email', autocomplete: 'email', maxLength: 254 });
    box.replaceChildren(...(problem ? [make('p', { className: 'account-note' }, problem)] : []), form(problem ? words.again : mine.ask, async () => {
      await send('', { email: email.value });
      message(words.sent, make('button', { type: 'button', className: 'account-link', onclick: () => ask() }, words.other));
    }, label));
  }
  function finish() {
    history.replaceState(null, '', location.pathname);
    step('done');
    message(mine.done, make('a', { className: 'go', href: home }, mine.next));
  }
  async function confirm(token) {
    step('confirm');
    box.replaceChildren(make('p', {}, words.wait));
    const found = await send('check', { token });
    const fill = text => text.replace('{account}', kind === 'erase' && text === mine.field ? found.confirm : found.account);
    const who = make('p', { className: 'account-who' }, fill(mine.who));
    if (kind === 'recover') {
      const [password, label] = input(mine.field, { type: 'password', name: 'password', autocomplete: 'new-password', minLength: 10, maxLength: 128 });
      const show = make('input', { type: 'checkbox', onchange: () => { password.type = show.checked ? 'text' : 'password'; } });
      box.replaceChildren(who, form(mine.go, async () => { await send('password', { token, password: password.value }); finish(); },
        label, make('small', {}, mine.hint), make('label', { className: 'account-show' }, show, make('span', {}, mine.show))));
    } else {
      const [typed, label] = input(fill(mine.field), { name: 'confirm', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, maxLength: 40 });
      const node = form(mine.go, async () => { await send('confirm', { token, confirm: typed.value }); finish(); }, label);
      node.classList.add('is-danger');
      box.replaceChildren(who, node);
    }
  }
  function start() {
    // El código se quita de la barra de direcciones y se guarda en esta entrada del historial, para poder recargar.
    const token = /^#([\w-]{43})$/.exec(location.hash)?.[1] ?? history.state?.token;
    if (!token) return ask();
    history.replaceState({ token }, '', location.pathname);
    confirm(token).catch(error => {
      if (error.gone) return ask(error.message);
      box.replaceChildren(make('p', { className: 'account-note' }, error.message), make('button', { type: 'button', className: 'go', onclick: start }, words.again));
    });
  }
  addEventListener('hashchange', start);
  start();
})();
