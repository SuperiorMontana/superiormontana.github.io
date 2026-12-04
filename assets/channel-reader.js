(() => {
  "use strict";

  const catalog = document.querySelector("#channel-catalog");
  const crt = catalog.closest(".crt");
  const pane = catalog.querySelector(".channel-pane");
  const sidebar = catalog.querySelector(".channel-sidebar");
  const mobileNav = catalog.querySelector(".channel-mobile-nav");
  const heading = catalog.querySelector("#channel-title");
  const monogram = catalog.querySelector(".channel-monogram");
  const source = window.portfolioChannel ?? {};
  const channels = source.channels ?? [source];
  const feeds = new Map();
  const rows = new Map();
  const chats = [];
  let openComments;
  let chatCursor = 0;
  let chatTimer;
  let inView = false;
  let activeFeed;

  function element(tag, value = "", className = "") {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function control(label, className = "") {
    const node = element("button", label, className);
    node.type = "button";
    return node;
  }

  function sourceLink(label, url, className = "") {
    let target;
    try { target = new URL(url); } catch { return null; }
    if (!/^https?:$/.test(target.protocol)) return null;
    const link = element("a", label, className);
    link.href = target.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function gallery(images, title) {
    const photos = images.filter(image => image?.src?.startsWith("assets/"));
    if (!photos.length) return null;
    const group = element("section", "", "channel-gallery");
    group.setAttribute("aria-label", `Фотографии: ${title}`);
    const media = element("div", "", "channel-gallery-media");
    const track = element("div", "", "channel-gallery-track");
    media.append(track);
    group.append(media);
    const first = photos[0];
    if (first.width && first.height && photos.every(photo => photo.width === first.width && photo.height === first.height)) {
      group.classList.add("channel-gallery-proportional");
      group.style.setProperty("--channel-slide-ratio", `${first.width} / ${first.height}`);
    }
    const slides = photos.map((photo, position) => {
      const slide = element("figure", "", "channel-slide");
      const picture = new Image();
      picture.alt = photo.alt || `Фото ${position + 1}`;
      picture.loading = "lazy";
      picture.decoding = "async";
      if (photo.width && photo.height) {
        picture.width = photo.width;
        picture.height = photo.height;
      }
      picture.draggable = false;
      picture.src = photo.src;
      slide.append(picture);
      if (photos.length === 1 && photo.caption) slide.append(element("figcaption", photo.caption));
      slide.hidden = position !== 0;
      track.append(slide);
      return { slide, picture };
    });
    if (photos.length === 1) return group;

    track.tabIndex = 0;
    track.setAttribute("role", "group");
    track.setAttribute("aria-label", "Лента фотографий");
    const markers = element("div", "", "channel-dots");
    const dots = photos.map((photo, position) => {
      const dot = control("", "channel-dot");
      dot.setAttribute("aria-label", `Фотография ${position + 1} из ${photos.length}`);
      dot.addEventListener("click", () => seek(position));
      return dot;
    });
    markers.append(...dots);
    const previous = control("", "channel-arrow channel-arrow-prev");
    const next = control("", "channel-arrow channel-arrow-next");
    previous.setAttribute("aria-label", "Предыдущая фотография");
    next.setAttribute("aria-label", "Следующая фотография");
    previous.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    const status = element("output", "", "sr-only");
    media.append(markers, previous, next, status);
    const caption = photos.some(photo => photo.caption) ? element("p", "", "channel-gallery-caption") : null;
    if (caption) group.append(caption);
    let selected = 0;
    let requested = 0;
    let revision = 0;
    let animation;
    let touch;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    function update(index) {
      selected = index;
      status.textContent = `${selected + 1} из ${photos.length}`;
      dots.forEach((dot, position) => {
        if (position === selected) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
      if (caption) {
        caption.textContent = photos[selected].caption ?? "";
        caption.hidden = !caption.textContent;
      }
    }

    function prepare(index) {
      const { picture } = slides[index];
      picture.loading = "eager";
      return picture.decode();
    }

    const preload = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      preload.disconnect();
      prepare(0).catch(() => {});
      for (let index = 1; index < slides.length; index += 1) {
        slides[index].picture.fetchPriority = "low";
        prepare(index).catch(() => {});
      }
    }, { rootMargin: "420px 0px" });
    preload.observe(group);

    async function seek(index, direction = Math.sign(index - requested)) {
      if (index === requested) return;
      requested = index;
      const request = ++revision;
      if (index === selected) return;
      const { picture, slide } = slides[index];
      picture.fetchPriority = "high";
      try {
        await prepare(index);
      } catch {
        if (request === revision) requested = selected;
        return;
      }
      if (request !== revision) return;

      if (animation) {
        const previousTransition = animation;
        animation = null;
        previousTransition.effect.target.style.zIndex = "";
        previousTransition.cancel();
      }
      const outgoing = slides[selected].slide;
      for (const item of slides) item.slide.hidden = item.slide !== outgoing && item.slide !== slide;
      outgoing.setAttribute("aria-hidden", "true");
      slide.removeAttribute("aria-hidden");
      update(index);
      if (reducedMotion.matches || !slide.animate) {
        outgoing.hidden = true;
        return;
      }

      slide.style.zIndex = "1";
      const transition = slide.animate([
        { opacity: 0, transform: `translateX(${direction * 20}%)` },
        { opacity: 1, transform: "translateX(0)" }
      ], { duration: 300, easing: "cubic-bezier(.22,.75,.22,1)" });
      animation = transition;
      try {
        await transition.finished;
      } catch {
        return;
      } finally {
        if (animation === transition) {
          animation = null;
          outgoing.hidden = true;
          slide.style.zIndex = "";
        }
      }
    }

    function step(direction) {
      seek((requested + direction + photos.length) % photos.length, direction);
    }

    track.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch" && event.isPrimary) touch = { x: event.clientX, y: event.clientY };
    });
    track.addEventListener("pointercancel", () => { touch = null; });
    track.addEventListener("pointerup", event => {
      if (!touch || event.pointerType !== "touch") return;
      const x = event.clientX - touch.x;
      const y = event.clientY - touch.y;
      touch = null;
      if (Math.abs(x) > 30 && Math.abs(x) > Math.abs(y) * 1.3) step(x < 0 ? 1 : -1);
    });
    group.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "Home") seek(0);
      if (event.key === "End") seek(photos.length - 1);
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    });
    update(0);
    return group;
  }

  function addGallery(parent, images, title) {
    const photos = gallery(images ?? [], title);
    if (photos) parent.append(photos);
  }

  function appendInline(parent, parts) {
    for (const part of parts) {
      if (typeof part === "string") {
        parent.append(part);
      } else if (part.tag === "br") {
        parent.append(document.createElement("br"));
      } else {
        const node = part.tag === "a" ? sourceLink("", part.url) :
          ["strong", "em"].includes(part.tag) ? element(part.tag) : null;
        appendInline(node || parent, part.parts ?? []);
        if (node) parent.append(node);
      }
    }
  }

  function attachVideo(parent, media) {
    const frame = element("div", "", "channel-video");
    const video = element("video", "", "channel-article-media");
    video.playsInline = true;
    video.preload = "none";
    video.width = media.width;
    video.height = media.height;
    video.poster = media.poster;
    video.src = media.src;
    video.setAttribute("aria-label", media.label);

    const toggle = control("", "channel-video-toggle");
    function update() {
      const playing = !video.paused && !video.ended;
      frame.toggleAttribute("data-playing", playing);
      toggle.setAttribute("aria-label", `${playing ? "Приостановить" : "Воспроизвести"}: ${media.label}`);
    }
    toggle.addEventListener("click", () => {
      if (video.paused || video.ended) video.play().catch(update);
      else video.pause();
    });
    for (const event of ["play", "pause", "ended", "error"]) video.addEventListener(event, update);
    update();
    frame.append(video, toggle);
    parent.append(frame);
  }

  function pauseVideos(except) {
    for (const video of pane.querySelectorAll("video")) {
      if (video !== except && !video.paused) video.pause();
    }
  }

  function renderArticleBlock(container, block, title) {
    if (block.type === "gallery") {
      addGallery(container, block.images, title);
    } else if (block.type === "image") {
      attachPicture(container, block, "channel-article-media");
    } else if (block.type === "video") {
      attachVideo(container, block);
    } else if (block.type === "link") {
      const link = sourceLink(block.text, block.url, "channel-article-link");
      if (link) container.append(link);
    } else if (block.parts || block.text) {
      const tags = { heading: "h3", quote: "blockquote", callout: "div" };
      const style = block.type === "callout" ? "channel-callout" : "channel-copy";
      const content = element(tags[block.type] ?? "p", block.text ?? "", style);
      if (block.parts) appendInline(content, block.parts);
      container.append(content);
    }
  }

  function attachPicture(parent, description, className) {
    const picture = element("img", "", className);
    picture.src = description.src;
    picture.alt = description.alt || "";
    picture.width = description.width;
    picture.height = description.height;
    picture.decoding = "async";
    picture.loading = "lazy";
    picture.draggable = false;
    parent.append(picture);
  }

  function closeComments() {
    if (!openComments) return;
    const { button, panel, thread } = openComments;
    thread.enable(false);
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    openComments = null;
  }

  function appendComment(card, post) {
    const postPath = new URL(post.url).pathname.toLowerCase();
    const topic = `telegram${postPath.replaceAll("/", "-")}`;
    const footer = element("footer", "", "channel-post-footer");
    const button = control("Написать комментарий", "channel-comment-link");
    const panel = element("section", "", "channel-comments");
    panel.id = `comments-${topic}`;
    panel.setAttribute("aria-label", "Комментарии к публикации");
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", panel.id);
    let thread;
    button.addEventListener("click", () => {
      const closing = openComments?.button === button;
      closeComments();
      if (closing) return;
      if (!thread) {
        thread = window.portfolioCommunity.mount(panel);
        thread.select(topic);
      }
      openComments = { button, panel, thread };
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      syncComments();
      const input = panel.querySelector("input");
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    footer.append(button, panel);
    card.append(footer);
  }

  function renderPosts(channel) {
    const list = element("section", "", "channel-feed");
    list.setAttribute("aria-label", channel.title || "Публикации");
    const posts = channel.posts ?? [];
    if (!posts.length) list.append(element("p", "Публикации пока не добавлены.", "channel-empty"));

    for (const [position, post] of posts.entries()) {
      const card = element("article", "", post.sticker ? "channel-post channel-sticker" : "channel-post");
      const title = post.article?.title || post.title || `Публикация ${position + 1}`;
      card.setAttribute("aria-label", post.sticker?.alt || title);
      if (post.join) card.dataset.join = post.join;
      if (channel.title && !post.sticker && !post.imageOnlyHeader) card.append(element("p", channel.title, "channel-author"));
      if (post.article) {
        if (post.article.layout !== "export") card.append(element("h3", title, "channel-copy"));
        for (const block of post.article.blocks ?? []) renderArticleBlock(card, block, title);
      } else {
        if (post.sticker) attachPicture(card, post.sticker, "channel-sticker-picture");
        if (post.title) card.append(element("h3", title, "channel-copy"));
        if (post.images?.length === 1 && post.images[0].width) {
          attachPicture(card, post.images[0], "channel-article-media");
        } else addGallery(card, post.images, title);
        for (const paragraph of post.paragraphs ?? []) card.append(element("p", paragraph, "channel-copy"));
        if (post.emojiMosaic) attachPicture(card, post.emojiMosaic, "channel-emoji-mosaic");
        if (post.externalArticle) {
          const link = sourceLink("Открыть статью в Telegram", post.url, "channel-article-link");
          if (link) card.append(link);
        }
      }
      if (!post.sticker && post.url) appendComment(card, post);
      list.append(card);
    }
    return list;
  }

  function fillAvatar(node, entry) {
    const initials = entry.initials || entry.title?.[0] || "ИГ";
    node.textContent = initials;
    if (entry.avatar) {
      node.replaceChildren();
      attachPicture(node, { src: entry.avatar, width: 100, height: 100 }, "");
      const picture = node.firstElementChild;
      picture.addEventListener("error", () => {
        if (node.contains(picture)) node.textContent = initials;
      }, { once: true });
    }
  }

  function syncComments() {
    openComments?.thread.enable(inView && !catalog.hidden && !document.hidden && !catalog.hasAttribute("data-list-open"));
  }

  function syncChatPreview() {
    clearTimeout(chatTimer);
    if (!chats.length || !inView || catalog.hidden || document.hidden || !sidebar.getClientRects().length) return;
    chatTimer = setTimeout(() => {
      const chat = chats[chatCursor++ % chats.length];
      chat.message = (chat.message + 1) % chat.entry.lines.length;
      chat.copy.textContent = chat.entry.lines[chat.message];
      for (const { row } of chats) delete row.dataset.incoming;
      chat.row.parentElement.firstElementChild.after(chat.row);
      chat.row.dataset.incoming = "";
      syncChatPreview();
    }, 8500 + Math.random() * 6500);
  }

  function setMobileNav(open) {
    catalog.toggleAttribute("data-list-open", open);
    mobileNav.setAttribute("aria-expanded", String(open));
    mobileNav.textContent = open ? "Лента" : "Каналы";
    syncComments();
    syncChatPreview();
  }

  function showChannel(channel) {
    if (activeFeed) {
      activeFeed.top = pane.scrollTop;
      pauseVideos();
      closeComments();
    }
    let feed = feeds.get(channel);
    if (!feed) {
      feed = { node: renderPosts(channel), top: 0 };
      feeds.set(channel, feed);
    }
    activeFeed = feed;
    heading.textContent = channel.title || source.title || "Дизайн для Telegram";
    fillAvatar(monogram, channel);
    for (const [entry, row] of rows) {
      if (entry === channel) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    }
    pane.replaceChildren(feed.node);
    pane.scrollTop = feed.top;
  }

  function navigationGroup(title, entries, previewsOnly = false) {
    const group = element("section", "", "channel-nav-group");
    const titlebar = element("h3", title);
    if (previewsOnly) titlebar.append(element("small", "скетчи"));
    group.append(titlebar);
    for (const entry of entries) {
      const avatar = element("span", "", "channel-monogram");
      avatar.setAttribute("aria-hidden", "true");
      fillAvatar(avatar, entry);
      const contents = element("div", "", "channel-preview-copy");
      contents.append(element("strong", entry.title || source.title));
      const preview = element("p", entry.preview || entry.lines?.[0] || "");
      if (preview.textContent) contents.append(preview);
      if (previewsOnly) {
        const row = element("div", "", "channel-nav-row channel-chat-preview");
        row.append(avatar, contents);
        chats.push({ entry, row, message: 0, copy: preview });
        group.append(row);
        continue;
      }
      const row = control("", "channel-nav-row");
      row.setAttribute("aria-label", entry.title || source.title);
      row.append(avatar, contents);
      row.addEventListener("click", () => {
        const wasOpen = catalog.hasAttribute("data-list-open");
        if (row.getAttribute("aria-current") !== "true") showChannel(entry);
        setMobileNav(false);
        if (wasOpen) mobileNav.focus({ preventScroll: true });
      });
      rows.set(entry, row);
      group.append(row);
    }
    if (previewsOnly) {
      const credits = element("a", "Авторы фото", "channel-avatar-credits");
      credits.href = "assets/channel-avatar-credits.txt";
      credits.target = "_blank";
      credits.rel = "noopener noreferrer";
      group.append(credits);
    }
    sidebar.append(group);
  }

  mobileNav.addEventListener("click", () => setMobileNav(!catalog.hasAttribute("data-list-open")));
  crt.addEventListener("monitor-program", () => {
    if (catalog.hidden) {
      pauseVideos();
      setMobileNav(false);
    } else if (!activeFeed) {
      navigationGroup("Каналы", channels);
      if (source.fictionalChats?.length) navigationGroup("Чаты", source.fictionalChats, true);
      showChannel(channels.find(channel => channel.handle === source.defaultChannel) || channels[0]);
    }
    syncComments();
    syncChatPreview();
  });
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncComments();
    syncChatPreview();
  }).observe(catalog);
  document.addEventListener("visibilitychange", () => {
    syncComments();
    syncChatPreview();
  });
  pane.addEventListener("play", ({ target }) => pauseVideos(target), true);
})();
