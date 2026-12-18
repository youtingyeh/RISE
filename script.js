"use strict";

(async () => {
  const D = window.RISE_DATA;
  const app = document.getElementById("app");

  if (!app) return;

  if (!D || !D.site || !Array.isArray(D.subjects)) {
    const message =
      "網站暫時無法完整載入，請稍後重新整理；若持續發生，請透過個資告知頁的聯絡信箱通知我們。";

    if (typeof window.riseReport === "function") {
      window.riseReport(message);
    } else {
      app.textContent = message;
    }

    return;
  }

  // 先驗證登入，再建立表單或播放器；直接輸入網址也適用。
  if (['learning', 'inquiry', 'video'].includes(document.body.dataset.page)) {
    app.innerHTML = '<main class="container section"><h1>確認登入狀態</h1><p>正在準備你的學習空間…</p></main>';
    try {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        const timer = setTimeout(() => reject(Error('登入功能載入逾時。')), 15000);
        s.src = new URL('learning-session.js', document.baseURI).href;
        s.onload = () => { clearTimeout(timer); resolve(); };
        s.onerror = () => { clearTimeout(timer); reject(Error('請確認 learning-session.js 已上傳。')); };
        document.head.append(s);
      });
      if (!await window.RISE_LEARNING.ready) return;
    } catch (err) {
      app.innerHTML = '<main class="container section"><h1>暫時無法進入學習功能</h1><p id="gate-error"></p><a class="button" href="login.html">前往登入</a> <a href="index.html">返回首頁</a></main>';
      console.error('[RISE learning load]', err);
      document.getElementById('gate-error').textContent = '學習功能暫時無法載入，請稍後重新整理。';
      return;
    }
  }

  /* ===== 共用工具 ===== */

  const $ = (selector) => document.querySelector(selector);

  function e(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[character];
    });
  }


  // Published video metadata is public; playback keeps the existing sign-in gate.
  let catalogError=false;
  // Only catalog-dependent pages wait for remote video metadata.
  // A slow/unavailable backend must not delay the homepage or plan information.
  if (['videos','video','math','physics','chemistry'].includes(document.body.dataset.page)) try {
    if (!window.RISE_AUTH_CONFIG) await new Promise((resolve,reject)=>{
      const tag=document.createElement('script');tag.src='auth-config.js';
      const timer=setTimeout(()=>reject(Error('config timeout')),8000);
      tag.onload=()=>{clearTimeout(timer);resolve();};tag.onerror=()=>{clearTimeout(timer);reject(Error('config load'));};
      document.head.append(tag);
    });
    const cfg=window.RISE_AUTH_CONFIG;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    let remote=[];
    try{
      for(let offset=0;;offset+=500){
        const response=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rise_explore_videos?select=*&published=eq.true&order=sort_order.asc,id.asc&limit=500&offset='+offset,{headers:{apikey:cfg.publishableKey},signal:controller.signal});
        if(!response.ok)throw Error('video catalog '+response.status);
        const rows=await response.json();if(!Array.isArray(rows))throw Error('invalid catalog');
        remote.push(...rows);if(rows.length<500)break;
      }
      const remoteIds=new Set(remote.map(v=>v.id));
      D.videos=[...remote,...(D.videos||[]).filter(v=>!remoteIds.has(v.id))];
    }finally{clearTimeout(timer);}
  }catch(error){catalogError=true;console.warn('[RISE video catalog]',error.message);}

  const videos = D.videos || [];
  const resources = D.resources || [];
  const team = D.team || [];
  const events = D.events || [];

  function getSubject(id) {
    return D.subjects.find((item) => item.id === id);
  }

  function validYouTubeId(id) {
    return /^[A-Za-z0-9_-]{11}$/.test(id || "");
  }

  function safeURL(value) {
    const raw = String(value || "").trim();

    if (!raw || /[\u0000-\u0020\\]/.test(raw)) return "";

    if (/^https?:\/\//i.test(raw)) {
      try {
        const url = new URL(raw);
        return url.protocol === "https:"
          ? url.href
          : "";
      } catch {
        return "";
      }
    }

    if (
      /^files\/[^?#]+$/i.test(raw) &&
      !raw.includes("..") &&
      !raw.includes(":")
    ) {
      return raw;
    }

    return "";
  }

  function link(href, label, className = "button") {
    return `
      <a class="${className}" href="${e(href)}">
        ${e(label)}
      </a>
    `;
  }

  function emptyState(title, description = "正式內容尚未提供。") {
    return `
      <div class="empty">
        <h2>${e(title)}</h2>
        <p>${e(description)}</p>
      </div>
    `;
  }

  function heading(english, title, description) {
    return `
      <header class="page-heading">
        <div class="container">
          <p class="eyebrow">${e(english)}</p>
          <h1>${e(title)}</h1>
          <p>${e(description)}</p>
        </div>
      </header>
    `;
  }

  function sectionHeading(english, title, href = "", label = "") {
    return `
      <div class="section-heading">
        <div>
          <p class="eyebrow">${e(english)}</p>
          <h2>${e(title)}</h2>
        </div>
        ${href ? link(href, label, "text-link") : ""}
      </div>
    `;
  }

  function videoURL(video) {
    return `video-detail.html?id=${encodeURIComponent(video.id)}`;
  }

  function selectedVideo() {
    const id = new URLSearchParams(location.search).get("id");
    return videos.find((video) => video.id === id);
  }

  /* ===== 全站導覽 ===== */

  const page = document.body.dataset.page || "home";

  const navigation = [
    ["home", "index.html", "首頁"],
    ["about", "about.html", "關於計畫"],
    ["team", "team.html", "核心團隊"],
    ["inquiry", "inquiry.html", "提問工作台"],
    ["support", "support.html", "教師與助教"],
    ["videos", "explore.html", "影音探索"],
    ["science", "science.html", "科學探索"],
    ["resources", "resources.html", "教學資源"],
    ["schedule", "schedule.html", "重要日程"]
  ];

  function activePage() {
    if (["math", "physics", "chemistry"].includes(page)) {
      return "science";
    }

    return page === "video" ? "videos" : page;
  }

  function siteHeader() {
    return `
      <a class="skip-link" href="#main">跳至主要內容</a>

      <div class="rise-utility">
        ${D.demo ? '<div class="demo-bar">範例網站<span>｜內容、團隊與日程尚未正式公布</span></div>' : ""}
        <nav
          class="container"
          id="site-account-nav"
          aria-label="帳號導覽"
          aria-live="polite"
          style="display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:12px 20px;padding-top:8px;padding-bottom:8px"
        >
          <span>確認登入狀態…</span>
        </nav>
      </div>
      <header class="site-header">
        <div class="container nav-wrap">
          <a class="brand" href="index.html" aria-label="RISE 首頁">
            <strong>${e(D.site.name)}</strong>
            <span>${e(D.site.chineseName)}</span>
          </a>

          <button
            class="menu-button"
            type="button"
            aria-expanded="false"
            aria-controls="main-nav"
          >
            選單
          </button>

          <nav class="main-nav" id="main-nav" aria-label="主要導覽">
            ${navigation.map(([key, href, label]) => `
              <a
                href="${href}"
                ${activePage() === key ? 'aria-current="page"' : ""}
              >
                ${label}
              </a>
            `).join("")}
          </nav>
        </div>
      </header>
    `;
  }

  function siteFooter() {
    return `
      <footer class="site-footer">
        <div class="container footer-grid">
          <div>
            <a class="footer-brand" href="index.html">
              ${e(D.site.name)}
            </a>
            <p>${e(D.site.chineseName)}</p>
          </div>

          <nav class="footer-nav" aria-label="頁尾導覽">
            ${navigation.slice(1).map(([, href, label]) => `
              <a href="${href}">${label}</a>
            `).join("")}
          </nav>
        </div>

        <div class="container footer-bottom">
          <span>數學 · 物理 · 化學</span>
          ${D.demo ? "<span>範例版 · 非正式課程或活動公告</span>" : ""}
        </div>
      </footer>
    `;
  }

  function breadcrumb(title) {
    if (page === "home") return "";

    let parent = "";

    if (["math", "physics", "chemistry"].includes(page)) {
      parent = `
        <a href="science.html">科學探索</a>
        <span aria-hidden="true">/</span>
      `;
    } else if (page === "video") {
      parent = `
        <a href="explore.html">影音探索</a>
        <span aria-hidden="true">/</span>
      `;
    }

    return `
      <nav class="container breadcrumb" aria-label="所在位置">
        <a href="index.html">首頁</a>
        <span aria-hidden="true">/</span>
        ${parent}
        <span aria-current="page">${e(title)}</span>
      </nav>
    `;
  }

  /* ===== 共用卡片 ===== */

  const subjectConcepts = {
    math: { title: "等比級數", detail: "1 + ½ + ¼ + … 逐項逼近 2。" },
    physics: { title: "楊氏雙縫干涉", detail: "兩道光波疊加，在屏幕上形成明暗條紋。" },
    chemistry: { title: "質量守恆", detail: "2H₂ + O₂ → 2H₂O，反應前後氫、氧各自的原子數不變。" },
  };
  const videoConcepts = { math: "畢氏定理", physics: "斯涅爾折射定律", chemistry: "元素週期律" };

  function conceptCanvas(id) {
    return `<canvas class="rise-concept-canvas" data-concept="${e(id)}" width="720" height="336" aria-hidden="true"></canvas>`;
  }

  function subjectCards(withConcepts = false) {
    return D.subjects.map(subject => {
      const concept = withConcepts && subjectConcepts[subject.id];
      if (concept) return `<a class="rise-concept-link ${e(subject.id)}" href="${e(subject.id)}.html" data-concept-surface>
        ${conceptCanvas(subject.id)}
        <div class="rise-concept-copy"><h3>${e(subject.name)}</h3><p><strong>${e(concept.title)}</strong>　${e(concept.detail)}</p><span class="text-link">進入學科探索 →</span></div>
      </a>`;
      return `
      <a class="subject-card ${e(subject.id)}"
         href="${e(subject.id)}.html">
        <span class="eyebrow">${e(subject.english)}</span>
        <h3>${e(subject.name)}</h3>
        <p>${e(subject.focus)}</p>
        <span class="text-link">進入學科探索 →</span>
      </a>
    `;
    }).join("");
  }

  function videoCard(video) {
    const subject = getSubject(video.subject);
    if (!subject) return "";

    const localPoster = /^(?:assets|images|videos)\/[a-z0-9_/-]+\.(?:avif|jpe?g|png|webp)$/i.test(video.poster || "");
    const poster = safeURL(video.poster) || (localPoster ? video.poster : "");
    const thumbnail = validYouTubeId(video.youtubeId)
      ? `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`
      : poster;
    const cover = thumbnail
      ? `
        <img
          src="${e(thumbnail)}"
          alt=""
          loading="lazy"
        >
      `
      : `
        <canvas class="rise-video-concept" data-video-concept="${e(subject.id)}" width="720" height="336" aria-hidden="true"></canvas>
        <span class="rise-video-concept-caption">${e(videoConcepts[subject.id] || subject.name)}</span>
      `;

    return `
      <article class="video-card ${e(subject.id)}">
        <a href="${e(videoURL(video))}">
          <div class="video-cover">${cover}</div>
          <div class="video-body">
            <span class="badge">${e(subject.name)}</span>
            <span class="small muted">${e(video.level)}</span>
            ${video.demo ? '<span class="small muted">範例影片</span>' : ''}
            <h3>${e(video.title)}</h3>
            <p>${e(video.summary)}</p>
            <span class="text-link">查看影片導讀 →</span>
          </div>
        </a>
      </article>
    `;
  }

  function resourceRow(resource) {
    const url = safeURL(resource.url);

    return `
      <article class="resource-row">
        <div>
          <span class="badge">${e(resource.type || "資源")}</span>
          <h3>${e(resource.title)}</h3>
          <p>${e(resource.description)}</p>
        </div>
        ${
          url
            ? `<a class="button secondary"
                  href="${e(url)}"
                  target="_blank"
                  rel="noopener noreferrer">
                 開啟資源 ↗
               </a>`
            : '<span class="badge">檔案待提供</span>'
        }
      </article>
    `;
  }

  /* ===== 首頁 ===== */

  function homePage() {
    const entries = [
      ["about.html", "01", "關於計畫", "計畫緣起、目標與聯絡資訊"],
      ["team.html", "02", "核心團隊", "參與成員與專長領域"],
      ["schedule.html", "03", "重要日程", "活動與時程公告"],
      ["resources.html", "04", "教學資源", "講義、學習單與延伸材料"]
    ];

    return `
      <section class="hero">
        <div class="container hero-grid">
          <div>
            <p class="eyebrow">${e(D.site.englishName)}</p>
            <div class="hero-wordmark">${e(D.site.name)}</div>
            <h1>${e(D.site.chineseName)}</h1>
            <p class="hero-description">${e(D.site.introduction)}</p>

            <div class="actions">
              ${link("explore.html", "瀏覽影音", "button gold")}
              ${link("science.html", "探索三學科", "button light")}
            </div>
          </div>

          <aside class="hero-directory" aria-label="學科入口">
            <p class="eyebrow">EXPLORE THE DISCIPLINES</p>
            ${D.subjects.map((subject, index) => `
              <a href="${e(subject.id)}.html">
                <span class="small">
                  0${index + 1} / ${e(subject.english)}
                </span>
                <strong>${e(subject.name)}</strong>
                <span class="focus">${e(subject.focus)} ↗</span>
              </a>
            `).join("")}
          </aside>
        </div>
      </section>

      <section class="section container">
        ${sectionHeading(
          "LEARNING COLLECTION",
          "影音探索",
          "explore.html",
          "完整影音目錄 →"
        )}
        <p class="muted">依學科尋找影片，進入單元導讀與反思。</p>
        <div class="card-grid">
          ${
            videos.length
              ? videos.slice(0, 3).map(videoCard).join("")
              : emptyState("影音內容準備中")
          }
        </div>
      </section>

      <section class="section soft">
        <div class="container">
          ${sectionHeading(
            "DISCIPLINES",
            "三個學科，三種探索入口",
            "science.html",
            "科學探索 →"
          )}
          <div class="card-grid">${subjectCards()}</div>
        </div>
      </section>

      <section class="section container">
        ${sectionHeading("PROGRAM INFORMATION", "認識計畫")}
        <div class="info-grid">
          ${entries.map(([href, number, title, text]) => `
            <a class="info-card" href="${href}">
              <span class="eyebrow">${number}</span>
              <h3>${title}</h3>
              <p>${text}</p>
              <span class="text-link">查看內容 →</span>
            </a>
          `).join("")}
        </div>
      </section>
    `;
  }

  /* ===== 科學探索與三學科頁 ===== */

  function sciencePage() {
    const layers = D.moduleStructure?.layers || [];
    return `<div class="rise-concept-band">${heading("SCIENCE EXPLORATION", "科學探索", "先找到你有興趣的學科與問題，再選擇文章、影片或教材。")}
      <div class="container rise-concept-list">${subjectCards(true)}</div><div class="container rise-wave-controls"><button type="button" class="rise-concept-replay rise-wave-toggle" hidden>暫停動畫</button></div></div>
      <section class="section container rise-science-overview">
        <section class="rise-module-guide" aria-labelledby="science-layers"><div><h2 id="science-layers">三層教材與單元習作</h2><p>每堂 30 分鐘內，搭配 3–5 題練習。</p><a class="button" href="modules.html">查看科學探索單元</a></div><ul>${layers.map(layer => `<li>${e(layer.title)}</li>`).join("")}</ul></section>
        <section class="rise-topic-section"><h2>探索主題與教材</h2><p>團隊發布後，文章、影片與教材會顯示在這裡。</p><div data-resource-feed="science"></div></section>
      </section>`;
  }

  function subjectPage(id) {
    const subject = getSubject(id);
    if (!subject) return notFoundPage();

    const subjectVideos = videos.filter((item) => item.subject === id);
    const topics = subject.topics || [];
    const concept = subjectConcepts[id];

    return `
      <header class="page-heading rise-concept-hero ${e(id)}"><div class="container rise-concept-header"><div><p class="eyebrow">${e(subject.english)}</p><h1>${e(subject.name)}探索</h1><p>${e(subject.focus)}</p></div>
        ${concept ? `<figure class="rise-concept-figure" data-concept-surface>${conceptCanvas(id)}<figcaption><strong>${e(concept.title)}</strong><p>${e(concept.detail)}</p><button type="button" class="rise-concept-replay" hidden>重播動畫</button></figcaption></figure>` : ""}
      </div></header>

      <section class="section container">
        <div class="content-layout">
          <aside class="section-index">
            <h2>本頁內容</h2>
            <a href="#overview">學科介紹</a>
            <a href="#topics">探索主題</a>
            <a href="#subject-videos">學科影音</a>
            <a href="#materials">教學資源</a>
            <a class="text-link" href="science.html">全部學科 →</a>
          </aside>

          <div>
            <section id="overview" class="content-section">
              <h2>學科介紹</h2>
              <p class="preline">${e(subject.description)}</p>
            </section>

            <section id="topics" class="content-section">
              <h2>探索主題</h2>
              ${
                topics.length
                  ? topics.map((topic) => `
                    <article class="resource-row">
                      <div>
                        <h3>${e(topic.title)}</h3>
                        <p>${e(topic.description)}</p>
                      </div>
                    </article>
                  `).join("")
                  : emptyState(
                    "探索主題待填",
                    "正式主題與探究活動將顯示於此。"
                  )
              }
            </section>

            <section id="subject-videos" class="content-section">
              ${sectionHeading(
                "VIDEOS",
                `${subject.name}影音`,
                `explore.html?subject=${id}`,
                "查看全部 →"
              )}
              <div class="card-grid two">
                ${
                  subjectVideos.length
                    ? subjectVideos.slice(0, 4).map(videoCard).join("")
                    : emptyState("學科影音準備中")
                }
              </div>
            </section>

            <section id="materials" class="content-section">
              <h2>${e(subject.name)}教學資源</h2>
              <a class="text-link" href="modules.html">前往單元教材區 →</a>
              <div data-resource-feed="science" data-subject="${e(id)}"></div>
            </section>
          </div>
        </div>
      </section>
    `;
  }

  /* ===== 影音目錄 ===== */

  function videosPage() {
    return `
      ${heading(
        "VIDEO LIBRARY",
        "影音探索",
        "依學科、關鍵字與程度尋找影片。"
      )}

      <section class="section container">
        <div class="content-layout">
          <aside class="filters rise-video-filters" aria-label="篩選影片">
            <h2>篩選影片</h2>
            <button type="button" class="button secondary rise-filter-toggle" aria-expanded="false" aria-controls="filter-form">篩選影片</button>

            <form id="filter-form">
              <label for="search">搜尋關鍵字</label>
              <input id="search" type="search"
                placeholder="影片名稱、講者、關鍵字">

              <label for="subject-filter">學科</label>
              <select id="subject-filter">
                <option value="all">全部學科</option>
                ${D.subjects.map(s => `
                  <option value="${e(s.id)}">${e(s.name)}</option>
                `).join("")}
              </select>

              <label for="level-filter">程度</label>
              <select id="level-filter">
                <option value="all">全部程度</option>
                <option value="入門">入門</option>
                <option value="進階">進階</option>
                <option value="挑戰">挑戰</option>
              </select>

              <button class="button secondary" type="reset">
                清除篩選
              </button>
            </form>
          </aside>

          <div>
            <div class="results-toolbar">
              <p id="result-count" role="status" aria-live="polite"></p>
              <label class="sort-label">
                排序
                <select id="sort">
                  <option value="original">編輯排序</option>
                  <option value="title">標題排序</option>
                </select>
              </label>
            </div>

            <div id="video-grid" class="card-grid two"></div>

            <div id="empty-results" hidden>
              ${emptyState("找不到符合條件的影片", "請調整或清除篩選條件。")}
            </div>

            <nav id="pagination" class="pagination"
              aria-label="影片分頁"></nav>
          </div>
        </div>
      </section>
    `;
  }

  function setupFilters() {
    const form = $("#filter-form");
    if (!form) return;

    const search = $("#search");
    const subject = $("#subject-filter");
    const level = $("#level-filter");
    const sort = $("#sort");
    const toggle = $(".rise-filter-toggle");
    toggle?.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
    });

    let currentPage = 1;
    const pageSize = 12;

    function readURL() {
      const params = new URLSearchParams(location.search);
      search.value = params.get("q") || "";

      const selected = params.get("subject");
      subject.value = getSubject(selected) ? selected : "all";

      const selectedLevel = params.get("level");
      level.value = ["入門", "進階", "挑戰"].includes(selectedLevel)
        ? selectedLevel : "all";

      sort.value = params.get("sort") === "title" ? "title" : "original";
      currentPage = Math.max(1, parseInt(params.get("page"), 10) || 1);
    }

    function render(updateURL = true) {
      const query = search.value.trim().toLocaleLowerCase();
      const active = [Boolean(query), subject.value !== "all", level.value !== "all"].filter(Boolean).length;
      if (toggle) toggle.textContent = active ? `篩選影片（${active}）` : "篩選影片";

      const results = videos.filter(v => {
        const text = [
          v.title,
          v.summary,
          v.speaker,
          getSubject(v.subject)?.name,
          ...(v.keywords || [])
        ].join(" ").toLocaleLowerCase();

        return (
          (subject.value === "all" || v.subject === subject.value) &&
          (level.value === "all" || v.level === level.value) &&
          text.includes(query)
        );
      });

      if (sort.value === "title") {
        results.sort((a, b) =>
          String(a.title).localeCompare(String(b.title), "zh-Hant")
        );
      }

      const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
      currentPage = Math.min(currentPage, totalPages);

      const start = (currentPage - 1) * pageSize;

      $("#video-grid").innerHTML = results
        .slice(start, start + pageSize)
        .map(videoCard)
        .join("");
      window.dispatchEvent(new Event("rise:video-cards-rendered"));

      $("#result-count").textContent =
        `${results.length} 筆內容${D.demo ? "（含範例）" : ""}`;

      $("#empty-results").hidden = results.length !== 0;

      $("#pagination").innerHTML = totalPages > 1 ? `
        <button class="button secondary" data-page="${currentPage - 1}"
          ${currentPage === 1 ? "disabled" : ""}>上一頁</button>
        <span>${currentPage} / ${totalPages}</span>
        <button class="button secondary" data-page="${currentPage + 1}"
          ${currentPage === totalPages ? "disabled" : ""}>下一頁</button>
      ` : "";

      if (updateURL) {
        const params = new URLSearchParams();

        if (query) params.set("q", search.value.trim());
        if (subject.value !== "all") params.set("subject", subject.value);
        if (level.value !== "all") params.set("level", level.value);
        if (sort.value !== "original") params.set("sort", sort.value);
        if (currentPage > 1) params.set("page", String(currentPage));

        const suffix = params.toString();

        try {
          history.replaceState(
            null, "", location.pathname + (suffix ? "?" + suffix : "")
          );
        } catch {
          // 本機網址若禁止更新，不影響搜尋功能。
        }
      }
    }

    form.addEventListener("submit", event => event.preventDefault());

    search.addEventListener("input", () => {
      currentPage = 1;
      render();
    });

    [subject, level, sort].forEach(element => {
      element.addEventListener("change", () => {
        currentPage = 1;
        render();
      });
    });

    form.addEventListener("reset", event => {
      event.preventDefault();
      search.value = "";
      subject.value = "all";
      level.value = "all";
      sort.value = "original";
      currentPage = 1;
      render();
    });

    $("#pagination").addEventListener("click", event => {
      const target = event.target.closest("[data-page]");
      if (!target || target.disabled) return;

      currentPage = Number(target.dataset.page);
      render();
      $("#result-count").scrollIntoView({ block: "center" });
    });

    window.addEventListener("popstate", () => {
      readURL();
      render(false);
    });

    readURL();
    render(false);
  }

  /* ===== 個別影片 ===== */

  function videoDetailPage() {
    const video = selectedVideo();

    if (!video) {
      return `
        ${heading("VIDEO GUIDE", "請選擇一部影片",
          "此網址未指定影片，或影片已移除。")}
        <section class="section container">
          ${link("explore.html", "前往影音探索")}
        </section>
      `;
    }

    const subject = getSubject(video.subject);
    if (!subject) return notFoundPage();

    const playable = validYouTubeId(video.youtubeId);

    const chapters = (video.chapters || []).map(chapter => {
      const seconds = Math.max(0, Math.floor(Number(chapter.seconds) || 0));

      return playable ? `
        <a class="text-link"
          href="https://www.youtube.com/watch?v=${video.youtubeId}&t=${seconds}s"
          target="_blank" rel="noopener noreferrer">
          ${e(chapter.title)} ↗
        </a>
      ` : `<p>${e(chapter.title)}</p>`;
    }).join("");

    return `
      <section class="section container">
        <div class="detail-layout">
          <article class="${e(subject.id)}">
            <span class="badge">${e(subject.name)}</span>
            ${video.demo ? '<span class="badge">範例內容</span>' : ""}
            <h1 class="detail-title">${e(video.title)}</h1>

            <div class="detail-meta">
              <span>講者：${e(video.speaker || "待填")}</span>
              <span>程度：${e(video.level || "待填")}</span>
              
            </div>

            <div class="player" id="player">
              ${playable ? `
                <h2>影片已就緒</h2>
                <p>播放時將連線至 YouTube。</p>
                <button id="load-video" class="button gold" type="button">
                  載入影片
                </button>
              ` : `
                <h2>影片待提供</h2>
                <p>目前沒有正式影片。</p>
              `}
            </div>

            ${playable ? `
              <p>
                <a class="text-link"
                  href="https://www.youtube.com/watch?v=${video.youtubeId}"
                  target="_blank" rel="noopener noreferrer">
                  在 YouTube 開啟 ↗
                </a>
              </p>
            ` : ""}

            <section class="content-section">
              <h2>單元導讀</h2>
              <p class="preline">${e(video.summary)}</p>
            </section>

            <section class="note">
              <h2>觀看前先想一想</h2>
              <p class="preline">${e(video.question || "引導問題待填。")}</p>
            </section>

            <section class="note">
              <h2>觀看後的反思</h2>
              <p class="preline">${e(video.reflection || "反思問題待填。")}</p>
            </section>
          </article>

          <aside class="detail-aside">
            <h2>影片章節</h2>
            ${chapters || '<p class="muted">章節與時間碼待填。</p>'}
            <hr>
            <h2>繼續探索</h2>
            ${link(subject.id + ".html", subject.name + "探索 →", "text-link")}
            ${link(
              "explore.html?subject=" + subject.id,
              "更多" + subject.name + "影片 →",
              "text-link"
            )}
            ${link("resources.html", "教學資源 →", "text-link")}
          </aside>
        </div>
      </section>
    `;
  }

  function setupPlayer() {
    const loadButton = $("#load-video");
    const video = selectedVideo();

    if (!loadButton || !video || !validYouTubeId(video.youtubeId)) return;

    loadButton.addEventListener("click", () => {
      const frame = document.createElement("iframe");

      frame.src = "https://www.youtube-nocookie.com/embed/" + video.youtubeId;
      frame.title = video.title;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; " +
        "gyroscope; picture-in-picture; web-share";
      frame.allowFullscreen = true;

      $("#player").replaceChildren(frame);
    });
  }

  /* ===== 關於計畫 ===== */

  function aboutPage() {
    const about = D.about || {};

    const sections = [
      ["identity", "計畫與平台", `《${D.site.title || "數思新生"}》以「${D.site.subtitle || "青少年數理能力暨提問力雙軌培育計畫"}」為副標。RISE 為本網站的平台簡稱。`],
      ["origin", "計畫緣起", about.origin],
      ["goals", "核心目標", about.goals],
      ["audience", "適合對象", about.audience],
      ["contact", "聯絡資訊", about.contact]
    ];

    return `
      ${heading("ABOUT RISE", "關於計畫", D.site.subtitle || "青少年數理能力暨提問力雙軌培育計畫")}
      <section class="section container">
        <div class="content-layout">
          <aside class="section-index">
            <h2>關於 RISE</h2>
            ${sections.map(([id, title]) =>
              `<a href="#${id}">${title}</a>`
            ).join("")}
            ${link("team.html", "認識核心團隊 →", "text-link")}
            ${link("join.html", "加入我們 →", "text-link")}
          </aside>

          <article>
            <h2>${e(D.site.chineseName)}</h2>
            ${sections.map(([id, title, text]) => `
              <section id="${id}" class="content-section">
                <h3>${title}</h3>
                <p class="preline">${id === "contact" ? `網站與計畫聯絡：<a data-site-contact href="mailto:ytyeh@g.ntu.edu.tw">ytyeh@g.ntu.edu.tw</a>` : e(text || "內容待公布。")}</p>
              </section>
            `).join("")}
          </article>
        </div>
      </section>
    `;
  }

  /* ===== 核心團隊 ===== */

  function teamPage() {
    let content;

    if (team.length) {
      content = team.map(member => {
        const subject = getSubject(member.subject);

        return `
          <article class="member ${subject ? e(subject.id) : ""}">
            <p class="eyebrow">${subject ? e(subject.name) : "RISE"}</p>
            <h2>${e(member.name)}</h2>
            <strong>${e(member.role)}</strong>
            <p>${e(member.affiliation)}</p>
            <p class="preline">${e(member.bio)}</p>
          </article>
        `;
      }).join("");
    } else if (D.demo) {
      content = D.subjects.map(subject => `
        <article class="member ${e(subject.id)}">
          <p class="eyebrow">${e(subject.english)}</p>
          <span class="badge">範例欄位</span>
          <h2>成員姓名待填</h2>
          <p>職稱與所屬單位待填。</p>
          <p>專長與參與工作待填。</p>
        </article>
      `).join("");
    } else {
      content = emptyState("核心團隊資訊待公布");
    }

    return `
      ${heading("OUR TEAM", "核心團隊", "參與成員與專長領域。")}
      <section class="section container">
        <div class="card-grid">${content}</div>
      </section>
    `;
  }

