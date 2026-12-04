(() => {
  const section = document.querySelector("[data-project-geography]");
  if (!section) return;

  const board = section.querySelector("[data-pg-board]");
  const stage = board.parentElement;
  const markers = [...board.querySelectorAll("[data-pg-point]")];
  const targetSize = 44;
  const positions = new Map();
  const hoverInput = matchMedia("(hover: hover) and (pointer: fine)");
  let hoverDisclosure, hoverTimer;
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function placePopup(marker) {
    if (!positions.has(marker)) return;
    const [x, y] = positions.get(marker);
    const popup = marker.querySelector(".pg-popup");
    const width = popup.offsetWidth, height = popup.offsetHeight;
    const extra = (stage.clientHeight - board.clientHeight) / 2;
    const gap = targetSize / 2 + 5;
    const minX = 8, maxX = board.clientWidth - width - 8;
    const minY = 8 - extra, maxY = board.clientHeight + extra - height - 8;
    const candidates = [
      [x + gap, y - height / 2], [x - width - gap, y - height / 2],
      [x - width / 2, y + gap], [x - width / 2, y - height - gap],
      [minX, minY], [maxX, minY], [minX, maxY], [maxX, maxY],
    ];
    let best, bestCost = Infinity;
    for (const [px, py] of candidates) {
      const left = clamp(px, minX, maxX);
      const top = clamp(py, minY, maxY);
      const covered = [...positions.values()].filter(([mx, my]) =>
        mx >= left - 12 && mx <= left + width + 12 && my >= top - 12 && my <= top + height + 12
      ).length;
      const cost = covered * 10000 + Math.hypot(left + width / 2 - x, top + height / 2 - y);
      if (cost < bestCost) { best = [left, top]; bestCost = cost; }
    }
    marker.style.setProperty("--pg-popup-left", best[0] + "px");
    marker.style.setProperty("--pg-popup-top", best[1] + "px");
    marker.dataset.pgPositioned = "";
  }

  function arrangeMarkers() {
    const { width, height } = board.getBoundingClientRect();
    const extra = (stage.clientHeight - height) / 2;
    const inset = targetSize / 2 + 3;
    const used = [];

    for (const marker of markers) {
      const x = width * Number(marker.dataset.x) / 100;
      const y = height * Number(marker.dataset.y) / 100;
      let hit, bestGap = -1;
      // Try the real location first, then the closest touchable spot.
      for (let radius = 0; radius <= targetSize * 2; radius += targetSize / 4) {
        const directions = radius ? 12 : 1;
        for (let step = 0; step < directions; step++) {
          const angle = 2 * Math.PI * step / directions;
          const cx = clamp(x + radius * Math.cos(angle), inset, width - inset);
          const cy = clamp(y + radius * Math.sin(angle), inset - extra, height + extra - inset);
          const gap = Math.min(...used.map(([px, py]) => Math.hypot(cx - px, cy - py)));
          if (gap > bestGap) { hit = [cx, cy]; bestGap = gap; }
          if (bestGap >= targetSize) break;
        }
        if (bestGap >= targetSize) break;
      }
      const [hitX, hitY] = hit;
      used.push(hit);
      positions.set(marker, hit);
      const dx = hitX - x, dy = hitY - y;
      marker.style.setProperty("--pg-hit-x", hitX + "px");
      marker.style.setProperty("--pg-hit-y", hitY + "px");
      marker.style.setProperty("--pg-line-length", Math.hypot(dx, dy) + "px");
      marker.style.setProperty("--pg-line-angle", Math.atan2(dy, dx) + "rad");
    }
    const active = markers.find(marker => marker.querySelector(".pg-disclosure[open]"));
    if (active) placePopup(active);
  }

  function closeMarker(restoreFocus = false) {
    const open = board.querySelector(".pg-disclosure[open]");
    if (!open) return false;
    clearTimeout(hoverTimer);
    hoverDisclosure = null;
    open.open = false;
    if (restoreFocus) open.querySelector("summary").focus();
    return true;
  }

  document.addEventListener("click", event => {
    if (!event.target.closest("[data-pg-point]")) closeMarker();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const mapHasFocus = section.contains(document.activeElement);
    if ((mapHasFocus || hoverDisclosure) && closeMarker(mapHasFocus) && mapHasFocus) event.stopPropagation();
  });
  for (const marker of markers) {
    const disclosure = marker.querySelector("details");
    const pin = disclosure.querySelector("summary");
    const popup = disclosure.querySelector(".pg-popup");

    function cancelHoverClose() {
      if (hoverDisclosure === disclosure) clearTimeout(hoverTimer);
    }

    function scheduleHoverClose(event) {
      if (hoverDisclosure !== disclosure || event.pointerType !== "mouse") return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        if (hoverDisclosure === disclosure && !popup.contains(document.activeElement)) {
          hoverDisclosure = null;
          disclosure.open = false;
        }
      }, 170);
    }

    pin.addEventListener("pointerenter", event => {
      if (!hoverInput.matches || event.pointerType !== "mouse") return;
      clearTimeout(hoverTimer);
      if (disclosure.open) return;
      hoverDisclosure = disclosure;
      disclosure.open = true;
      placePopup(marker);
    });
    pin.addEventListener("pointerleave", scheduleHoverClose);
    popup.addEventListener("pointerenter", cancelHoverClose);
    popup.addEventListener("pointerleave", scheduleHoverClose);
    pin.addEventListener("click", event => {
      if (!disclosure.open) {
        event.preventDefault();
        disclosure.open = true;
        placePopup(marker);
        return;
      }
      if (hoverDisclosure !== disclosure) return;
      // The first click on an already-hovered pin keeps its card open.
      event.preventDefault();
      cancelHoverClose();
      hoverDisclosure = null;
    });
    disclosure.addEventListener("toggle", () => {
      if (disclosure.open) placePopup(marker);
      else {
        delete marker.dataset.pgPositioned;
        if (hoverDisclosure === disclosure) {
          cancelHoverClose();
          hoverDisclosure = null;
        }
      }
    });
  }

  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      stage.dataset.pgReveal = "shown";
      observer.disconnect();
    }, { threshold: .12 });
    stage.dataset.pgReveal = "waiting";
    stage.addEventListener("focusin", () => {
      observer.disconnect();
      delete stage.dataset.pgReveal;
    }, { once: true });
    observer.observe(stage);
  }

  arrangeMarkers();
  new ResizeObserver(arrangeMarkers).observe(stage);
})();
