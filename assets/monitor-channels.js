(() => {
  "use strict";

  const crt = document.querySelector(".crt");
  const screen = crt.querySelector(".screen");
  const picture = crt.querySelector(".screen-picture");
  const line = crt.querySelector(".crt-switch-line");
  const categories = crt.querySelector(".categories");
  const status = crt.querySelector(".crt-mode-status");
  const crtButtons = [...crt.querySelectorAll("[data-channel-step]")];
  const screens = [...picture.querySelectorAll("[data-screen]")];
  const catalogs = [...picture.querySelectorAll("[data-monitor-catalog]")];
  const categoryButtons = [...categories.querySelectorAll("[data-open-catalog]")];
  const labels = ["Портфолио", "Случайный фильм", "В поисках работы"];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current = 0;
  let switching = false;
  let noiseTimer;
  let inView = false;

  function showInterference() {
    if (!motion.matches && !document.hidden) crt.dataset.interference = "";
  }

  function scheduleInterference() {
    clearTimeout(noiseTimer);
    if (!inView || document.hidden || motion.matches) return;
    noiseTimer = setTimeout(() => {
      if (!switching && !crt.closest(".monitor").dataset.crtBoot && !document.querySelector("dialog[open]")) showInterference();
      scheduleInterference();
    }, 14000 + Math.random() * 11000);
  }

  crt.querySelector(".crt-interference").addEventListener("animationend", () => { delete crt.dataset.interference; });
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    scheduleInterference();
  }, { threshold: .35 }).observe(screen);
  document.addEventListener("visibilitychange", scheduleInterference);
  motion.addEventListener("change", () => {
    delete crt.dataset.interference;
    scheduleInterference();
  });

  const lens = document.querySelector("#crt-fisheye");
  const field = lens.querySelector("feImage");
  const displacement = lens.querySelector("feDisplacementMap");
  const mapImage = new Image();
  mapImage.src = field.getAttribute("href");
  mapImage.decode().then(() => {
    new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      field.setAttribute("width", width);
      field.setAttribute("height", height);
      displacement.setAttribute("scale", width * .017);
      picture.dataset.fisheye = "";
    }).observe(screen);
  }).catch(() => {
    // The picture can still display if the displacement texture is unavailable.
  });

  function showCatalog(name, moveFocus = false) {
    const previous = crt.dataset.catalog;
    const catalog = catalogs.find(section => section.dataset.monitorCatalog === name);
    for (const section of catalogs) section.hidden = section !== catalog;
    if (catalog) crt.dataset.catalog = name;
    else delete crt.dataset.catalog;
    categories.hidden = current !== 0 || Boolean(catalog);
    screens[0].hidden = categories.hidden;
    status.textContent = catalog ? catalog.querySelector("h3").textContent : labels[current];
    crt.dispatchEvent(new CustomEvent("monitor-program", { bubbles: true }));

    if (moveFocus) {
      const target = catalog?.querySelector(".archive-tab[aria-current='page'], [data-close-catalog]") ||
        categoryButtons.find(button => button.dataset.openCatalog === previous);
      target?.focus({ preventScroll: true });
    }
  }

  function select(index) {
    current = index;
    screens.forEach((screen, position) => { screen.hidden = position !== current; });
    crt.dataset.program = screens[current].dataset.screen;
    showCatalog();
  }

  function focusGame() {
    if (crt.dataset.program !== "game") return;
    const game = screens[current];
    const target = game.querySelector(".quest-cover:not([hidden]) .quest-start, .quest-result:not([hidden]) .quest-restart, .quest-dialogue:not([hidden]) .quest-next");
    (target || game.querySelector(".quest-map")).focus({ preventScroll: true });
  }

  async function change(step) {
    if (switching) return;
    const index = (current + step + screens.length) % screens.length;
    if (motion.matches || !picture.animate) {
      select(index);
      focusGame();
      return;
    }

    switching = true;
    crt.dataset.switching = "";
    picture.inert = true;
    categories.inert = true;
    const seam = line.animate([
      { opacity: 0, transform: "scaleX(.9)", offset: 0 },
      { opacity: 0, transform: "scaleX(1)", offset: .19 },
      { opacity: .84, transform: "scaleX(1)", offset: .29 },
      { opacity: .16, transform: "scaleX(.25)", offset: .40 },
      { opacity: .82, transform: "scaleX(1)", offset: .51 },
      { opacity: 0, transform: "scaleX(1)", offset: .72 },
      { opacity: 0, transform: "scaleX(1)", offset: 1 }
    ], { duration: 540 });
    try {
      await picture.animate([
        { transform: "scaleY(1)", opacity: 1 },
        { transform: "scaleY(.10)", opacity: .85, offset: .72 },
        { transform: "scaleY(.002)", opacity: 0 }
      ], { duration: 170, easing: "cubic-bezier(.36,0,.65,1)", fill: "forwards" }).finished;
      const outgoing = picture.getAnimations();
      select(index);
      showInterference();
      scheduleInterference();
      const incoming = picture.animate([
        { transform: "scaleY(.002)", opacity: 0 },
        { transform: "scaleY(.05)", opacity: .44, offset: .22 },
        { transform: "scaleY(1)", opacity: .89, offset: .66 },
        { transform: "scaleY(1)", opacity: 1 }
      ], { duration: 370, easing: "cubic-bezier(.28,.28,.3,1)" });
      outgoing.forEach(animation => animation.cancel());
      await incoming.finished;
    } catch {
      select(index);
    } finally {
      seam.cancel();
      picture.inert = false;
      categories.inert = false;
      delete crt.dataset.switching;
      switching = false;
      if (crtButtons.includes(document.activeElement) || document.activeElement === document.body) focusGame();
    }
  }

  for (const button of crtButtons) {
    button.addEventListener("click", () => change(Number(button.dataset.channelStep)));
  }
  crt.addEventListener("click", event => {
    if (switching || current !== 0) return;
    const button = event.target.closest("[data-open-catalog], [data-close-catalog]");
    if (!button) return;
    const mode = button.dataset.openCatalog;
    if (mode !== crt.dataset.catalog) showCatalog(mode, true);
  });
  for (const catalog of catalogs) {
    catalog.addEventListener("keydown", event => {
      if (event.key === "Escape" && !switching) {
        event.preventDefault();
        showCatalog(null, true);
      }
    });
  }
  const film = crt.querySelector(".film-program");
  const films = [
    ["nowhere", "Нигде", "1997 · Грегг Араки", "День и ночь в жизни подростков из Лос-Анджелеса, где вечеринки соседствуют с одиночеством и сюрреализмом."],
    ["slc-punk", "Панк из Солт-Лейк-Сити", "1998 · Джеймс Мерендино", "Стиво и Боб прожигают молодость в панк-тусовке Солт-Лейк-Сити и выясняют, чего стоит их бунт."],
    ["biutiful", "Бьютифул", "2010 · Алехандро Гонсалес Иньярриту", "Узнав о тяжёлой болезни, Уксбаль пытается устроить будущее своих детей в Барселоне."],
    ["the-doom-generation", "Поколение игры DOOM", "1995 · Грегг Араки", "Двое подростков подбирают незнакомца, и их поездка превращается в бегство по ночной Америке."],
    ["breathless", "На последнем дыхании", "1960 · Жан-Люк Годар", "Угонщик Мишель скрывается от полиции в Париже и пытается уговорить Патрицию уехать с ним."],
    ["lost-in-translation", "Трудности перевода", "2003 · София Коппола", "Американский актёр и молодая женщина знакомятся в токийском отеле и находят друг в друге близкого человека."],
    ["drive-my-car", "Сядь за руль моей машины", "2021 · Рюсукэ Хамагути", "Режиссёр ставит Чехова в Хиросиме и постепенно сближается с девушкой, которой поручено водить его машину."],
    ["donnie-darko", "Донни Дарко", "2001 · Ричард Келли", "Подросток чудом избегает гибели и начинает видеть фигуру в костюме кролика, предсказывающую конец света."],
    ["99-francs", "99 франков", "2007 · Ян Кунен", "Успешный копирайтер теряет веру в рекламу и бунтует против индустрии, которая его кормит."],
    ["city-of-god", "Город бога", "2002 · Фернанду Мейреллиш и Катя Лунд", "Парень из фавелы Рио мечтает стать фотографом, пока вокруг него растёт власть уличных банд."],
    ["whats-eating-gilbert-grape", "Что гложет Гилберта Грейпа", "1993 · Лассе Халльстрём", "Гилберт заботится о семье в маленьком городе, пока знакомство с Бекки не заставляет его подумать о собственной жизни."],
    ["oldboy", "Олдбой", "2003 · Пак Чхан Ук", "После пятнадцати лет заточения мужчина выходит на свободу и пытается понять, кто и за что лишил его жизни."]
  ];
  const filmShowcase = film.querySelector(".film-showcase");
  const filmCovers = film.querySelector(".film-covers");
  const filmFeature = film.querySelector(".film-feature");
  const filmIntro = film.querySelector(".film-intro");
  const filmResult = film.querySelector(".film-result");
  const filmName = film.querySelector(".film-name");
  const filmInfo = film.querySelector(".film-info");
  const filmSynopsis = film.querySelector(".film-synopsis");
  const filmAnnouncement = film.querySelector(".film-announcement");
  const filmLink = film.querySelector(".film-link");
  const filmDraw = film.querySelector(".film-draw");
  const filmShelf = film.querySelector(".film-shelf");
  const posterSrc = slug => `assets/film-${slug}.webp`;
  let requestedFilm = -1;
  let displayedFilm = -1;
  let filmRequest = 0;

  function setFilmBackdrop(slug) {
    const backdrop = new URL(posterSrc(slug), document.baseURI);
    filmShowcase.style.setProperty("--film-backdrop", `url("${backdrop.href}")`);
  }

  async function showFilm(index) {
    if (index === requestedFilm) return;
    requestedFilm = index;
    const request = ++filmRequest;
    if (index === displayedFilm) return;
    const [slug, title, info, synopsis] = films[index];
    const poster = new Image(360, 540);
    poster.alt = "";
    poster.decoding = "async";
    poster.src = posterSrc(slug);
    const posterReady = await poster.decode().then(() => true, () => false);
    if (request !== filmRequest) return;

    displayedFilm = index;
    filmCovers.hidden = posterReady;
    filmFeature.hidden = !posterReady;
    if (posterReady) {
      filmFeature.replaceChildren(poster);
      setFilmBackdrop(slug);
    } else {
      filmShowcase.style.removeProperty("--film-backdrop");
    }
    filmIntro.hidden = true;
    filmName.textContent = title;
    filmInfo.textContent = info;
    filmSynopsis.textContent = synopsis;
    filmResult.hidden = false;
    filmDraw.textContent = "Другой фильм";
    filmLink.href = `https://letterboxd.com/film/${slug}/`;
    filmLink.hidden = false;
    filmAnnouncement.textContent = `${title}. ${info}`;
    for (const [position, button] of Array.from(filmShelf.children).entries()) {
      if (position === index) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
  }

  function loadFilmArtwork() {
    if (crt.dataset.program !== "film") return;
    crt.removeEventListener("monitor-program", loadFilmArtwork);
    for (const [index, poster] of Array.from(filmCovers.children).entries()) {
      poster.src = posterSrc(films[[2, 1, 0][index]][0]);
    }
    setFilmBackdrop(films[0][0]);
    for (const [position, [slug, title]] of films.entries()) {
      const poster = new Image(360, 540);
      poster.alt = "";
      poster.loading = "lazy";
      poster.decoding = "async";
      poster.src = posterSrc(slug);
      const button = document.createElement("button");
      button.type = "button";
      button.title = title;
      button.setAttribute("aria-label", title);
      button.append(poster);
      button.addEventListener("click", () => showFilm(position));
      filmShelf.append(button);
    }
  }

  crt.addEventListener("monitor-program", loadFilmArtwork);
  filmDraw.addEventListener("click", () => {
    const pick = Math.floor(Math.random() * (films.length - Number(requestedFilm >= 0)));
    showFilm(requestedFilm >= 0 && pick >= requestedFilm ? pick + 1 : pick);
  });

})();
