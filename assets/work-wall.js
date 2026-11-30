// Native history restores the scroll position. Return the keyboard to the case or report it opened.
(() => {
  const wall = document.querySelector("#works, [data-case-browser]");
  if (!wall) return;
  const reel = wall.querySelector("[data-case-reel]");
  const track = reel?.querySelector("[data-reel-track]");
  const backNavigation = performance.getEntriesByType("navigation")[0]?.type === "back_forward";
  let activeFilter = "all";
  let restoreFilter;

  function revealCard(card) {
    const left = card.offsetLeft;
    if (left < track.scrollLeft - 1 || left + card.offsetWidth > track.scrollLeft + track.clientWidth + 1) {
      track.scrollTo({left, behavior: "instant"});
    }
  }
  if (track) {
    const cards = [...track.children];
    let visibleCards = cards.filter(card => !card.hidden);
    const controls = reel.querySelector(".ww-reel-controls");
    const previous = controls.querySelector("[data-reel-prev]");
    const next = controls.querySelector("[data-reel-next]");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let destination = null;

    function sync() {
      const end = track.scrollWidth - track.clientWidth;
      if (destination !== null && Math.abs(track.scrollLeft - destination) < 2) destination = null;
      previous.setAttribute("aria-disabled", String(track.scrollLeft <= 1));
      next.setAttribute("aria-disabled", String(track.scrollLeft >= end - 1));
      controls.hidden = end <= 1;
    }
    function step(direction) {
      const position = destination ?? track.scrollLeft;
      const end = track.scrollWidth - track.clientWidth;
      const stops = visibleCards.map(card => Math.min(card.offsetLeft, end));
      const target = direction > 0
        ? stops.find(left => left > position + 1)
        : stops.reverse().find(left => left < position - 1);
      if (target === undefined) return;
      destination = target;
      track.scrollTo({left: target, behavior: reduced.matches ? "instant" : "smooth"});
    }
    previous.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    track.addEventListener("scroll", sync, { passive: true });
    track.addEventListener("scrollend", () => { destination = null; sync(); });
    for (const event of ["pointerdown", "wheel"]) {
      track.addEventListener(event, () => { destination = null; }, { passive: true });
    }
    track.addEventListener("focusin", event => {
      const link = event.target.closest("a:focus-visible");
      if (link) requestAnimationFrame(() => {
        if (document.activeElement === link) revealCard(link.closest("li"));
      });
    });
    track.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const i = visibleCards.indexOf(event.target.closest("li"));
      if (i < 0) return;
      const last = visibleCards.length - 1;
      const index = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last }[event.key];
      if (index === undefined) return;
      event.preventDefault();
      const card = visibleCards[Math.max(0, Math.min(last, index))];
      destination = null;
      card.querySelector("a").focus({ preventScroll: true });
      revealCard(card);
    });
    new ResizeObserver(() => { destination = null; sync(); }).observe(track);

    const filters = reel.querySelector("[data-reel-filters]");
    if (filters) {
      const buttons = [...filters.querySelectorAll("[data-reel-filter]")];
      const emptyViews = [...reel.querySelectorAll("[data-reel-empty]")];
      const status = reel.querySelector("[data-reel-status]");
      const plurals = new Intl.PluralRules("ru");
      const cases = { one: "кейс", few: "кейса", many: "кейсов", other: "кейса" };

      restoreFilter = (key, announce) => {
        if (key === activeFilter || !buttons.some(button => button.dataset.reelFilter === key)) return;
        activeFilter = key;
        for (const button of buttons) {
          button.setAttribute("aria-pressed", String(button.dataset.reelFilter === key));
        }
        for (const card of cards) {
          card.hidden = key === "all"
            ? card.hasAttribute("data-reel-only")
            : !card.dataset.reelCategory?.split(/\s+/).includes(key);
        }
        visibleCards = cards.filter(card => !card.hidden);
        const count = visibleCards.length;
        track.dataset.reelCount = String(count);
        track.hidden = count === 0;
        for (const view of emptyViews) view.hidden = count > 0 || view.dataset.reelEmpty !== key;
        destination = null;
        track.scrollTo({left: 0, behavior: "instant"});
        sync();
        if (announce) {
          status.textContent = count
            ? `${count} ${cases[plurals.select(count)]}`
            : emptyViews.find(view => !view.hidden)?.querySelector("p").textContent ?? "";
        }
      };
      for (const button of buttons) {
        button.addEventListener("click", () => restoreFilter(button.dataset.reelFilter, true));
      }
      filters.hidden = false;
      if (backNavigation) restoreFilter(history.state?.workReturn?.filter, false);
    }
    sync();
  }

  function matchingLinks(href, inReel) {
    return [...wall.querySelectorAll("a[href]")].filter(link =>
      link.getAttribute("href") === href && Boolean(track?.contains(link)) === inReel
    );
  }

  wall.addEventListener("click", event => {
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest("a[href]");
    if (link && !link.hasAttribute("data-enquire") && link.origin === location.origin && !link.target && link.pathname !== location.pathname && !link.hasAttribute("data-view-title")) {
      const href = link.getAttribute("href");
      const inReel = Boolean(track?.contains(link));
      const state = { ...history.state, workReturn: {
        href,
        inReel,
        index: matchingLinks(href, inReel).indexOf(link),
        filter: activeFilter,
        scroll: track?.scrollLeft,
      } };
      history.replaceState(state, "");
    }
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted && !backNavigation) return;
    const saved = history.state?.workReturn;
    if (!saved) return;
    const scroll = history.state.workScroll;
    const entry = typeof saved === "string"
      ? {href: saved, inReel: Number.isFinite(scroll), index: 0, scroll}
      : saved;
    restoreFilter?.(entry.filter, false);
    const link = matchingLinks(entry.href, entry.inReel)[entry.index];
    if (track && Number.isFinite(entry.scroll)) {
      track.scrollTo({left: entry.scroll, behavior: "instant"});
      if (entry.inReel && link) revealCard(link.closest("li"));
    }
    if (link) link.focus({ preventScroll: true });
    const nextState = { ...history.state };
    delete nextState.workReturn;
    delete nextState.workScroll;
    history.replaceState(nextState, "");
  });
})();
