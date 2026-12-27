(() => {
  const cinema = document.querySelector(".cinema");
  const videos = [...cinema.querySelectorAll("video")];
  const lines = [...cinema.querySelectorAll(".manifesto span")];
  const hook = cinema.querySelector(".hook");
  const control = cinema.querySelector(".motion");
  const navigation = cinema.querySelector(".scene-controls");
  const buttons = [...navigation.children];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scenes = [
    ["surf", "revolution/american", "revolution/march", "revolution/woodstock", "revolution/wall"],
    ["chamber", "heart", "brain"],
    ["astronaut", "surf"],
    ["yogi"]
  ];
  let sequence = 0;
  let index = 0;
  let active = 0;
  let visible = false;
  let paused = reduced.matches;
  let fallbackTimer;

  function advance() {
    // Keep the last scene available while someone is using its link.
    if (hook.matches(":focus-visible, :hover")) {
      fallbackTimer = window.setTimeout(advance, 500);
      return;
    }
    if (index === scenes.length - 1) sequence++;
    show((index + 1) % scenes.length);
  }

  function update() {
    clearTimeout(fallbackTimer);
    control.setAttribute("aria-label", paused ? "Play film" : "Pause film");
    control.classList.toggle("is-paused", paused);
    const current = videos[active];
    if (paused || !visible || document.hidden) {
      current.pause();
      return;
    }
    // The poster stays visible if playback is blocked or the codec is unavailable.
    if (!current.hasAttribute("src")) current.src = current.dataset.src;
    current.play().catch((error) => {
      if (current !== videos[active] || error.name === "AbortError") return;
      paused = true;
      update();
    });
    fallbackTimer = window.setTimeout(advance, 7500);
  }

  function show(next) {
    videos[active].pause();
    videos[active].classList.remove("on");
    index = next;
    active = 1 - active;
    const clip = scenes[index][sequence % scenes[index].length];
    const current = videos[active];
    current.removeAttribute("src");
    current.poster = "public/motion/" + clip + ".jpg";
    current.dataset.src = "public/motion/" + clip + ".mp4";
    current.load();
    current.classList.add("on");
    lines.forEach((line, i) => line.classList.toggle("show", i === index));
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    update();
  }

  videos.forEach((video) => video.addEventListener("ended", () => {
    if (video === videos[active] && !paused && visible && !document.hidden) advance();
  }));
  buttons.forEach((button, i) => button.addEventListener("click", () => show(i)));
  control.addEventListener("click", () => {
    paused = !paused;
    update();
  });
  document.addEventListener("visibilitychange", update);
  reduced.addEventListener("change", () => {
    paused = reduced.matches;
    update();
  });
  navigation.hidden = control.hidden = false;
  show(0);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(cinema);
})();
