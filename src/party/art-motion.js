export function enableArtworkHover() {
  for (const panel of document.querySelectorAll('.party-preview, .game-hero')) {
    panel.addEventListener('pointerenter', event => {
      panel.classList.toggle('has-mouse-hover', event.pointerType === 'mouse');
    });
    panel.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') panel.classList.remove('has-mouse-hover');
    });
  }
}
