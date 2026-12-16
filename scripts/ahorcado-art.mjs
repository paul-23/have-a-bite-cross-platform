// The same six pieces appear on the lobby card and snap into place in play.
export function robotWorkshop() {
  const plum = '#182045', mint = '#73f3e1', gold = '#ffbd59';
  const tile = (side, x, y, angle, color, letter) => `<g class="showcase-${side} ah-tile">
    <g transform="translate(${x} ${y}) rotate(${angle})" stroke="${plum}" stroke-width="3">
      <rect x="-28" y="-25" width="56" height="62" rx="12" fill="${plum}"/>
      <rect x="-28" y="-31" width="56" height="62" rx="12" fill="${color}"/>
      <path d="M-21 -12v-6q0-6 7-6h10" stroke="#fff" opacity=".65" fill="none" stroke-linecap="round"/>
      <text x="0" y="12" text-anchor="middle" stroke="none" fill="${plum}" font-family="system-ui,sans-serif" font-weight="900" font-size="37">${letter}</text>
    </g></g>`;
  const limb = (index, mirrored, isArm) => `<g class="ah-part" data-part="${index}">
    <g transform="${mirrored ? 'translate(396 0) scale(-1 1)' : 'translate(0 0)'}">
      ${isArm ? `<g transform="rotate(32 163 137)">
        <rect x="152" y="129" width="21" height="40" rx="10" fill="#7092be"/>
        <rect x="148" y="134" width="29" height="25" rx="9" fill="#edf6ff"/>
        <path d="M151 151h23" stroke="#95b3db"/>
        <path d="M150 185a16 16 0 1 1 25 0l-7-8v-8h-11v8Z" fill="${gold}"/>
      </g>` : `<rect x="170" y="168" width="21" height="34" rx="8" fill="#8aabd5"/>
        <path d="M169 183h22v20q0 5-6 5h-28q-6-12 12-17Z" fill="#ecf7ff"/>
        <path d="M159 202h30" stroke="#63bfce"/>`}
    </g></g>`;
  return `<g fill="none" stroke="${plum}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <g class="ah-rail">
      <path d="M77 202V27h137v15H94v160Z" fill="#768bbd"/>
      <path d="M81 195V31h129" stroke="#bce3ff"/>
      <path d="M92 75l36-35h-16L92 58Z" fill="#556f9f"/>
      <rect x="69" y="19" width="31" height="31" rx="7" fill="#9fc6e5"/>
      <circle cx="84" cy="34" r="6" fill="${plum}"/>
      <rect x="183" y="22" width="30" height="29" rx="7" fill="${gold}"/>
      <path d="M198 50v18" stroke-width="7"/><path d="M198 50v18" stroke="#92bbdd" stroke-width="3"/>
      <path d="M54 213l9-21h41l9 21Z" fill="#859fca"/>
      <path d="M52 214h227" stroke="#121a3b" stroke-width="6"/>
      <path d="M132 214h118" stroke="${mint}"/>
      <path d="M83 116v22m0 9v8" stroke="${mint}"/>
    </g>
    <g class="showcase-main"><g class="ah-bot">
      <g class="ah-part" data-part="1">
        <rect x="136" y="77" width="124" height="30" rx="12" fill="${gold}"/>
        <rect x="148" y="60" width="100" height="61" rx="24" fill="#a2c2e5"/>
        <rect x="148" y="56" width="100" height="60" rx="24" fill="#f3faff"/>
        <rect x="157" y="65" width="82" height="43" rx="19" fill="#132449"/>
        <path d="M163 86q2-15 17-15h36" stroke="#35507d"/>
        <g class="ah-eyes" fill="${mint}" stroke="none">
          <rect x="173" y="78" width="10" height="17" rx="5"/><rect x="213" y="78" width="10" height="17" rx="5"/>
        </g>
        <path d="M192 92q6 8 12 0" stroke="${mint}"/>
        <path d="M167 96h5m52 0h5" stroke="#ff8098"/>
      </g>
      <g class="ah-part" data-part="2">
        <rect x="184" y="120" width="28" height="13" rx="4" fill="#83a0cb"/>
        <rect x="164" y="127" width="68" height="50" rx="15" fill="#a4c4e1"/>
        <rect x="164" y="126" width="68" height="44" rx="14" fill="#f0f9ff"/>
        <rect x="176" y="133" width="44" height="29" rx="8" fill="#2b3963"/>
        <path d="M198 156l-9-9c-6-7 5-12 9-5 4-7 15-2 9 5Z" fill="#ff798e" stroke="none"/>
      </g>
      ${limb(3, false, true)}${limb(4, true, true)}${limb(5, false, false)}${limb(6, true, false)}
    </g></g>
  </g>
  <g class="showcase-spark" fill="#fff6bb">
    <path d="M286 38l4 14 14 4-14 4-4 14-4-14-14-4 14-4Z"/>
    <path d="M38 61l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/>
    <circle cx="307" cy="94" r="4" fill="${mint}"/><circle cx="133" cy="195" r="3" fill="${mint}"/>
  </g>
  ${tile('left', 76, 144, -16, mint, 'A')}
  ${tile('right', 307, 151, 14, gold, '?')}`;
}
