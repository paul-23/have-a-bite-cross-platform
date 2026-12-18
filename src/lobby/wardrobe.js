import { tr } from '../mobile-utils.js';
import { backgrounds, milestones, gifts } from '../rewards.js';
import { badge } from '../medals.js';

export function paintBanner(hero, backdrop) {
  hero.dataset.scenery = backdrop || 'classic';
  if (!Object.hasOwn(backgrounds, backdrop) || backdrop === 'classic') return hero.style.removeProperty('background');
  const [, from, to] = backgrounds[backdrop];
  hero.style.background = `radial-gradient(circle at 8% 0%, #ffffff21, transparent 55%),linear-gradient(120deg,${from},${to})`;
}

export function collection(stats, element) {
  const items = milestones(stats);
  const panel = element('details', undefined, 'medal-panel');
  const summary = element('summary');
  const count = items.filter(m => m.earned).length;
  summary.append(element('strong', tr('Tus logros') + ' · ' + count + '/' + items.length));
  const row = element('div', undefined, 'medal-row');
  const ordered = items.sort((a,b) => Number(b.earned) - Number(a.earned) || b.value/b.target - a.value/a.target);
  for (const m of ordered.slice(0,5)) row.append(badge(m));
  summary.append(row);
  panel.append(summary);
  for (const m of ordered) {
    const entry = element('div', undefined, 'medal-item');
    const text = element('div');
    text.append(element('strong', tr(m.title)), element('small', tr(m.goal) + (m.frame ? ' · ' + tr('Marco') : '')));
    const progress = element('progress');
    progress.max = m.target;
    progress.value = Math.min(m.target, m.value);
    progress.setAttribute('aria-label', tr(m.title));
    if (!m.earned) text.append(progress);
    entry.append(badge(m), text, element('b', m.earned ? '✓' : m.value + '/' + m.target));
    panel.append(entry);
  }
  return panel;
}

export function wardrobe(account, stats, hero, mobile, element) {
  const box = element('div', undefined, 'wardrobe');
  const earned = (account.festival?.unlocked || []).filter(key => Object.hasOwn(gifts,key)).map(key => gifts[key]);
  const seasonal = new Set(earned.map(gift => gift.avatar));
  const fallback = seasonal.has(account.avatar) ? 'initials' : account.avatar;
  const selectors = new Map();
  const picked = { avatar:account.avatar, frame:account.frame || 'none', backdrop:account.backdrop || 'classic' };
  const display = () => {
    paintBanner(hero, picked.backdrop);
    hero.querySelector('.hab-avatar').replaceWith(mobile.avatar({ ...account, ...picked }));
  };
  function group(key, label, options) {
    const line = element('fieldset');
    line.append(element('legend', label));
    const swatches = element('div', undefined, 'style-swatches');
    const tip = element('small');
    tip.setAttribute('role','status');
    const field = element('input');
    field.type = 'hidden';
    field.name = key;
    field.value = picked[key];
    const choices = new Map();
    selectors.set(key, value => choices.get(value)?.());
    for (const [value,name,preview,locked] of options) {
      const button = element('button');
      button.type = 'button';
      button.setAttribute('aria-label', name);
      button.title = name;
      if (value === picked[key]) tip.textContent = name;
      button.dataset.locked = String(!!locked);
      button.setAttribute('aria-pressed', String(value === picked[key]));
      button.append(preview);
      const select = () => {
        tip.textContent = name;
        if (locked) return;
        for (const item of swatches.children) item.setAttribute('aria-pressed', String(item === button));
        picked[key] = field.value = value;
      };
      choices.set(value,select);
      button.onclick = () => {
        if (key === 'avatar' && seasonal.has(value) && picked.avatar === value) {
          selectors.get(key)(fallback);
        } else select();
        display();
      };
      swatches.append(button);
    }
    line.append(field, swatches, tip);
    box.append(line);
  }
  const avatars = { initials: tr('Iniciales'), person:tr('Silueta'), '🐱':tr('Gato'), '🤖':tr('Robot'), '👾':tr('Fantasma') };
  for (const gift of earned) {
    avatars[gift.avatar] = tr(gift.name);
    const set = element('button', undefined, 'festival-set');
    set.type = 'button';
    paintBanner(set, gift.style);
    const description = element('span');
    description.append(element('strong',tr(gift.name)),element('small',tr('Probar conjunto')));
    set.append(mobile.avatar({ avatar:gift.avatar, frame:gift.style, backdrop:gift.style }), description);
    set.onclick = () => {
      selectors.get('avatar')(gift.avatar);
      selectors.get('frame')(gift.style);
      selectors.get('backdrop')(gift.style);
      display();
    };
    box.append(set);
  }
  if (!Object.hasOwn(avatars, account.avatar)) avatars[account.avatar] = tr('Avatar anterior');
  if (account.photo && earned.length) {
    const options = [[fallback, tr('Mi foto'), mobile.avatar({ ...account, frame:null }, fallback)]];
    for (const gift of earned) {
      options.push([gift.avatar, tr(gift.name), mobile.avatar({ avatar: gift.avatar })]);
    }
    group('avatar', tr('Avatar'), options);
    box.append(element('small', tr('Toca otra vez el avatar de temporada para volver a tu foto.')));
  } else {
    group('avatar', account.photo ? tr('Avatar de reserva') : tr('Avatar'), Object.entries(avatars).map(([v,n]) =>
      [v,n,mobile.avatar({...account, photo:null, frame:null},v)]));
  }
  group('backdrop',tr('Fondo'), Object.entries(backgrounds).filter(([v]) =>
    !Object.values(gifts).some(g => g.style === v) || earned.some(g => g.style === v)
  ).map(([v,[label,a,b]]) => {
    const swatch = element('span');
    swatch.style.background = `linear-gradient(130deg,${a},${b})`;
    return [v,tr(label),swatch];
  }));
  group('frame',tr('Marco'), [['none',tr('Sin marco'), element('span','∅')], ...milestones(stats).filter(m => m.frame).map(m => {
    const sample = element('span', m.earned ? '✓' : '·');
    sample.dataset.rim = m.frame;
    return [m.frame, m.earned ? tr(m.title) : tr('Para desbloquear') + ' · ' + tr(m.goal), sample, !m.earned];
  }), ...earned.map(gift => {
    const sample = element('span','✓');
    sample.dataset.rim = gift.style;
    return [gift.style, tr(gift.name), sample];
  })]);
  display();
  return box;
}
