// Panel de revisión de reportes. Solo usa textContent para mostrar datos de usuarios.
const account = JSON.parse(localStorage.getItem('hab:' + location.origin + ':profile') || 'null');
const list = document.getElementById('reports');
const status = document.getElementById('status');
const reasons = {
  harassment: 'Acoso o insultos', hate: 'Odio o discriminación', sexual: 'Contenido sexual', cheating: 'Trampas',
  spam: 'Spam', name: 'Nombre inapropiado', photo: 'Foto inapropiada', other: 'Otro'
};
const time = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
let current = 'open';

async function api(path, options = {}) {
  const response = await fetch('/api' + path, {
    ...options, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + account?.token, 'Content-Type': 'application/json' }
  });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok) throw Error(body?.error || 'Error ' + response.status);
  return body;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function render(report) {
  const item = node('li');
  item.append(node('strong', reasons[report.reason] || report.reason));
  item.append(node('p', [time.format(report.created), report.kind, report.game && 'Juego: ' + report.game,
    report.room && 'Sala: ' + report.room, 'Reporta: ' + (report.reporterName || 'jugador sin cuenta')].filter(Boolean).join(' · '), 'meta'));
  const who = node('div', undefined, 'who');
  if (report.target && report.targetPhoto) {
    const photo = node('img');
    photo.src = '/api/photo/' + encodeURIComponent(report.target) + '/' + encodeURIComponent(report.targetPhoto);
    photo.alt = 'Foto de perfil reportada';
    who.append(photo);
  }
  who.append(node('span', report.target
    ? (report.targetName || '(cuenta eliminada)') + (report.targetUsername ? ' · @' + report.targetUsername : '') + ' · ' + report.target
      + (report.targetSuspended ? ' · SUSPENDIDA' : '')
    : 'Jugador sin cuenta (solo se puede actuar en la sala)'));
  item.append(who);
  if (report.details) item.append(node('p', 'Comentario: ' + report.details));
  if (report.content) {
    const details = node('details');
    let pretty = report.content;
    try { pretty = JSON.stringify(JSON.parse(report.content), null, 2); } catch { /* texto sin formato */ }
    details.append(node('summary', 'Lo que veía quien reportó'), node('pre', pretty));
    item.append(details);
  }
  if (report.note) item.append(node('p', 'Resolución: ' + report.note, 'meta'));
  if (current === 'open') {
    const actions = node('div', undefined, 'actions');
    const note = node('input');
    note.type = 'text';
    note.placeholder = 'Nota (opcional)';
    note.maxLength = 500;
    actions.append(note);
    const choices = [['dismiss', 'Descartar'], ['resolve', 'Resuelto sin acción']];
    if (report.target) choices.push(['remove-photo', 'Quitar foto'], ['reset-name', 'Reiniciar nombre'],
      report.targetSuspended ? ['unsuspend', 'Reactivar cuenta'] : ['suspend', 'Suspender cuenta']);
    for (const [action, label] of choices) {
      const button = node('button', label, action === 'suspend' ? 'danger' : undefined);
      button.type = 'button';
      button.onclick = async () => {
        if (action === 'suspend' && !confirm('¿Suspender esta cuenta? No podrá entrar hasta que la reactives.')) return;
        button.disabled = true;
        try {
          await api('/admin/reports/' + report.id, { method: 'POST', body: JSON.stringify({ action, note: note.value }) });
          item.remove();
          status.textContent = 'Reporte actualizado.';
        } catch (error) {
          status.textContent = error.message;
          button.disabled = false;
        }
      };
      actions.append(button);
    }
    item.append(actions);
  }
  return item;
}

async function load(state) {
  current = state;
  for (const button of document.querySelectorAll('[data-status]')) button.setAttribute('aria-pressed', String(button.dataset.status === state));
  list.replaceChildren();
  status.textContent = 'Cargando…';
  try {
    if (!account?.token) throw Error('Inicia sesión en Have a Bite desde este navegador con un perfil administrador.');
    const reports = await api('/admin/reports?status=' + state);
    list.replaceChildren(...reports.map(render));
    status.textContent = reports.length ? '' : 'No hay reportes en esta lista.';
  } catch (error) {
    status.textContent = error.message;
  }
}

for (const button of document.querySelectorAll('[data-status]')) button.onclick = () => void load(button.dataset.status);
void load('open');
