export function vault(scope = 'card') {
  const id = 'vault-' + scope;
  return `<defs>
    <linearGradient id="${id}" x2=".8" y2="1"><stop stop-color="#75f3e5"/><stop offset="1" stop-color="#228fa4"/></linearGradient>
    <linearGradient id="${id}-gold" x2=".3" y2=".9"><stop stop-color="#fff5a2"/><stop offset="1" stop-color="#ffab47"/></linearGradient>
  </defs>
  <g stroke="#17293c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <g class="showcase-left"><g transform="translate(22 66) rotate(-17 53 73)">
      <path d="M0 0 42 9 81 0 118 10V146L81 136 42 146 0 136Z" fill="#fff0bc"/>
      <path d="M42 9 81 0V136L42 146Z" fill="#fac482" stroke="none"/>
      <path d="M20 110Q75 75 29 66T44 29" fill="none" stroke="#984b36" stroke-dasharray="4 8"/>
      <path d="m36 17 20 20m0-20L36 37" stroke="#ed5942" stroke-width="7"/>
      <circle cx="19" cy="111" r="6" fill="#ed5942"/>
    </g></g>
    <g class="showcase-main"><g transform="translate(86 27) rotate(-5 95 94)">
      <rect x="11" y="7" width="188" height="188" rx="26" fill="#18374e"/>
      <rect width="187" height="188" rx="26" fill="url(#${id})"/>
      <rect x="16" y="16" width="155" height="156" rx="14" fill="#193953"/>
      <rect x="21" y="22" width="145" height="145" rx="13" fill="#28607c"/>
      <path d="M29 52V37Q29 30 39 30H90" stroke="#8ee6ed" fill="none"/>
      <path d="M6 38H24V66H6ZM6 119H24V147H6Z" fill="#bffbff"/>
      <circle cx="100" cy="100" r="55" fill="#122d46"/>
      <circle cx="96" cy="94" r="55" fill="url(#${id}-gold)"/>
      ${Array.from({ length: 16 }, (_,i) => `<path transform="rotate(${i * 22.5} 96 94)" d="M96 45v${i%4?6:11}" stroke-width="3"/>`).join('')}
      <circle cx="96" cy="94" r="33" fill="#fff4b8"/>
      <path d="M86 89a10 10 0 1 1 19 5l-4 3 4 15H87l4-15Q86 94 86 89" fill="#17293c"/>
    </g></g>
    <g class="showcase-right"><g transform="translate(304 92) rotate(30)">
      <path d="M-11 20V117H22V99H8V87H19V71H8V20" fill="url(#${id}-gold)"/>
      <circle cy="0" r="32" fill="url(#${id}-gold)"/><circle cy="-3" r="14" fill="#28516a"/>
      <path d="M-22-9Q-19-20-9-22" stroke="#fff9cd" fill="none"/>
    </g></g>
  </g><g class="showcase-spark" fill="#fff4a8"><path d="m52 17 5 15 15 5-15 5-5 15-5-15-15-5 15-5ZM323 149l4 12 12 4-12 4-4 12-4-12-12-4 12-4Z"/><circle cx="75" cy="16" r="4"/></g>`;
}
