// Movement after Smooth (github.com/fursonek/smooth): the page says where things end up, and the
// browser's compositor takes them there on the springs in notes.css, whatever else is running.
const REDUCED_MOTION = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
const MIN_DISTANCE_PX = 0.5;
const FADE_MS = 150;

const isStill = () => Boolean(REDUCED_MOTION?.matches);

function spring(name) {
  const style = getComputedStyle(document.documentElement);
  return { easing: style.getPropertyValue(`--spring-${name}`), duration: parseFloat(style.getPropertyValue(`--spring-${name}-time`)) };
}

// Runs update, which redraws the rows of container, and lets each row in view glide from where it
// was to where it is now. Rows caught halfway carry on from there; new rows fade in.
export function glideRows(container, { selector, update }) {
  if (isStill()) return update();
  const before = new Map(rowsInView(container, selector).map(({ row, top }) => [rowKey(row), top]));
  update();
  const follow = spring("follow");
  const moves = rowsInView(container, selector).map(({ row, top }) => ({ row, distance: before.has(rowKey(row)) ? before.get(rowKey(row)) - top : null }));
  const furthest = Math.max(...moves.map(({ distance }) => Math.abs(distance ?? 0)));
  const animations = moves.flatMap(({ row, distance }) => {
    if (distance === null) return [row.animate([{ opacity: 0, transform: "scale(0.96)" }, {}], follow)];
    if (Math.abs(distance) < MIN_DISTANCE_PX) return [];
    const zIndex = Math.abs(distance) === furthest ? 2 : 1;
    return [row.animate([{ transform: `translateY(${distance}px)`, zIndex }, { transform: "none", zIndex }], follow)];
  });
  markGliding(container, animations);
}

const rowKey = (row) => row.dataset.noteId ?? row.dataset.taskId ?? (row.textContent || row.className);

function rowsInView(container, selector) {
  return [...container.querySelectorAll(selector)]
    .map((row) => ({ row, box: row.getBoundingClientRect() }))
    .filter(({ box }) => box.bottom > 0 && box.top < window.innerHeight)
    .map(({ row, box }) => ({ row, top: box.top }));
}

const latestGlide = new WeakMap();

// While rows pass over each other they need a background and must not be clipped by their card.
function markGliding(container, animations) {
  const glide = {};
  latestGlide.set(container, glide);
  container.classList.toggle("gliding", animations.length > 0);
  Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    if (latestGlide.get(container) === glide) container.classList.remove("gliding");
  });
}

export const isGliding = (container) => container.classList.contains("gliding");

const slides = new WeakMap();

// Runs update, which moves element sideways, and slides it there from where it is on screen.
export function slideSideways(element, update) {
  if (isStill()) return update();
  const before = element.getBoundingClientRect().left;
  slides.get(element)?.cancel();
  update();
  const distance = before - element.getBoundingClientRect().left;
  if (Math.abs(distance) >= MIN_DISTANCE_PX) slides.set(element, element.animate([{ transform: `translateX(${distance}px)` }, { transform: "none" }], spring("retreat")));
}

export function fadeHighlight({ from, to }) {
  if (isStill()) return;
  from?.animate([{ backgroundColor: "var(--selected)" }, {}], FADE_MS);
  to?.animate([{ backgroundColor: "transparent" }, {}], FADE_MS);
}

export function popCheck(item) {
  if (isStill()) return;
  item.animate([{ transform: "scale(0.7)" }, { transform: "none" }], { ...spring("bounce"), pseudoElement: "::before" });
}
