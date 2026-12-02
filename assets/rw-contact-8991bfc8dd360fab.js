// The inline contact block and the dialog share the same direct links and local brief.
(() => {
  const section = document.querySelector("#rw-enquiry.ct-section");
  if (!section) return;
  const slot = section.querySelector("[data-contact-slot]");
  const content = slot.querySelector("[data-contact-content]");
  const dialog = document.querySelector("#rw-contact-dialog");
  const panel = dialog.querySelector("[data-contact-panel]");
  const scroll = content.querySelector("[data-contact-scroll]");
  const closeButton = dialog.querySelector("[data-contact-close]");
  const title = content.querySelector("#ct-title");
  const brief = content.querySelector("[data-contact-brief]");
  const details = brief.querySelector("details");
  const detailsCurrent = brief.querySelector(".ct-details-current");
  const service = brief.querySelector("#rw-subject");
  const task = brief.querySelector("#rw-task");
  const groups = new Map([...task.querySelectorAll("optgroup")].map(group => [group.dataset.service, group]));
  const general = task.options[0];
  const contextLabel = brief.querySelector("[data-contact-context]");
  const summary = brief.querySelector("[data-contact-summary]");
  const copyButton = brief.querySelector("[data-contact-copy]");
  const copyStatus = brief.querySelector("[data-copy-status]");
  const manual = brief.querySelector("[data-copy-manual]");
  const formats = new Map([
    ["new", { service: "development", task: "new-site" }],
    ["current", { service: "development", task: "improvements" }],
    ["seo", { service: "seo", task: "promotion" }],
  ]);
  let trigger = null;
  let triggerMenu = null;
  let closeTimer = 0;
  let waitingForHistory = false;
  let inlineDetailsOpen = false;
  let textToCopy = "";

  function updateBrief() {
    // Native controls stay interactive. Their visible captions can wrap long offer names.
    const options = [service, task].map(select => select.selectedOptions[0]);
    for (const [index, select] of [service, task].entries()) select.nextElementSibling.textContent = options[index]?.textContent || "";
    const selected = options.filter(option => option?.value).map(option => option.textContent);
    detailsCurrent.textContent = selected.join(", ") || "По желанию";
    const selectedService = service.value ? "Услуга: " + options[0].textContent : "";
    const selectedTask = task.value ? "Задача: " + options[1].textContent : "";
    textToCopy = [selectedService, selectedTask, summary.textContent].filter(Boolean).join("\n");
    copyButton.hidden = !textToCopy;
    copyStatus.textContent = "";
    manual.textContent = "";
    manual.hidden = true;
  }

  function populateTasks(selected = "") {
    const group = groups.get(service.value);
    task.replaceChildren(general);
    general.textContent = group ? "Обсудить направление в целом" : "Сначала выберите услугу";
    if (group) task.append(group);
    task.disabled = !group;
    task.value = [...task.options].some(option => option.value === selected) ? selected : "";
    updateBrief();
  }

  function applyPreset(preset) {
    service.value = groups.has(preset.service) ? preset.service : "";
    contextLabel.textContent = preset.context || "";
    contextLabel.hidden = !contextLabel.textContent;
    summary.textContent = preset.summary || "";
    summary.hidden = !summary.textContent;
    populateTasks(preset.task);
  }

  function getPreset(params, element) {
    const estimate = formats.get(params.get("format"));
    const selected = element?.dataset.service || params.get("service") || estimate?.service || "";
    return {
      service: selected || section.dataset.service,
      task: element?.dataset.task || params.get("task") || estimate?.task ||
        (!selected || selected === section.dataset.service ? section.dataset.task : ""),
      context: element?.dataset.context || (element instanceof HTMLAnchorElement && params.get("context")) || section.dataset.context,
    };
  }

  async function copyBrief() {
    const text = textToCopy;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (text === textToCopy) copyStatus.textContent = "Текст скопирован. Его можно вставить в сообщение.";
    } catch {
      if (text !== textToCopy || !copyButton.getClientRects().length) return;
      manual.textContent = text;
      manual.hidden = false;
      copyStatus.textContent = "Выделите и скопируйте текст.";
      manual.focus();
    }
  }

  function updateViewport() {
    if (!dialog.open || !window.visualViewport) return;
    dialog.style.setProperty("--ct-visual-height", visualViewport.height + "px");
    dialog.style.setProperty("--ct-visual-top", visualViewport.offsetTop + "px");
  }

  function openPanel(preset, origin) {
    clearTimeout(closeTimer);
    waitingForHistory = false;
    delete dialog.dataset.closing;
    if (origin) {
      trigger = origin;
      triggerMenu = origin.closest("details[open]");
    }
    if (preset) applyPreset(preset);
    if (dialog.open) return;
    inlineDetailsOpen = details.open;
    // Keep the inline block's place while it is in the modal top layer.
    slot.style.minHeight = slot.getBoundingClientRect().height + "px";
    details.open = false;
    document.documentElement.classList.add("ct-locked");
    panel.append(content);
    dialog.showModal();
    updateViewport();
    scroll.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  function finishClose() {
    clearTimeout(closeTimer);
    if (!dialog.open) return;
    dialog.close();
    slot.append(content);
    details.open = inlineDetailsOpen;
    slot.style.removeProperty("min-height");
    document.documentElement.classList.remove("ct-locked");
    delete dialog.dataset.closing;
    waitingForHistory = false;
    if (trigger?.isConnected) {
      if (triggerMenu?.querySelector("summary")?.getClientRects().length) triggerMenu.open = true;
      trigger.focus({ preventScroll: true });
    }
  }

  function dismiss() {
    if (!dialog.open || dialog.dataset.closing) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return finishClose();
    dialog.dataset.closing = "true";
    closeTimer = setTimeout(finishClose, 125);
  }

  function requestClose() {
    if (waitingForHistory || dialog.dataset.closing) return;
    if (history.state?.rwContact) {
      waitingForHistory = true;
      history.back();
    } else dismiss();
  }

  function openFrom(preset, origin) {
    if (!dialog.open) {
      // Preserve the URL and keep the topic and calculator or quiz result out of history state.
      history.pushState({ ...history.state, rwContact: true }, "", location.href);
    }
    openPanel(preset, origin);
  }

  applyPreset(getPreset(new URLSearchParams(location.search)));
  service.addEventListener("change", () => populateTasks());
  task.addEventListener("change", updateBrief);
  copyButton.addEventListener("click", copyBrief);
  brief.hidden = false;

  if (!dialog.showModal) return;
  for (const control of document.querySelectorAll('a[data-enquire], form[data-contact-trigger-form] button[type="submit"]')) {
    control.setAttribute("aria-haspopup", "dialog");
    control.setAttribute("aria-controls", dialog.id);
  }
  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a[data-enquire]");
    if (!anchor || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const origin = anchor.hasAttribute("data-audit-action") ? document.querySelector(".rw-floating-contact") : anchor;
    openFrom(getPreset(new URL(anchor.href).searchParams, anchor), origin);
  }, true);
  document.addEventListener("submit", event => {
    const estimate = event.target.closest?.("form[data-contact-trigger-form]");
    if (!estimate || event.defaultPrevented) return;
    event.preventDefault();
    const format = new FormData(estimate).get("format");
    openFrom(getPreset(new URLSearchParams({ format }), estimate), event.submitter || estimate.querySelector('button[type="submit"]'));
  }, true);
  document.addEventListener("rw:lead-enquiry", event => {
    const { preset, origin } = event.detail || {};
    if (!preset || !origin?.matches("a[data-lead-open]")) return;
    openFrom(preset, origin);
  });
  closeButton.addEventListener("click", requestClose);
  dialog.addEventListener("cancel", event => { event.preventDefault(); requestClose(); });
  dialog.addEventListener("keydown", event => {
    if (event.key !== "Tab") return;
    const focusables = [...content.querySelectorAll("a[href], summary, button, select:enabled, [tabindex='0']")].filter(element => element.getClientRects().length);
    const last = focusables.at(-1);
    if (event.shiftKey && (document.activeElement === closeButton || document.activeElement === title)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      closeButton.focus();
    }
  });
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) requestClose();
  });
  window.addEventListener("popstate", () => {
    if (history.state?.rwContact) openPanel();
    else setTimeout(() => {
      // Let the browser restore page focus before returning it to the original action.
      if (!history.state?.rwContact) dismiss();
    }, 0);
  });
  window.visualViewport?.addEventListener("resize", updateViewport);
  window.visualViewport?.addEventListener("scroll", updateViewport);
  if (history.state?.rwContact) openPanel();
})();
