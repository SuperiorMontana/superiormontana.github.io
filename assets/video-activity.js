(() => {
  "use strict";

  const catalog = document.querySelector("#video-catalog");
  const crt = catalog.closest(".crt");
  const viewer = document.querySelector("#media-viewer");
  const viewCount = catalog.querySelector(".watch-views strong");
  const buttons = [...catalog.querySelectorAll(".watch-reaction")];
  const form = catalog.querySelector(".watch-comment-form");
  const list = catalog.querySelector(".watch-comment-list");
  const commentCount = catalog.querySelector(".watch-comment-count");
  const status = catalog.querySelector(".watch-comment-status");
  const format = new Intl.NumberFormat("ru-RU");
  const reactionsKey = "portfolio.video-reactions";
  const stories = {
    "alisa-sanya": ["свет автоматов красиво ложится на крупные планы", "двое в кадре, а внимание всё равно по очереди у каждого"],
    nastya: ["круто, что взгляд здесь важнее действия", "вот этот кадр с рукой у лица хочется пересмотреть"],
    "electroclash-vhs": ["VHS-фактура прямо в тему", "силуэт на светлом фоне считывается с первого кадра"],
    "dristal-castle": ["зелёный оттенок тащит весь тизер", "нравится, как дату поставили прямо в кадр"],
    lkjdfg: ["два силуэта у стены — очень точный кадр", "коротко и спокойно, хочется пересмотреть ещё раз"]
  };
  const demo = [
    ["@tihiy_kadr", "люблю, когда короткая работа оставляет настроение"],
    ["@kadr_za_kadrom", "поймал себя на том, что нажал пересмотреть"],
    ["@plan_03", "сохранил как референс на цвет и свет"],
    ["@montazhka", "хорошо чувствуется ритм, даже на коротком отрезке"],
    ["@analog_sreda", "кадр запоминается сразу"],
    ["@plenka_35", "зашёл за фото, остался смотреть ролики"],
    ["@mezhdu_dublyami", "из тех работ, где хочется остановить кадр"]
  ];

  const clips = window.portfolioMedia.videos;
  const states = new Map(clips.map((clip, index) => {
    const [first, second] = stories[clip.slug] || ["хороший кадр", "хочется пересмотреть ещё раз"];
    const offset = index % 3;
    return [clip.slug, {
      slug: clip.slug,
      views: 1371 + index * 412,
      reactions: { like: 83 + index * 27, dislike: 4 + index * 2 },
      tick: 0,
      nextComment: 0,
      messages: [],
      sample: [["@vid_s_okna", second], ...demo.slice(offset), ...demo.slice(0, offset)],
      first
    }];
  }));

  const reactions = new Map();
  try {
    const saved = localStorage.getItem(reactionsKey);
    const entries = saved === null ?
      JSON.parse(localStorage.getItem("portfolio.video-likes") || "[]").map(slug => [slug, "like"]) :
      Object.entries(JSON.parse(saved));
    for (const [slug, vote] of entries) {
      if (states.has(slug) && (vote === "like" || vote === "dislike")) reactions.set(slug, vote);
    }
  } catch { /* Reactions can still be changed for the current visit. */ }

  let current;
  let visible = false;
  let timer;

  function counts() {
    viewCount.textContent = format.format(current.views);
    const selected = reactions.get(current.slug);
    for (const button of buttons) {
      const { reaction } = button.dataset;
      const pressed = selected === reaction;
      button.setAttribute("aria-pressed", String(pressed));
      button.querySelector(".watch-reaction-count").textContent = format.format(current.reactions[reaction] + Number(pressed));
    }
  }

  function commentNode(message, fresh) {
    const row = document.createElement("li");
    row.className = "watch-comment";
    row.toggleAttribute("data-fresh", fresh);
    const author = document.createElement("strong");
    author.textContent = message.author;
    const stamp = document.createElement("time");
    stamp.dateTime = new Date(message.at).toISOString();
    const minutes = Math.floor((Date.now() - message.at) / 60000);
    stamp.textContent = minutes > 0 ? `${minutes} мин назад` : "сейчас";
    const text = document.createElement("p");
    text.textContent = message.text;
    row.append(author, stamp, text);
    return row;
  }

  function addComment(author, text) {
    const message = { author, text, at: Date.now() };
    current.messages.unshift(message);
    list.prepend(commentNode(message, true));
    updateCommentCount();
  }

  function updateCommentCount() {
    commentCount.textContent = current.messages.length;
  }

  function advance() {
    current.tick++;
    current.views += 3 + (current.tick % 6);
    if (current.tick % 2 === 0) current.reactions.like++;
    if (current.tick % 9 === 0) current.reactions.dislike++;
    counts();
    if (current.tick % 3 === 0 && current.nextComment < current.sample.length) {
      const [author, text] = current.sample[current.nextComment++];
      addComment(author, text);
    }
  }

  function sync() {
    if (current && visible && !catalog.hidden && !viewer.open && !document.hidden) {
      if (!timer) timer = setInterval(advance, 2450);
    } else {
      clearInterval(timer);
      timer = undefined;
    }
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(catalog);

  crt.addEventListener("portfolio-video-selected", ({ detail }) => {
    current = states.get(detail.slug);
    if (!current.messages.length) {
      current.messages.push({ author: "@prosto_smotru", text: current.first, at: Date.now() - 45000 });
    }
    list.replaceChildren(...current.messages.map(message => commentNode(message, false)));
    updateCommentCount();
    status.textContent = "";
    form.reset();
    counts();
    sync();
  });

  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (!current) return;
      const { reaction } = button.dataset;
      if (reactions.get(current.slug) === reaction) reactions.delete(current.slug);
      else reactions.set(current.slug, reaction);
      try { localStorage.setItem(reactionsKey, JSON.stringify(Object.fromEntries(reactions))); } catch { /* Keep the local state. */ }
      counts();
    });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const input = form.elements.namedItem("comment");
    const text = input.value.trim();
    if (!current || !text) return;
    addComment("Вы", text);
    form.reset();
    status.textContent = "Комментарий добавлен в эту демонстрацию.";
  });

  crt.addEventListener("portfolio-video-viewed", () => {
    if (!current) return;
    current.views++;
    counts();
  });
  crt.addEventListener("monitor-program", sync);
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("portfolio-viewer", sync);
})();
