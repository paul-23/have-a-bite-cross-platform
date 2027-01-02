import { completeGame, rosterArrival } from './game-effects.js';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { createWebHaptics } from './web-haptics.js';

const tunes = {
  'last-call': ['triangle', [[587, 0, .09], [880, .06, .12], [1175, .13, .26]], .05],
  'last-caught': ['triangle', [[494, 0, .12, 370], [330, .11, .2, 196]], .048],
  'ah-hit': ['sine', [[659, 0, .11], [988, .055, .15]], .032],
  'ah-miss': ['triangle', [[330, 0, .12, 247], [196, .08, .14, 147]], .034],
  // La olla de Guindilla: la gota, el borbotón, el trago, el pan, el golpe de cocina y la bomba.
  'pot-drop': ['sine', [[300, 0, .1, 560], [660, .06, .09, 420]], .05],
  'pot-hot': ['sine', [[250, 0, .1, 470], [390, .07, .1, 640], [520, .15, .12, 800]], .05],
  'pot-sip': ['sine', [[620, 0, .12, 380], [480, .1, .13, 290], [360, .21, .2, 200]], .055],
  'pot-bread': ['triangle', [[220, 0, .07, 130], [523, .05, .13]], .042],
  'pot-clear': ['sine', [[523, 0, .1], [784, .06, .17]], .036],
  'pot-bomb': ['triangle', [[190, 0, .3, 46], [94, .03, .42, 34], [900, 0, .07, 160]], .075],
  // Madriguera: la carta en la mesa, la baza recogida, la presa y la apuesta clavada o fallada.
  'den-play': ['triangle', [[360, 0, .055, 190], [720, .02, .04, 380]], .042],
  'den-take': ['triangle', [[294, 0, .09, 440], [587, .08, .15]], .044],
  'den-hunt': ['triangle', [[220, 0, .08, 95], [440, .07, .08, 660], [880, .15, .2]], .056],
  'den-hit': ['sine', [[523, 0, .12], [659, .08, .13], [784, .16, .15], [1047, .25, .28]], .042],
  'den-miss': ['triangle', [[392, 0, .14, 330], [262, .13, .24, 185]], .042],
  // Anticuerpos: el golpe del virus, la rotura, la burbuja que estalla o se cierra, la cura, los robos, los cambios, el estornudo y la cinta.
  'germ-place': ['sine', [[260, 0, .09, 520], [660, .07, .13]], .046],
  'germ-hit': ['triangle', [[420, 0, .1, 120], [150, .05, .16, 70]], .06],
  'germ-break': ['triangle', [[520, 0, .06, 160], [240, .05, .1, 80], [120, .12, .24, 45]], .07],
  'germ-pop': ['sine', [[900, 0, .06, 1500], [380, .05, .09, 200]], .045],
  'germ-cure': ['sine', [[523, 0, .12], [659, .07, .13], [880, .14, .2]], .036],
  'germ-shield': ['sine', [[440, 0, .14, 700], [880, .1, .2]], .036],
  'germ-lock': ['triangle', [[660, 0, .06], [990, .07, .1], [1320, .15, .24]], .036],
  'germ-steal': ['triangle', [[210, 0, .26, 640], [700, .34, .07, 260], [560, .42, .22, 230]], .048],
  'germ-swap': ['sine', [[300, 0, .24, 760], [760, .2, .26, 300]], .042],
  'germ-sneeze': ['triangle', [[300, 0, .16, 460], [1400, .17, .09, 300], [900, .2, .16, 160]], .06],
  'germ-tape': ['triangle', [[190, 0, .1, 110], [190, .13, .1, 110], [420, .27, .2]], .055],
  bite: ['triangle', [[240, 0, .05, 90], [1150, .012, .028, 420], [180, .055, .07, 70], [860, .07, .03, 300]], .06],
  deal: ['triangle', [[800, 0, .043, 330], [970, .052, .044, 400], [1140, .10, .058, 590]], .028],
  result: ['sine', [[440, 0, .11], [587, .08, .22]], .035],
  unlock: ['sine', [[523, 0, .10], [784, .07, .16], [1046, .16, .22]], .038],
  vote: ['sine', [[554, 0, .13], [740, .055, .15]]],
  win: ['sine', [[440, 0, .22], [554, .055, .25], [659, .12, .28]]],
  notice: ['sine', [[698, 0, .17], [1046, .055, .20]]],
  // Short, quiet glides for drawing and erasing. The discovery and victory
  // melodies share the same notes, with a higher finish for a win.
  'michi-mark': ['sine', [[620, 0, .06, 900]], .027],
  'michi-erase': ['sine', [[540, 0, .065, 335]], .024],
  'michi-slide': ['sine', [[780, 0, .048, 1100], [305, 0, .065, 145]], .031],
  'michi-wipe': ['sine', [[640, 0, .048, 450], [255, 0, .065, 125]], .029],
  'michi-found': ['sine', [[587, 0, .14, 659], [880, .075, .19], [1175, .15, .26]], .052],
  'michi-miss': ['sine', [[392, 0, .12, 330], [294, .085, .2, 247]]],
  'michi-win': ['sine', [[587, 0, .20], [740, .075, .21], [880, .15, .26],
    [1175, .245, .38], [880, .39, .36], [1480, .39, .5]], .052]
};
for (const [i,hz] of [392,440,523,587,659,784].entries()) {
  tunes['chime-'+i] = ['sine',[[hz,0,.42],[hz*2.01,0,.15]],.047];
}
const tactile = {
  'last-call': 'success', 'last-caught': 'warning',
  'ah-hit': 'light', 'ah-miss': 'medium',
  'den-play': 'light', 'den-take': 'medium', 'den-hunt': 'warning', 'den-hit': 'success', 'den-miss': 'medium',
  'pot-drop': 'light', 'pot-hot': 'medium', 'pot-sip': 'warning', 'pot-bread': 'light', 'pot-clear': 'light', 'pot-bomb': 'warning',
  bite: 'medium', deal: 'light', result: 'medium', unlock: 'success', select: 'light', win: 'success', attack: 'warning', 'test-haptics': 'medium',
  'michi-mark': 'mark', 'michi-erase': 'mark', 'michi-release': 'light', 'michi-found': 'medium',
  'michi-slide': 'stroke', 'michi-wipe': 'stroke',
  'michi-miss': 'warning', 'michi-win': 'success'
};
const vibrations = { light: 20, mark: 36, stroke: 28, medium: [26, 35, 32], success: [30, 45, 50], warning: [45, 35, 45] };
const voting = phase => ['vote', 'review', 'star'].includes(phase);
const deal = (game, state) => {
  if (!state.match || ['lobby','finished','lost','won'].includes(state.phase)) return null;
  if (['motitas','totem-relampago','espectro-7','clue','orbit','fake-news','bite-party','duermevela','guindilla','madriguera'].includes(game)) return state.match + ':' + state.round;
  if (game === 'spark' || game === 'ultima') return state.match;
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
  const webHaptics = native ? null : createWebHaptics();
  let audio, felt = -Infinity;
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
      const [wave, notes, volume = .045] = tune, now = audio.currentTime;
      for (const [frequency, delay, duration, glide] of notes) {
        const oscillator = audio.createOscillator(), envelope = audio.createGain(), start = now + delay;
        oscillator.type = wave;
        oscillator.frequency.setValueAtTime(frequency, start);
        if (glide) oscillator.frequency.exponentialRampToValueAtTime(glide, start + duration * .7);
        envelope.gain.setValueAtTime(.001, start);
        envelope.gain.exponentialRampToValueAtTime(volume, start + .012);
        envelope.gain.exponentialRampToValueAtTime(.001, start + duration);
        oscillator.connect(envelope).connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start + duration);
      }
    }
  }

  function play(type) {
    if (host?.feedback) return host.feedback.play(type);
    const release = type === 'michi-release';
    if (native && release) return;
    // Lo que ya ha respondido a este toque con algo propio no suma además el de los botones.
    if (type === 'select' && performance.now() - felt < 60) return;
    const michi = type.startsWith('michi-') && !release;
    // In browsers without programmable vibration, pair the visual tick
    // with the short percussive sound used when drawing multiple marks.
    const pattern = type.startsWith('chime-') ? 'light' : tactile[type];
    const haptic = pattern && client.get('haptics', true);
    const simulate = haptic && !native && pattern === 'mark' && typeof navigator.vibrate !== 'function';
    const cue = simulate ? (type === 'michi-mark' ? 'michi-slide' : 'michi-wipe') : type;
    if ((type === 'notice' || michi) && audio?.state !== 'running') {
      const time = performance.now();
      void Promise.resolve(enableAudio()).then(() => {
        if (performance.now() - time < (michi ? 120 : 800)) playTune(cue);
      });
    } else playTune(cue);
    if (!haptic) return;
    if (type !== 'select') felt = performance.now();
    if (native) {
      const result = pattern !== 'success' && pattern !== 'warning'
        ? Haptics.impact({ style: pattern === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light })
        : Haptics.notification({ type: pattern === 'success' ? NotificationType.Success : NotificationType.Warning });
      return result.then(() => true, () => false);
    }
    return webHaptics(vibrations[pattern], release);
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
        if (document.body) rosterArrival(state, last);
        if (!last || last.code !== state.code) return;
        const ended = phase => ['finished','lost','won'].includes(phase);
        if (ended(state.phase) && !ended(last.phase) && !state.matchClosed) {
          const finale = () => {
            play(state.won ? (game === 'michi-club' ? 'michi-win' : 'win') : 'result');
            if (client && document.body) completeGame(client, game, state);
          };
          if (game !== 'organos') return finale();
          // Anticuerpos enseña antes la jugada que gana y avisa cuando corona a alguien.
          const timer = setTimeout(done, 5000);
          function done() {
            clearTimeout(timer);
            document.removeEventListener('hab:finale', done);
            finale();
          }
          document.addEventListener('hab:finale', done);
          return;
        }
        if (state.phase === 'result' && last.phase !== 'result') play('result');
        const nextDeal = deal(game, state);
        if (nextDeal && nextDeal !== deal(game, last)) play('deal');
        if (voting(state.phase) && state.phase !== last.phase) play('vote');

        if (game === 'organos' && state.seq > last.seq && state.actor !== state.me
          && attacked(last.players.find(p => p.id === state.me), state.players.find(p => p.id === state.me))) play('attack');
      });
    }
  };
}
