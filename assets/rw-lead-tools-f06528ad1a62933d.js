(() => {
  const dialog = document.getElementById("rw-lead-tools");
  const template = dialog?.querySelector("template");
  if (!dialog?.showModal || !template) return;

  const toolKeys = new Set([...template.content.querySelectorAll("[data-lead-panel]")].map(panel => panel.dataset.leadPanel));
  let openTool;
  for (const link of document.querySelectorAll("[data-lead-open]")) {
    if (!toolKeys.has(link.dataset.leadOpen)) continue;
    if (link instanceof HTMLButtonElement) link.hidden = false;
    link.setAttribute("aria-haspopup", "dialog");
    link.setAttribute("aria-controls", dialog.id);
    link.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (!openTool) {
        template.replaceWith(template.content);
        openTool = bindTools();
      }
      openTool(link);
    });
  }

  function bindTools() {
    const panels = new Map([...dialog.querySelectorAll("[data-lead-panel]")].map(panel => [panel.dataset.leadPanel, panel]));
    const closeButton = dialog.querySelector("[data-lead-close]");
    const viewport = window.visualViewport;
    let origin = null;

    function updateViewport() {
      if (!dialog.open || !viewport) return;
      dialog.style.setProperty("--rw-lead-visual-height", viewport.height + "px");
      dialog.style.setProperty("--rw-lead-visual-top", viewport.offsetTop + "px");
    }

    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);

    function forward(preset) {
      const opener = origin;
      dialog.close();
      document.dispatchEvent(new CustomEvent("rw:lead-enquiry", { detail: { preset, origin: opener } }));
    }

    function openPanel(link) {
      origin = link;
      const selected = panels.get(link.dataset.leadOpen);
      for (const panel of panels.values()) panel.hidden = panel !== selected;
      const title = selected.querySelector("[data-lead-title]");
      dialog.setAttribute("aria-labelledby", title.id);
      if (link.dataset.leadRate && selected.matches('[data-lead-panel="calculator"]')) {
        const scope = selected.querySelector('[name="scope"]');
        if ([...scope.options].some(option => option.value === link.dataset.leadRate)) {
          scope.value = link.dataset.leadRate;
          scope.dispatchEvent(new Event("change"));
        }
      }
      dialog.showModal();
      updateViewport();
      const scroll = selected.querySelector(".rw-lead-scroll") || dialog;
      scroll.scrollTop = 0;
      title.focus({ preventScroll: true });
    }

    closeButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => {
      // When the enquiry opens directly from a quiz, it owns focus restoration.
      if (!document.querySelector("dialog[open]")) origin?.focus({ preventScroll: true });
    });

    for (const form of dialog.querySelectorAll("[data-lead-quiz]")) {
      const steps = [...form.querySelectorAll("[data-quiz-step]")];
      const back = form.querySelector("[data-quiz-back]");
      const next = form.querySelector("[data-quiz-next]");
      const progress = form.querySelector("[data-quiz-progress]");
      const count = form.querySelector("[data-quiz-count]");
      const scroll = form.querySelector(".rw-lead-scroll") || dialog;
      const progressArrow = next.querySelector("svg");
      let step = 0;

      function display(focus = false) {
        steps.forEach((fieldset, index) => {
          fieldset.hidden = index !== step;
          fieldset.disabled = index !== step;
        });
        progress.value = step + 1;
        count.textContent = `Шаг ${step + 1} из ${steps.length}`;
        back.hidden = step === 0;
        next.replaceChildren(step === steps.length - 1 ? "Выбрать способ связи " : "Далее ", ...(progressArrow ? [progressArrow] : []));
        if (focus) {
          scroll.scrollTop = 0;
          steps[step].querySelector("legend").focus({ preventScroll: true });
        }
      }

      back.addEventListener("click", () => {
        step--;
        display(true);
      });
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (step < steps.length - 1) {
          step++;
          display(true);
          return;
        }
        const title = form.closest("[data-lead-panel]").querySelector("[data-lead-title]").textContent;
        const answers = steps.map(fieldset => fieldset.querySelector("input:checked"));
        forward({
          service: form.dataset.service,
          task: answers.find(answer => answer?.dataset.task)?.dataset.task || form.dataset.task,
          context: title,
          summary: steps.map((fieldset, i) => fieldset.querySelector("legend").textContent + " " + answers[i]?.value).join("\n"),
        });
      });
      display();
    }

    const calculator = dialog.querySelector("[data-lead-calculator]");
    const scope = calculator.elements.scope;
    const quantity = calculator.elements.quantity;
    const quantityLabel = calculator.querySelector("[data-calculator-quantity]");
    const total = calculator.querySelector("[data-calculator-total]");
    const unit = calculator.querySelector("[data-calculator-unit]");
    const rubles = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 0 });

    function calculate() {
      const rate = scope.selectedOptions[0];
      const hasQuantity = rate.hasAttribute("data-quantity");
      quantity.disabled = quantityLabel.hidden = !hasQuantity;
      const count = hasQuantity ? quantity.valueAsNumber : 1;
      const value = Number(rate.dataset.amount) * count;
      const valid = value > 0 && (!hasQuantity || quantity.validity.valid);
      const period = rate.dataset.unit?.startsWith("в месяц");
      const displayUnit = count > 1 ? (period ? "в месяц" : "за выбранный объём") : rate.dataset.unit;
      total.textContent = valid ? "от " + rubles.format(value) : "—";
      unit.textContent = valid ? displayUnit : "";
      return { rate, count, valid };
    }

    scope.addEventListener("change", () => {
      quantity.value = 1;
      calculate();
    });
    quantity.addEventListener("input", calculate);
    calculator.addEventListener("submit", event => {
      event.preventDefault();
      const { rate, count, valid } = calculate();
      if (!valid) return;
      const quantityText = rate.hasAttribute("data-quantity") ? "\nКоличество: " + count : "";
      forward({
        service: rate.dataset.service,
        task: rate.dataset.task,
        context: "Калькулятор стартовой стоимости",
        summary: rate.dataset.label + quantityText + "\nСтартовая оценка: " + total.textContent + " " + unit.textContent,
      });
    });
    calculate();
    return openPanel;
  }
})();

