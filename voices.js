(() => {
  const readers = [...document.querySelectorAll(".reader")];
  if (!readers.length) return;
  const slides = [...document.querySelectorAll(".reader .voice")];

  // Shuffle once, then deal the actual elements so a passage can appear only once.
  for (let i = slides.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slides[i], slides[j]] = [slides[j], slides[i]];
  }
  const groups = readers.map(() => []);
  slides.forEach((slide, i) => groups[i % groups.length].push(slide));

  readers.forEach((reader, i) => {
    reader.querySelector(".pages").replaceChildren(...groups[i]);
    start(reader);
  });

  function start(reader) {
    const pages = reader.querySelector(".pages");
    const slides = Array.from(pages.children);
    const controls = reader.querySelector(".reader-tools");
    const play = reader.querySelector(".rotation");
    const status = reader.querySelector(".announcement");
    const noteButton = reader.querySelector("[aria-controls='mackley']");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let index = 0;
    let paused = reduce.matches;
    let visible = false;
    let timer;
    let touch = null;

    function schedule() {
      clearTimeout(timer);
      play.classList.toggle("paused", paused);
      play.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
      if (paused || !visible || document.hidden || touch) return;
      const words = slides[index].innerText.trim().split(/\s+/).length;
      timer = setTimeout(() => turn(1), Math.max(8800, 3500 + words * 320));
    }

    function paint(announce) {
      slides.forEach((slide, i) => {
        slide.setAttribute("aria-hidden", String(index !== i));
      });
      const active = slides[index];
      status.textContent = announce ? active.innerText : "";
      schedule();
    }

    // The full note replaces the short quote in the same slide.
    function showNote(open) {
      if (!noteButton) return;
      noteButton.setAttribute("aria-expanded", String(open));
      noteButton.title = open ? "Show short quote" : "Read Mackley’s full note";
      reader.querySelector("#mackley").hidden = !open;
      reader.querySelector(".excerpt").hidden = open;
    }

    noteButton?.addEventListener("click", () => {
      paused = true;
      showNote(noteButton.getAttribute("aria-expanded") !== "true");
      schedule();
    });

    function turn(step, manual = false) {
      if (manual) paused = true;
      showNote(false);
      index = (index + step + slides.length) % slides.length;
      paint(manual);
      if (reduce.matches || !slides[index].animate) return;
      const direction = Math.sign(step);
      slides.forEach((slide) => slide.getAnimations().forEach((a) => a.cancel()));
      const settings = { duration: 420, easing: "cubic-bezier(.22,.7,.2,1)" };
      slides[index].animate([
        { transform: "translateX(" + (direction * 14) + "px)", opacity: 0 },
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
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        if (pages.contains(event.target)) {
          reader.querySelector(event.key === "ArrowRight" ? ".forward" : ".back").focus({ preventScroll: true });
        }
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
      if (event.touches.length !== 1) return;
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
    reduce.addEventListener("change", () => {
      if (reduce.matches) paused = true;
      schedule();
    });
    document.addEventListener("visibilitychange", schedule);
    controls.hidden = false;
    paint(false);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }, { threshold: 0.25 }).observe(pages);
  }
})();
