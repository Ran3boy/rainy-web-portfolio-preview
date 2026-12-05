(() => {
  const motion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");
  const surfaces = [
    ".ww-advertising", ".ww-report", ".quote-sheet", ".sd-panels", ".ww-reel-case", ".eg-card", ".rw-lead-card", ".rw-related-card",
    ".lc-spread", ".da-spread", ".case-site-feature", ".mc-work", ".mc-archive-entry", ".ec-volt-edition",
    ".mc-result:not(.mc-svyatsy .mc-result)", ".paid-case-teaser", ".case-sequence > a",
    ".sd-surface", ".sl-commission", ".sl-delivery", ".sh-proof", ".sh-seo-implementation",
    ".sh-links-spread article", ".sh-tool-pair", ".sh-first-month", ".sh-seo-start a",
    ".sp-proof", ".sp-measure", ".sp-map-evidence", ".ca-panel", ".ca-estimate", ".do-choices", ".do-rate",
    ".an-case", ".an-offer", ".tg-panel", ".tg-prices", ".st-offer", ".ds-panel", ".ds-case",
    ".smm-panel", ".serm-panel", ".pc-offer", ".pc-video-brief", ".ew-feature",
    ".im-offer", ".im-first-month", ".im-prices", ".sm-decision", ".al-handoff", ".sl-proof-image",
    ".ed-action", ".ed-toolkit a", ".journal-story:has(.journal-cover)", ".rw-faq-item[open]",
  ].join(",");
  const gestureControls = "input, textarea, select, [contenteditable], [role='slider'], .eg-compare-stage";
  const settling = new Map();
  let active;
  let frame = 0;

  function observeReflections() {
    if (!window.IntersectionObserver || !Element.prototype.animate) return;
    const rowSelector = ".ww-highlights, .h-reasons > ul";
    const reflectiveSurfaces = ".ww-advertising, .ww-report, .h-reasons > ul > li, .quote-sheet, .sd-panels";
    const cards = new Map();
    const groups = new Map();
    const preference = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
    const threshold = .18;
    const observer = new IntersectionObserver(entries => {
      const updatedGroups = new Set();
      for (const entry of entries) {
        const card = cards.get(entry.target);
        const { group } = card;
        card.visible = entry.isIntersecting && entry.intersectionRatio >= threshold;
        if (!card.visible && group.running?.card === card) group.running.animation.cancel();
        updatedGroups.add(group);
      }
      for (const group of updatedGroups) advance(group);
    }, { threshold });

    function advance(group) {
      if (group.running || !preference.matches || document.hidden) return;
      const card = group.cards.find(item => item.visible && !item.started);
      if (!card) return;

      card.started = true;
      const animation = card.light.animate([
        { transform: "translate3d(-52%, 0, 0)", opacity: .78 },
        { transform: "translate3d(65%, 0, 0)", opacity: .78 },
      ], { duration: 1320, easing: "cubic-bezier(.22,.61,.36,1)" });
      group.running = { card, animation };

      function next() {
        observer.unobserve(card.target);
        group.running = null;
        advance(group);
      }
      animation.finished.then(next, next);
    }

    function updateObservation() {
      if (preference.matches && !document.hidden) {
        for (const card of cards.values()) {
          if (!card.started) observer.observe(card.target);
        }
        return;
      }

      observer.disconnect();
      for (const card of cards.values()) card.visible = false;
      for (const group of groups.values()) group.running?.animation.cancel();
    }

    for (const surface of document.querySelectorAll(reflectiveSurfaces)) {
      const clip = document.createElement("span");
      const light = document.createElement("span");
      clip.className = "glass-reflection-clip";
      clip.setAttribute("aria-hidden", "true");
      light.className = "glass-reflection-light";
      clip.append(light);
      surface.prepend(clip);
      surface.classList.add("glass-reflective");
      const row = surface.closest(rowSelector) || surface;
      if (!groups.has(row)) groups.set(row, { cards: [], running: null });
      const group = groups.get(row);
      // The service artwork covers the glass. Wait for the text area below it.
      const target = surface.querySelector(".sd-copy") || surface;
      const card = { group, light, target, visible: false, started: false };
      group.cards.push(card);
      cards.set(target, card);
    }
    if (!cards.size) return;
    preference.addEventListener("change", updateObservation);
    document.addEventListener("visibilitychange", updateObservation);
    updateObservation();
  }

  observeReflections();

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function transform(distance, pitch, yaw, depth) {
    return `perspective(${distance}px) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg) translateZ(${depth.toFixed(2)}px)`;
  }

  function release(animate) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!active) return;

    const { surface, bounds, distance, pitch, yaw, depth } = active;
    const painted = surface.style.transform;
    active = undefined;
    surface.style.removeProperty("transform");
    if (!animate || !painted || !surface.animate) return;

    const animation = surface.animate([
      { transform: painted },
      { transform: transform(distance, 0, 0, 0) },
    ], { duration: 195, easing: "cubic-bezier(.23,1,.32,1)" });
    settling.set(surface, { animation, bounds, pitch, yaw, depth });
    animation.finished.then(() => settling.delete(surface), () => {});
  }

  function reset() {
    release(false);
    for (const { animation } of settling.values()) animation.cancel();
    settling.clear();
  }

  function paint(now) {
    frame = 0;
    if (!active) return;
    const { surface, distance, angle, targetX, targetY, targetDepth, previousTime } = active;
    const blend = 1 - Math.exp(-clamp(now - previousTime, 8, 32) / 36);
    active.previousTime = now;
    active.pitch += (targetY * angle - active.pitch) * blend;
    active.yaw += (targetX * angle - active.yaw) * blend;
    active.depth += (targetDepth - active.depth) * blend;

    const moving = Math.abs(targetY * angle - active.pitch) > .02
      || Math.abs(targetX * angle - active.yaw) > .02 || Math.abs(targetDepth - active.depth) > .02;
    const { pitch, yaw, depth } = active;
    surface.style.transform = transform(distance, pitch, yaw, depth);
    if (moving) frame = requestAnimationFrame(paint);
  }

  document.addEventListener("pointermove", event => {
    if (!motion.matches || event.pointerType !== "mouse" || event.buttons || !(event.target instanceof Element)) return;
    let surface = event.target.closest(surfaces);
    // A spread can contain smaller panels. Move the complete card once.
    for (let parent = surface?.parentElement?.closest(surfaces); parent; parent = parent.parentElement?.closest(surfaces)) {
      surface = parent;
    }
    if (!surface || event.target.closest(gestureControls) || surface.matches(":focus-visible, :has(:focus-visible)")) {
      release(true);
      return;
    }

    if (active?.surface !== surface) {
      release(true);
      const returning = settling.get(surface);
      if (!returning && getComputedStyle(surface).transform !== "none") return;
      const progress = returning?.animation.effect.getComputedTiming().progress ?? 1;
      const bounds = returning?.bounds ?? surface.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      if (returning) {
        returning.animation.cancel();
        settling.delete(surface);
      }
      const size = Math.max(bounds.width, bounds.height);
      active = {
        surface, bounds, distance: Math.max(720, Math.round(size * 1.28)), angle: Math.min(5.6, 3200 / size),
        pitch: (returning?.pitch ?? 0) * (1 - progress), yaw: (returning?.yaw ?? 0) * (1 - progress),
        depth: (returning?.depth ?? 0) * (1 - progress), previousTime: performance.now() - 16,
      };
    }

    // Measure the flat card once per visit. Easing to flat close to its edges keeps hit testing stable.
    const { left, top, width, height } = active.bounds;
    const x = event.clientX - left;
    const y = event.clientY - top;
    const edge = clamp(Math.min(x, y, width - x, height - y) / 18, 0, 1);
    active.targetX = (2 * x / width - 1) * edge;
    active.targetY = (1 - 2 * y / height) * edge;
    active.targetDepth = -2.8 * edge;
    if (!frame) frame = requestAnimationFrame(paint);
  }, { passive: true });

  document.addEventListener("pointerout", event => {
    if (event.relatedTarget === null) release(true);
  }, { passive: true });
  document.addEventListener("pointerdown", reset, { passive: true, capture: true });
  document.addEventListener("keydown", reset, { capture: true });
  window.addEventListener("scroll", reset, { passive: true, capture: true });
  window.addEventListener("resize", reset, { passive: true });
  window.addEventListener("blur", reset);
  motion.addEventListener("change", reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset();
  });
})();
