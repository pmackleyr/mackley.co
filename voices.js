(() => {
  const reader = document.querySelector(".reader");
  const pages = reader.querySelector(".pages");
  const slides = Array.from(pages.children);
  const controls = reader.querySelector(".reader-tools");
  const play = reader.querySelector(".rotation");
  const toggle = reader.querySelector(".read-all");
  const status = reader.querySelector(".announcement");
  const number = reader.querySelector(".position");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let index = 0;
  let paused = reduce.matches;
  let showingAll = false;
  let visible = false;
  let timer;
  let touch = null;

  // Keep the opening exchange, then vary the order once per visit.
  // Going back always returns to the passage the reader just saw.
  for (let i = slides.length - 1; i > 3; i--) {
    const j = 3 + Math.floor(Math.random() * (i - 2));
    [slides[i], slides[j]] = [slides[j], slides[i]];
  }
  slides.forEach((slide) => pages.append(slide));

  function schedule() {
    clearTimeout(timer);
    play.classList.toggle("paused", paused);
    play.querySelector("span").textContent = paused ? "Play" : "Pause";
    play.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
    if (paused || !visible || document.hidden || showingAll || touch) return;
    const words = slides[index].textContent.trim().split(/\s+/).length;
    timer = setTimeout(() => turn(1), Math.max(8800, 3500 + words * 320));
  }

  function paint(announce) {
    slides.forEach((slide, i) => {
      if (showingAll || index === i) slide.removeAttribute("aria-hidden");
      else slide.setAttribute("aria-hidden", "true");
    });
    const active = slides[index];
    number.textContent = String(index + 1).padStart(2, "0") + " / " + slides.length;
    status.textContent = announce ? number.textContent + ". " + active.innerText : "";
    schedule();
  }

  function turn(step, manual = false) {
    if (showingAll) return;
    if (manual) paused = true;
    const last = slides[index];
    index = (index + step + slides.length) % slides.length;
    paint(manual);
    if (reduce.matches || !last.animate) return;
    const direction = Math.sign(step);
    slides.forEach((slide) => slide.getAnimations().forEach((a) => a.cancel()));
    const settings = { duration: 620, easing: "cubic-bezier(.22,.7,.2,1)" };
    last.animate([
      { visibility: "visible", transform: "translateX(0)", opacity: 1 },
      { visibility: "visible", transform: "translateX(" + (-direction * 80) + "%)", opacity: 0 }
    ], settings);
    slides[index].animate([
      { transform: "translateX(" + (direction * 80) + "%)", opacity: 0 },
      { transform: "translateX(0)", opacity: 1 }
    ], settings);
  }

  reader.querySelector(".back").addEventListener("click", () => turn(-1, true));
  reader.querySelector(".forward").addEventListener("click", () => turn(1, true));
  play.addEventListener("click", () => {
    paused = !paused;
    schedule();
  });
  reader.addEventListener("keydown", (event) => {
    if (showingAll || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      if (pages.contains(event.target)) reader.focus({ preventScroll: true });
      turn(event.key === "ArrowRight" ? 1 : -1, true);
    }
  });
  reader.addEventListener("focusin", (event) => {
    if (event.target !== play && (pages.contains(event.target) || event.target.matches(":focus-visible"))) {
      paused = true;
      schedule();
    }
  });
  pages.addEventListener("touchstart", (event) => {
    if (showingAll || event.touches.length !== 1) return;
    touch = event.touches[0];
    schedule();
  }, { passive: true });
  pages.addEventListener("touchend", (event) => {
    if (!touch) return;
    const dx = event.changedTouches[0].clientX - touch.clientX;
    const dy = event.changedTouches[0].clientY - touch.clientY;
    touch = null;
    if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5)) turn(dx < 0 ? 1 : -1, true);
    else schedule();
  }, { passive: true });
  pages.addEventListener("touchcancel", () => { touch = null; schedule(); });
  toggle.addEventListener("click", () => {
    showingAll = !showingAll;
    paused = true;
    slides.forEach((slide) => slide.getAnimations?.().forEach((a) => a.cancel()));
    reader.classList.toggle("moving", !showingAll);
    toggle.setAttribute("aria-expanded", String(showingAll));
    toggle.textContent = showingAll ? "Back to slideshow" : "Read all";
    paint(false);
    reader.focus({ preventScroll: true });
    reader.scrollIntoView({ block: "start", behavior: "instant" });
  });
  reduce.addEventListener("change", () => {
    if (reduce.matches) paused = true;
    schedule();
  });
  document.addEventListener("visibilitychange", schedule);
  reader.classList.add("moving");
  controls.hidden = false;
  paint(false);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }, { threshold: 0.25 }).observe(pages);
})();
