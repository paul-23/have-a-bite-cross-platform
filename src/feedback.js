import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const tunes = {
  deal: ['sine', [[330, 0, .055], [494, .038, .10]]],
  vote: ['sine', [[554, 0, .13], [740, .055, .15]]],
  win: ['sine', [[440, 0, .22], [554, .055, .25], [659, .12, .28]]],
  notice: ['sine', [[698, 0, .17], [1046, .055, .20]]]
};
const voting = phase => ['vote', 'review', 'star'].includes(phase);
const deal = (game, state) => {
  if (game === 'frases' && state.phase === 'submit') return state.match + ':' + state.round;
  if (game === 'secuencia' && state.level > 0) return state.match + ':' + state.level;
  if (game === 'codicia' && state.round > 0) return state.match + ':' + state.round;
  if (game === 'organos' || game === 'simbolos') return state.match;
  return null;
};

function attacked(before, after) {
  if (!before || !after) return false;
  const current = new Map(after.body.map(organ => [organ.id, organ]));
  return before.body.some(organ => {
    const next = current.get(organ.id);
    return !next || organ.layers[0]?.type !== 'virus' && next.layers[0]?.type === 'virus';
  }) || (before.count > 0 && after.count === 0);
}

export function createFeedback(client, native, host) {
  let audio;
  function enableAudio() {
    if (host?.feedback) return host.feedback.enableAudio();
    if (client.get('sound', true) === false) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audio ||= new Audio();
      if (['suspended', 'interrupted'].includes(audio.state)) return audio.resume().catch(() => {});
    } catch {}
  }

  function playTune(type) {
    const tune = tunes[type];
    if (tune && audio?.state === 'running' && client.get('sound', true)) {
      const [wave, notes] = tune, now = audio.currentTime;
      for (const [frequency, delay, duration] of notes) {
        const oscillator = audio.createOscillator(), envelope = audio.createGain(), start = now + delay;
        oscillator.type = wave;
        oscillator.frequency.value = frequency;
        envelope.gain.setValueAtTime(.001, start);
        envelope.gain.exponentialRampToValueAtTime(.045, start + .012);
        envelope.gain.exponentialRampToValueAtTime(.001, start + duration);
        oscillator.connect(envelope).connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start + duration);
      }
    }
  }

  function play(type) {
    if (host?.feedback) return host.feedback.play(type);
    if (type === 'notice' && audio?.state !== 'running') {
      const time = performance.now();
      void Promise.resolve(enableAudio()).then(() => {
        if (performance.now() - time < 800) playTune(type);
      });
    } else playTune(type);
    if (!client.get('haptics', true) || !['select', 'win', 'attack'].includes(type)) return;
    if (native) {
      const result = type === 'select'
        ? Haptics.impact({ style: ImpactStyle.Light })
        : Haptics.notification({ type: type === 'win' ? NotificationType.Success : NotificationType.Warning });
      void result.catch(() => {});
    } else {
      navigator.vibrate?.(type === 'select' ? 12 : type === 'win' ? [30, 45, 50] : [45, 35, 45]);
    }
  }

  document.addEventListener('pointerup', enableAudio, { passive: true, capture: true });
  document.addEventListener('keydown', enableAudio, { capture: true });
  return {
    play,
    enableAudio,
    bind(game, socket) {
      document.addEventListener('click', event => {
        if (event.target.closest('button.card, button.symbol, button.white-card, button.entry-card, [data-card]')) play('select');
      }, { capture: true });
      let previous;
      socket.on('state', state => {
        const last = previous;
        previous = state;
        if (!last || last.code !== state.code) return;
        const nextDeal = deal(game, state);
        if (nextDeal && nextDeal !== deal(game, last)) play('deal');
        if (voting(state.phase) && state.phase !== last.phase) play('vote');
        if (state.won && !last.won) play('win');
        if (game === 'organos' && state.seq > last.seq && state.actor !== state.me
          && attacked(last.players.find(p => p.id === state.me), state.players.find(p => p.id === state.me))) play('attack');
      });
    }
  };
}