(() => {
  const floating = document.querySelector(".rw-floating-contact");
  const section = document.getElementById("rw-enquiry");
  const offer = document.querySelector("[data-audit-offer]");
  if (!floating || !section || !offer) return;
  const footer = document.querySelector(".site-foot-2");
  const hero = document.querySelector(".h-hero");
  const headerContact = document.querySelector(".nav-telegram-2");
  const offerAction = offer.querySelector("[data-audit-action]");
  const key = "rw-audit-offer-seen";
  let consumed;
  let contactVisible = false;
  let footerVisible = false;
  let activeTime = 0;
  let lastTick = performance.now();
  let timer = 0;

  try { consumed = sessionStorage.getItem(key) === "1"; } catch { consumed = false; }

  function consume() {
    consumed = true;
    clearInterval(timer);
    try { sessionStorage.setItem(key, "1"); } catch { /* The current page retains the state. */ }
  }

  function hideOffer(restore = false) {
    offer.hidden = true;
    if (!restore || document.querySelector("dialog[open]")) return;
    const returnTarget = floating.getClientRects().length ? floating : headerContact;
    returnTarget?.focus({ preventScroll: true });
  }

  function showOffer() {
    if (consumed || document.hidden || contactVisible || footerVisible || document.querySelector("dialog[open], .mobile-nav-2[open], .nav-services-2[open]")) return;
    if (document.activeElement?.matches('input, textarea, select, [contenteditable], :focus-visible')) return;
    consume();
    offer.hidden = false;
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      const restore = offer.contains(document.activeElement) || floating === document.activeElement;
      contactVisible = entry.isIntersecting;
      floating.classList.toggle("is-form-visible", contactVisible);
      if (contactVisible) hideOffer(restore);
    }, { rootMargin: "-15% 0px -15% 0px" }).observe(section);
    if (footer) new IntersectionObserver(([entry]) => {
      const restore = offer.contains(document.activeElement) || floating === document.activeElement;
      footerVisible = entry.isIntersecting;
      floating.classList.toggle("is-footer-visible", footerVisible);
      if (footerVisible) hideOffer(restore);
    }).observe(footer);
    if (hero) new IntersectionObserver(([entry]) => {
      const focused = floating === document.activeElement;
      floating.classList.toggle("is-hero-visible", entry.isIntersecting);
      if (focused && !floating.getClientRects().length) headerContact?.focus({ preventScroll: true });
    }).observe(hero);
  }

  const contactDialog = document.getElementById("rw-contact-dialog");
  new MutationObserver(() => {
    if (!contactDialog.open) return;
    consume();
    hideOffer();
  }).observe(contactDialog, { attributes: true, attributeFilter: ["open"] });

  offer.querySelector("[data-audit-close]").addEventListener("click", () => hideOffer(true));
  offerAction.addEventListener("click", () => hideOffer());
  offer.addEventListener("keydown", event => {
    if (event.key === "Escape") hideOffer(true);
  });

  if (consumed || section.hasAttribute("data-contact-page")) return;

  timer = setInterval(() => {
    const now = performance.now();
    if (!document.hidden) activeTime += Math.min(now - lastTick, 1200);
    lastTick = now;
    if (activeTime >= 60_000) showOffer();
  }, 1000);

  document.addEventListener("pointerout", event => {
    if (event.pointerType === "mouse" && event.relatedTarget === null && event.clientY <= 8 && activeTime >= 12_000) showOffer();
  }, { passive: true });
})();
