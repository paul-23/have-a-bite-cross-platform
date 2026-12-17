const shapes = {
  '🐱': '<path d="M11 26 9 6q1-3 5-1l12 9h12l12-9q4-2 5 1l-2 20q11 32-21 32T11 26" fill="#ffb365"/><path d="m14 11 8 7-7 3m35-10-8 7 7 3" fill="#f97369"/><ellipse cx="32" cy="45" rx="15" ry="10" fill="#ffebbd"/><path d="M29 40h6l-3 4Z" fill="#593442"/>',
  '🤖': '<path d="M32 9v14" stroke="#96ffce" stroke-width="4"/><circle cx="32" cy="8" r="5" fill="#ffaf7a"/><rect x="4" y="16" width="56" height="41" rx="14" fill="#c6ecff"/><rect x="9" y="21" width="46" height="30" rx="10" fill="#193052"/>',
  '👾': '<path d="M4 35Q3 13 32 9q28 4 28 26v21l-10-6-9 7-9-7-9 7-9-7-10 6Z" fill="#e2bbff"/><path d="M17 29q4-5 9-4m12 0q5-1 9 4" stroke="#6d3684" fill="none" stroke-width="3"/>'
};
export function mascot(mode) {
  if (!Object.hasOwn(shapes, mode)) return '';
  const ink = mode === '🤖' ? '#70f5da' : '#2c1f3b';
  return `<svg class="hab-pet" viewBox="0 0 64 64">${shapes[mode]}
    <g fill="${ink}" class="pet-eyes"><ellipse cx="21" cy="35" rx="3.3" ry="5"/><ellipse cx="43" cy="35" rx="3.3" ry="5"/></g>
    <path d="M28 44q4 5 8 0" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M13 42h5m28 0h5" stroke="#ff818b" stroke-width="3" stroke-linecap="round"/></svg>`;
}