/* ===== 重要日程 ===== */

function schedulePage() {
  const sorted = [...events]
    .filter(event =>
      /^\d{4}-\d{2}-\d{2}$/.test(event.date || "")
    )
    .sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );

  let content = sorted.map(event => {
    const url = safeURL(event.url);

    return `
      <article class="schedule-row">
        <div class="schedule-date">
          <time datetime="${e(event.date)}">
            ${e(event.date)}
          </time>
        </div>

        <div>
          <h2>${e(event.title)}</h2>

          ${event.location ? `
            <p>${e(event.location)}</p>
          ` : ""}

          ${event.description ? `
            <p class="preline">${e(event.description)}</p>
          ` : ""}

          ${url ? `
            <a
              class="text-link"
              href="${e(url)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              活動資訊 ↗
            </a>
          ` : ""}
        </div>
      </article>
    `;
  }).join("");

  if (!sorted.length) {
    content = emptyState(
      "目前尚無公開活動",
      "活動日期及參與方式確認後，將統一公布於此。"
    );
  }

  return `
    ${heading(
      "PUBLIC CALENDAR",
      "重要日程",
      "公開活動日期與參與資訊將統一公告於此。"
    )}

    <section class="section container">
      <div class="calendar" aria-labelledby="calendar-title">

        <div class="calendar-toolbar">
          <button
            class="calendar-nav"
            id="calendar-prev"
            type="button"
            aria-label="上一個月"
          >
            ←
          </button>

          <h2 id="calendar-title" aria-live="polite"></h2>

          <button
            class="calendar-nav"
            id="calendar-next"
            type="button"
            aria-label="下一個月"
          >
            →
          </button>
        </div>

        <div class="calendar-weekdays" aria-hidden="true">
          ${["日", "一", "二", "三", "四", "五", "六"]
            .map(day => `<span>${day}</span>`)
            .join("")}
        </div>

        <div
          class="calendar-grid"
          id="calendar-grid"
        ></div>

        <p class="calendar-note">
          本頁僅刊登已確認可公開的活動；內部規劃與未定案時程不在此顯示。
        </p>
      </div>
    </section>

    <section
      class="section container public-events"
      aria-labelledby="public-events-title"
    >
      <p class="eyebrow">PUBLIC EVENTS</p>
      <h2 id="public-events-title">活動公告</h2>
      ${content}
    </section>
  `;
}

