// Stack It: the stack inspector. Hover (or tap, or focus) any point on the stack to
// see a magnified view of the bills there: which bill it is, how much money is
// stacked below it, and, for today's figure, who holds that part of the debt.
// While inspecting today's stack it splits into debt held by the public (green,
// bottom) and intragovernmental holdings (gold, top).

import { BILL_THICKNESS_M } from './scale.js';
import { formatHeight, formatNumber, formatPercent, formatUSDCompact } from './format.js';

export function createBreakdown({ stage, stackEl, tip, climb, getStack, debt }) {
  let enabled = true;
  let pinned = null; // the viewport y a tap pinned, or null

  const share = () => debt.public / debt.total;

  function content(y) {
    const stack = getStack();
    const altitude = Math.max(0, Math.min(stack.top, climb.altitudeAtY(y)));
    const bill = Math.floor(altitude / BILL_THICKNESS_M) + 1;
    const below = (bill - 1) * stack.denomination;
    const phase = ((altitude / BILL_THICKNESS_M) % 1) * 8; // the loupe's stripes slide as you move

    let holder = '';
    if (enabled && stack.publicTop != null) {
      const isPublic = altitude <= stack.publicTop;
      holder = `<span class="tip__row"><i class="swatch swatch--${isPublic ? 'public' : 'intra'}"></i>`
        + (isPublic
          ? `Held by the public: ${formatUSDCompact(debt.public)} of it (${formatPercent(share())})`
          : `Intragovernmental: ${formatUSDCompact(debt.intragov)} of it (${formatPercent(1 - share())})`)
        + '</span>';
    }
    return `
      <span class="loupe" aria-hidden="true" style="--phase:${phase.toFixed(2)}px"><span class="loupe__bill"></span></span>
      <span class="tip__body">
        <strong>Bill no. ${formatNumber(bill)}</strong>
        <span class="tip__row">${formatHeight(altitude)} up, with ${formatUSDCompact(below)} below it</span>
        ${holder}
        <span class="tip__note">${enabled ? 'Gold marks the intragovernmental part, on top.' : 'The public / intragovernmental split is for today’s figure only.'}</span>
      </span>`;
  }

  function show(x, y) {
    tip.innerHTML = content(y);
    tip.hidden = false;
    place(x, y);
    stage.classList.toggle('is-split', enabled);
  }
  function hide() {
    tip.hidden = true;
    stage.classList.remove('is-split');
  }
  function place(x, y) {
    const pad = 16;
    const { width, height } = tip.getBoundingClientRect();
    const left = Math.min(window.innerWidth - width - pad, x + 22);
    const top = Math.min(window.innerHeight - height - pad, Math.max(pad + 56, y - height / 2));
    tip.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  }
  const stackRight = () => stackEl.getBoundingClientRect().right;
  const eyeY = () => window.innerHeight * 0.62;

  stackEl.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && pinned == null) show(e.clientX, e.clientY);
  });
  stackEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && pinned == null) hide();
  });
  // Tap (touch has no hover), click, or Enter/Space pins the inspector at that point
  stackEl.addEventListener('click', (e) => {
    if (pinned != null) {
      pinned = null;
      hide();
    } else {
      pinned = e.detail === 0 ? eyeY() : e.clientY; // detail 0: keyboard-triggered click
      show(stackRight(), pinned);
    }
  });
  stackEl.addEventListener('focus', () => show(stackRight(), eyeY()));
  stackEl.addEventListener('blur', () => {
    pinned = null;
    hide();
  });
  stackEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      stackEl.click(); // a role="button" div doesn't do this by itself
    }
    if (e.key === 'Escape') {
      pinned = null;
      hide();
    }
  });
  // A pinned inspector follows the scroll: the bill under it changes as you climb
  window.addEventListener('scroll', () => {
    if (pinned != null && !tip.hidden) show(stackRight(), pinned);
  }, { passive: true });

  return {
    setDebt(next) {
      debt = next;
    },
    setEnabled(value) {
      enabled = value;
      if (!tip.hidden) hide();
    },
  };
}
