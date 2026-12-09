export function replayArtwork(root = document) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const art of root.querySelectorAll('[data-party-art]')) {
    const panel = art.closest('.party-preview, .game-hero');
    let timer;
    art.parentElement.addEventListener('click', () => {
      clearTimeout(timer);
      panel.classList.add('is-playing-art');
      timer = setTimeout(() => panel.classList.remove('is-playing-art'), 560);
    });
  }
}