function setupCalendar() {
  const grid = document.getElementById("calendar-grid");
  const title = document.getElementById("calendar-title");
  const previous = document.getElementById("calendar-prev");
  const next = document.getElementById("calendar-next");

  if (!grid || !title || !previous || !next) return;

  const today = new Date();

  let visibleMonth = new Date(
    today.getFullYear(),
    today.getMonth(),
    1
  );

  const publicEvents = events.filter(event =>
    /^\d{4}-\d{2}-\d{2}$/.test(event.date || "")
  );

  function renderCalendar() {
    const year = visibleMonth.getFullYear();
    const month = visibleMonth.getMonth();

    const firstWeekday = new Date(
      year,
      month,
      1
    ).getDay();

    const dayCount = new Date(
      year,
      month + 1,
      0
    ).getDate();

    title.textContent = new Intl.DateTimeFormat(
      "zh-TW",
      {
        year: "numeric",
        month: "long"
      }
    ).format(visibleMonth);

    const cells = [];

    for (
      let index = 0;
      index < firstWeekday;
      index += 1
    ) {
      cells.push(`
        <div
          class="calendar-day is-empty"
          aria-hidden="true"
        ></div>
      `);
    }

    for (let day = 1; day <= dayCount; day += 1) {
      const dateKey =
        `${year}-` +
        `${String(month + 1).padStart(2, "0")}-` +
        `${String(day).padStart(2, "0")}`;

      const dayEvents = publicEvents.filter(
        event => event.date === dateKey
      );

      const isToday =
        year === today.getFullYear() &&
        month === today.getMonth() &&
        day === today.getDate();

      const eventMarkup = dayEvents
        .slice(0, 2)
        .map(event => `
          <li title="${e(event.title)}">
            ${e(event.title)}
          </li>
        `)
        .join("");

      const moreCount = dayEvents.length - 2;

      cells.push(`
        <div class="
          calendar-day
          ${isToday ? "is-today" : ""}
          ${dayEvents.length ? "has-event" : ""}
        ">
          <time datetime="${dateKey}">
            ${day}
          </time>

          ${dayEvents.length ? `
            <ul>
              ${eventMarkup}

              ${moreCount > 0 ? `
                <li>另有 ${moreCount} 項</li>
              ` : ""}
            </ul>
          ` : ""}
        </div>
      `);
    }

    grid.innerHTML = cells.join("");
  }

  previous.addEventListener("click", () => {
    visibleMonth = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() - 1,
      1
    );

    renderCalendar();
  });

  next.addEventListener("click", () => {
    visibleMonth = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() + 1,
      1
    );

    renderCalendar();
  });

  renderCalendar();
}

