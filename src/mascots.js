const shapes = {
  '⛄': `<circle cx="32" cy="35" r="24" fill="#c1e5fa"/><circle cx="31" cy="33" r="22" fill="#fffdf3"/>
    <path d="M13 21 21 8Q34-2 48 11l8 9-6 2-6-4-10 3Z" fill="#ef4152"/>
    <path d="M11 24q21-8 39-2" stroke="#ffeecd" stroke-width="8" fill="none" stroke-linecap="round"/>
    <circle cx="54" cy="16" r="5" fill="#fff"/><path d="M30 35q-4 4 0 7l12-3Z" fill="#ff8b38"/>
    <path d="m43 52 4 11" stroke="#dc2a43" stroke-width="8"/>
    <path d="M15 52q16 7 34-1" stroke="#d62c42" stroke-width="8" stroke-linecap="round" fill="none"/>
    <path d="m21 50-2 8m13-6-1 8m12-10v8" stroke="#ffeac4" stroke-width="4"/>`,
  '🎃': `<path d="M32 23Q28 4 43 7" stroke="#90c75f" stroke-width="7" stroke-linecap="round" fill="none"/>
    <rect x="3" y="15" width="58" height="41" rx="20" fill="#f37129"/><rect x="11" y="14" width="42" height="43" rx="20" fill="#ff993d"/>
    <ellipse cx="32" cy="35" rx="11" ry="23" fill="#ffbd50"/><path d="m16 24 10 4m12 0 10-4" stroke="#55223e" stroke-linecap="round" stroke-width="3"/>`,
  '🌞': `<path fill="#ff9d49" d="m32 1 7 9 11-4 1 12 11 3-6 11 6 11-11 3-1 12-11-4-7 9-7-9-11 4-1-12-11-3 6-11-6-11 11-3 1-12 11 4Z"/>
    <circle cx="32" cy="32" r="22" fill="#ffdf68"/><path d="M13 30h38m-36 0q6 20 13 0m8 0q6 20 13 0" fill="#292441" stroke="#292441" stroke-width="4"/>
    <path d="m18 35 3-3m18 3 3-3" stroke="#aff9fc" stroke-width="2"/>`,
  '💝': `<path d="M32 61C10 47 1 33 5 20 9 6 26 4 32 16 38 4 55 6 59 20c4 13-5 27-27 41Z" fill="#f0527e"/>
    <path d="M32 55C16 44 9 34 12 23c3-9 14-10 20 1 6-11 17-10 20-1 3 11-4 21-20 32Z" fill="#ff86a5"/>
    <path d="M47 6q9-8 11 1 8 3 0 9-9 0-11-10Z" fill="#ffd66e"/><circle cx="54" cy="10" r="3" fill="#ff9d49"/>`,
  '🌷': `<path d="M32 2c9 3 14 9 14 15 7-2 14 0 17 5-1 8-6 12-12 13 3 7 2 14-3 19-8 1-13-1-16-5-3 4-8 6-16 5-5-5-6-12-3-19-6-1-11-5-12-13 3-5 10-7 17-5 0-6 5-12 14-15Z" fill="#ff8fc4"/>
    <circle cx="32" cy="37" r="20" fill="#ffe08a"/><path d="M18 22q14-9 28 0" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  '🎂': `<path d="M32 13V7" stroke="#8ff0e0" stroke-width="6" stroke-linecap="round"/><path d="M32 8q-5-3 0-8 5 5 0 8Z" fill="#ffb03b"/>
    <path d="M9 24q0-10 10-10h26q10 0 10 10v28q0 8-8 8H17q-8 0-8-8Z" fill="#c98bff"/>
    <path d="M7 24q0-11 12-11h26q12 0 12 11 0 7-6 7-5 0-6-4-1 6-6.5 6T32 27q-1 6-6.5 6T19 27q-1 4-6 4-6 0-6-7Z" fill="#fff4e2"/>
    <path d="m17 18 4 2m9-3h4m10 2 4-2" stroke="#ff6d8d" stroke-width="3" stroke-linecap="round"/>`,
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
