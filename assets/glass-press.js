(() => {
  const canPress = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");
  const surfaces = document.querySelectorAll("[data-glass-glint], .ww-reel-case, .eg-card, .sd-panels");
  let active;
  let frame = 0;
  let pointerX;
  let pointerY;

  function rest() {
    if (active) {
      active.surface.removeAttribute("data-glass-pressed");
      active.plane.style.removeProperty("transform");
    }
    active = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function paint() {
    frame = 0;
    if (!active) return;
    const { surface, plane, dent } = active;
    const { left, top, width, height } = surface.getBoundingClientRect();
    const x = pointerX - left;
    const y = pointerY - top;
    if (!width || !height || x < 0 || y < 0 || x > width || y > height) {
      rest();
      return;
    }
    const pitch = (1 - y * 2 / height) * 1.65;
    const yaw = (x * 2 / width - 1) * 1.8;
    plane.style.transform = `perspective(960px) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg) translateZ(-1.4px)`;
    dent.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    surface.setAttribute("data-glass-pressed", "");
  }

  function schedule() {
    if (active && !frame) frame = requestAnimationFrame(paint);
  }

  for (const surface of surfaces) {
    const plane = document.createElement("span");
    const clip = document.createElement("span");
    const dent = document.createElement("span");
    plane.className = "glass-press-plane";
    clip.className = "glass-press-clip";
    dent.className = "glass-press-dent";
    plane.setAttribute("aria-hidden", "true");
    clip.setAttribute("aria-hidden", "true");
    clip.append(dent);
    surface.prepend(plane, clip);
    surface.setAttribute("data-glass-press-ready", "");
    const material = { surface, plane, dent };

    function follow(event) {
      if (!canPress.matches || event.pointerType !== "mouse") return;
      if (active !== material) {
        rest();
        active = material;
      }
      pointerX = event.clientX;
      pointerY = event.clientY;
      schedule();
    }

    surface.addEventListener("pointerenter", follow);
    surface.addEventListener("pointermove", follow);
    surface.addEventListener("pointerleave", () => {
      if (active === material) rest();
    });
  }

  canPress.addEventListener("change", rest);
  window.addEventListener("scroll", schedule, { passive: true, capture: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("blur", rest);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) rest();
  });
})();
