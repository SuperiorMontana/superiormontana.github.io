(() => {
  "use strict";

  const api = ["superiormontana.ru", "www.superiormontana.ru"].includes(location.hostname) ?
    "https://ibra-gim-portfolio.magneticbloom128.chatgpt.site" : "";
  const key = "portfolio.visitor";
  let visitor;
  try { visitor = localStorage.getItem(key); } catch { /* A private session can still leave comments. */ }
  if (!/^[a-f0-9]{32}$/.test(visitor ?? "")) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    visitor = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem(key, visitor); } catch { /* Use the same nickname for this session. */ }
  }

  const template = document.querySelector("#community-thread-template");
  const date = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });

  async function request(topic, { body, before } = {}) {
    const headers = { "X-Portfolio-Visitor": visitor };
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${api}/api/community/${topic}${before ? `?before=${before}` : ""}`, {
      method: body ? "POST" : "GET",
      headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
      credentials: !api && topic.startsWith("telegram-") ? "same-origin" : "omit"
    });
    if (!response.ok) {
      const error = new Error("Community request could not be completed");
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  function comment(message, pinned = false) {
    const row = document.createElement("li");
    const author = document.createElement("strong");
    row.toggleAttribute("data-pinned", pinned);
    author.textContent = message.author;
    row.append(author);
    if (message.admin) {
      const badge = document.createElement("small");
      badge.className = "community-admin";
      badge.textContent = "админ";
      row.append(badge);
    }
    if (typeof message.at === "number") {
      const stamp = document.createElement("time");
      stamp.dateTime = new Date(message.at).toISOString();
      stamp.textContent = date.format(message.at);
      row.append(stamp);
    }
    const text = document.createElement("p");
    text.textContent = message.text;
    row.append(text);
    return row;
  }

  function mount(panel, onRead = () => {}) {
    panel.append(template.content.cloneNode(true));
    const form = panel.querySelector(".community-form");
    const input = form.elements.comment;
    const send = form.querySelector("button");
    const username = panel.querySelector(".community-nickname");
    const status = panel.querySelector(".community-status");
    const list = panel.querySelector(".community-list");
    const more = panel.querySelector(".community-more");
    const topics = new Map();
    let active = false;
    let timer;
    let thread;

    function note(value) {
      status.textContent = value;
      status.hidden = !value;
    }

    function paint(state, updateList = true) {
      if (state !== thread) return;
      const data = state.data;
      username.hidden = !data?.nickname;
      username.querySelector("strong").textContent = data?.nickname ?? "";
      username.querySelector(".community-admin").hidden = !data?.admin;
      more.hidden = !state.before;
      send.disabled = Boolean(state.posting);
      if (updateList) {
        list.replaceChildren(...state.comments.map(message => comment(message)));
        if (data?.pinned) list.prepend(comment(data.pinned, true));
      }
      if (data) onRead(data, state.topic);
    }

    function apply(state, data, older = false) {
      const known = new Set(state.comments.map(message => message.id));
      const next = new Map(data.comments.map(message => [message.id, message]));
      const overlap = data.comments.some(message => known.has(message.id));
      if (older || overlap) {
        for (const message of state.comments) next.set(message.id, message);
      }
      const comments = [...next.values()].sort((a, b) => b.id - a.id);
      if (older || !overlap || !state.loadedMore) state.before = data.before;
      state.loadedMore = older || (overlap && state.loadedMore);
      const pinnedChanged = data.pinned?.text !== state.data?.pinned?.text || data.pinned?.at !== state.data?.pinned?.at;
      const changed = pinnedChanged || comments.length !== state.comments.length || comments.some((message, index) => state.comments[index].id !== message.id);
      state.comments = comments;
      state.data = data;
      paint(state, changed);
    }

    async function read(state, before = null) {
      if (!state || state.reading || state.pending) return;
      state.reading = true;
      more.disabled = true;
      const revision = state.revision;
      try {
        const data = await request(state.topic, { before });
        if (state.revision !== revision) return;
        apply(state, data, Boolean(before));
        if (state === thread && status.dataset.failedRead) {
          delete status.dataset.failedRead;
          note("");
        }
      } catch {
        if (state === thread && (!state.data || before)) {
          status.dataset.failedRead = "";
          note("Комментарии пока не загрузились. Попробуйте чуть позже.");
        }
      } finally {
        state.reading = false;
        if (state === thread) more.disabled = false;
      }
    }

    function select(topic) {
      if (!topics.has(topic)) topics.set(topic, { topic, comments: [], draft: "", nonce: "", revision: 0, pending: 0 });
      thread = topics.get(topic);
      input.value = thread.draft;
      more.disabled = Boolean(thread.reading);
      delete status.dataset.failedRead;
      note("");
      paint(thread);
      if (active) read(thread);
    }

    function enable(enabled) {
      if (enabled === active) return;
      active = enabled;
      clearInterval(timer);
      if (active) {
        read(thread);
        timer = setInterval(() => read(thread), 12000);
      }
    }

    function write(body, topic = thread.topic) {
      const state = topics.get(topic);
      state.revision++;
      state.pending++;
      const operation = Promise.resolve(state.queue).catch(() => {}).then(async () => {
        const data = await request(state.topic, { body });
        apply(state, data);
        return data;
      }).finally(() => { state.pending--; });
      state.queue = operation;
      return operation;
    }

    input.addEventListener("input", () => {
      thread.draft = input.value;
      thread.nonce = "";
    });
    more.addEventListener("click", () => read(thread, thread.before));
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const state = thread;
      const draft = input.value;
      const text = draft.trim();
      if (!text || state.posting) return;
      state.nonce ||= crypto.randomUUID();
      state.posting = true;
      send.disabled = true;
      note("Отправляем…");
      try {
        await write({ action: "comment", text, nonce: state.nonce });
        if (state.draft === draft) {
          state.draft = "";
          state.nonce = "";
          if (state === thread) input.value = "";
        }
        if (state === thread) note("Комментарий опубликован.");
      } catch (error) {
        if (state === thread) note(error.status === 429 ? "Слишком много комментариев. Попробуйте чуть позже." : "Комментарий не отправился. Попробуйте ещё раз.");
      } finally {
        state.posting = false;
        if (state === thread) send.disabled = false;
      }
    });

    return { select, enable, write };
  }

  window.portfolioCommunity = { mount };
})();
