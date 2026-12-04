(() => {
  const section = document.querySelector("[data-project-geography]");
  if (!section) return;

  const map = section.querySelector("[data-pg-map]");
  const view = section.querySelector("[data-pg-view]");
  const pins = [...section.querySelectorAll("[data-pg-pin]")];
  const buttons = [...section.querySelectorAll("[data-pg-city]")].map(label => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = label.className;
    button.dataset.pgCity = label.dataset.pgCity;
    button.append(...label.childNodes);
    label.replaceWith(button);
    return button;
  });
  let mode = "detail";

  function select(active) {
    buttons.forEach((button, position) => {
      button.classList.toggle("is-active", position === active);
      button.setAttribute("aria-pressed", String(position === active));
      pins[position].classList.toggle("is-active", position === active);
    });
  }

  buttons.forEach((button, index) => {
    button.addEventListener("click", () => select(index));
  });

  view.addEventListener("click", () => {
    mode = mode === "overview" ? "detail" : "overview";
    view.setAttribute("aria-pressed", String(mode === "overview"));
    map.setAttribute("viewBox", map.dataset[mode + "Box"]);
    for (const pin of pins) {
      pin.style.setProperty("--pg-x", pin.dataset[mode + "X"] + "%");
      pin.style.setProperty("--pg-y", pin.dataset[mode + "Y"] + "%");
    }
  });

  select(0);
  view.hidden = false;
})();