/* ===== 教學資源 ===== */

  function resourcesPage() {
    const content = D.subjects.map(subject => {
      const items = resources.filter(item => item.subject === subject.id);

      return `
        <section class="content-section ${e(subject.id)}">
          <p class="eyebrow">${e(subject.english)}</p>
          <h2>${e(subject.name)}</h2>

          ${items.length ? items.map(resourceRow).join("") : `
            <article class="resource-row">
              <div>
                <h3>講義與學習單</h3>
                <p>檔案名稱、說明與下載連結待填。</p>
              </div>
              <span class="badge">尚未提供</span>
            </article>
          `}
        </section>
      `;
    }).join("");

    return `
      ${heading(
        "TEACHING RESOURCES", "教學資源",
        "依學科查找講義、學習單與延伸材料。"
      )}
      <section class="section container">${content}</section>
    `;
  }

  function notFoundPage() {
    return `
      ${heading(
        "PAGE NOT FOUND", "找不到這個頁面",
        "請使用上方導覽尋找內容。"
      )}
      <section class="section container">
        ${link("index.html", "返回首頁")}
      </section>
    `;
  }

  /* ===== 顯示頁面並啟動 ===== */

  /* 計畫書 2025-11-05：雙軌入口、在此裝置保存的練習草稿。 */
  function programHomePage() {
    return `
      <section class="rise-hero">
        <div class="container rise-hero-grid">
          <div class="rise-welcome">
            <p class="edition">青少年數理能力暨提問力雙軌培育計畫</p>
            <h1>讓每一次提問，<br><em>成為理解的起點。</em></h1>
            <p class="intro">從數學、物理與化學出發，寫下你的推理，說出卡住的地方，和助教、老師一起找出下一個值得追問的問題。</p>
            <div class="actions">${link("science.html","開始科學探索","button")}${link("questions.html","提出我的問題","button secondary")}<a class="button rise-try" href="#question-demo">試試互動提問</a></div>
          </div>
          <figure class="rise-model" data-model="math" aria-label="三學科互動模型">
            <div class="knot-orbits" aria-hidden="true"></div>
            <canvas id="rise-knot" width="600" height="440" tabindex="0" role="img" aria-label="三葉結立體模型，可拖曳或按方向鍵旋轉，按 Home 復位" aria-describedby="model-description"></canvas>
            <div class="disk-readout">
              <div>可見光<br><span data-field>48</span> r<sub>g</sub></div>
              <span class="disk-reading">指向或輕觸盤面，讀取溫度與頻移</span>
              <button type="button" class="disk-zoom" aria-controls="rise-knot">看廣角</button>
            </div>
            <figcaption>
              <div class="model-picker" role="group" aria-label="切換學科模型">
                <button type="button" class="model-arrow" data-model-step="-1" aria-label="上一個模型" aria-controls="rise-knot"></button>
                <strong class="model-title" aria-live="polite" aria-atomic="true"><span>數學</span>三葉結</strong>
                <button type="button" class="model-arrow" data-model-step="1" aria-label="下一個模型" aria-controls="rise-knot"></button>
              </div>
              <div class="kerr-panel" role="group" aria-label="黑洞觀測設定" hidden>
                <div class="kerr-views" role="group" aria-label="快速切換傾角">
                  <button type="button" data-tilt="0">俯視 0°</button>
                  <button type="button" data-tilt="45">斜視 45°</button>
                  <button type="button" data-tilt="80">近側 80°</button>
                  <button type="button" data-tilt="90">側視 90°</button>
                </div>
                <div class="kerr-sliders">
                  <label>傾角 <span data-angle></span>
                    <input type="range" min="0" max="90" step="1" value="80" aria-label="觀察傾角">
                  </label>
                  <label>自旋 a∗ <span data-spin></span>
                    <input type="range" min="0" max="0.95" step="0.05" value="0.6" aria-label="黑洞無因次自旋">
                  </label>
                </div>
              </div>
              <p id="model-description">在繩子上打一個單結，再把兩端接起來，就形成了三葉結。</p>
              <div class="model-tools">
                <span>拖曳旋轉</span>
                <button type="button" class="model-play" hidden>播放流動</button>
                <button type="button" class="knot-reset" aria-label="重設三葉結視角">重設視角</button>
              </div>
              <details class="disk-notes">
                <summary>顏色怎麼算？查看模型參數</summary>
                <p><b>黑洞與吸積盤</b>　假設黑洞質量為太陽的 10 億倍，每年吸積 1 個太陽質量。視野寬度以引力半徑 r<sub>g</sub> = GM/c² 為單位。</p>
                <p>沿 Kerr 時空中的光線回溯，取第一個可見的盤面交點。採用 Novikov–Thorne 不透明薄盤，從最內穩定圓軌道延伸到 1,000 r<sub>g</sub>，內緣力矩為零。</p>
                <p><b>溫度與頻移</b>　各處以黑體輻射近似。g 是觀測頻率除以發射頻率，包含引力與相對論性都卜勒效應。遠方觀測者看到的色溫為盤面溫度乘以 g。即使 g 小於 1，高溫的盤面仍可能呈藍白色。</p>
                <p><b>螢幕顯示</b>　將 380–780 nm 的光譜依 CIE 1931 色匹配函數轉成 sRGB。固定以 50,000 K 黑體作曝光參考，壓縮高亮度以保留細節。</p>
                <p><b>模型限制</b>　盤面紋理是模擬的亮度擾動，依圓軌道角速度加速 6 萬倍播放。未計入盤厚、散射與磁場演化。這是可見光模擬，與事件視界望遠鏡的電波影像不同。</p>
              </details>
            </figcaption>
          </figure>
        </div>
        <div class="container rise-hero-foot">
          <a class="rise-jump" href="#question-demo">體驗提問與回饋 <span aria-hidden="true">↓</span></a>
          <p class="rise-lens-controls" hidden>點選背景固定引力井，按 Esc 或<button type="button" data-clear-lens disabled>清除</button></p>
        </div>
      </section>
      <section class="section container rise-example" id="question-demo" aria-labelledby="example-title">
        <p class="eyebrow">INQUIRY IN PRACTICE</p>
        <h2 id="example-title">一個問題，三種回饋</h2>
        <div class="rise-prompt-card">
          <div class="rise-experiment">
            <p class="rise-sheet-meta"><strong>提問示例</strong><span>數列與級數</span></p>
            <p class="rise-sheet-question">為什麼 <span class="rise-mark-stroke" data-note-mark="analysis">1 + ½ + ¼ + ⅛ + …</span> 的和會<span class="rise-mark-circle" data-note-mark="followup">趨近 2</span>，而 1 + ½ + <span class="rise-mark-wave" data-note-mark="improvement">⅓ + ¼ + …</span> 的和卻會<span class="rise-mark-circle" data-note-mark="followup">一直變大</span>？</p>
            <details class="rise-series" open>
              <summary>試算兩串級數</summary>
              <div class="rise-series-plot" aria-live="polite" aria-atomic="true">
                <p class="rise-series-count">各加了 <strong data-series-count>1</strong> 項</p>
                <div class="rise-series-axis" aria-hidden="true">0<span>2</span><span>5</span></div>
                <div class="rise-series-row"><span>等比級數</span><strong data-series-sum="geometric">1</strong><div class="rise-series-track" aria-hidden="true"><span data-series-bar="geometric" style="width:20%"></span></div></div>
                <div class="rise-series-row"><span>調和級數</span><strong data-series-sum="harmonic">1</strong><div class="rise-series-track" aria-hidden="true"><span data-series-bar="harmonic" style="width:20%"></span></div></div>
              </div>
              <div class="rise-series-actions"><button type="button" class="button" data-series-step>加一項</button><button type="button" class="button secondary" data-series-reset disabled>重來</button></div>
            </details>
          </div>
          <div class="rise-annotations">
            <p class="rise-sheet-meta"><strong>助教回饋</strong><span>點選回饋，對照題目</span></p>
            <ol class="rise-sheet-notes" aria-label="助教回饋">
              <li><button class="rise-note" type="button" data-note="analysis" aria-pressed="false"><span class="rise-note-kind">思路分析</span><span class="rise-note-copy">你注意到兩串的每一項都越來越小，這個比較抓得很準。</span></button></li>
              <li><button class="rise-note" type="button" data-note="improvement" aria-pressed="false"><span class="rise-note-kind">改進建議</span><span class="rise-note-copy">把後面的項分組看看：⅓＋¼、⅕ 到 ⅛……每一組至少有多大？</span></button></li>
              <li><button class="rise-note" type="button" data-note="followup" aria-pressed="false"><span class="rise-note-kind">延伸提問</span><span class="rise-note-copy">「每一項都趨近 0」，就足以保證總和收斂嗎？</span></button></li>
            </ol>
            <a class="text-link" href="questions.html">寫下我的第一個問題（登入後使用） →</a>
          </div>
        </div>
      </section>
      <section class="section rise-concept-band" data-site-feature="science"><div class="container">${sectionHeading("EXPLORE THE SCIENCES","探索三門學科","science.html","科學探索總覽 →")}<div class="rise-concept-list">${subjectCards(true)}</div><div class="rise-wave-controls"><button type="button" class="rise-concept-replay rise-wave-toggle" hidden>暫停動畫</button></div></div></section>
      <section class="section container">
        <div class="rise-section-intro"><div><p class="eyebrow">TWO TRACKS, ONE JOURNEY</p><h2>思考，從兩條路一起出發。</h2></div><p>數理訓練讓想法有依據，提問練習讓理解更深入。兩條主軸相互支持，將知識轉化為可以帶走的能力。</p></div>
        <div class="rise-tracks">
          <article class="rise-track" data-site-feature="science" data-public-introduction><span class="track-no">數理能力</span><h3>把「我會了」變成「我懂為什麼」</h3><p>閱讀教材、觀察現象、寫下每一步推理。重點不只在答案，而是你如何建立概念之間的連結。</p><div class="track-tags"><span>概念理解</span><span>邏輯推演</span><span>錯誤分析</span></div><a class="text-link" href="science.html">進入科學探索 →</a></article>
          <article class="rise-track questioning" data-site-feature="questions" data-public-introduction><span class="track-no">提問力</span><h3>把「我好奇」變成一個好問題</h3><p>整理觀察、背景與動機，辨識假設，思考需要什麼證據。讓一個疑問，開啟下一段探索。</p><div class="track-tags"><span>問題意識</span><span>假設檢查</span><span>清楚表達</span></div><a class="text-link" href="questions.html">整理並送出我的問題（登入後使用） →</a></article>
        </div>
      </section>
      <section class="section soft"><div class="container">
        <div class="rise-section-intro"><div><p class="eyebrow">THE LEARNING PROCESS</p><h2>答案之外，留下思考的足跡。</h2></div><p>從學習、練習到回饋與修訂，逐步看見自己理解的改變。每一次重新思考，都是能力累積的一部分。</p></div>
        <ol class="rise-cycle"><li><h3>理解概念</h3><p>閱讀教材、觀看講解，找出已知與未知。</p></li><li><h3>寫出推理</h3><p>記下策略、理由，以及卡住的地方。</p></li><li><h3>回饋與修訂</h3><p>對照教師與助教的建議，說明修改的依據。</p></li><li><h3>提出新問題</h3><p>檢查假設，將理解延伸到新的情境。</p></li></ol>
        <div class="actions">${link("assignments.html","作業與修訂歷程","button secondary")}${link("explore.html","瀏覽影音探索","button secondary")}</div>
        <p class="rise-section-note">作業、討論及競賽內容依教師發布與平台開放情況提供；個人學習功能需登入使用。</p>
      </div></section>
      <section class="container"><div class="rise-community">
        <div><p class="eyebrow">LEARN TOGETHER</p><h2>讓學習成為一場對話。</h2><p>以學生的問題為起點，串起助教的陪伴與教師的經驗。《數思新生》期待建立一個持續交流、教學相長的教育社群。</p><a href="about.html">了解計畫理念 →</a></div>
        <div class="rise-community-list"><div><strong>學生</strong><p>主動探索、完整表達，從回饋中修正想法。</p></div><div><strong>助教</strong><p>理解學生的思考脈絡，以再提問引導再思考。</p></div><div><strong>教師</strong><p>發展教材與討論題，支持深度理解與專業回饋。</p></div></div>
      </div></section>
      <section class="section container"><p class="eyebrow">STAY CONNECTED</p><h2>一起參與數思新生</h2><div class="rise-links"><a href="team.html"><span><strong>核心團隊</strong><small>認識推動計畫的夥伴</small></span><span aria-hidden="true">↗</span></a><a href="schedule.html"><span><strong>重要日程</strong><small>查看活動與計畫公告</small></span><span aria-hidden="true">↗</span></a><a href="account.html"><span><strong>會員中心</strong><small>進入你的學習與教學空間</small></span><span aria-hidden="true">↗</span></a></div></section>`;
  }

  function setupPromptNotes() {
    const card = $(".rise-prompt-card");
    if (!card) return;

    const notes = card.querySelectorAll("[data-note]");
    const marks = card.querySelectorAll("[data-note-mark]");
    let preview = null;
    let selected = null;

    function updateInk() {
      const active = preview ?? selected;
      for (const mark of marks) mark.toggleAttribute("data-ink-active", mark.dataset.noteMark === active);
      for (const note of notes) {
        note.toggleAttribute("data-ink-active", note.dataset.note === active);
        note.setAttribute("aria-pressed", String(note.dataset.note === selected));
      }
    }

    for (const note of notes) {
      const name = note.dataset.note;
      note.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "mouse") return;
        preview = name;
        updateInk();
      });
      note.addEventListener("pointerleave", () => {
        if (preview !== name) return;
        preview = null;
        updateInk();
      });
      note.addEventListener("click", () => {
        selected = selected === name ? null : name;
        updateInk();
      });
    }
  }

  function setupSeriesExperiment() {
    const experiment = $(".rise-series");
    if (!experiment) return;

    const count = experiment.querySelector("[data-series-count]");
    const step = experiment.querySelector("[data-series-step]");
    const reset = experiment.querySelector("[data-series-reset]");
    const sums = experiment.querySelectorAll("[data-series-sum]");
    const bars = experiment.querySelectorAll("[data-series-bar]");
    const limit = 64;
    const format = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 4 });
    let terms = 1;
    let harmonic = 1;

    // S_n = 2 − 1/2ᵏ = 1 + (10ᵏ − 5ᵏ)/10ᵏ, k = n − 1.
    // Use integer arithmetic for the label so even the 64th sum stays below 2.
    function geometricDecimal(n) {
      if (n === 1) return "1";
      const k = BigInt(n - 1);
      return "1." + (10n ** k - 5n ** k).toString();
    }

    function update() {
      const geometric = 2 - 2 ** (1 - terms);
      count.textContent = terms;
      sums[0].textContent = geometricDecimal(terms);
      sums[1].textContent = format.format(harmonic);
      bars[0].style.width = `${geometric * 20}%`;
      bars[1].style.width = `${harmonic * 20}%`;
      step.disabled = terms >= limit;
      reset.disabled = terms === 1;
      window.dispatchEvent(new CustomEvent("rise:series-terms", { detail: terms }));
    }

    step.addEventListener("click", () => {
      if (terms >= limit) return;
      terms += 1;
      harmonic += 1 / terms;
      update();
    });
    reset.addEventListener("click", () => {
      terms = 1;
      harmonic = 1;
      update();
      step.focus();
    });
  }

  function learningPage() {
    const structure=D.moduleStructure||{layers:[{title:'核心講義'},{title:'延伸閱讀'},{title:'挑戰題庫'}]};
    return `${heading("SCIENCE MODULES","科學探索學習單元","閱讀概念、延伸探索，並用完整推理回答習作。")}
    <section class="section container"><div class="card-grid">${structure.layers.map((layer,i)=>`<article class="member"><p class="eyebrow">0${i+1}</p><h2>${e(layer.title)}</h2></article>`).join('')}</div>
    <p>每堂課 30 分鐘內，搭配 3–5 題練習與視覺化工具。提交與修訂會保留版本，教師以思路分析、改進建議及延伸提問回饋。</p>${link("modules.html","選擇學習單元 →","button")}${link("science.html","返回科學探索","button secondary")}</section>`;
  }

  const questionFields = [
    ["background","我觀察到什麼？","描述現象、教材段落或問題出現的情境。"],
    ["question","我真正想問什麼？","把問題寫成一句具體、可以討論的問句。"],
    ["motivation","為什麼我想問？","說明你的疑惑，以及它與已學內容的關係。"],
    ["assumptions","我用了哪些假設？","哪些是已知事實？哪些還只是猜想？"],
    ["evidence","我可以怎麼探索？","列出需要的證據、比較方式或驗證方法。"],
    ["impact","如果釐清了，能幫助我們理解什麼？","說明問題的可能影響，不必誇大。"],
    ["revision","這次改了什麼？","記錄相較上一版的修改與理由。"]
  ];

  function draftPanel(kind, fields, contextLabel) {
    return `<section class="draft-panel" data-draft-kind="${kind}" data-draft-context="${e(contextLabel)}"><h2>${kind==="question"?"我的問題草稿":"我的推理紀錄"}</h2>
      <p class="note">這是草稿工具：只有按「保存版本」才會儲存在此瀏覽器，不會上傳，也不會送交助教。共用電腦請匯出後清除此份紀錄；清除瀏覽器資料也會刪除紀錄。</p>
      <form id="draft-form">${fields.map(([id,label,hint])=>`<div class="draft-field"><label for="draft-${id}">${label}</label><p id="hint-${id}" class="small muted">${hint}</p><textarea id="draft-${id}" name="${id}" rows="4" maxlength="12000" aria-describedby="hint-${id}"></textarea></div>`).join("")}
      <div class="actions"><button type="submit" class="button">保存版本</button><button type="button" id="export-draft" class="button secondary">匯出目前草稿</button><button type="button" id="clear-draft" class="button secondary">清除此份紀錄</button></div></form>
      <p id="draft-status" role="status" aria-live="polite"></p><h3>此裝置上的版本</h3><div id="draft-history"></div></section>`;
  }

  function inquiryPage() {
    return `${heading("QUESTION WORKSHOP", "把疑問變成值得探索的問題", "先留下想法，再檢查背景、假設與證據。問題可以修改，不必第一次就問得完整。")}
      <section class="section container"><div class="content-layout"><aside class="section-index"><h2>提問自我檢查</h2><p>這些提示是依計畫設計的練習輔助，不是自動評分。</p><ul><li>我在問事實、關係，還是假設是否成立？</li><li>問題的範圍是否清楚？</li><li>是否存在其他解釋？</li><li>什麼證據會讓我改變想法？</li></ul><p class="small muted">計畫中的競賽關注創新性、深度、適切性與啟發性；目前未開放投稿。</p></aside>
      <div><section class="note"><h2>需要教師或助教協助？</h2><p>本頁保留提問草稿；整理好之後，可到學生問答頁提交問題，並查看回覆。</p>${link("questions.html","提交問題／查看回覆","button")}</section>${draftPanel("question",questionFields,"提問練習")}</div></div></section>`;
  }

  function supportPage() {
    return `${heading("TEACHING & FEEDBACK", "教師與助教支持", "共同關注學生怎麼想，以及下一次能怎麼改進。已核准的教師與助教可進入學生問答工作台。")}
      <section class="section container"><div class="card-grid"><article class="member"><p class="eyebrow">01</p><h2>思路分析</h2><p>指出推理中使用的概念、成立的步驟與發生斷層的位置。</p></article><article class="member"><p class="eyebrow">02</p><h2>改進建議</h2><p>給出能實際採取的下一步，協助學生重新整理推理。</p></article><article class="member"><p class="eyebrow">03</p><h2>延伸提問</h2><p>透過再提問，引導學生檢查假設、比較方法與拓展理解。</p></article></div>
      <section class="note"><h2>學生怎麼準備求助？</h2><p>留下題目或單元、已嘗試的方法、完整推理與卡住的位置。你可以在影片導讀頁保存推理紀錄，再匯出草稿。</p></section>
      <section class="content-section"><h2>助教培訓與回饋品質</h2><p>計畫規劃教學溝通、錯誤診斷、批閱標準與學生回饋倫理等培訓，並透過試批考核與教師抽查維持品質。招募時間、資格與正式聯絡管道尚待公告。</p></section>
      <section class="content-section"><h2>教師共備與學者對談</h2><p>教師共備聚焦教材、教案與學習案例；學者對談以學生事先整理的問題為出發點。未來可將問題、回應與延伸閱讀整理為開放資源。</p>${link("inquiry.html","先整理一份問題摘要","button secondary")}</section>
      <section class="note"><h2>學生問答</h2><p>從待答工作台查看學生提交的問題並回覆；作業批閱與競賽管理另設獨立入口，依帳號權限及教師發布內容提供。</p>${link("staff-questions.html","進入待答工作台","button")}</section></section>`;
  }

  function addLearningRecord() {
    if(page!=="video" || !selectedVideo())return;
    const v=selectedVideo(), article=document.querySelector(".detail-layout > article");
    if(!article)return;
    const tasks=Array.isArray(v.exercises)?v.exercises:[];
    article.insertAdjacentHTML("beforeend",`<section class="note"><h2>單元練習</h2><p>先備概念：${e(v.prerequisites||"待課程團隊提供")}</p>${tasks.length?`<ol>${tasks.map(t=>`<li>${e(typeof t==="string"?t:t.prompt)}</li>`).join("")}</ol>`:"<p>正式練習題尚未提供。計畫規劃每單元 3–5 題；下方可先試用推理紀錄，不代表已完成正式課程。</p>"}</section>${draftPanel("reasoning",[["task","題目或討論的問題","記下你正在處理的題目。"],["strategy","我的推理與理由","列出已知條件、使用的概念，以及每一步為什麼成立。"],["stuck","我卡在哪裡？","指出不確定的概念、步驟或假設。"],["revision","修改與反思","說明你修改了什麼，以及修改的依據。"]],v.id)}`);
  }

  function setupDrafts() {
    const panel=document.querySelector("[data-draft-kind]");if(!panel)return;
    const form=document.getElementById("draft-form"),status=document.getElementById("draft-status"),historyBox=document.getElementById("draft-history");
    const inputs=[...form.querySelectorAll("textarea")];
    const key="rise-draft-v2:"+window.RISE_LEARNING.user.id+":"+panel.dataset.draftKind+":"+panel.dataset.draftContext;
    let versions=[],dirty=false,storageAvailable=true;
    try{const stored=JSON.parse(localStorage.getItem(key)||"[]");if(!Array.isArray(stored))throw Error("invalid");versions=stored.filter(v=>v&&typeof v.time==="string"&&v.values&&typeof v.values==="object").slice(-20);}catch{storageAvailable=false;status.textContent="無法讀取本機紀錄。請使用匯出保留本次草稿。";}
    function values(){return Object.fromEntries(inputs.map(input=>[input.name,input.value]));}
    function fill(v){inputs.forEach(input=>input.value=typeof v[input.name]==="string"?v[input.name]:"");}
    function history(){historyBox.replaceChildren();if(!versions.length){historyBox.textContent="尚無保存版本。";return;}versions.forEach((v,i)=>{const row=document.createElement("p"),button=document.createElement("button");button.type="button";button.className="button secondary";button.textContent="載入版本 "+(i+1)+" · "+new Date(v.time).toLocaleString();button.onclick=()=>{if(dirty&&!confirm("載入舊版會替換目前未保存文字，是否繼續？"))return;fill(v.values);dirty=false;status.textContent="已載入版本 "+(i+1)+"。編輯後可另存新版本。";};row.append(button);historyBox.append(row);});}
    if(versions.length)fill(versions[versions.length-1].values);history();
    form.addEventListener("input",()=>{dirty=true;status.textContent="有未保存的修改。";});
    form.onsubmit=event=>{event.preventDefault();const v=values();if(!Object.values(v).some(x=>x.trim())){status.textContent="請先寫下內容。";return;}if(!storageAvailable){status.textContent="本機儲存不可用，請匯出草稿。";return;}const next=[...versions,{time:new Date().toISOString(),values:v}].slice(-20);try{localStorage.setItem(key,JSON.stringify(next));versions=next;dirty=false;history();status.textContent="已保存於此瀏覽器（最多保留 20 個版本），尚未送交任何人。";}catch{status.textContent="儲存失敗，請匯出草稿保留內容。";}};
    document.getElementById("export-draft").onclick=()=>{const lines=["RISE 學習草稿",panel.dataset.draftContext,"匯出時間："+new Date().toLocaleString(),"此檔為個人草稿，不代表繳交、批閱或課程完成。",...inputs.flatMap(input=>["",form.querySelector('label[for="'+input.id+'"]').textContent,input.value])];const url=URL.createObjectURL(new Blob(["\uFEFF"+lines.join("\n")],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="RISE-draft.txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent="已產生目前草稿的文字檔；保存版本仍留在此瀏覽器。";};
    document.getElementById("clear-draft").onclick=()=>{if(!confirm("確定清除此份草稿及其所有本機版本？"))return;try{localStorage.removeItem(key);}catch{status.textContent="無法清除本機儲存，請至瀏覽器設定處理。";return;}versions=[];fill({});dirty=false;history();status.textContent="已清除此份本機紀錄。";};
    window.addEventListener("beforeunload",event=>{if(dirty){event.preventDefault();event.returnValue="";}});
  }

  function programTeamPage() {
    if(team.length)return teamPage();
    const roles=[["主持人與共同主持人","總體規劃、資源整合、年度策略與進度監督。"],["行政統籌","行政作業管理與法規行政支援。"],["課程組","數理教材重構、提問課程與影音製作。"],["助教組","助教招募培訓、任務管理與批閱制度。"],["活動組","營隊、提問競賽、講座與學者對談。"],["媒體與出版組","影片、文字紀錄、年鑑與平台維運。"],["諮詢委員會","教育策略、品質監控與成效檢討。"]];
    return `${heading("PROGRAM TEAM","核心團隊","以下為計畫書規劃的職責架構。實際成員名單尚待確認。")}
      <section class="section container"><div class="card-grid">${roles.map(([name,description])=>`<article class="member"><span class="badge">規劃職責</span><h2>${name}</h2><p>${description}</p><p class="small muted">成員待公布</p></article>`).join("")}</div></section>`;
  }

  function programSchedulePage() {
  return schedulePage();
  }

  const titles = {
    learning: "學習路徑",
    inquiry: "提問工作台",
    support: "教師與助教",
    home: "首頁",
    about: "關於計畫",
    videos: "影音探索",
    science: "科學探索",
    math: "數學探索",
    physics: "物理探索",
    chemistry: "化學探索",
    video: "影片導讀",
    resources: "教學資源",
    team: "核心團隊",
    schedule: "重要日程",
    notfound: "找不到頁面"
  };

  const renderers = {
    home: programHomePage,
    learning: learningPage,
    inquiry: inquiryPage,
    support: supportPage,
    about: aboutPage,
    videos: videosPage,
    science: sciencePage,
    math: () => subjectPage("math"),
    physics: () => subjectPage("physics"),
    chemistry: () => subjectPage("chemistry"),
    video: videoDetailPage,
    resources: resourcesPage,
    team: programTeamPage,
    schedule: programSchedulePage,
    notfound: notFoundPage
  };

  const currentVideo = page === "video" ? selectedVideo() : null;
  const title = currentVideo
    ? currentVideo.title
    : titles[page] || "找不到頁面";

  const renderer = renderers[page] || notFoundPage;

  document.title = `${title}｜${D.site.name} ${D.site.chineseName}`;

  app.innerHTML = `
    ${siteHeader()}
    <main id="main">
      ${breadcrumb(title)}
      ${renderer()}
    </main>
    ${siteFooter()}
  `;

  window.dispatchEvent(new Event("rise:page-rendered"));

  if (page === "home") {
    setupPromptNotes();
    setupSeriesExperiment();
  }

  if(catalogError&&['videos','video'].includes(page)){
    const warning=document.createElement('p');warning.className='container note';warning.setAttribute('role','status');warning.textContent='最新影片清單暫時無法載入，請稍後重新整理。';
    document.querySelector('main')?.prepend(warning);
  }
  if (document.querySelector('[data-resource-feed]')) {
    const css=document.createElement('link');css.rel='stylesheet';css.href='linked-resources.css?v=placement-20260915';document.head.append(css);
    const feed=document.createElement('script');feed.src='resource-feed.js?v=clear-actions-20261002-1';
    feed.onerror=()=>{document.querySelector('[data-resource-feed]').textContent='教材列表無法載入，請重新整理。';};
    document.head.append(feed);
  }

  const menuButton = $(".menu-button");
  const mainNav = $("#main-nav");

  function closeMenu() {
    mainNav.classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.textContent = "選單";
  }

  menuButton.addEventListener("click", () => {
    const open = mainNav.classList.toggle("open");
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.textContent = open ? "關閉選單" : "選單";
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && mainNav.classList.contains("open")) {
      closeMenu();
      menuButton.focus();
    }
  });

  mainNav.addEventListener("click", event => {
    if (event.target.closest("a")) closeMenu();
  });
  // 讀取 Supabase 登入狀態並更新最上方帳號列
  const accountScript = document.createElement("script");

  accountScript.src = new URL(
    "./account-nav.js?v=roles-20260922-1",
    document.currentScript
      ? document.currentScript.src
      : document.baseURI
  ).href;

  accountScript.onerror = () => {
    const accountNav = document.getElementById("site-account-nav");

    if (accountNav) {
      accountNav.innerHTML = `
        <a style="color:white" href="register.html">註冊</a>
        <a style="color:white" href="login.html">登入</a>
      `;
    }
  };

  document.head.append(accountScript);
  
  addLearningRecord();
  setupDrafts();
  setupFilters();
  setupCalendar();
  // 播放器只由 media.js 建立，避免舊播放器繞過觀看紀錄。
  if(page === "video") {
    const mediaScript=document.createElement("script");
    mediaScript.src=new URL("./media.js", document.currentScript ? document.currentScript.src : document.baseURI).href;
    mediaScript.onerror=()=>{const p=document.createElement("p");p.textContent="影片功能暫時無法載入，請重新整理後再試。";document.querySelector("#player")?.after(p);};
    document.head.append(mediaScript);
  }
})();

  
