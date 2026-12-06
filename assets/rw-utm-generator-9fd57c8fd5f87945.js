(() => {
  const tool = document.querySelector("[data-utm-tool]");
  const form = tool?.querySelector("[data-utm-generator]");
  const fields = form?.querySelector("[data-utm-fields]");
  if (!fields?.disabled) return;

  const urlInput = form.querySelector("#utm-url");
  const presetInput = form.querySelector("#utm-preset");
  const conflict = form.querySelector("[data-utm-conflicts]");
  const conflictNote = conflict.querySelector("[data-utm-conflict-note]");
  const conflictOptions = conflict.querySelector("[data-utm-conflict-options]");
  const modes = [...conflict.querySelectorAll('input[name="utm-conflict"]')];
  const keepMode = modes.find(mode => mode.value === "keep");
  const error = form.querySelector("[data-utm-error]");
  const result = tool.querySelector("#utm-result");
  const copy = tool.querySelector("[data-utm-copy]");
  const copyStatus = tool.querySelector("[data-utm-copy-status]");

  const utmKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
  const utmFields = new Map(utmKeys.map(key => [key, form.querySelector("#" + key)]));
  const requiredKeys = utmKeys.slice(0, 3);
  const presets = new Map([
    ["direct", ["yandex", "cpc"]],
    ["vk", ["vk_ads", "cpc"]],
    ["telegram", ["telegram", "messenger"]],
  ]);
  const forbiddenUrlChars = /[\u0000-\u001f\u007f\\]/;
  const invalidUrl = "Введите полный адрес сайта с http:// или https://. Уберите переносы строк, обратные слеши и данные для входа.";
  let invalidField;
  let addedErrorDescription;
  let resultVersion = 0;

  function decodePart(raw) {
    const text = raw.replaceAll("+", " ");
    try {
      return decodeURIComponent(text);
    } catch {
      return text;
    }
  }

  function readAddress(input) {
    const text = input.trim();
    const authority = text.match(/^https?:\/\/([^/?#\s\\]+)(?=[/?#]|$)/i)?.[1];
    if (!authority || authority.includes("@") || forbiddenUrlChars.test(input)) return null;

    let href;
    try {
      const url = new URL(text);
      if (!url.hostname || url.hostname.includes("%")) return null;
      href = url.href;
    } catch {
      return null;
    }

    // Keep the browser's original serialization of unrelated parameters and the fragment.
    const fragmentStart = href.indexOf("#");
    const fragment = fragmentStart === -1 ? "" : href.slice(fragmentStart);
    const address = fragmentStart === -1 ? href : href.slice(0, fragmentStart);
    const queryStart = address.indexOf("?");
    const base = queryStart === -1 ? address : address.slice(0, queryStart);
    const query = queryStart === -1 ? "" : address.slice(queryStart + 1);
    const tags = new Map();
    const parts = (query ? query.split("&") : []).map(raw => {
      const equals = raw.indexOf("=");
      const key = decodePart(equals === -1 ? raw : raw.slice(0, equals)).toLowerCase();
      if (key.startsWith("utm_")) {
        const values = tags.get(key) ?? [];
        values.push(equals === -1 ? "" : raw.slice(equals + 1));
        tags.set(key, values);
      }
      return { raw, key };
    });
    return { base, parts, fragment, tags };
  }

  function updateConflicts(address) {
    const tags = address?.tags ?? new Map();
    const known = utmKeys.filter(key => tags.has(key));
    const knownDuplicates = known.filter(key => tags.get(key).length > 1);
    const otherDuplicates = [...tags].filter(([key, values]) => !utmFields.has(key) && values.length > 1);
    const notes = [];
    if (known.length) notes.push("В адресе уже есть метки " + known.join(", ") + ".");
    if (knownDuplicates.length) {
      notes.push("Повторы этих меток будут убраны. Число значений в исходном адресе — " +
        knownDuplicates.map(key => key + " (" + tags.get(key).length + ")").join(", ") + ".");
    }
    if (otherDuplicates.length) {
      notes.push("В ссылке останутся повторяющиеся метки " +
        otherDuplicates.map(([key, values]) => key + " (" + values.length + ")").join(", ") + ".");
    }
    const note = notes.join(" ");
    if (conflictNote.textContent !== note) conflictNote.textContent = note;
    conflict.hidden = !notes.length;
    if (conflictOptions) conflictOptions.hidden = !known.length;
    for (const mode of modes) mode.disabled = !known.length;
  }

  function chooseValues(tags, replace) {
    const values = new Map();
    for (const [key, field] of utmFields) {
      const entered = field.value.trim();
      const existing = tags.get(key) ?? [];
      const firstNonempty = replace ? undefined : existing.find(raw => decodePart(raw).trim());
      const fallback = replace ? undefined : existing[0];
      values.set(key, firstNonempty ?? (entered ? encodeURIComponent(entered.toWellFormed()) : fallback));
    }
    return values;
  }

  function buildAddress({ base, parts, fragment }, values) {
    const query = [];
    const remaining = new Map(values);
    for (const { raw, key } of parts) {
      if (!values.has(key)) {
        query.push(raw);
        continue;
      }
      const value = remaining.get(key);
      if (value !== undefined) query.push(key + "=" + value);
      remaining.delete(key);
    }
    for (const [key, value] of remaining) {
      if (value !== undefined) query.push(key + "=" + value);
    }
    return base + "?" + query.join("&") + fragment;
  }

  function describedBy(field) {
    return (field.getAttribute("aria-describedby") ?? "").match(/\S+/g) ?? [];
  }

  function showError(field, message) {
    if (invalidField) {
      invalidField.removeAttribute("aria-invalid");
      if (addedErrorDescription) {
        const remaining = describedBy(invalidField).filter(id => id !== error.id);
        if (remaining.length) invalidField.setAttribute("aria-describedby", remaining.join(" "));
        else invalidField.removeAttribute("aria-describedby");
      }
    }
    invalidField = field;
    addedErrorDescription = false;
    error.hidden = !message;
    error.textContent = message;
    if (field) {
      field.setAttribute("aria-invalid", "true");
      const description = describedBy(field);
      if (error.id && !description.includes(error.id)) {
        field.setAttribute("aria-describedby", [...description, error.id].join(" "));
        addedErrorDescription = true;
      }
      field.focus();
    }
  }

  function clearResult() {
    resultVersion++;
    result.value = "";
    copy.disabled = true;
    copyStatus.textContent = "";
  }

  form.addEventListener("input", ({ target }) => {
    clearResult();
    showError(undefined, "");
    if (target === presetInput) {
      const preset = presets.get(presetInput.value);
      if (preset) {
        utmFields.get("utm_source").value = preset[0];
        utmFields.get("utm_medium").value = preset[1];
      }
    }
    if (target === urlInput) {
      keepMode.checked = true;
      updateConflicts(readAddress(urlInput.value));
    }
  });

  urlInput.addEventListener("paste", event => {
    // A single-line input can strip control characters before its input event.
    if (!forbiddenUrlChars.test(event.clipboardData?.getData("text/plain") ?? "")) return;
    event.preventDefault();
    clearResult();
    showError(urlInput, invalidUrl);
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    clearResult();
    showError(undefined, "");
    const address = readAddress(urlInput.value);
    updateConflicts(address);
    if (!address) {
      showError(urlInput, invalidUrl);
      return;
    }
    const replace = modes.some(mode => mode.checked && !mode.disabled && mode.value === "replace");
    const values = chooseValues(address.tags, replace);
    const missing = requiredKeys.find(key => !decodePart(values.get(key) ?? "").trim());
    if (missing) {
      showError(utmFields.get(missing), "Укажите значение " + missing + " для готовой ссылки.");
      return;
    }
    result.value = buildAddress(address, values);
    copy.disabled = false;
    copyStatus.textContent = "Ссылка готова.";
  });

  copy.addEventListener("click", async () => {
    if (!result.value) return;
    const version = ++resultVersion;
    try {
      await navigator.clipboard.writeText(result.value);
      if (version === resultVersion) copyStatus.textContent = "Ссылка скопирована.";
    } catch {
      if (version !== resultVersion) return;
      result.focus();
      result.select();
      copyStatus.textContent = "Ссылка выделена. Скопируйте её клавишами Ctrl+C, ⌘C или через меню устройства.";
    }
  });

  form.noValidate = true;
  updateConflicts(readAddress(urlInput.value));
  fields.disabled = false;
})();
