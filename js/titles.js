// Stack It: chapter title cards. Crossing into a new chapter shows its number and name
// large across the sky for a moment, like a title card in a documentary. Decorative
// (aria-hidden): the same text is in the chapter's card. Held back during guided tours.

export function createChapterTitles({ root, chapters, isBusy }) {
  const seal = root.querySelector('.chapter-title__seal');
  const kicker = root.querySelector('.chapter-title__kicker');
  const name = root.querySelector('.chapter-title__name');
  let current = null;
  let timer = 0;

  function show(chapter) {
    const n = chapters.indexOf(chapter) + 1;
    seal.textContent = String(n);
    kicker.textContent = `Chapter ${n}`;
    name.textContent = chapter.title;
    root.classList.remove('is-showing');
    void root.offsetWidth; // restart the animation
    root.classList.add('is-showing');
  }

  return function update({ chapter }) {
    if (chapter === current) return;
    current = chapter;
    clearTimeout(timer);
    // Wait for the reader to settle in the chapter, so fast scrolling doesn't flash titles
    timer = setTimeout(() => {
      if (current === chapter && document.documentElement.classList.contains('is-climbing') && !isBusy()) show(chapter);
    }, 220);
  };
}

/** Count a figure up from zero on arrival (skipped with reduced motion). */
export function countUp(el, to, format, { duration = 1600, reducedMotion = false } = {}) {
  if (reducedMotion) {
    el.textContent = format(to);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = t === 1 ? 1 : 1 - 2 ** (-10 * t); // fast start, gentle landing
    el.textContent = format(to * eased);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
