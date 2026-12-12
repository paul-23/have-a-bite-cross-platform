export const creatureColors = ['#e5adf3', '#b8e4a6', '#ffd894'];
export const runeColors = ['#b2f3d9', '#ffbc91', '#9de3fa', '#c4f28e', '#e4b7f9', '#ffd876', '#f7bccf', '#bad0ff', '#f8aeab', '#c5c6fd'];
export const prismColors = ['#f08ea8', '#ffa670', '#ffdc73', '#a8e9a1', '#83e7e9', '#aabaff', '#e6abfa'];

const eyes = '<ellipse cx="46" cy="55" rx="3.8" ry="5.6"/><ellipse cx="74" cy="55" rx="3.8" ry="5.6"/><path d="M56 65q4 5 8 0" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>';
const creatures = [
  'M26 74q-17-7-13-24 2-12 15-15-1-12 11-17 12-6 23 4 9-12 22-8 13 4 15 18 14 2 17 16 4 13-9 22-4 18-21 19-9 11-26 7-14 3-23-8-10 0-11-14Z',
  'M28 75Q9 62 23 44L18 21q15 0 23 12 14-9 30-7 12-16 27-16-2 17-11 27 16 7 19 23 2 20-20 27-14 14-34 7-18 1-24-19Z',
  'm59 9 10 16 17-8 3 19 20 2-6 17 14 11-16 11 2 17-18-1-9 16-16-13-15 13-10-15-19 2 4-18L5 67l15-11-5-17 19-2 4-19 17 8Z'
];

export function motitaShape(family, fill = creatureColors[family]) {
  return `<path d="${creatures[family]}" fill="${fill}" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
    <path d="M26 93h10m52 1h12M16 33h5m85 0h6M56 108h8" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
    <g fill="currentColor">${eyes}</g>`;
}

const glyphs = [
  'M39 88 47 51h26l8 37Zm8-48v11h26V40L60 29Zm13-21v-8M30 43l-11-6m71 6 11-6',
  'M70 31c18-4 34 10 28 29-8 25-39 18-44 1-4-10 4-25 16-30ZM58 66 27 88m27-30L20 70m41 4L42 95',
  'M16 57c13-23 23-26 36-8s25 21 51-3M17 73c13-23 23-26 36-8s24 20 48 0M28 91c15-12 29-10 41 0',
  'M32 85q-3-47 60-58-5 58-43 57Zm3 1 43-43M92 27l-5 57',
  'M97 60a37 37 0 1 1-74 0 37 37 0 1 1 74 0Zm-52 0h30m-15-15v30M100 29l8-10',
  'M24 43 44 59 59 30 77 60 96 43 87 85H33Zm18 30h37',
  'M60 86 31 63q-18-17 3-28 15-7 26 9 11-16 26-9 21 11 3 28Zm0-42v45',
  'M31 49 48 25h25l17 24-30 47Zm0 0h59M48 25l12 71 13-71',
  'M68 20 33 65h24l-5 35 36-49H64Z',
  'M29 90V57a31 31 0 0 1 62 0v33Zm13-12h36V57a18 18 0 0 0-36 0Zm18-21v34'
];

export function runeShape(value) {
  return `<circle cx="60" cy="60" r="51" fill="currentColor" opacity=".08"/>
    <circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 6" opacity=".55"/>
    <path d="${glyphs[value]}" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function prismShape(color) {
  return `<path d="M60 11 101 37v45l-41 27L19 82V37Z" fill="${color}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
    <path d="m60 11 17 35 24-9m-24 9 24 36-41-8-41 8 24-36 17-35M43 46h34L60 74 43 46Zm17 28v35" fill="none" stroke="currentColor" stroke-width="1.7" opacity=".58"/>
    <path d="m60 12 17 35H43Z" fill="#fff" opacity=".28"/>
    <path d="m101 82-41 27V74Z" fill="#191a3a" opacity=".24"/>`;
}

export const totemShape = `<path d="m34 103 9-16V37l-7-13 12-13h24l13 13-8 13v50l10 16-15 9H49Z" fill="#30375b" stroke="#aeccfa" stroke-width="3" stroke-linejoin="round"/>
  <path d="M44 28h32M44 96h33" stroke="#d7ddff" stroke-width="4" stroke-linecap="round"/>
  <path d="m64 32-17 28h11l-2 24 18-32H62Z" fill="#d2ffe3"/>
  <path d="M20 42v34m80-34v34M11 54v10m98-10v10" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`;
