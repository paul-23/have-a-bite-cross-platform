// Some touch browsers support the system switch but not the Vibration API.
// WebKit only gives tactile feedback for a switch activated by the user.
export function usesSystemSwitch(native) {
  return !native && typeof navigator.vibrate !== 'function' && navigator.maxTouchPoints > 0
    && 'switch' in HTMLInputElement.prototype;
}

export function createWebHaptics() {
  let retryOnRelease = false;
  return (pattern, release) => {
    if (document.hidden || typeof navigator.vibrate !== 'function') return false;
    // Chrome may decline the first stroke until the finger is lifted.
    // Avoid replacing a successful pattern with a second vibration.
    if (release && !retryOnRelease) return;
    retryOnRelease = false;
    try {
      const accepted = navigator.vibrate(pattern);
      retryOnRelease = accepted === false && !release;
      return accepted !== false;
    } catch {
      return false;
    }
  };
}

// A switch only tracks the finger that pressed it. Keep that control under
// native tracking for the stroke, alternating the end of the track presented
// to the finger at each step. WebKit decides when to provide a tactile tick.
export function trackSwitchStroke(input) {
  let on = input.checked;
  return {
    step(dx, dy) {
      if (!dx && !dy) return;
      const vertical = Math.abs(dy) > Math.abs(dx);
      const forward = (vertical ? dy : dx) > 0;
      on = !on;
      input.style.writingMode = vertical ? 'vertical-lr' : 'horizontal-tb';
      input.style.direction = forward === on ? 'ltr' : 'rtl';
    },
    end() {
      input.style.removeProperty('writing-mode');
      input.style.removeProperty('direction');
    }
  };
}
