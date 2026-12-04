(() => {
  "use strict";

  const catalog = document.querySelector("#video-catalog");
  const crt = catalog.closest(".crt");
  const viewer = document.querySelector("#media-viewer");
  const viewCount = catalog.querySelector(".watch-views strong");
  const buttons = [...catalog.querySelectorAll(".watch-reaction")];
  const commentCount = catalog.querySelector(".watch-comment-count");
  const asides = catalog.querySelector(".watch-asides");
  const voteStatus = catalog.querySelector(".watch-vote-status");
  const format = new Intl.NumberFormat("ru-RU");
  const samples = {
    "alisa-sanya": ["это что за сайдквест на заправке ахах", "клип под osamason без osamason. забрал в мудборд", "неон им реально третьего перса сыграл"],
    nastya: ["настя одним взглядом весь кадр забрала", "эта пауза на крупняке ну оч жёсткая", "включил ради фона, залип на лицо. гг"],
    "electroclash-vhs": ["у той кассеты точно была какая-то своя жизнь", "грязнулька на vhs, как завещали", "сюда бы раннего bladee и уже ночь пропала"],
    "dristal-castle": ["дристал это уже лор, зелёный свет добил", "вышел из монтажки чисто болотный рейв", "28.02 высветилось и я уже ищу где вписка"],
    lkjdfg: ["название будто клаву уронили, а кадр вообще серьёзный", "17 сек и всё? алё я только вкатился", "два силуэта на стене и вайб как на старом сниппете xaviersobased"]
  };
  const nicknames = ["@битыйпиксель", "@грязныйloop", "@кассета07"];
  const states = new Map(window.portfolioMedia.videos.map(clip => [`video-${clip.slug}`, {
    notes: samples[clip.slug] || [], shown: 1, stats: null, voting: false, viewed: false
  }]));
  const oldReactions = new Map();
  try {
    const saved = localStorage.getItem("portfolio.video-reactions");
    const entries = saved === null ?
      JSON.parse(localStorage.getItem("portfolio.video-likes") || "[]").map(slug => [slug, "like"]) :
      Object.entries(JSON.parse(saved));
    for (const [slug, choice] of entries) {
      if (states.has(`video-${slug}`) && ["like", "dislike"].includes(choice)) oldReactions.set(`video-${slug}`, choice);
    }
  } catch { /* Continue with shared activity if old storage is unavailable. */ }

  let topic;
  let visible = false;
  let timer;

  function paint() {
    const state = states.get(topic);
    viewCount.textContent = state.stats ? format.format(state.stats.views) : "—";
    for (const button of buttons) {
      const { reaction } = button.dataset;
      button.disabled = !state.stats || state.voting;
      button.setAttribute("aria-pressed", String(state.stats?.reaction === reaction));
      const count = reaction === "like" ? state.stats?.likes : state.stats?.dislikes;
      button.querySelector(".watch-reaction-count").textContent = count == null ? "—" : format.format(count);
    }
  }

  function clearLegacy(savedTopic) {
    if (!oldReactions.delete(savedTopic)) return;
    try {
      localStorage.setItem("portfolio.video-reactions", JSON.stringify(Object.fromEntries(
        Array.from(oldReactions, ([key, choice]) => [key.slice(6), choice]))));
    } catch { /* The shared choice is still saved. */ }
  }

  const community = window.portfolioCommunity.mount(catalog.querySelector(".community-thread"), (data, updatedTopic) => {
    const state = states.get(updatedTopic);
    state.stats = data.stats;
    if (topic === updatedTopic) {
      commentCount.textContent = format.format(data.count);
      paint();
    }
    if (state.stats.reaction) clearLegacy(updatedTopic);
    if (!state.voting && oldReactions.has(updatedTopic)) setReaction(updatedTopic, oldReactions.get(updatedTopic));
  });

  function aside(text, index, fresh) {
    const row = document.createElement("li");
    row.className = "watch-comment";
    row.toggleAttribute("data-fresh", fresh);
    const author = document.createElement("strong");
    author.textContent = nicknames[index];
    const label = document.createElement("small");
    label.textContent = "скетч";
    const line = document.createElement("p");
    line.textContent = text;
    row.append(author, label, line);
    return row;
  }

  function sync() {
    const showing = Boolean(topic && visible && !catalog.hidden && !viewer.open && !document.hidden);
    community.enable(showing);
    clearTimeout(timer);
    const state = states.get(topic);
    if (!showing || state.shown >= state.notes.length) return;
    timer = setTimeout(() => {
      asides.prepend(aside(state.notes[state.shown], state.shown, true));
      state.shown++;
      sync();
    }, 8500 + Math.random() * 6000);
  }

  async function setReaction(target, choice) {
    const state = states.get(target);
    if (state.voting) return;
    state.voting = true;
    if (target === topic) {
      voteStatus.hidden = true;
      paint();
    }
    try {
      const data = await community.write({ action: "reaction", choice }, target);
      state.stats = data.stats;
      clearLegacy(target);
    } catch {
      if (target === topic) {
        voteStatus.hidden = false;
        voteStatus.textContent = "Реакция не сохранилась. Попробуйте ещё раз.";
      }
    } finally {
      state.voting = false;
      if (target === topic) paint();
    }
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(catalog);

  crt.addEventListener("portfolio-video-selected", ({ detail }) => {
    topic = `video-${detail.slug}`;
    const state = states.get(topic);
    commentCount.textContent = "";
    voteStatus.hidden = true;
    asides.replaceChildren(...state.notes.slice(0, state.shown).map((text, index) => aside(text, index, false)).reverse());
    paint();
    community.select(topic);
    sync();
  });

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const selected = states.get(topic)?.stats?.reaction;
      setReaction(topic, selected === button.dataset.reaction ? null : button.dataset.reaction);
    });
  }

  crt.addEventListener("portfolio-video-viewed", async ({ detail }) => {
    const playedTopic = `video-${detail.slug}`;
    const state = states.get(playedTopic);
    if (state.viewed) return;
    state.viewed = true;
    try { await community.write({ action: "view" }, playedTopic); }
    catch { state.viewed = false; }
  });
  crt.addEventListener("monitor-program", sync);
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("portfolio-viewer", sync);
})();
