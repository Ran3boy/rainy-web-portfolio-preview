(() => {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  document.documentElement.classList.add("has-anchor-scroll");
  let anchorFrame = 0;
  function cancelAnchorScroll() {
    cancelAnimationFrame(anchorFrame);
    anchorFrame = 0;
  }
  function focusAnchor(target) {
    if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) {
      target.tabIndex = -1;
      target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
    }
    target.focus({ preventScroll: true });
  }
  function navigateToAnchor(target, hash) {
    cancelAnchorScroll();
    const startX = scrollX;
    const startY = scrollY;
    if (hash === location.hash) {
      target.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
    } else {
      // Let fragment navigation set the URL and history and resolve scroll margins.
      location.hash = hash;
    }
    focusAnchor(target);
    const deltaX = scrollX - startX;
    const deltaY = scrollY - startY;
    const distance = Math.hypot(deltaX, deltaY);
    if (reducedMotion.matches || distance < 2) return;

    // Restore the old position in the same frame, then travel to the native landing point.
    scrollTo({ left: startX, top: startY, behavior: "instant" });
    const duration = Math.min(380, 140 + 6 * Math.sqrt(distance));
    const started = performance.now();
    function advance(time) {
      const progress = Math.min((time - started) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      scrollTo({ left: startX + deltaX * eased, top: startY + deltaY * eased, behavior: "instant" });
      anchorFrame = progress < 1 ? requestAnimationFrame(advance) : 0;
    }
    anchorFrame = requestAnimationFrame(advance);
  }

  for (const type of ["wheel", "pointerdown", "keydown", "popstate"])
    window.addEventListener(type, cancelAnchorScroll, { passive: true });
  reducedMotion.addEventListener("change", cancelAnchorScroll);

  window.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.("a[href]");
    if (!link?.hash || (link.target && link.target !== "_self") || link.hasAttribute("download") ||
        link.matches(".skip-link-2, [data-enquire]") ||
        link.href.split("#")[0] !== location.href.split("#")[0]) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target?.getClientRects().length) return;
    link.closest("#rw-finder")?.addEventListener("close", () => focusAnchor(target), { once: true });
    if (reducedMotion.matches) return;
    event.preventDefault();
    navigateToAnchor(target, link.hash);
  });

  const mobile = document.querySelector(".mobile-nav-2");
  const services = document.querySelector(".nav-services-2");
  const disclosures = [mobile, services].filter(Boolean);
  for (const el of disclosures) {
    el.addEventListener("toggle", () => {
      if (el.open)
        for (const other of disclosures) if (other !== el) other.open = false;
    });
  }
  document.addEventListener("click", (e) => {
    for (const el of disclosures)
      if (el.open && !el.contains(e.target)) el.open = false;
  });
  document.addEventListener("focusin", (e) => {
    for (const el of disclosures)
      if (el.open && !el.contains(e.target)) el.open = false;
  });
  matchMedia("(min-width: 821px)").addEventListener("change", () =>
    disclosures.forEach((el) => (el.open = false)),
  );

  const dialog = document.getElementById("rw-finder");
  const trigger = document.querySelector(".finder-open-2");
  if (!dialog || !trigger || typeof dialog.showModal !== "function") return;
  document.documentElement.classList.add("has-nav-js");
  const input = dialog.querySelector("input");
  const status = dialog.querySelector("[role=status]");
  const groups = [...dialog.querySelectorAll(".finder-group-2")];
  const normalize = (value) =>
    value
      .toLocaleLowerCase("ru")
      .replaceAll("ё", "е")
      .replace(/[\s.-]+/g, "");
  function filter() {
    const term = normalize(input.value);
    let total = 0;
    for (const group of groups) {
      const items = [...group.querySelectorAll("a")];
      for (const item of items) {
        item.hidden = !normalize(item.dataset.terms).includes(term);
        if (!item.hidden) total++;
      }
      group.hidden = items.every((a) => a.hidden);
    }
    status.textContent = total
      ? "Найдено совпадений: " + total
      : "Совпадений нет. Попробуйте другое название.";
  }
  let opener;
  let origin;
  let waitingForHistory = false;
  function show(resetQuery, from = document.activeElement) {
    if (dialog.open || document.querySelector("dialog[open]")) return;
    origin = { url: location.href, left: scrollX, top: scrollY };
    opener = from;
    if (
      !opener ||
      opener === document.body ||
      disclosures.some((el) => el.contains(opener))
    )
      opener = trigger;
    disclosures.forEach((el) => (el.open = false));
    if (resetQuery) input.value = "";
    filter();
    dialog.showModal();
    input.focus();
  }
  function open(event) {
    if (waitingForHistory || document.querySelector("dialog[open]")) return;
    // Keep the source fragment and scroll position when opening or leaving search.
    history.pushState({ ...history.state, rwFinder: true }, "", location.href);
    show(true, event?.currentTarget);
  }
  function requestClose() {
    if (!dialog.open || waitingForHistory) return;
    if (history.state?.rwFinder) {
      waitingForHistory = true;
      history.back();
    } else dialog.close();
  }
  trigger.addEventListener("click", open);
  for (const action of document.querySelectorAll("[data-finder-open]")) {
    action.addEventListener("click", open);
  }
  input.addEventListener("input", filter);
  dialog
    .querySelector("button")
    .addEventListener("click", requestClose);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    requestClose();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    if (origin?.url === location.href)
      scrollTo({ left: origin.left, top: origin.top, behavior: "instant" });
  });
  dialog.addEventListener("click", (e) => {
    // Following the current fragment again does not produce a navigation event.
    const result = e.target.closest("a[href]");
    if (result?.hash && result.href === location.href && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      const section = document.getElementById(result.hash.slice(1));
      if (section) {
        e.preventDefault();
        const start = { left: scrollX, top: scrollY };
        dialog.addEventListener("close", () => {
          // Back can restore the fragment before the dialog finishes closing.
          if (!reducedMotion.matches) scrollTo({ ...start, behavior: "instant" });
          navigateToAnchor(section, result.hash);
        }, { once: true });
        requestClose();
        return;
      }
    }
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      requestClose();
  });
  document.addEventListener("keydown", (e) => {
    if (!dialog.open && document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") {
      if (dialog.open) {
        e.preventDefault();
        requestClose();
        return;
      }
      for (const el of disclosures)
        if (el.open) {
          e.preventDefault();
          el.open = false;
          el.querySelector("summary").focus();
          break;
        }
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !e.altKey) {
      e.preventDefault();
      if (dialog.open) requestClose();
      else open();
    }
  });
  window.addEventListener("popstate", () => {
    waitingForHistory = false;
    if (history.state?.rwFinder) show(false);
    else setTimeout(() => {
      // Restore the opener after the browser restores entry focus.
      if (!history.state?.rwFinder && dialog.open) dialog.close();
    }, 0);
  });
  if (history.state?.rwFinder) show(false);
})();
