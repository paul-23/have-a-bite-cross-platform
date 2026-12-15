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
