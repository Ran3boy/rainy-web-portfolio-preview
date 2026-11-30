const rotationDelay = 7400;

for (const exhibit of document.querySelectorAll('[data-exhibit]')) {
  const projects = [...exhibit.querySelectorAll('[data-exhibit-id]')];
  const controls = [...exhibit.querySelectorAll('a[data-pick],button[data-pick]')].map(link => {
    if (link.tagName === 'BUTTON') return link;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.pick = link.dataset.pick;
    button.dataset.projectName = link.dataset.projectName;
    button.className = link.className;
    button.textContent = link.textContent;
    button.title = link.dataset.projectName;
    button.setAttribute('aria-label', 'Показать проект ' + link.dataset.projectName);
    button.setAttribute('aria-controls', 'hero-project-' + link.dataset.pick);
    link.replaceWith(button);
    return button;
  });
  const artwork = exhibit.querySelector('[data-hero-art]');
  const rotation = exhibit.querySelector('[data-hero-rotate]');
  const steps = exhibit.querySelectorAll('[data-hero-step]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const status = document.createElement('p');
  status.className = 'h-switch-status';
  status.setAttribute('role', 'status');
  exhibit.append(status);
  for (const image of artwork.querySelectorAll('img')) image.draggable = false;
  let selected = -1;
  let version = 0;
  let gesture = null;
  let suppressClickUntil = 0;
  let artworkAnimation = null;
  let autoEnabled = !reduced.matches;
  let visible = false;
  let hovering = matchMedia('(hover: hover) and (pointer: fine)').matches && exhibit.matches(':hover');
  let timer;
  let rotateBeforePointer;
  let selectionRequest = 0;
  const motions = new Set();
  const historyKey = 'rainyHeroProject';

  function canRotate() {
    return autoEnabled && visible && !hovering && !document.hidden && !gesture &&
      (!exhibit.contains(document.activeElement) || document.activeElement === rotation);
  }

  function scheduleRotation() {
    clearTimeout(timer);
    if (!canRotate()) return;
    timer = setTimeout(() => {
      if (canRotate()) requestSlide(selected + 1, 'auto');
      scheduleRotation();
    }, rotationDelay);
  }

  function setRotation(enabled) {
    autoEnabled = enabled && !reduced.matches;
    rotation.dataset.enabled = String(autoEnabled);
    rotation.setAttribute('aria-label', autoEnabled ? 'Остановить автопереключение' : 'Включить автопереключение');
    rotation.hidden = reduced.matches;
    scheduleRotation();
  }

  function stop() {
    version++;
    for (const motion of motions) motion.cancel();
    motions.clear();
    delete exhibit.dataset.switching;
  }

  function hydrate(project) {
    const template = project.querySelector('template[data-hero-media]');
    if (!template) return;
    const fragment = template.content.cloneNode(true);
    for (const image of fragment.querySelectorAll('img')) image.draggable = false;
    const image = fragment.querySelector('.h-wide-screen');
    project.dataset.mediaWait = '';
    template.replaceWith(fragment);
    image.decode().then(() => { delete project.dataset.mediaWait; }, () => {});
  }

  function visualState(project) {
    const style = getComputedStyle(project);
    return { transform: style.transform, opacity: style.opacity, visibility: style.visibility };
  }

  function select(requested, announce = true) {
    const index = (requested + projects.length) % projects.length;
    if (index === selected) return;
    const initial = selected < 0;
    const old = initial ? null : projects[selected];
    const restoreFocus = old?.contains(document.activeElement);
    const before = initial || reduced.matches ? [] : projects.map(visualState);
    stop();
    const currentVersion = version;
    exhibit.dataset.switching = 'true';
    selected = index;
    for (const [i, project] of projects.entries()) {
      const active = i === selected;
      const depth = (i - selected + projects.length) % projects.length;
      project.dataset.depth = String(depth);
      if (depth < 3) hydrate(project);
      project.inert = !active;
      project.setAttribute('aria-hidden', String(!active));
      controls[i].classList.toggle('selected', active);
      controls[i].setAttribute('aria-pressed', String(active));
    }
    if (restoreFocus) projects[selected].querySelector('.h-sheet-foot').focus({ preventScroll: true });
    if (!initial && announce) status.textContent = `Проект ${selected + 1} из ${projects.length}. ${controls[selected].dataset.projectName}`;
    if (!before.length) { delete exhibit.dataset.switching; return; }
    const endings = projects.map(visualState);
    for (const [i, project] of projects.entries()) {
      if (before[i].visibility === 'hidden' && endings[i].visibility === 'hidden') continue;
      const arrival = i === selected;
      const frames = arrival ? [
        before[i],
        { transform: new DOMMatrix(endings[i].transform).translate(0, -4).toString(), offset: .82 },
        endings[i]
      ] : [before[i], endings[i]];
      const motion = project.animate(frames, {
        duration: arrival ? 380 : 330,
        easing: 'cubic-bezier(.2,.75,.2,1)',
        fill: 'both'
      });
      motions.add(motion);
      motion.finished.then(() => {
        motions.delete(motion);
        if (!motions.size && version === currentVersion) {
          motion.cancel();
          delete exhibit.dataset.switching;
        } else motion.cancel();
      }, () => motions.delete(motion));
    }
    if (!motions.size) delete exhibit.dataset.switching;
  }

  function requestSlide(requested, reason = 'manual') {
    const request = ++selectionRequest;
    const index = (requested + projects.length) % projects.length;
    artwork.removeAttribute('aria-busy');
    if (index === selected) return;
    const project = projects[index];
    hydrate(project);
    const image = project.querySelector('.h-wide-screen');
    if (image.complete && image.naturalWidth) {
      select(index, reason === 'manual');
      return;
    }
    artwork.setAttribute('aria-busy', 'true');
    image.decode().then(() => {
      if (request !== selectionRequest) return;
      artwork.removeAttribute('aria-busy');
      if (reason !== 'auto' || canRotate()) select(index, reason === 'manual');
    }, () => {
      if (request !== selectionRequest) return;
      artwork.removeAttribute('aria-busy');
      if (reason === 'manual') status.textContent = 'Изображение проекта не загрузилось. Выберите другой проект.';
    });
  }

  function resetArtwork() {
    const drag = gesture;
    gesture = null;
    delete exhibit.dataset.dragging;
    if (drag && artwork.hasPointerCapture(drag.id)) artwork.releasePointerCapture(drag.id);
    const from = getComputedStyle(artwork).transform;
    artworkAnimation?.cancel();
    artwork.style.removeProperty('transform');
    if (drag?.horizontal && !reduced.matches) {
      artworkAnimation = artwork.animate([
        { transform: from },
        { transform: `translateX(${-drag.dx * .016}px) rotate(0deg)`, offset: .76 },
        { transform: 'none' }
      ], { duration: 380, easing: 'cubic-bezier(.2,.72,.2,1)' });
    }
    if (drag) scheduleRotation();
    return drag;
  }

  const savedIndex = projects.findIndex(project => project.dataset.exhibitId === history.state?.[historyKey]);
  select(0, false);
  if (savedIndex > 0) requestSlide(savedIndex, 'restore');
  for (const step of steps) {
    step.disabled = false;
    step.addEventListener('click', () => {
      setRotation(false);
      requestSlide(selected + Number(step.dataset.heroStep));
    });
  }
  rotation.disabled = false;
  setRotation(savedIndex < 0 && !reduced.matches);
  rotation.addEventListener('pointerdown', () => { rotateBeforePointer = autoEnabled; });
  rotation.addEventListener('click', event => {
    const previous = event.detail ? rotateBeforePointer ?? autoEnabled : autoEnabled;
    rotateBeforePointer = undefined;
    setRotation(!previous);
  });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .45;
    scheduleRotation();
  }, { threshold: .45 });
  observer.observe(artwork);
  exhibit.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') { hovering = true; scheduleRotation(); }
  });
  exhibit.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') { hovering = false; scheduleRotation(); }
  });
  exhibit.addEventListener('focusin', () => setRotation(false));
  exhibit.addEventListener('focusout', () => queueMicrotask(scheduleRotation));

  controls.forEach((button, i) => {
    button.addEventListener('click', () => { if (gesture) resetArtwork(); setRotation(false); requestSlide(i); });
    button.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const positions = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: controls.length - 1 };
      if (!(event.key in positions)) return;
      event.preventDefault();
      if (gesture) resetArtwork();
      setRotation(false);
      const next = positions[event.key];
      requestSlide(next);
      controls[(next + controls.length) % controls.length].focus({ preventScroll: true });
    });
  });
  artwork.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button,input,textarea,select')) return;
    artworkAnimation?.cancel();
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, horizontal: false };
    scheduleRotation();
  });
  window.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.horizontal) {
      if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) { resetArtwork(); return; }
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      gesture.horizontal = true;
      setRotation(false);
      exhibit.dataset.dragging = 'true';
      artwork.setPointerCapture(event.pointerId);
    }
    gesture.dx = dx;
    if (event.cancelable) event.preventDefault();
    if (!reduced.matches) artwork.style.transform = `translateX(${Math.max(-30, Math.min(30, dx * .22))}px) rotate(${Math.max(-2, Math.min(2, dx / 80))}deg)`;
  }, { passive: false });
  window.addEventListener('pointerup', event => {
    if (gesture?.id !== event.pointerId) return;
    const drag = resetArtwork();
    if (!drag?.horizontal) return;
    suppressClickUntil = performance.now() + 400;
    if (Math.abs(drag.dx) > 45) requestSlide(selected + (drag.dx < 0 ? 1 : -1));
  });
  window.addEventListener('pointercancel', event => { if (gesture?.id === event.pointerId) resetArtwork(); });
  artwork.addEventListener('lostpointercapture', event => {
    if (event.target === artwork && gesture?.id === event.pointerId && !artwork.hasPointerCapture(event.pointerId)) resetArtwork();
  });
  artwork.addEventListener('click', event => {
    if (event.detail && performance.now() < suppressClickUntil) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  artwork.addEventListener('click', event => {
    const link = event.target.closest('.h-sheet-foot');
    if (event.defaultPrevented || !link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    history.replaceState({ ...history.state, [historyKey]: projects[selected].dataset.exhibitId }, '');
  });
  artwork.addEventListener('dragstart', event => event.preventDefault());
  window.addEventListener('blur', () => { if (gesture) resetArtwork(); });
  window.addEventListener('resize', () => { if (gesture) resetArtwork(); });
  reduced.addEventListener('change', () => {
    if (reduced.matches) { resetArtwork(); artworkAnimation?.cancel(); stop(); }
    setRotation(false);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { resetArtwork(); artworkAnimation?.cancel(); stop(); }
    scheduleRotation();
  });
  window.addEventListener('pagehide', () => {
    selectionRequest++;
    artwork.removeAttribute('aria-busy');
    resetArtwork();
    artworkAnimation?.cancel();
    stop();
    clearTimeout(timer);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && history.state?.[historyKey]) setRotation(false);
    else scheduleRotation();
  });
}
