// WebKit on iPhone can provide one system tick when a native switch is
// activated during a gesture. It has no API for custom vibration patterns.
function createSwitch() {
  if (!navigator.maxTouchPoints) return null;
  const input = document.createElement('input');
  if (!('switch' in input)) return null;
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  const label = document.createElement('label');
  label.hidden = true;
  label.append(input);
  return label;
}

export function createWebHaptics() {
  let control, retryOnRelease = false;
  return (pattern, release) => {
    if (document.hidden) return false;
    if (typeof navigator.vibrate === 'function') {
      // Chrome may decline the first stroke until the finger is lifted.
      // Avoid replacing a successful pattern with a second vibration.
      if (release && !retryOnRelease) return;
      retryOnRelease = false;
      try {
        const accepted = navigator.vibrate(pattern);
        retryOnRelease = accepted === false && !release;
        if (accepted !== false) return true;
      } catch {
        // A browser or embedding policy may disable the vibration API.
      }
    }

    if (control === undefined) control = createSwitch();
    if (!control) return false;
    const container = document.querySelector('dialog[open]') || document.body;
    if (control.parentNode !== container) container.append(control);
    // Activate via the label so WebKit handles the switch itself. Only the
    // control state is observable, the hardware response is system-controlled.
    control.click();
    return true;
  };
}
