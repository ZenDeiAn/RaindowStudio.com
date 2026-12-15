// Endless auto-scroll for a horizontally scrolling gallery: the pictures drift left → right on their own,
// and the visitor can still drag (mouse) or swipe (touch) back and forth. Only switches on when the row
// actually overflows; no auto-scroll with prefers-reduced-motion. Returns a cleanup function.

const SPEED = 28; // px per second
const RESUME_MS = 1500; // pause after the visitor lets go

export function attachMarquee(track: HTMLElement, reduce: boolean): () => void {
  const originals = [...track.children] as HTMLElement[];
  let clones: HTMLElement[] = [];
  let period = 0; // width of one full set of pictures
  let pos = 0;
  let raf = 0;
  let last = 0;
  let holdUntil = 0;
  let hovered = false;
  let visible = false;
  let drag: { x: number; pos: number; id: number } | null = null;
  let moved = 0;

  const wrap = () => {
    if (period <= 0) return;
    while (pos <= 0) pos += period;
    while (pos > period) pos -= period;
  };
  const apply = () => {
    track.scrollLeft = pos;
  };

  const enable = () => {
    if (clones.length || track.scrollWidth <= track.clientWidth + 4) return;
    clones = originals.map((n) => {
      const c = n.cloneNode(true) as HTMLElement;
      c.setAttribute('aria-hidden', 'true');
      c.querySelectorAll('a, button, [tabindex]').forEach((f) => f.setAttribute('tabindex', '-1'));
      track.appendChild(c);
      return c;
    });
    track.classList.add('is-marquee');
    period = clones[0].offsetLeft - originals[0].offsetLeft;
    if (period <= 0) {
      disable();
      return;
    }
    pos = period; // start one set in, so there is room to move either way
    apply();
  };
  const disable = () => {
    clones.forEach((c) => c.remove());
    clones = [];
    period = 0;
    track.classList.remove('is-marquee');
  };

  const tick = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (clones.length && !reduce && !drag && !hovered && visible && !document.hidden && now > holdUntil) {
      pos -= SPEED * dt; // content moves to the right
      wrap();
      apply();
    }
    raf = requestAnimationFrame(tick);
  };

  // touch swipes and trackpad scrolling move the row natively: follow them and keep the loop endless
  const onScroll = () => {
    if (!clones.length || drag) return;
    if (Math.abs(track.scrollLeft - pos) < 1.5) return; // our own write
    pos = track.scrollLeft;
    const before = pos;
    wrap();
    if (pos !== before) apply();
    holdUntil = performance.now() + RESUME_MS;
  };
  const onTouch = () => {
    holdUntil = performance.now() + RESUME_MS;
  };

  // mouse: drag to scroll
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !clones.length) return;
    drag = { x: e.clientX, pos, id: e.pointerId };
    moved = 0;
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    moved = Math.max(moved, Math.abs(dx));
    if (moved > 4 && !track.hasPointerCapture(e.pointerId)) {
      track.setPointerCapture(e.pointerId);
      track.classList.add('is-dragging');
    }
    pos = drag.pos - dx;
    wrap();
    apply();
  };
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    track.classList.remove('is-dragging');
    holdUntil = performance.now() + RESUME_MS;
  };
  // a drag must not open the lightbox
  const onClick = (e: MouseEvent) => {
    if (moved > 4) {
      e.stopPropagation();
      e.preventDefault();
      moved = 0;
    }
  };
  const onEnter = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') hovered = true;
  };
  const onLeave = () => {
    hovered = false;
  };
  const noDragImg = (e: DragEvent) => e.preventDefault();

  track.addEventListener('scroll', onScroll, { passive: true });
  track.addEventListener('touchstart', onTouch, { passive: true });
  track.addEventListener('touchend', onTouch, { passive: true });
  track.addEventListener('pointerdown', onDown);
  track.addEventListener('pointermove', onMove);
  track.addEventListener('pointerup', onUp);
  track.addEventListener('pointercancel', onUp);
  track.addEventListener('pointerenter', onEnter);
  track.addEventListener('pointerleave', onLeave);
  track.addEventListener('click', onClick, true);
  track.addEventListener('dragstart', noDragImg);

  const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
  io.observe(track);
  let resizeTimer = 0;
  const ro = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      disable();
      enable();
    }, 150);
  });
  ro.observe(track);
  if (originals[0]) ro.observe(originals[0]); // the row can start overflowing without the row itself resizing (styles, fonts)

  enable();
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(resizeTimer);
    io.disconnect();
    ro.disconnect();
    track.removeEventListener('scroll', onScroll);
    track.removeEventListener('touchstart', onTouch);
    track.removeEventListener('touchend', onTouch);
    track.removeEventListener('pointerdown', onDown);
    track.removeEventListener('pointermove', onMove);
    track.removeEventListener('pointerup', onUp);
    track.removeEventListener('pointercancel', onUp);
    track.removeEventListener('pointerenter', onEnter);
    track.removeEventListener('pointerleave', onLeave);
    track.removeEventListener('click', onClick, true);
    track.removeEventListener('dragstart', noDragImg);
    disable();
  };
}
