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
export function trackSwitchStroke(input, start = performance.now()) {
  // Before WebKit starts following a held switch (~200 ms), moves only
  // position its first tick. Counting them would reverse the next pulse.
  let on = input.checked;
  let tracking = false;
  return {
    get held() { return performance.now() - start >= 200; },
    move(now = performance.now()) {
      // The first native move can occur while still over the same tile.
      if (!tracking && input.style.direction && now - start >= 200) tracking = true;
    },
    step(dx, dy, now = performance.now()) {
      if (!dx && !dy) return;
      const vertical = Math.abs(dy) > Math.abs(dx);
      const forward = (vertical ? dy : dx) > 0;
      if (tracking) on = !on;
      else {
        on = !input.checked;
        tracking = now - start >= 200;
      }
      input.style.writingMode = vertical ? 'vertical-lr' : 'horizontal-tb';
      input.style.direction = forward === on ? 'ltr' : 'rtl';
    },
    end() {
      input.style.removeProperty('writing-mode');
      input.style.removeProperty('direction');
    }
  };
}

// A single touch sample may span several tiles. Space the ticks far enough
// apart that navigator.vibrate doesn't replace the previous pulse. Bound the
// tail to four ticks (192 ms) even on the largest daily board. A whole
// five-cell flick can still play one distinct tick per changed square.
export function strokeFeedback(play) {
  const spacing = 48, maxTail = 4;
  let timer, pending = 0, last = -Infinity;
  function flush() {
    timer = undefined;
    if (!pending) return;
    pending--;
    last = performance.now();
    play();
    if (pending) timer = setTimeout(flush, spacing);
  }
  return {
    step(count = 1) {
      pending = Math.min(maxTail + 1, pending + count);
      const wait = spacing - (performance.now() - last);
      if (wait <= 0) {
        clearTimeout(timer);
        flush();
      } else {
        pending = Math.min(pending, maxTail);
        timer ??= setTimeout(flush, wait);
      }
    },
    end() {
      return Number.isFinite(last);
    },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      pending = 0;
    }
  };
}
