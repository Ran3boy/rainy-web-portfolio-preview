(() => {
  if (!Element.prototype.animate) return;

  const motionOff = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
  const hovering = matchMedia("(hover: hover) and (pointer: fine)");
  const lights = new Map();

  function sweep(surface) {
    const light = lights.get(surface);
    if (motionOff.matches || !light || light.getAnimations().length) return;

    // The reflection is separate from the content and never delays a state change.
    light.animate([
      { transform: "translate3d(-52%, 0, 0)", opacity: .78 },
      { transform: "translate3d(65%, 0, 0)", opacity: .78 },
    ], { duration: 1320, easing: "cubic-bezier(.22,.61,.36,1)" });
  }

  for (const surface of document.querySelectorAll("[data-glass-glint]")) {
    const clip = document.createElement("span");
    const light = document.createElement("span");
    clip.className = "glass-glint-clip";
    clip.setAttribute("aria-hidden", "true");
    light.className = "glass-glint-light";
    clip.append(light);
    surface.prepend(clip);
    lights.set(surface, light);

    surface.addEventListener("pointerenter", event => {
      if (event.pointerType === "mouse" && hovering.matches) sweep(surface);
    });
  }

  const estimate = document.getElementById("estimate-sheet");
  estimate?.closest("form").addEventListener("change", event => {
    const control = event.target;
    if (control.matches('input[name="format"]:not(:focus-visible)')) sweep(estimate);
  });

  motionOff.addEventListener("change", () => {
    if (motionOff.matches) {
      for (const light of lights.values()) light.getAnimations().forEach(animation => animation.cancel());
    }
  });
})();
