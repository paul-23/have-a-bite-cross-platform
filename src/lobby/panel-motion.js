export function createPanelMotion(dialog, { scroller, tabs, grip, step, dragTabs, endTabDrag }) {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let closeTimer, gesture, backdropPress, scrollLock;

  function lockBackground() {
    const native = root.classList.contains('hab-native');
    const appleWeb = !native && CSS.supports('-webkit-touch-callout', 'none')
      && navigator.maxTouchPoints > 0;
    const screen = native ? dialog.closest('.hab-screen') : null;
    const background = root.classList.contains('hab-ios') ? screen?.querySelector(':scope > main') : screen;
    const x = window.scrollX, y = window.scrollY, top = background?.scrollTop;
    scrollLock = { appleWeb, background, x, y, top };
    if (appleWeb) {
      root.style.setProperty('--account-page-offset', -y + 'px');
      root.classList.add('account-page-fixed');
    }
    root.classList.add('account-modal-open');
  }

  function unlockBackground() {
    if (!scrollLock) return;
    const { appleWeb, background, x, y, top } = scrollLock;
    scrollLock = null;
    root.classList.remove('account-modal-open', 'account-page-fixed');
    root.style.removeProperty('--account-page-offset');
    if (appleWeb) window.scrollTo(x, y);
    if (background && background.scrollTop !== top) background.scrollTop = top;
  }

  function open() {
    clearTimeout(closeTimer);
    dialog.classList.remove('is-closing');
    resetDrag();
    if (dialog.open) return;
    if (!scrollLock) lockBackground();
    dialog.classList.toggle('is-entering', !reduced.matches);
    dialog.showModal();
  }

  function resetDrag() {
    dialog.classList.remove('is-dragging');
    dialog.style.removeProperty('--account-drag');
  }

  function close() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    if (reduced.matches) {
      dialog.close();
      return;
    }
    dialog.classList.remove('is-dragging', 'is-entering');
    dialog.classList.add('is-closing');
    closeTimer = setTimeout(() => dialog.close(), 175);
  }

  dialog.addEventListener('animationend', event => {
    if (event.target === dialog && event.animationName === 'account-enter') dialog.classList.remove('is-entering');
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clearTimeout(closeTimer);
    if (gesture?.inTabs && gesture.axis === 'tab') endTabDrag(false);
    gesture = null;
    backdropPress = false;
    dialog.classList.remove('is-closing', 'is-entering');
    resetDrag();
    unlockBackground();
  });

  function onBackdrop(event) {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  dialog.addEventListener('pointerdown', event => { backdropPress = onBackdrop(event); });
  dialog.addEventListener('click', event => {
    if (backdropPress && onBackdrop(event)) close();
    backdropPress = false;
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });

  function start(point, target) {
    if (!dialog.open || dialog.classList.contains('is-closing')
      || target.closest('input, select, textarea, [contenteditable]')) return null;
    return {
      x: point.clientX, y: point.clientY,
      inTabs: tabs.contains(target), inBody: scroller.contains(target),
      atTop: scroller.scrollTop <= 1,
      dx: 0, dy: 0, axis: null
    };
  }

  function move(point, event) {
    if (!gesture) return;
    const g = gesture;
    g.dx = point.clientX - g.x;
    g.dy = point.clientY - g.y;
    if (!g.axis) {
      if (Math.max(Math.abs(g.dx), Math.abs(g.dy)) < 8) return;
      if (Math.abs(g.dx) > Math.abs(g.dy) * 1.2) {
        g.axis = !tabs.hidden && (g.inTabs || g.inBody) ? 'tab' : 'native';
      } else {
        g.axis = g.dy > 0 && (!g.inBody || g.atTop) ? 'dismiss' : 'native';
      }
    }
    if (g.axis === 'native' || (g.axis === 'dismiss' && !event.cancelable)) return;
    if (event.cancelable) event.preventDefault();
    if (g.axis === 'tab' && g.inTabs) dragTabs(point.clientX, g.x);
    if (g.axis === 'dismiss' && !reduced.matches) {
      dialog.classList.remove('is-entering');
      dialog.classList.add('is-dragging');
      dialog.style.setProperty('--account-drag', Math.max(0, g.dy) * .78 + 'px');
    }
  }

  function finish(cancelled = false) {
    if (!gesture) return;
    const { axis, dx, dy, inTabs } = gesture;
    gesture = null;
    if (!cancelled && axis === 'dismiss' && dy >= 75) {
      close();
      return;
    }
    resetDrag();
    if (axis === 'tab') {
      if (inTabs) endTabDrag(!cancelled);
      else if (!cancelled && Math.abs(dx) >= 44) step(dx < 0 ? 1 : -1);
    }
  }

  dialog.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) {
      finish(true);
      return;
    }
    gesture = start(event.touches[0], event.target);
  }, { passive: true });
  dialog.addEventListener('touchmove', event => {
    if (event.touches.length === 1) move(event.touches[0], event);
  }, { passive: false });
  dialog.addEventListener('touchend', event => {
    if (gesture?.inTabs && gesture.axis === 'tab') {
      if (event.cancelable) event.preventDefault();
      if (event.changedTouches.length) dragTabs(event.changedTouches[0].clientX, gesture.x);
    }
    finish();
  }, { passive: false });
  dialog.addEventListener('touchcancel', () => finish(true), { passive: true });

  grip.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    gesture = start(event, grip);
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch' && grip.hasPointerCapture(event.pointerId)) move(event, event);
  });
  grip.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch') finish();
  });
  grip.addEventListener('lostpointercapture', event => {
    if (event.pointerType !== 'touch') finish(true);
  });

  let wheelTravel = 0, lastWheel = 0, wheelUsed = false;
  dialog.addEventListener('wheel', event => {
    if (tabs.hidden || event.ctrlKey) return;
    const onTabs = tabs.contains(event.target);
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (!onTabs && !(scroller.contains(event.target) && horizontal)) return;
    const delta = horizontal ? event.deltaX : event.deltaY;
    if (!delta) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel > 160) {
      wheelTravel = 0;
      wheelUsed = false;
    }
    lastWheel = now;
    wheelTravel += event.deltaMode ? delta * 17 : delta;
    if (!wheelUsed && Math.abs(wheelTravel) >= 28) {
      wheelUsed = true;
      step(Math.sign(wheelTravel));
    }
  }, { passive: false });

  return { open, close };
}
