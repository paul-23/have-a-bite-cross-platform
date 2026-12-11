export function enableArtworkHover() {
  for (const panel of document.querySelectorAll('.game-hero')) {
    panel.addEventListener('pointerenter', event => {
      panel.classList.toggle('has-mouse-hover', event.pointerType === 'mouse');
    });
    panel.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') panel.classList.remove('has-mouse-hover');
    });
  }
}

export function cloneShowcase() {
  const picture = document.querySelector('#room-intro .showcase-art').cloneNode(true);
  picture.setAttribute('aria-hidden', 'true');
  return picture;
}
