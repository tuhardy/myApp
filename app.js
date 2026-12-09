"use strict";

(() => {
  const { LIMITS, CATEGORIES, USAGE, USAGE_PERIODS, sampleUsageSegments, focusSpans, usageDaySummary, usagePeriodSummary, initialTasks, integerInRange, validateTask, taskSummary, formatTime, Timer,
    localDateKey, periodRange, initialFocusRecords, selectFocusRecords, focusSummary, focusTrend, focusBreakdown, monthActivity, exportFocusCsv,
    initialFocusItems, validateFocusItem, focusHourDistribution, initialProgressEntries, validateProgress,
    latestProjectProgress, allTimeFocusSummary, allTimeRecords, allTimeRange, focusMonthlyTrend, shiftPeriodAnchor, comparePeriods,
    MUSIC_TRACKS, MUSIC_PLAY_MODES, initialMusicPlaylists, validateMusicPlaylist, musicLibraryRemove, musicQueueMove, musicQueueSections, musicQueueMoveUpcoming, musicQueueRemove, musicQueueRemoveTrack, musicQueueClearUpcoming, musicQueueNextId, musicListenSeconds, musicListenRecordable,
    parseBilibiliMusicEntry, bilibiliMusicCandidateTitle, BILIBILI_MUSIC_CACHE_DEPTH, bilibiliMusicCacheCid, importedBilibiliMusicCids, bilibiliMusicSourceCid, bilibiliMusicCacheRoots,
    initialMusicListens, musicSuggestion, musicListeningSummary, musicListeningTrend, compareMusicListening } = FocusModel;
  const UI = Object.freeze({ tickMs: 250, toastMs: 3400, ringRadius: 118, tickRadius: 134, initialGoalMinutes: 240, gaugeTicks: 20, goalTicks: 40, minutesPerHour: 60, finishRevealMs: 900,
    recordPageSize: 20, exportReleaseMs: 60000, weekDays: 7, minYear: 1900, maxYear: 2100,
    heatLevels: 4, chartAxisLabels: 5, fullCircle: 360, jsonIndent: 2, pickerYears: 12, jumpOffset: 12, musicRankPageSize: 10 });
  const STAT_PERIOD_NAMES = {
    day: { current: "今天", previous: "昨天", other: "这一天", before: "前一天" },
    week: { current: "本周", previous: "上周", other: "这一周", before: "前一周" },
    month: { current: "本月", previous: "上月", other: "这个月", before: "前一个月" },
    year: { current: "今年", previous: "去年", other: "这一年", before: "前一年" },
    all: { current: "全部", previous: "", other: "全部", before: "" },
  };
  const CATEGORY_COLORS = ["#c44e22", "#e8aa84", "#8b8a98", "#7d97b5"];
  const TODO_UI = Object.freeze({ swipeWidth: 88, swipeSlop: 10, swipeRatio: 1.25, swipeThreshold: 36,
    finishHoldMs: 680, finishCollapseMs: 240, historyPage: 20, newDraft: "new" });
  const DURATION_PRESETS = [15, 25, 45, 60];
  const DURATION_STEP = 5;
  const MODAL_VARIANTS = ["todo-guide-sheet", "focus-item-sheet", "usage-zoom-sheet", "asset-sheet", "music-playlist-sheet", "music-queue-sheet"];
  const PAGES = ["focus", "timer", "statistics", "tasks", "diary", "music", "usage", "profile", "job-assist"];
  const MUSIC_TABS = ["recommend", "playlists", "songs", "history"];
  const MUSIC_HISTORY_PERIODS = ["day", "week", "month", "year"];
  const MUSIC_PERIOD_NAMES = {
    day: { title: "单日回顾", current: "回到今天" },
    week: { title: "每周回顾", current: "回到本周" },
    month: { title: "每月回顾", current: "回到本月" },
    year: { title: "年度回顾", current: "回到今年" },
  };
  const DIARY_UI = Object.freeze({ visiblePhotos: 3, photoTones: 3, nameLength: 16, pickCounts: [1, 3] });
  const DIARY_VIEWS = ["home", "trash", "drafts", "detail", "editor"];
  const MIC = Object.freeze({ prompt: "prompt", granted: "granted", denied: "denied" });
  const MODE_NAMES = { focus: "专注", short: "短休息", long: "长休息" };
  const TIMING_NAMES = { countdown: "倒计时", countup: "正计时" };
  const timer = new Timer();
  const habitSeed = FocusModel.initialHabitBook();
  const state = {
    tasks: initialTasks(), filter: "pending", taskSection: "todos", period: "today", usageChartSelection: null, goal: UI.initialGoalMinutes,
    habits: habitSeed.habits, habitLogs: habitSeed.logs, habitReviewId: habitSeed.habits[0]?.id || null,
    habitReviewMonth: localDateKey(new Date()).slice(0, 7), habitReviewDate: localDateKey(new Date()),
    habitReviewPickerOpen: false, habitReviewPickerYear: new Date().getFullYear(), nextHabitId: 1,
    taskDrafts: new Map(), taskEditorId: null, taskEditorReturn: null, lastTaskCategory: "", taskExpanded: new Set(), taskSearch: "",
    historyMonth: localDateKey(new Date()).slice(0, 7), historyUndated: false, historyViews: new Map(),
    finishingTasks: new Map(), taskUndo: [],
    records: initialFocusRecords(), activeFocus: null, overviewDay: "",
    statsPeriod: "day", statsAnchor: new Date(), includeSamples: true, recordLimit: UI.recordPageSize,
    statsPickerOpen: false, statsPickerCursor: null, statsSelection: {}, statsBins: {}, openRecords: new Set(),
    focusItems: initialFocusItems(), selectedFocusItem: "focus-reading", nextFocusItemId: 1,
    jobOpportunities: [], nextJobOpportunityId: 1,
    autoApply: { settings: FocusModel.defaultAutoApplySettings(), records: [], preview: [], log: [], stopReason: null, calibrated: { boss: false, zhaopin: false }, resumePreview: null, resumeCalibrated: false, tab: "contact", run: null, nextResumeId: 1, nextPresetId: 1, stageFilter: "all", reviewDays: 7 },
    reminders: false, nextTaskId: 1, nextRecordId: 1, nextStepId: 1,
    musicTab: "recommend", musicPlaying: true, musicSearch: "", musicTrack: { id: "sunny", title: "晴天", artist: "周杰伦", duration: "4:29" },
    musicImportedTracks: [], musicImportDraft: null, musicDirectoryHandle: null, nextMusicTrackId: 1,
    musicPlayMode: "repeat-all", musicQueueIds: MUSIC_TRACKS.map(track => track.id), musicPlayerOpen: false, musicQueuePlayedOpen: false, nextMusicListenId: 1,
    musicPlaylist: null, musicPlaylists: initialMusicPlaylists(), nextMusicPlaylistId: 1, musicHistoryPeriod: "week", musicHistoryAnchor: new Date(), musicHistoryPickerOpen: false, musicHistoryPickerCursor: null,
    musicListens: initialMusicListens(), musicRankLimit: UI.musicRankPageSize, musicTrendBins: [], musicTrendSelection: null, musicFeaturedOffset: 0,
    openProjects: new Set(), progressEntries: [], progressDrafts: new Map(), nextProgressId: 1,
    pendingProgressPrompts: [], progressDialogRecord: null, progressReturnHome: false,
    diaryEntries: FocusModel.initialDiaryEntries(), diaryMonth: localDateKey(new Date()).slice(0, 7), diarySearch: "",
    diaryView: "home", diaryHomeScroll: 0, diaryDetailId: null, diaryEditor: null, diaryDrafts: new Map(),
    diaryRecording: null, micPermission: MIC.prompt, nextDiaryId: 1, nextDiaryAttachmentId: 1, nextDiaryDraftId: 1,
    assetAccounts: FocusModel.initialAssetAccounts(), assetSnapshots: FocusModel.initialAssetSnapshots(), wishes: FocusModel.initialWishes(),
    hideAmounts: false, assetPeriod: "six", assetYear: new Date().getFullYear(), assetSelection: null, assetTrendOpen: false, nextAssetId: 1,
  };
  state.progressEntries = initialProgressEntries(state.records).map(entry => ({ ...entry, sample: true }));
  state.records.forEach(record => {
    const entry = latestRecordProgress(record.id);
    if (entry) record.progress = { note: entry.note, percent: entry.percent, updatedAt: entry.updatedAt };
  });
  const $ = id => document.getElementById(id);
  let toastTimeout;
  let musicAudio = null;
  let musicAudioUrl = "";
  let musicAudioTrackId = "";
  let musicPlaybackRequest = 0;
  let musicListenSession = null;
  let musicCoverDraft = null;
  let musicProgressDragging = false;
  const musicCoverRequests = new WeakMap();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.classList.add("icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", `#i-${name}`);
    svg.append(use);
    return svg;
  }

  function toast(message) {
    clearTimeout(toastTimeout);
    $("toast").textContent = message;
    $("toast").classList.add("visible");
    toastTimeout = setTimeout(() => $("toast").classList.remove("visible"), UI.toastMs);
  }

  function showModal(title, content, variant = "") {
    MODAL_VARIANTS.forEach(name => $("modal").classList.toggle(name, variant === name));
    $("modal").classList.remove("after-finish");
    state.progressDialogRecord = null;
    state.progressReturnHome = false;
    $("modal-title").textContent = title;
    $("modal-content").replaceChildren(content);
    if (!$("modal").open) $("modal").showModal();
    if (["todo-guide-sheet", "usage-zoom-sheet", "music-queue-sheet"].includes(variant)) {
      $("close-modal").focus({ preventScroll: true });
      $("modal").scrollTop = 0;
    } else $("modal-content").querySelector("input, textarea, select, button")?.focus();
  }

  function finishModalClose() {
    if (musicCoverDraft?.previewUrl) URL.revokeObjectURL(musicCoverDraft.previewUrl);
    musicCoverDraft = null;
    const returnHome = state.progressReturnHome;
    state.progressDialogRecord = null;
    state.progressReturnHome = false;
    if (returnHome) navigate("focus");
    queueMicrotask(pumpProgressPrompts);
  }

  function closeModal() {
    $("modal").close();
    finishModalClose();
  }

  function information(title, paragraphs) {
    const content = element("div", "modal-copy");
    paragraphs.forEach(text => content.append(element("p", "", text)));
    const button = element("button", "primary-button", "知道了");
    button.addEventListener("click", closeModal);
    content.append(button);
    showModal(title, content);
  }

  function confirmAction(title, message, action, label = "确认", onCancel = null) {
    const content = element("div");
    content.append(element("p", "modal-copy", message));
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    const confirm = element("button", "primary-button", label);
    cancel.addEventListener("click", () => { closeModal(); onCancel?.(); });
    confirm.addEventListener("click", () => { closeModal(); action(); });
    actions.append(cancel, confirm);
    content.append(actions);
    showModal(title, content);
  }

  function navigate(page, updateHash = true) {
    const safePage = PAGES.includes(page) ? page : "focus";
    if (safePage !== "music") state.musicPlayerOpen = false;
    rememberTaskHistoryPosition();
    if (safePage !== "diary" && !$("page-diary").hidden) suspendDiaryEditor("离开日记时");
    PAGES.forEach(name => { $(`page-${name}`).hidden = name !== safePage; });
    syncDiaryChrome();
    if (safePage === "statistics") renderStatistics();
    if (safePage === "focus") { renderFocusOverview(); renderProjectList(); }
    if (safePage === "tasks") renderTasks();
    if (safePage === "diary") renderDiary();
    if (safePage === "usage") renderUsage();
    if (safePage === "profile") renderProfile();
    if (safePage === "job-assist") renderJobAssist();
    closeSwipes();
    showTaskUndo();
    document.querySelectorAll("[data-page]").forEach(button => {
      const active = button.dataset.page === (["statistics", "timer"].includes(safePage) ? "focus" : safePage);
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    $("phone-content").scrollTop = safePage === "tasks" && state.taskSection === "todos" && state.filter === "done" ? taskHistoryView().scrollTop : 0;
    if (updateHash && location.hash !== `#${safePage}`) location.hash = safePage;
    renderJobEntry();
    renderMusic();
  }

  function buildMusicTrackCover(track) {
    const cover = element("span", `music-cover ${track.tone || "tone-one"}`);
    if (track.coverUrl) {
      const image = document.createElement("img");
      image.src = track.coverUrl;
      image.alt = "";
      cover.append(image);
    } else cover.append(icon(track.art || "cover-wave"));
    return cover;
  }

  function buildMusicSongRow(track, subtitle = track.artist, actions = null, onPlay = null) {
    const button = element("button", "music-song-row");
    button.type = "button";
    button.dataset.musicTrack = track.title;
    button.dataset.musicTrackId = track.id;
    button.dataset.musicArtist = track.artist;
    button.dataset.musicDuration = track.duration;
    const copy = element("span", "music-song-copy");
    copy.append(element("strong", "", track.title), element("small", "", subtitle));
    button.append(buildMusicTrackCover(track), copy, element("span", "music-song-duration", track.duration));
    button.addEventListener("click", () => onPlay ? onPlay() : selectMusicTrack(button));
    if (!actions) return button;
    const wrap = element("div", "music-song-row-wrap");
    wrap.append(button, buildMusicRowMenu(track, actions));
    return wrap;
  }

  function buildMusicRowMenu(track, items) {
    const wrap = element("span", "music-row-menu");
    wrap.dataset.musicNoDrag = "true";
    const toggle = element("button", "music-row-menu-toggle", "···");
    toggle.type = "button";
    toggle.setAttribute("aria-label", `${track.title} 的更多操作`);
    toggle.setAttribute("aria-expanded", "false");
    const menu = element("span", "music-row-menu-popover");
    menu.hidden = true;
    items.forEach(item => {
      const button = element("button", "", item.label);
      button.type = "button";
      button.disabled = Boolean(item.disabled);
      button.setAttribute("aria-label", `${item.label} ${track.title}`);
      button.addEventListener("click", () => {
        menu.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        item.action();
      });
      menu.append(button);
    });
    toggle.addEventListener("click", event => {
      event.stopPropagation();
      const opening = menu.hidden;
      document.querySelectorAll(".music-row-menu-popover").forEach(other => { other.hidden = true; });
      document.querySelectorAll(".music-row-menu-toggle").forEach(other => other.setAttribute("aria-expanded", "false"));
      menu.hidden = !opening;
      toggle.setAttribute("aria-expanded", String(opening));
    });
    wrap.append(toggle, menu);
    return wrap;
  }

  function attachMusicReorder(row, list, scrollHost, onMove) {
    row.classList.add("music-reorder-item");
    let pointerId = null;
    let start = null;
    let timer = 0;
    let active = false;
    let suppressClick = false;
    let originY = 0;
    let pointerY = 0;
    let from = -1;
    let target = -1;
    let rows = [];
    let rects = [];
    let initialScroll = 0;
    let frame = 0;
    let touchInput = false;
    let settling = false;
    let settleAnimation = null;

    const cleanup = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      settleAnimation?.cancel();
      settleAnimation = null;
      rows.forEach(item => {
        item.style.transform = "";
        item.classList.remove("music-dragging", "music-drop-before", "music-drop-after");
      });
      list.classList.remove("is-reordering");
      row.style.touchAction = "";
      active = false;
      settling = false;
      pointerId = null;
      start = null;
    };

    const settle = commit => {
      if (!active || settling) return;
      settling = true;
      cancelAnimationFrame(frame);
      const shouldMove = commit && target !== from;
      const destination = shouldMove ? rects[target].top - rects[from].top : 0;
      const complete = () => {
        if (!active) return;
        try {
          if (shouldMove) onMove(from, target);
        } finally {
          cleanup();
        }
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        complete();
        return;
      }
      settleAnimation = row.animate([
        { transform: `translateY(${pointerY - originY}px)` },
        { transform: `translateY(${destination}px)` },
      ], { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)", fill: "forwards" });
      settleAnimation.onfinish = complete;
    };

    const paint = () => {
      if (!active) return;
      const scrollDelta = initialScroll - scrollHost.scrollTop;
      const visibleRects = rects.map(rect => ({ ...rect, top: rect.top + scrollDelta }));
      let next = visibleRects.length - 1;
      for (let index = 0; index < visibleRects.length; index += 1) {
        if (pointerY < visibleRects[index].top + visibleRects[index].height / 2) { next = index; break; }
      }
      target = next;
      const draggedHeight = rects[from].height;
      rows.forEach((item, index) => {
        item.classList.remove("music-drop-before", "music-drop-after");
        if (index === from) item.style.transform = `translateY(${pointerY - originY}px)`;
        else if (from < target && index > from && index <= target) item.style.transform = `translateY(${-draggedHeight}px)`;
        else if (from > target && index >= target && index < from) item.style.transform = `translateY(${draggedHeight}px)`;
        else item.style.transform = "";
      });
      rows[target]?.classList.add(target === rows.length - 1 && from < target ? "music-drop-after" : "music-drop-before");
    };

    const autoScroll = () => {
      if (!active || settling) return;
      const bounds = scrollHost.getBoundingClientRect();
      if (pointerY < bounds.top + 48) scrollHost.scrollTop = Math.max(0, scrollHost.scrollTop - 12);
      else if (pointerY > bounds.bottom - 48) scrollHost.scrollTop += 12;
      paint();
      frame = requestAnimationFrame(autoScroll);
    };

    const begin = (id, x, y, touch) => {
      if (active || settling) return;
      pointerId = id;
      touchInput = touch;
      start = { x, y };
      pointerY = y;
      clearTimeout(timer);
      timer = setTimeout(() => {
        rows = [...list.querySelectorAll(":scope > .music-reorder-item")].filter(item => !item.hidden);
        from = rows.indexOf(row);
        if (from < 0 || rows.length < 2) { cleanup(); return; }
        active = true;
        target = from;
        originY = pointerY;
        initialScroll = scrollHost.scrollTop;
        rects = rows.map(item => {
          const rect = item.getBoundingClientRect();
          return { top: rect.top, height: rect.height };
        });
        row.classList.add("music-dragging");
        row.style.touchAction = "none";
        list.classList.add("is-reordering");
        if (!touchInput) {
          try { row.setPointerCapture(pointerId); } catch { /* 指针已结束时由 pointerup 清理。 */ }
        }
        if (navigator.vibrate) navigator.vibrate(12);
        frame = requestAnimationFrame(autoScroll);
      }, 260);
    };
    const move = (id, x, y, event) => {
      if (id !== pointerId || settling) return;
      pointerY = y;
      if (!active) {
        if (start && Math.hypot(x - start.x, y - start.y) > 8) cleanup();
        return;
      }
      event.preventDefault();
      paint();
    };
    const end = (id, event) => {
      if (id !== pointerId) return;
      if (!active) { cleanup(); return; }
      suppressClick = true;
      event.preventDefault();
      settle(true);
    };
    const cancel = () => {
      if (active) settle(false);
      else cleanup();
    };
    row.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch" || !event.isPrimary || event.button !== 0 || event.target.closest("[data-music-no-drag]")) return;
      begin(event.pointerId, event.clientX, event.clientY, false);
    });
    row.addEventListener("pointermove", event => {
      if (!touchInput) move(event.pointerId, event.clientX, event.clientY, event);
    });
    row.addEventListener("pointerup", event => { if (!touchInput) end(event.pointerId, event); });
    row.addEventListener("pointercancel", event => { if (!touchInput && event.pointerId === pointerId) cancel(); });
    row.addEventListener("touchstart", event => {
      if (event.touches.length !== 1 || event.target.closest("[data-music-no-drag]")) return;
      const touch = event.touches[0];
      begin(touch.identifier, touch.clientX, touch.clientY, true);
    }, { passive: true });
    row.addEventListener("touchmove", event => {
      if (!touchInput) return;
      const touch = [...event.touches].find(item => item.identifier === pointerId);
      if (touch) move(touch.identifier, touch.clientX, touch.clientY, event);
    }, { passive: false });
    row.addEventListener("touchend", event => {
      if (!touchInput) return;
      const touch = [...event.changedTouches].find(item => item.identifier === pointerId);
      if (touch) end(touch.identifier, event);
    }, { passive: false });
    row.addEventListener("touchcancel", () => { if (touchInput) cancel(); });
    row.addEventListener("contextmenu", event => { if (active) event.preventDefault(); });
    row.addEventListener("click", event => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressClick = false;
    }, true);
  }

  function accumulateMusicListening() {
    if (!musicListenSession || musicListenSession.playingSince === null) return;
    musicListenSession.accumulatedMs += Math.max(0, performance.now() - musicListenSession.playingSince);
    musicListenSession.playingSince = null;
  }

  function persistMusicListening(force = false) {
    const session = musicListenSession;
    if (!session) return;
    const now = performance.now();
    const seconds = musicListenSeconds(session.accumulatedMs, session.playingSince, now);
    if (!musicListenRecordable(seconds) || seconds <= session.savedSeconds) return;
    if (!force && seconds !== 10 && now - session.lastSavedAt < 15000) return;
    session.savedSeconds = seconds;
    session.lastSavedAt = now;
    const record = { id: session.id, trackId: session.trackId, playedAt: session.playedAt, seconds };
    const index = state.musicListens.findIndex(item => item.id === record.id);
    if (index < 0) { state.musicListens.push(record); renderMusicFeatured(); }
    else state.musicListens[index] = record;
    renderMusicHistory();
  }

  function beginMusicListenSession(track) {
    if (musicListenSession && musicListenSession.trackId === track.id) return;
    accumulateMusicListening();
    persistMusicListening();
    musicListenSession = { id: `music-listen-${state.nextMusicListenId++}`, trackId: track.id,
      playedAt: new Date().toISOString(), accumulatedMs: 0, playingSince: performance.now(), savedSeconds: 0, lastSavedAt: 0 };
  }

  function finishMusicListenSession() {
    accumulateMusicListening();
    persistMusicListening(true);
    musicListenSession = null;
  }

  function stopMusicAudio() {
    finishMusicListenSession();
    musicPlaybackRequest += 1;
    const audio = musicAudio;
    const url = musicAudioUrl;
    musicAudio = null;
    musicAudioUrl = "";
    musicAudioTrackId = "";
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (url) URL.revokeObjectURL(url);
    state.musicPlaying = false;
  }

  function musicPlaybackError(error) {
    const blocked = error && error.name === "NotAllowedError";
    stopMusicAudio();
    renderMusic();
    toast(blocked ? "浏览器阻止了播放，请再次点击播放。"
      : "浏览器无法播放这段音频，可能是编码或分片格式不受支持；导入内容仍保留。");
  }

  async function startMusicAudio(audio, request) {
    try { await audio.play(); }
    catch (error) {
      if (error && error.name === "AbortError") return;
      if (musicAudio === audio && request === musicPlaybackRequest) musicPlaybackError(error);
    }
  }

  function advanceMusicAfterEnded(track, audio, request) {
    if (state.musicPlayMode === "repeat-one") {
      finishMusicListenSession();
      audio.currentTime = 0;
      void startMusicAudio(audio, request);
      return;
    }
    const nextId = musicQueueNextId(state.musicQueueIds, track.id, state.musicPlayMode !== "sequential");
    const next = musicLibraryTracks().find(item => item.id === nextId);
    if (next) playMusicTrack(next, true);
    else {
      finishMusicListenSession();
      state.musicPlaying = false;
      renderMusic();
    }
  }

  function playMusicTrack(track, preserveQueue = false, replaceQueue = false) {
    if (!replaceQueue && track.sourceFile && musicAudio && musicAudioTrackId === track.id) {
      toggleMusicPlayback();
      return;
    }
    if (!preserveQueue) state.musicQueueIds = musicLibraryTracks().map(item => item.id);
    stopMusicAudio();
    state.musicTrack = { id: track.id, title: track.title, artist: track.artist, duration: track.duration };
    if (!track.sourceFile) {
      state.musicPlaying = true;
      renderMusic();
      toast(`已切换到《${track.title}》，示例歌曲仅展示界面状态，没有播放音频。`);
      return;
    }
    const audio = new Audio();
    const request = musicPlaybackRequest;
    musicAudio = audio;
    musicAudioUrl = URL.createObjectURL(track.sourceFile);
    musicAudioTrackId = track.id;
    audio.preload = "auto";
    audio.addEventListener("playing", () => {
      if (musicAudio !== audio || request !== musicPlaybackRequest) return;
      beginMusicListenSession(track);
      if (musicListenSession.playingSince === null) musicListenSession.playingSince = performance.now();
      state.musicPlaying = !audio.paused;
      renderMusic();
    });
    audio.addEventListener("pause", () => {
      if (musicAudio !== audio || request !== musicPlaybackRequest) return;
      accumulateMusicListening();
      persistMusicListening(true);
      state.musicPlaying = false;
      renderMusic();
    });
    audio.addEventListener("timeupdate", () => {
      if (musicAudio !== audio || request !== musicPlaybackRequest) return;
      persistMusicListening();
      renderMusicProgress();
    });
    audio.addEventListener("ended", () => {
      if (musicAudio !== audio || request !== musicPlaybackRequest) return;
      accumulateMusicListening();
      persistMusicListening(true);
      state.musicPlaying = false;
      advanceMusicAfterEnded(track, audio, request);
    });
    audio.addEventListener("error", () => {
      if (musicAudio === audio && request === musicPlaybackRequest) musicPlaybackError(audio.error);
    });
    audio.src = musicAudioUrl;
    renderMusic();
    void startMusicAudio(audio, request);
  }

  function selectMusicTrack(button) {
    const track = musicLibraryTracks().find(item => item.id === button.dataset.musicTrackId) || {
      id: button.dataset.musicTrackId,
      title: button.dataset.musicTrack,
      artist: button.dataset.musicArtist,
      duration: button.dataset.musicDuration
    };
    playMusicTrack(track);
  }

  function musicDurationText(seconds) {
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)} 小时${rest ? ` ${rest} 分` : ""}`;
  }

  function musicHistoryRangeLabel() {
    const period = state.musicHistoryPeriod;
    const { start, end } = periodRange(period, state.musicHistoryAnchor);
    const year = start.getFullYear();
    if (period === "day") return `${year}年${start.getMonth() + 1}月${start.getDate()}日`;
    if (period === "month") return `${year}年${start.getMonth() + 1}月`;
    if (period === "year") return `${year}年`;
    const last = new Date(end);
    last.setDate(last.getDate() - 1);
    const startLabel = `${year}年${start.getMonth() + 1}月${start.getDate()}日`;
    const endLabel = `${last.getFullYear() === year ? "" : `${last.getFullYear()}年`}${last.getMonth() + 1}月${last.getDate()}日`;
    return `${startLabel}–${endLabel}`;
  }

  function isCurrentMusicHistoryPeriod(now = new Date()) {
    return periodRange(state.musicHistoryPeriod, state.musicHistoryAnchor).start.getTime()
      === periodRange(state.musicHistoryPeriod, now).start.getTime();
  }

  function resetMusicHistoryView() {
    state.musicRankLimit = UI.musicRankPageSize;
    state.musicTrendSelection = null;
  }

  function setMusicHistoryAnchor(date) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return;
    const selectedStart = periodRange(state.musicHistoryPeriod, date).start;
    if (selectedStart > periodRange(state.musicHistoryPeriod, new Date()).start) {
      toast("不能查看未来周期，请选择今天或更早的日期。");
      renderMusicHistory();
      return;
    }
    state.musicHistoryAnchor = date;
    state.musicHistoryPickerOpen = false;
    resetMusicHistoryView();
    renderMusicHistory();
    $("music-history-anchor").focus({ preventScroll: true });
  }

  function musicHistoryDateFromInput(period, value) {
    if (period === "year") {
      if (!/^\d{4}$/.test(value)) return null;
      const year = Number(value);
      return year >= UI.minYear && year <= UI.maxYear ? new Date(year, 0, 1, 12) : null;
    }
    const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
    if (!match || Number(match[1]) < UI.minYear || Number(match[1]) > UI.maxYear) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3] || 1), 12);
    if (date.getFullYear() !== Number(match[1]) || date.getMonth() !== Number(match[2]) - 1
      || (match[3] && date.getDate() !== Number(match[3]))) return null;
    return date;
  }

  function buildMusicRankRow(track, index) {
    const button = buildMusicSongRow(track);
    button.classList.add("music-rank-row");
    button.dataset.musicRank = String(index + 1);
    const rank = element("span", "music-rank-number", String(index + 1));
    if (index === 0) rank.classList.add("first");
    const stats = element("span", "music-rank-stats");
    stats.append(element("strong", "", `${track.plays} 次`), element("small", "", musicDurationText(track.seconds)));
    button.querySelector(".music-song-duration").replaceWith(stats);
    button.prepend(rank);
    button.setAttribute("aria-label", `第 ${index + 1} 名，${track.title}，${track.artist}，播放 ${track.plays} 次，累计 ${musicDurationText(track.seconds)}`);
    return button;
  }

  function renderMusicOverview(summary, currentPeriod) {
    const period = state.musicHistoryPeriod;
    const labels = currentPeriod
      ? { day: "今天收听", week: "本周收听", month: "本月收听", year: "今年收听" }
      : { day: "当日收听", week: "该周收听", month: "该月收听", year: "该年收听" };
    $("music-history-total-label").textContent = labels[period];
    $("music-history-minutes").textContent = String(Math.round(summary.seconds / 60));
    $("music-history-plays").textContent = String(summary.plays);
    $("music-history-days").textContent = String(summary.activeDays);
    $("music-history-average").textContent = String(Math.round(summary.averageSeconds / 60));
    const comparison = compareMusicListening(state.musicListens, period, state.musicHistoryAnchor, musicLibraryTracks());
    const names = STAT_PERIOD_NAMES[period];
    const name = currentPeriod ? names.previous : names.before;
    const compare = $("music-history-compare");
    compare.hidden = !comparison.current && !comparison.previous;
    compare.textContent = !comparison.previous ? `${name}没有记录`
      : comparison.difference === 0 ? `与${name}持平`
        : `比${name}${comparison.difference > 0 ? "多" : "少"} ${musicDurationText(Math.abs(comparison.difference))}`;
    compare.dataset.trend = !comparison.previous || comparison.difference === 0 ? "flat" : comparison.difference > 0 ? "up" : "down";
    const lead = summary.ranking[0];
    const highlight = $("music-history-highlight");
    highlight.hidden = !lead;
    if (lead) {
      updateMusicCover("music-history-highlight-cover", lead);
      $("music-history-highlight-title").textContent = lead.title;
      $("music-history-highlight-artist").textContent = lead.artist;
      $("music-history-highlight-plays").textContent = `${lead.plays} 次`;
      highlight.setAttribute("aria-label", `播放本期主打 ${lead.title}，${lead.artist}，${lead.plays} 次`);
      highlight.onclick = () => playMusicTrack(lead);
    }
  }

  function musicTrendBinLabel(bin, index) {
    const period = state.musicHistoryPeriod;
    if (period === "day") return hourLabel(index);
    if (period === "year") return `${Number(bin.label)}月`;
    if (period === "month") return `${Number(bin.label)}日`;
    const [, month, day] = bin.key.split("-").map(Number);
    return `${month}月${day}日`;
  }

  function renderMusicTrendSelection() {
    const bins = state.musicTrendBins;
    const chart = $("music-history-trend");
    const selected = state.musicTrendSelection;
    const peak = Math.max(0, ...bins.map(bin => bin.seconds));
    const index = selected ?? (peak ? bins.findIndex(bin => bin.seconds === peak) : null);
    const bin = bins[index];
    const label = bin ? musicTrendBinLabel(bin, index) : "";
    const text = !bin ? "这个周期还没有播放记录"
      : `${selected === null ? "最多 " : ""}${label} · ${musicDurationText(bin.seconds)}`;
    $("music-history-trend-readout").textContent = text;
    chart.classList.toggle("has-selection", selected !== null);
    const crosshair = chart.querySelector(".music-history-trend-crosshair");
    const dot = chart.querySelector(".music-history-trend-selected-dot");
    if (crosshair && dot && index !== null) {
      const x = 8 + index / Math.max(1, bins.length - 1) * 344;
      const y = 16 + (1 - bin.seconds / Math.max(1, peak)) * 120;
      crosshair.setAttribute("x1", String(x));
      crosshair.setAttribute("x2", String(x));
      crosshair.toggleAttribute("hidden", selected === null);
      dot.setAttribute("cx", String(x));
      dot.setAttribute("cy", String(y));
      dot.toggleAttribute("hidden", selected === null);
    }
    chart.setAttribute("aria-valuemax", String(Math.max(0, bins.length - 1)));
    chart.setAttribute("aria-valuenow", String(index ?? 0));
    chart.setAttribute("aria-valuetext", text);
  }

  function bindMusicTrendChart() {
    const chart = $("music-history-trend");
    const count = () => state.musicTrendBins.length;
    const pick = event => {
      const box = chart.getBoundingClientRect();
      if (!box.width || !count()) return null;
      const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      return Math.min(count() - 1, Math.floor(ratio * count()));
    };
    const choose = index => {
      if (index === null || index < 0) return;
      state.musicTrendSelection = index;
      renderMusicTrendSelection();
    };
    chart.addEventListener("pointerdown", event => {
      if (!count()) return;
      chart.setPointerCapture(event.pointerId);
      choose(pick(event));
    });
    chart.addEventListener("pointermove", event => {
      if (chart.hasPointerCapture(event.pointerId) || event.pointerType === "mouse") choose(pick(event));
    });
    chart.addEventListener("keydown", event => {
      const total = count();
      if (!total) return;
      const peak = Math.max(0, ...state.musicTrendBins.map(bin => bin.seconds));
      const current = state.musicTrendSelection ?? (peak ? state.musicTrendBins.findIndex(bin => bin.seconds === peak) : 0);
      const next = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1, ArrowUp: current + 1, Home: 0, End: total - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      choose(Math.max(0, Math.min(total - 1, next)));
    });
  }

  function renderMusicTrend() {
    const trend = musicListeningTrend(state.musicListens, state.musicHistoryPeriod, state.musicHistoryAnchor, musicLibraryTracks());
    state.musicTrendBins = trend;
    const peak = Math.max(0, ...trend.map(bin => bin.seconds));
    const total = trend.reduce((sum, bin) => sum + bin.seconds, 0);
    const chart = $("music-history-trend");
    chart.classList.remove("hour-distribution");
    chart.dataset.peak = "";
    const ns = "http://www.w3.org/2000/svg";
    const svgNode = (tag, attributes = {}) => {
      const node = document.createElementNS(ns, tag);
      Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, String(value)));
      return node;
    };
    const svg = svgNode("svg", { class: "music-history-trend-svg", viewBox: "0 0 360 160", "aria-hidden": "true" });
    [16, 76, 136].forEach(y => svg.append(svgNode("line", { class: "music-history-trend-grid", x1: 0, x2: 360, y1: y, y2: y })));
    const points = trend.map((bin, index) => ({
      x: 8 + index / Math.max(1, trend.length - 1) * 344,
      y: 16 + (1 - bin.seconds / Math.max(1, peak)) * 120
    }));
    const line = points.map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`).join(" ");
    if (points.length) {
      svg.append(svgNode("path", { class: "music-history-trend-area", d: `${line} L${points.at(-1).x} 136 L${points[0].x} 136 Z` }));
      svg.append(svgNode("path", { class: "music-history-trend-line", d: line }));
      svg.append(svgNode("circle", { class: "music-history-trend-end-dot", cx: points.at(-1).x, cy: points.at(-1).y, r: 4 }));
    }
    svg.append(svgNode("line", { class: "music-history-trend-crosshair", y1: 16, y2: 136, hidden: "hidden" }));
    svg.append(svgNode("circle", { class: "music-history-trend-selected-dot", r: 4, hidden: "hidden" }));
    chart.replaceChildren(svg);
    const labels = trend.length <= UI.weekDays ? trend : Array.from({ length: UI.chartAxisLabels }, (_, index) => trend[Math.round(index * (trend.length - 1) / (UI.chartAxisLabels - 1))]);
    $("music-history-axis").replaceChildren(...labels.map(bin => element("span", "", bin.label)));
    $("music-history-trend-table").replaceChildren(...trend.map((bin, index) => {
      const row = element("tr");
      const heading = element("th", "", musicTrendBinLabel(bin, index));
      heading.scope = "row";
      row.append(heading, element("td", "", musicDurationText(bin.seconds)));
      return row;
    }));
    $("music-history-trend-title").textContent = { day: "逐小时播放时长", week: "每日播放时长", month: "每日播放时长", year: "每月播放时长" }[state.musicHistoryPeriod];
    $("music-history-trend-note").textContent = total ? "按开始播放时刻汇总；点按、滑动或用方向键查看。" : "这个周期还没有播放记录。";
    renderMusicTrendSelection();
  }

  function renderMusicRanking(summary) {
    const total = summary.ranking.length;
    const count = Math.min(state.musicRankLimit, total);
    $("music-history-caption").textContent = total ? `按播放次数 · 已显示 ${count} / ${total} 首` : "按播放次数 · 所选周期";
    $("music-history-list").replaceChildren(...summary.ranking.slice(0, count).map(buildMusicRankRow));
    $("music-history-empty").hidden = total > 0;
    $("music-history-more").hidden = !total || count >= total;
    $("music-history-more").textContent = `查看更多（还有 ${total - count} 首）`;
    $("music-history-collapse").hidden = count <= UI.musicRankPageSize;
    $("music-history-more").parentElement.hidden = $("music-history-more").hidden && $("music-history-collapse").hidden;
  }

  function dailyMusicSeconds() {
    const days = new Map();
    for (const record of state.musicListens) {
      const playedAt = new Date(record.playedAt);
      const track = musicLibraryTracks().find(item => item.id === record.trackId);
      if (!Number.isFinite(playedAt.getTime()) || !track) continue;
      const seconds = Number.isFinite(record.seconds) && record.seconds >= 0 ? record.seconds : track.seconds;
      const key = localDateKey(playedAt);
      days.set(key, (days.get(key) || 0) + seconds);
    }
    return days;
  }

  function toggleMusicHistoryPicker(open = !state.musicHistoryPickerOpen) {
    state.musicHistoryPickerOpen = open;
    if (open) {
      const anchor = state.musicHistoryAnchor;
      const lastYear = Math.max(anchor.getFullYear(), Math.min(new Date().getFullYear(), anchor.getFullYear() + UI.pickerYears - 1));
      state.musicHistoryPickerCursor = state.musicHistoryPeriod === "month" ? new Date(anchor.getFullYear(), 0, 1)
        : state.musicHistoryPeriod === "year" ? new Date(Math.min(UI.maxYear, lastYear), 0, 1)
          : new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    }
    renderMusicHistory();
    if (open) $("music-history-picker-grid").querySelector('[aria-pressed="true"], button')?.focus({ preventScroll: true });
  }

  function renderMusicHistoryPicker() {
    const period = state.musicHistoryPeriod;
    const cursor = state.musicHistoryPickerCursor;
    const days = dailyMusicSeconds();
    const head = element("div", "picker-head");
    const step = period === "year" ? UI.pickerYears : 1;
    const shift = direction => {
      const next = new Date(cursor);
      if (period === "day" || period === "week") next.setMonth(next.getMonth() + direction);
      else next.setFullYear(next.getFullYear() + direction * step);
      if (next.getFullYear() < UI.minYear || next.getFullYear() > UI.maxYear) return toast("日期范围为 1900–2100 年。");
      state.musicHistoryPickerCursor = next;
      renderMusicHistoryPicker();
    };
    const previous = element("button", "icon-button back-button");
    previous.type = "button";
    previous.setAttribute("aria-label", period === "year" ? "更早的年份" : period === "month" ? "上一年" : "上一月");
    previous.append(icon("arrow"));
    previous.addEventListener("click", () => shift(-1));
    const next = element("button", "icon-button");
    next.type = "button";
    next.setAttribute("aria-label", period === "year" ? "更晚的年份" : period === "month" ? "下一年" : "下一月");
    next.append(icon("arrow"));
    next.addEventListener("click", () => shift(1));
    const firstYear = cursor.getFullYear() - UI.pickerYears + 1;
    head.append(previous, element("strong", "", period === "year" ? `${Math.max(UI.minYear, firstYear)}–${cursor.getFullYear()} 年`
      : period === "month" ? `${cursor.getFullYear()} 年` : `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`), next);
    const body = element("div", `picker-body picker-body--${period}`);
    const isFuture = date => periodRange(period, date).start > periodRange(period, new Date()).start;
    if (period === "day" || period === "week") {
      const weekdays = element("div", "calendar-weekdays");
      weekdays.setAttribute("aria-hidden", "true");
      weekdays.append(...["一", "二", "三", "四", "五", "六", "日"].map(name => element("span", "", name)));
      const first = periodRange("week", cursor).start;
      const monthEnd = periodRange("month", cursor).end;
      const weeks = [];
      for (const date = new Date(first); date < monthEnd; date.setDate(date.getDate() + UI.weekDays)) weeks.push(new Date(date));
      const cells = weeks.flatMap(week => Array.from({ length: UI.weekDays }, (_, offset) => new Date(week.getFullYear(), week.getMonth(), week.getDate() + offset)));
      const peak = Math.max(0, ...cells.map(date => days.get(localDateKey(date)) || 0));
      const cell = (date, tag) => {
        const key = localDateKey(date);
        const seconds = days.get(key) || 0;
        const node = tag === "button"
          ? pickerButton("picker-day", `${key}，收听 ${musicDurationText(seconds)}`, key === localDateKey(state.musicHistoryAnchor), () => setMusicHistoryAnchor(date))
          : element("span", "picker-day");
        node.append(document.createTextNode(String(date.getDate())));
        node.dataset.date = key;
        node.dataset.level = heatLevel(seconds, peak);
        node.classList.toggle("outside", date.getMonth() !== cursor.getMonth());
        node.classList.toggle("today", key === localDateKey(new Date()));
        if (tag === "button") node.disabled = isFuture(date);
        return node;
      };
      body.append(weekdays);
      if (period === "day") {
        const grid = element("div", "picker-grid");
        grid.append(...cells.map(date => cell(date, "button")));
        body.append(grid);
      } else {
        const selectedWeek = localDateKey(periodRange("week", state.musicHistoryAnchor).start);
        body.append(...weeks.map(week => {
          const end = new Date(week.getFullYear(), week.getMonth(), week.getDate() + UI.weekDays - 1);
          const seconds = Array.from({ length: UI.weekDays }, (_, offset) => days.get(localDateKey(new Date(week.getFullYear(), week.getMonth(), week.getDate() + offset))) || 0).reduce((sum, value) => sum + value, 0);
          const row = pickerButton("picker-week", `${localDateKey(week)} 至 ${localDateKey(end)}，收听 ${musicDurationText(seconds)}`, localDateKey(week) === selectedWeek, () => setMusicHistoryAnchor(week));
          row.dataset.weekStart = localDateKey(week);
          row.disabled = isFuture(week);
          row.append(...Array.from({ length: UI.weekDays }, (_, offset) => cell(new Date(week.getFullYear(), week.getMonth(), week.getDate() + offset), "span")));
          return row;
        }));
      }
      const legend = element("div", "heat-legend");
      const scale = element("span", "heat-scale");
      scale.append(element("span", "", "少"));
      for (let level = 0; level <= UI.heatLevels; level += 1) scale.append(element("i"));
      [...scale.querySelectorAll("i")].forEach((mark, level) => { mark.dataset.level = String(level); });
      scale.append(element("span", "", "多"));
      legend.append(element("span", "", "颜色表示收听时长"), scale);
      body.append(legend);
    } else if (period === "month") {
      const totals = Array.from({ length: 12 }, (_, month) => [...days].filter(([key]) => key.startsWith(`${cursor.getFullYear()}-${String(month + 1).padStart(2, "0")}`)).reduce((sum, [, value]) => sum + value, 0));
      const peak = Math.max(0, ...totals);
      body.append(...totals.map((seconds, month) => {
        const date = new Date(cursor.getFullYear(), month, 1);
        const button = pickerButton("picker-month", `${cursor.getFullYear()} 年 ${month + 1} 月，收听 ${musicDurationText(seconds)}`, localDateKey(date) === localDateKey(periodRange("month", state.musicHistoryAnchor).start), () => setMusicHistoryAnchor(date));
        button.dataset.month = localDateKey(date).slice(0, 7);
        button.dataset.level = heatLevel(seconds, peak);
        button.disabled = isFuture(date);
        button.append(element("strong", "", `${month + 1}月`), element("small", "", seconds ? musicDurationText(seconds) : "—"));
        return button;
      }));
    } else {
      const years = Array.from({ length: UI.pickerYears }, (_, index) => firstYear + index).filter(year => year >= UI.minYear && year <= UI.maxYear);
      const totals = years.map(year => [...days].filter(([key]) => key.startsWith(`${year}-`)).reduce((sum, [, value]) => sum + value, 0));
      const peak = Math.max(0, ...totals);
      body.append(...years.map((year, index) => {
        const date = new Date(year, 0, 1);
        const button = pickerButton("picker-month", `${year} 年，收听 ${musicDurationText(totals[index])}`, year === state.musicHistoryAnchor.getFullYear(), () => setMusicHistoryAnchor(date));
        button.dataset.year = String(year);
        button.dataset.level = heatLevel(totals[index], peak);
        button.disabled = isFuture(date);
        button.append(element("strong", "", String(year)), element("small", "", totals[index] ? musicDurationText(totals[index]) : "—"));
        return button;
      }));
    }
    $("music-history-picker-grid").replaceChildren(head, body);
  }

  function renderMusicHistory() {
    const period = state.musicHistoryPeriod;
    const now = new Date();
    const current = isCurrentMusicHistoryPeriod(now);
    const summary = musicListeningSummary(state.musicListens, period, state.musicHistoryAnchor, musicLibraryTracks());
    document.querySelectorAll("[data-music-history-period]").forEach(button => {
      const selected = button.dataset.musicHistoryPeriod === period;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    $("music-history-title").textContent = MUSIC_PERIOD_NAMES[period].title;
    $("music-history-range-label").textContent = musicHistoryRangeLabel();
    $("music-history-anchor").setAttribute("aria-label", `选择回顾日期，当前 ${musicHistoryRangeLabel()}`);
    $("music-history-anchor").setAttribute("aria-expanded", String(state.musicHistoryPickerOpen));
    $("music-history-picker").hidden = !state.musicHistoryPickerOpen;
    $("music-history-next").disabled = current;
    $("music-history-today").hidden = current;
    $("music-history-today").textContent = MUSIC_PERIOD_NAMES[period].current;
    $("music-history-date-jump").value = localDateKey(state.musicHistoryAnchor);
    $("music-history-date-jump").max = localDateKey(now);
    if (state.musicHistoryPickerOpen) renderMusicHistoryPicker();
    renderMusicOverview(summary, current);
    renderMusicTrend();
    renderMusicRanking(summary);
  }

  function currentMusicPlaylist() {
    return state.musicPlaylists.find(playlist => playlist.id === state.musicPlaylist) || null;
  }

  function musicPlaylistTracks(playlist) {
    const byId = new Map(musicLibraryTracks().map(track => [track.id, track]));
    return playlist.trackIds.map(id => byId.get(id)).filter(Boolean);
  }

  function paintMusicPlaylistCover(cover, playlist) {
    const tracks = musicPlaylistTracks(playlist).slice(0, 4);
    cover.className = tracks.length ? "music-cover music-playlist-collage" : "music-cover tone-one";
    cover.dataset.count = String(tracks.length);
    if (!tracks.length) {
      cover.replaceChildren(icon("cover-wave"));
      return cover;
    }
    cover.replaceChildren(...tracks.map(track => {
      const tile = element("span", `music-cover ${track.tone || "tone-one"}`);
      if (track.coverUrl) {
        const image = document.createElement("img");
        image.src = track.coverUrl;
        image.alt = "";
        tile.append(image);
      } else tile.append(icon(track.art || "cover-wave"));
      return tile;
    }));
    return cover;
  }

  function buildMusicPlaylistButton(playlist) {
    const button = element("button", "music-playlist");
    button.type = "button";
    button.dataset.musicPlaylist = playlist.name;
    button.dataset.musicPlaylistId = playlist.id;
    button.dataset.musicCount = String(playlist.trackIds.length);
    button.setAttribute("aria-label", `歌单 ${playlist.name}，${playlist.trackIds.length} 首${playlist.sample ? "，示例" : "，本次创建"}`);
    button.append(paintMusicPlaylistCover(document.createElement("span"), playlist),
      element("strong", "", playlist.name), element("small", "", `${playlist.trackIds.length} 首 · ${playlist.sample ? "示例" : "本次创建"}`));
    button.addEventListener("click", () => openMusicPlaylist(button));
    return button;
  }

  function renderMusicPlaylists() {
    const recommended = state.musicPlaylists.slice(0, 3);
    $("music-playlist-recommend").replaceChildren(...recommended.map(buildMusicPlaylistButton));
    $("music-playlist-grid").replaceChildren(...state.musicPlaylists.map(buildMusicPlaylistButton));
    $("music-playlist-recommend-empty").hidden = recommended.length > 0;
    $("music-playlist-list-empty").hidden = state.musicPlaylists.length > 0;
    const samples = state.musicPlaylists.filter(playlist => playlist.sample).length;
    const created = state.musicPlaylists.length - samples;
    $("music-playlist-count-label").textContent = `${state.musicPlaylists.length} 个${samples ? ` · ${samples} 示例` : ""}${created ? ` · ${created} 本次创建` : ""}`;
  }

  function updateMusicPlaylist(playlist, trackIds) {
    const validated = validateMusicPlaylist({ ...playlist, trackIds }, state.musicPlaylists, musicLibraryTracks().map(track => track.id));
    state.musicPlaylists = state.musicPlaylists.map(item => item.id === playlist.id ? { ...item, ...validated } : item);
    renderMusic();
  }

  function buildMusicPlaylistTrackRow(playlist, track, index, tracks, list) {
    const wrap = element("div", "music-song-row-wrap music-playlist-track-row");
    wrap.append(buildMusicSongRow(track, track.artist, null, () => playMusicPlaylist(playlist, track)));
    const move = target => updateMusicPlaylist(playlist, musicQueueMove(playlist.trackIds, index, target));
    wrap.append(buildMusicRowMenu(track, [
      { label: "上移", disabled: index === 0, action: () => move(index - 1) },
      { label: "下移", disabled: index === tracks.length - 1, action: () => move(index + 1) },
      { label: "从歌单移除", action: () => updateMusicPlaylist(playlist, musicQueueRemove(playlist.trackIds, index)) },
    ]));
    attachMusicReorder(wrap, list, $("phone-content"), (from, to) => {
      updateMusicPlaylist(playlist, musicQueueMove(playlist.trackIds, from, to));
    });
    return wrap;
  }

  function renderMusicPlaylist() {
    const playlist = currentMusicPlaylist();
    if (!playlist) { state.musicPlaylist = null; return; }
    const tracks = musicPlaylistTracks(playlist);
    $("music-playlist-title").textContent = playlist.name;
    $("music-playlist-count").textContent = `${tracks.length} 首 · ${playlist.sample ? "示例歌单" : "本次创建"}`;
    $("music-playlist-kind").textContent = playlist.sample ? "示例" : "本次创建";
    paintMusicPlaylistCover($("music-detail-cover"), playlist);
    $("music-play-all").disabled = tracks.length === 0;
    $("music-playlist-track-list").replaceChildren(...tracks.map((track, index) => buildMusicPlaylistTrackRow(playlist, track, index, tracks, $("music-playlist-track-list"))));
    $("music-playlist-empty").hidden = tracks.length > 0;
    $("music-playlist-sort-hint").hidden = tracks.length < 2;
  }

  function openMusicPlaylist(button) {
    state.musicPlaylist = button.dataset.musicPlaylistId;
    renderMusic();
    $("phone-content").scrollTop = 0;
    $("music-playlist-back").focus({ preventScroll: true });
  }

  function openMusicPlaylistById(id) {
    state.musicPlaylist = id;
    state.musicPlayerOpen = false;
    renderMusic();
    $("phone-content").scrollTop = 0;
  }

  function closeMusicPlaylist() {
    state.musicPlaylist = null;
    renderMusic();
    $("phone-content").scrollTop = 0;
    $(`music-tab-${state.musicTab}`).focus({ preventScroll: true });
  }

  function showMusicPlaylistEditor(playlist = null, initialTrackId = "") {
    const tracks = musicLibraryTracks();
    const available = new Set(tracks.map(track => track.id));
    const selected = [...new Set([...(playlist?.trackIds || []), initialTrackId].filter(id => available.has(id)))];
    const content = element("div", "music-playlist-editor");
    const nameField = element("label", "field music-playlist-name", "歌单名称");
    const name = document.createElement("input");
    name.value = playlist?.name || "";
    name.maxLength = 30;
    name.placeholder = "输入 1–30 个字符";
    name.autocomplete = "off";
    nameField.append(name);
    const searchField = element("label", "music-playlist-search");
    searchField.append(icon("search"));
    const searchLabel = element("span", "sr-only", "在曲库中搜索歌曲");
    const search = document.createElement("input");
    search.type = "search";
    search.placeholder = "搜索歌名或歌手，点选加入歌单";
    search.autocomplete = "off";
    searchField.append(searchLabel, search);
    const selection = element("div", "music-playlist-selection");
    const selectedCount = element("strong");
    selection.append(selectedCount, element("small", "", "按点选顺序保存，可创建空歌单"));
    const list = element("div", "music-playlist-choice-list");
    const empty = element("p", "music-search-empty", "没有匹配的歌曲，换个关键词试试。");
    empty.hidden = true;
    const rows = tracks.map(track => {
      const row = element("label", "music-playlist-choice");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.includes(track.id);
      checkbox.setAttribute("aria-label", `选择 ${track.title}`);
      const cover = element("span", `music-cover ${track.tone || "tone-one"}`);
      if (track.coverUrl) {
        const image = document.createElement("img");
        image.src = track.coverUrl;
        image.alt = "";
        cover.append(image);
      } else cover.append(icon(track.art || "cover-wave"));
      const copy = element("span", "music-playlist-choice-copy");
      copy.append(element("strong", "", track.title), element("small", "", track.artist));
      const order = element("span", "music-playlist-choice-order");
      row.append(checkbox, cover, copy, order);
      row.dataset.search = `${track.title} ${track.artist}`.toLocaleLowerCase();
      checkbox.addEventListener("change", () => {
        const index = selected.indexOf(track.id);
        if (checkbox.checked && index < 0) selected.push(track.id);
        if (!checkbox.checked && index >= 0) selected.splice(index, 1);
        updateSelection();
      });
      list.append(row);
      return { row, checkbox, order, track };
    });
    function updateSelection() {
      selectedCount.textContent = `已选 ${selected.length} 首`;
      rows.forEach(({ row, checkbox, order, track }) => {
        const index = selected.indexOf(track.id);
        checkbox.checked = index >= 0;
        row.classList.toggle("selected", index >= 0);
        order.textContent = index >= 0 ? String(index + 1) : "";
      });
    }
    function filterChoices() {
      const query = search.value.trim().toLocaleLowerCase();
      let visible = 0;
      rows.forEach(({ row, row: { dataset } }) => {
        row.hidden = Boolean(query && !dataset.search.includes(query));
        if (!row.hidden) visible += 1;
      });
      empty.hidden = visible > 0;
    }
    search.addEventListener("input", filterChoices);
    const error = element("p", "field-error music-playlist-error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const actions = element("div", "modal-actions sheet-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const save = element("button", "primary-button", playlist ? "保存歌单" : "创建歌单");
    save.type = "button";
    save.addEventListener("click", () => {
      try {
        const id = playlist?.id || `music-user-playlist-${state.nextMusicPlaylistId}`;
        const validated = validateMusicPlaylist({ id, name: name.value, trackIds: selected }, state.musicPlaylists, tracks.map(track => track.id));
        if (playlist) state.musicPlaylists = state.musicPlaylists.map(item => item.id === id ? { ...item, ...validated } : item);
        else {
          state.nextMusicPlaylistId += 1;
          state.musicPlaylists.push({ ...validated, sample: false });
        }
        closeModal();
        state.musicTab = "playlists";
        openMusicPlaylistById(id);
        toast(playlist ? "歌单已保存" : "歌单已创建");
      } catch (reason) {
        error.textContent = reason.message;
        error.hidden = false;
        name.focus();
      }
    });
    actions.append(cancel, save);
    content.append(nameField, searchField, selection, list, empty, error, actions);
    updateSelection();
    showModal(playlist ? "编辑歌单" : initialTrackId ? "新建歌单并加入" : "新建歌单", content, "music-playlist-sheet");
    name.focus({ preventScroll: true });
  }

  function showMusicPlaylistPicker(trackId) {
    const track = musicLibraryTracks().find(item => item.id === trackId);
    if (!track) return;
    const content = element("div", "music-playlist-picker");
    content.append(element("p", "modal-copy", `把《${track.title}》加入已有歌单，或新建歌单并加入。`));
    const list = element("div", "music-playlist-picker-list");
    state.musicPlaylists.forEach(playlist => {
      const exists = playlist.trackIds.includes(trackId);
      const button = element("button", "music-playlist-picker-row");
      button.type = "button";
      button.disabled = exists;
      button.append(paintMusicPlaylistCover(document.createElement("span"), playlist));
      const copy = element("span", "music-playlist-picker-copy");
      copy.append(element("strong", "", playlist.name), element("small", "", `${playlist.trackIds.length} 首 · ${playlist.sample ? "示例" : "本次创建"}`));
      button.append(copy, element("span", "music-playlist-picker-state", exists ? "已添加" : "＋"));
      button.addEventListener("click", () => {
        try {
          const validated = validateMusicPlaylist({ ...playlist, trackIds: [...playlist.trackIds, trackId] }, state.musicPlaylists, musicLibraryTracks().map(item => item.id));
          state.musicPlaylists = state.musicPlaylists.map(item => item.id === playlist.id ? { ...item, ...validated } : item);
          closeModal();
          renderMusic();
          toast(`已加入「${playlist.name}」`);
        } catch (reason) { toast(reason.message); }
      });
      list.append(button);
    });
    if (!state.musicPlaylists.length) list.append(element("p", "music-search-empty", "还没有歌单，先新建一个。"));
    const create = element("button", "primary-button music-wide-action", "＋ 新建歌单并加入");
    create.type = "button";
    create.addEventListener("click", () => showMusicPlaylistEditor(null, trackId));
    content.append(list, create);
    showModal("添加到歌单", content, "music-playlist-sheet");
  }

  function playMusicPlaylist(playlist, track = musicPlaylistTracks(playlist)[0]) {
    const tracks = musicPlaylistTracks(playlist);
    if (!track || !tracks.some(item => item.id === track.id)) return;
    state.musicQueueIds = tracks.map(item => item.id);
    playMusicTrack(track, true, true);
  }

  function deleteCurrentMusicPlaylist() {
    const playlist = currentMusicPlaylist();
    if (!playlist) return;
    confirmAction("删除歌单？", `将删除「${playlist.name}」及歌单内的排序设置，不会删除曲库歌曲或已导入的音频。`, () => {
      state.musicPlaylists = state.musicPlaylists.filter(item => item.id !== playlist.id);
      state.musicPlaylist = null;
      renderMusic();
      toast("歌单已删除");
    }, "删除");
  }

  function selectedMusicTrack() {
    if (!state.musicTrack) return null;
    return musicLibraryTracks().find(track => track.id === state.musicTrack.id) || null;
  }

  function currentMusicTrack() {
    return selectedMusicTrack() || musicSuggestion(state.musicListens, musicLibraryTracks())?.track || MUSIC_TRACKS[0];
  }

  function replaceMusicCoverContent(cover, content, animate) {
    cover.querySelectorAll(":scope > .music-cover-exit").forEach(node => node.remove());
    const previous = cover.firstElementChild;
    if (!animate || !previous || reducedMotion() || typeof cover.animate !== "function") {
      cover.replaceChildren(content);
      return;
    }
    if (getComputedStyle(cover).position === "static") cover.style.position = "relative";
    const exit = element("span", "music-cover-exit");
    Object.assign(exit.style, { position: "absolute", inset: "0", display: "grid", placeItems: "center",
      overflow: "hidden", borderRadius: "inherit", pointerEvents: "none", zIndex: "1" });
    exit.append(previous.cloneNode(true));
    cover.replaceChildren(content, exit);
    const animation = exit.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-out" });
    animation.addEventListener("finish", () => exit.remove(), { once: true });
    animation.addEventListener("cancel", () => exit.remove(), { once: true });
  }

  function updateMusicCover(id, track, baseClass = "") {
    const cover = $(id);
    const coverKey = `${track.id}:${track.coverUrl || ""}:${track.tone || ""}:${track.art || ""}`;
    const current = musicCoverRequests.get(cover);
    if (current?.key === coverKey) return;
    const request = (current?.request || 0) + 1;
    musicCoverRequests.set(cover, { key: coverKey, request });
    const commit = (content, ratio = null) => {
      const active = musicCoverRequests.get(cover);
      if (!active || active.request !== request) return;
      cover.className = `${baseClass} music-cover ${track.tone || "tone-one"}`.trim();
      if (ratio) cover.style.setProperty("--cover-ratio", ratio);
      else cover.style.removeProperty("--cover-ratio");
      replaceMusicCoverContent(cover, content, id === "music-player-cover" || id === "music-player-ambient");
    };
    if (track.coverUrl) {
      const image = document.createElement("img");
      image.alt = "";
      image.addEventListener("load", () => {
        const ratio = image.naturalWidth > 0 && image.naturalHeight > 0 ? String(image.naturalWidth / image.naturalHeight) : null;
        commit(image, ratio);
      }, { once: true });
      image.addEventListener("error", () => commit(icon(track.art || "cover-wave")), { once: true });
      image.src = track.coverUrl;
    } else commit(icon(track.art || "cover-wave"));
  }

  function renderMusicFeatured() {
    const tracks = musicLibraryTracks();
    const byId = new Map(tracks.map(track => [track.id, track]));
    const recentIds = [...new Set([...state.musicListens]
      .sort((left, right) => new Date(right.playedAt) - new Date(left.playedAt))
      .map(record => record.trackId))];
    const recentSet = new Set(recentIds);
    const pool = [...recentIds.map(id => byId.get(id)).filter(Boolean), ...tracks.filter(track => !recentSet.has(track.id))];
    if (!pool.length) {
      $("music-featured-list").replaceChildren(element("p", "music-search-empty", "导入歌曲后，可在这里连续浏览本机曲库。"));
      return;
    }
    const offset = state.musicFeaturedOffset % pool.length;
    const chosen = Array.from({ length: Math.min(6, pool.length) }, (_, index) => pool[(offset + index) % pool.length]);
    const cards = chosen.map(track => {
      const button = element("button", "music-featured-card");
      button.type = "button";
      button.dataset.musicTrack = track.title;
      button.dataset.musicTrackId = track.id;
      button.dataset.musicArtist = track.artist;
      button.setAttribute("aria-label", `播放精选歌曲 ${track.title}，${track.artist}`);
      const copy = element("span", "music-featured-copy");
      copy.append(element("strong", "", track.title), element("small", "", track.artist),
        element("span", "", track.sourceFile ? "本次导入" : recentSet.has(track.id) ? "近期常听" : "示例曲库"));
      const play = element("span", "music-featured-play");
      play.append(icon("play"));
      button.append(buildMusicTrackCover(track), copy, play);
      button.addEventListener("click", () => playMusicTrack(track));
      return button;
    });
    $("music-featured-list").replaceChildren(...cards);
  }

  function paintMusicProgressRange(range) {
    const percent = Math.min(100, Math.max(0, Number(range.value) / Math.max(1, Number(range.max)) * 100));
    range.style.setProperty("--player-progress", `${percent}%`);
  }

  function renderMusicProgress() {
    const track = currentMusicTrack();
    const active = musicAudio && musicAudioTrackId === track.id;
    const duration = active && Number.isFinite(musicAudio.duration) ? musicAudio.duration : Number(track.seconds) || 0;
    const position = active ? musicAudio.currentTime : 0;
    const ranges = [$("music-player-progress"), $("music-main-progress")];
    ranges.forEach(range => {
      range.max = String(Math.max(1, Math.round(duration * 1000)));
      if (!musicProgressDragging) range.value = String(Math.round(position * 1000));
      range.disabled = !active || duration <= 0;
      paintMusicProgressRange(range);
      range.setAttribute("aria-valuetext", `${musicClockText(position)}，共 ${musicClockText(duration)}`);
    });
    $("music-player-position").textContent = musicClockText(position);
    $("music-player-duration").textContent = musicClockText(duration);
    $("music-main-position").textContent = musicClockText(position);
    $("music-main-duration").textContent = musicClockText(duration);
    $("music-mini-progress-fill").style.width = `${duration > 0 ? Math.min(100, position / duration * 100) : 0}%`;
    const queueMeter = document.querySelector(".music-queue-current-meter");
    if (queueMeter) {
      const percent = duration > 0 ? Math.min(100, position / duration * 100) : 0;
      queueMeter.setAttribute("aria-valuemin", "0");
      queueMeter.setAttribute("aria-valuemax", String(Math.round(duration)));
      queueMeter.setAttribute("aria-valuenow", String(Math.round(position)));
      queueMeter.setAttribute("aria-valuetext", `${musicClockText(position)}，共 ${musicClockText(duration)}`);
      queueMeter.querySelector(".music-queue-current-meter-fill").style.width = `${percent}%`;
      document.querySelector(".music-queue-current-position").textContent = musicClockText(position);
      document.querySelector(".music-queue-current-duration").textContent = musicClockText(duration);
    }
  }

  function renderMusic() {
    const selectedTrack = selectedMusicTrack();
    const suggestion = selectedTrack ? null : musicSuggestion(state.musicListens, musicLibraryTracks());
    const playerOpen = state.musicPlayerOpen && Boolean(selectedTrack);
    const detailOpen = !playerOpen && Boolean(state.musicPlaylist);
    const phone = document.querySelector(".phone");
    phone.classList.toggle("music-active", !$("page-music").hidden);
    phone.classList.toggle("music-player-open", playerOpen);
    $("music-player-screen").hidden = !playerOpen;
    $("music-mini").hidden = $("page-music").hidden || playerOpen || !selectedTrack;
    $("music-mini").dataset.playing = String(state.musicPlaying);
    $("music-main-header").hidden = detailOpen || playerOpen;
    $("music-main-header").classList.toggle("history-mode", state.musicTab === "history");
    $("music-tab-content").hidden = detailOpen || playerOpen;
    $("music-playlist-detail").hidden = !detailOpen;
    renderMusicPlaylists();
    if (detailOpen) renderMusicPlaylist();
    renderMusicHistory();
    renderMusicFeatured();
    document.querySelectorAll("[data-music-tab]").forEach(tab => {
      const selected = tab.dataset.musicTab === state.musicTab;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll("[data-music-panel]").forEach(panel => { panel.hidden = panel.dataset.musicPanel !== state.musicTab; });
    const track = currentMusicTrack();
    const action = suggestion ? "播放" : state.musicPlaying ? "暂停" : "播放";
    const iconHref = !suggestion && state.musicPlaying ? "#i-pause" : "#i-play";
    const playbackSuffix = selectedTrack && musicAudio && musicAudioTrackId === selectedTrack.id ? "" : "，界面演示";
    ["music-main-toggle", "music-mini-toggle", "music-player-toggle"].forEach(id => $(id).setAttribute("aria-label", `${action}${playbackSuffix}`));
    ["music-main-toggle-icon", "music-mini-toggle-icon", "music-player-toggle-icon"].forEach(id => $(id).setAttribute("href", iconHref));
    if (suggestion) $("music-main-toggle").setAttribute("aria-label", `播放《${track.title}》`);
    $("music-playing-label").textContent = suggestion ? (suggestion.personalized ? "猜你喜欢" : "为你推荐")
      : state.musicPlaying ? "正在播放" : "继续播放";
    $("music-current-hint").textContent = suggestion ? "点击歌曲开始播放" : "点击歌曲打开完整播放器";
    $("music-main-previous").hidden = Boolean(suggestion);
    $("music-main-next").hidden = Boolean(suggestion);
    document.querySelector(".music-main-progress").hidden = Boolean(suggestion);
    if (suggestion) $("music-current-open").setAttribute("aria-label", `播放《${track.title}》`);
    else $("music-current-open").removeAttribute("aria-label");
    $("music-track-title").textContent = track.title;
    $("music-track-artist").textContent = track.artist;
    $("music-mini-title").textContent = track.title;
    $("music-mini-artist").textContent = track.artist;
    $("music-player-track-title").textContent = track.title;
    $("music-player-track-artist").textContent = track.artist;
    $("music-mode").querySelector("span").textContent = MUSIC_PLAY_MODES.find(mode => mode.id === state.musicPlayMode).label;
    $("music-queue").querySelector("span").textContent = `播放队列 · ${state.musicQueueIds.length} 首`;
    updateMusicCover("music-current-cover", track);
    updateMusicCover("music-mini-cover", track);
    updateMusicCover("music-player-cover", track, "music-player-cover");
    updateMusicCover("music-player-ambient", track, "music-player-ambient");
    renderMusicProgress();
    const queueEditor = document.querySelector(".music-queue-editor");
    if (queueEditor && queueEditor.dataset.currentId !== (track.id || "")) showMusicQueueDialog();
    else if (queueEditor) {
      const status = queueEditor.querySelector(".music-queue-current-status small");
      if (status) status.textContent = state.musicPlaying ? "正在播放" : "已暂停";
    }
    document.querySelectorAll("[data-music-track]").forEach(button => {
      button.classList.toggle("current", Boolean(selectedTrack) && button.dataset.musicTrackId === selectedTrack.id);
    });
  }

  function openMusicPlayer() {
    const selected = selectedMusicTrack();
    if (!selected) {
      state.musicPlayerOpen = false;
      const suggestion = musicSuggestion(state.musicListens, musicLibraryTracks());
      if (suggestion) playMusicTrack(suggestion.track);
      return;
    }
    state.musicPlayerOpen = true;
    state.musicPlaylist = null;
    renderMusic();
    $("music-player-back").focus({ preventScroll: true });
  }

  function closeMusicPlayer() {
    state.musicPlayerOpen = false;
    renderMusic();
    $("music-current-open").focus({ preventScroll: true });
  }

  function chooseMusicTab(tab, focus = false) {
    if (!MUSIC_TABS.includes(tab)) return;
    state.musicPlaylist = null;
    state.musicTab = tab;
    renderMusic();
    if (focus) $(`music-tab-${tab}`).focus({ preventScroll: true });
  }

  function musicLibraryTracks() { return [...state.musicImportedTracks, ...MUSIC_TRACKS]; }

  function renderMusicLibrary() {
    $("music-song-list").replaceChildren(...musicLibraryTracks().map(track => buildMusicSongRow(track, track.artist, musicTrackActions(track))));
    filterMusicSongs();
  }

  function filterMusicSongs() {
    const query = state.musicSearch.trim().toLocaleLowerCase();
    let count = 0;
    $("music-song-list").querySelectorAll("[data-music-track]").forEach(button => {
      const matches = !query || `${button.dataset.musicTrack} ${button.dataset.musicArtist}`.toLocaleLowerCase().includes(query);
      button.hidden = !matches;
      if (button.parentElement?.classList.contains("music-song-row-wrap")) button.parentElement.hidden = !matches;
      if (matches) count += 1;
    });
    const total = musicLibraryTracks().length;
    const imported = state.musicImportedTracks.length;
    $("music-song-count").textContent = query ? `${count} 首匹配`
      : imported ? `${total} 首 · ${imported} 首导入 + ${MUSIC_TRACKS.length} 首示例` : `${MUSIC_TRACKS.length} 首 · 示例`;
    $("music-search-empty").hidden = count > 0;
  }

  function toggleMusicPlayback() {
    const track = selectedMusicTrack();
    if (!track) {
      const suggestion = musicSuggestion(state.musicListens, musicLibraryTracks());
      if (suggestion) playMusicTrack(suggestion.track);
      return;
    }
    if (track.sourceFile) {
      if (!musicAudio || musicAudioTrackId !== track.id) {
        playMusicTrack(track);
        return;
      }
      if (musicAudio.paused) void startMusicAudio(musicAudio, musicPlaybackRequest);
      else musicAudio.pause();
      return;
    }
    state.musicPlaying = !state.musicPlaying;
    renderMusic();
    toast(state.musicPlaying ? "示例歌曲仅切换播放界面，没有播放音频。" : "已暂停界面演示。");
  }

  function stepMusic(direction) {
    const ids = state.musicQueueIds.length ? state.musicQueueIds : musicLibraryTracks().map(track => track.id);
    if (!ids.length) return;
    const index = ids.indexOf(state.musicTrack.id);
    const current = index < 0 ? 0 : index;
    let nextIndex = current + direction;
    if (state.musicPlayMode !== "sequential" || direction < 0) nextIndex = (nextIndex + ids.length) % ids.length;
    if (nextIndex < 0 || nextIndex >= ids.length) {
      state.musicPlaying = false;
      finishMusicListenSession();
      renderMusic();
      toast("已播放到队列末尾");
      return;
    }
    const track = musicLibraryTracks().find(item => item.id === ids[nextIndex]);
    if (track) playMusicTrack(track, true);
  }

  function setMusicMode(mode) {
    if (!MUSIC_PLAY_MODES.some(item => item.id === mode)) return;
    const previous = state.musicPlayMode;
    state.musicPlayMode = mode;
    if (mode === "shuffle" && previous !== "shuffle") {
      const current = state.musicTrack.id;
      const remaining = state.musicQueueIds.filter(id => id !== current);
      for (let index = remaining.length - 1; index > 0; index -= 1) {
        const target = Math.floor(Math.random() * (index + 1));
        [remaining[index], remaining[target]] = [remaining[target], remaining[index]];
      }
      state.musicQueueIds = state.musicQueueIds.includes(current) ? [current, ...remaining] : remaining;
    }
    renderMusic();
  }

  function showMusicModeDialog() {
    const content = element("div", "music-mode-options");
    MUSIC_PLAY_MODES.forEach(mode => {
      const button = element("button", mode.id === state.musicPlayMode ? "selected" : "", mode.label);
      button.type = "button";
      if (mode.id === state.musicPlayMode) button.append(icon("check"));
      button.addEventListener("click", () => { setMusicMode(mode.id); closeModal(); });
      content.append(button);
    });
    content.append(element("p", "modal-copy", "顺序播放在队列结束后停止；进入随机模式时打乱待播队列，队列编辑结果会保留。"));
    showModal("播放模式", content);
  }

  function showMusicQueueDialog() {
    const content = element("div", "music-queue-editor");
    content.dataset.currentId = state.musicTrack.id || "";
    const byId = new Map(musicLibraryTracks().map(track => [track.id, track]));
    const sections = musicQueueSections(state.musicQueueIds, state.musicTrack.id);
    const refresh = () => { renderMusic(); showMusicQueueDialog(); };
    const remove = id => {
      const index = state.musicQueueIds.indexOf(id);
      if (index >= 0) removeMusicQueueIndex(index);
      refresh();
    };
    const move = (from, to) => {
      state.musicQueueIds = musicQueueMoveUpcoming(state.musicQueueIds, state.musicTrack.id, from, to);
      refresh();
    };

    if (sections.currentId && byId.has(sections.currentId)) {
      const track = byId.get(sections.currentId);
      const section = element("section", "music-queue-current-section");
      section.append(element("h3", "music-queue-section-label", "正在播放"));
      const row = element("div", "music-queue-current");
      const copy = element("span", "music-queue-current-copy");
      copy.append(element("strong", "", track.title), element("small", "", track.artist));
      const status = element("span", "music-queue-current-status");
      const mark = element("span", "music-queue-playing-mark");
      mark.setAttribute("aria-hidden", "true");
      mark.append(element("i"), element("i"), element("i"));
      status.append(mark, element("small", "", state.musicPlaying ? "正在播放" : "已暂停"));
      row.append(buildMusicTrackCover(track), copy, status, buildMusicRowMenu(track, [
        { label: "从队列移除", action: () => remove(track.id) },
      ]));
      const meter = element("div", "music-queue-current-meter");
      meter.setAttribute("role", "progressbar");
      meter.setAttribute("aria-label", "当前歌曲播放进度");
      meter.append(element("span", "music-queue-current-meter-fill"));
      const times = element("div", "music-queue-current-times");
      times.append(element("span", "music-queue-current-position", "0:00"), element("span", "music-queue-current-duration", track.duration));
      section.append(row, meter, times);
      content.append(section);
    }

    const upcomingSection = element("section", "music-queue-upcoming-section");
    const heading = element("div", "music-queue-section-heading");
    heading.append(element("h3", "", `接下来播放 · ${sections.upcomingIds.length} 首`));
    const clear = element("button", "music-text-button", "清空待播");
    clear.type = "button";
    clear.disabled = state.musicQueueIds.length < 2;
    clear.setAttribute("aria-label", "清空待播并保留当前曲");
    clear.addEventListener("click", () => {
      state.musicQueueIds = musicQueueClearUpcoming(state.musicQueueIds, state.musicTrack.id);
      refresh();
    });
    heading.append(clear);
    upcomingSection.append(heading);
    const upcomingList = element("div", "music-song-list music-queue-list music-reorder-list");
    sections.upcomingIds.forEach((id, index) => {
      const track = byId.get(id);
      if (!track) return;
      const row = element("div", "music-song-row-wrap music-queue-row");
      row.append(buildMusicSongRow(track, track.artist, null, () => {
        playMusicTrack(track, true);
        showMusicQueueDialog();
      }));
      row.append(buildMusicRowMenu(track, [
        { label: "上移", disabled: index === 0, action: () => move(index, index - 1) },
        { label: "下移", disabled: index === sections.upcomingIds.length - 1, action: () => move(index, index + 1) },
        { label: "从队列移除", action: () => remove(id) },
      ]));
      attachMusicReorder(row, upcomingList, upcomingList, move);
      upcomingList.append(row);
    });
    upcomingSection.append(upcomingList);
    if (!sections.upcomingIds.length) upcomingSection.append(element("p", "music-queue-empty", sections.currentId ? "当前歌曲之后没有待播歌曲。" : "队列已清空，从歌曲页选择一首即可重新播放。"));
    if (sections.upcomingIds.length > 1) upcomingSection.append(element("p", "music-sort-hint", "长按歌曲拖动排序，更多操作在「···」中"));
    if (state.musicPlayMode === "shuffle") upcomingSection.append(element("p", "music-queue-mode-note", "随机模式已打乱待播顺序，仍可继续拖动调整。"));
    content.append(upcomingSection);

    if (sections.playedIds.length) {
      const playedSection = element("section", "music-queue-played-section");
      const toggle = element("button", "music-queue-played-toggle");
      toggle.type = "button";
      toggle.setAttribute("aria-expanded", String(state.musicQueuePlayedOpen));
      toggle.append(element("span", "", `已播放 ${sections.playedIds.length} 首`), element("small", "", state.musicQueuePlayedOpen ? "收起" : "展开"));
      toggle.addEventListener("click", () => {
        state.musicQueuePlayedOpen = !state.musicQueuePlayedOpen;
        showMusicQueueDialog();
      });
      const list = element("div", "music-song-list music-queue-list music-queue-played-list");
      list.hidden = !state.musicQueuePlayedOpen;
      sections.playedIds.forEach(id => {
        const track = byId.get(id);
        if (!track) return;
        const row = element("div", "music-song-row-wrap music-queue-row");
        row.append(buildMusicSongRow(track, track.artist, null, () => {
          playMusicTrack(track, true);
          showMusicQueueDialog();
        }));
        row.append(buildMusicRowMenu(track, [{ label: "从队列移除", action: () => remove(id) }]));
        list.append(row);
      });
      playedSection.append(toggle, list);
      content.append(playedSection);
    }
    showModal("播放队列", content, "music-queue-sheet");
    renderMusicProgress();
  }

  function removeMusicQueueIndex(index) {
    const removedId = state.musicQueueIds[index];
    state.musicQueueIds = musicQueueRemove(state.musicQueueIds, index);
    if (removedId !== state.musicTrack.id) return;
    const nextId = state.musicQueueIds[Math.min(index, state.musicQueueIds.length - 1)];
    const next = musicLibraryTracks().find(track => track.id === nextId);
    stopMusicAudio();
    if (next) playMusicTrack(next, true);
    else renderMusic();
  }

  function musicTrackActions(track) {
    const imported = Boolean(track.sourceFile);
    return [
      { label: "添加到歌单", action: () => showMusicPlaylistPicker(track.id) },
      { label: "编辑歌曲信息", disabled: !imported, action: () => showMusicEditDialog(track) },
      { label: "查看源文件夹", disabled: !imported, action: () => showMusicSourceInfo(track) },
      { label: "从曲库删除", disabled: !imported, action: () => showMusicDeleteDialog(track) },
    ];
  }

  function showMusicTrackActions(track) {
    const content = element("div", "music-manage-actions");
    content.append(element("p", "modal-copy", track.title));
    musicTrackActions(track).forEach(item => {
      const button = element("button", `secondary-button${item.label === "从曲库删除" ? " danger-button" : ""}`, item.label);
      button.type = "button";
      button.disabled = Boolean(item.disabled);
      button.addEventListener("click", item.action);
      content.append(button);
    });
    showModal("歌曲管理", content);
  }

  function showMusicSourceInfo(track) {
    if (!track.sourceFile) return;
    const content = element("div", "music-source-info");
    content.append(element("p", "modal-copy", track.sourcePath || "本次导入没有记录可显示的相对目录。"),
      element("p", "modal-copy", "浏览器原型不能打开系统文件管理器，也不能删除源文件。可在系统文件管理器中按此相对路径查找；源文件与本次导入的内存副本互不影响。"));
    const copy = element("button", "secondary-button", "复制路径");
    copy.disabled = !track.sourcePath;
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(track.sourcePath);
        toast("源文件夹相对路径已复制");
      } catch { toast("浏览器未允许复制，请手动选择路径文本。"); }
    });
    const close = element("button", "primary-button", "关闭");
    close.addEventListener("click", closeModal);
    const actions = element("div", "modal-actions");
    actions.append(copy, close);
    content.append(actions);
    showModal("源文件夹", content);
  }

  function deleteMusicTrack(track) {
    const wasCurrent = state.musicTrack?.id === track.id || musicAudioTrackId === track.id;
    if (wasCurrent) stopMusicAudio();
    const remainingQueue = musicQueueRemoveTrack(state.musicQueueIds, track.id);
    const removed = musicLibraryRemove(track.id, state.musicImportedTracks, state.musicListens, state.musicPlaylists);
    state.musicImportedTracks = removed.tracks;
    state.musicListens = removed.listens;
    state.musicPlaylists = removed.playlists;
    state.musicQueueIds = remainingQueue.filter(id => musicLibraryTracks().some(item => item.id === id));
    if (track.coverUrl) URL.revokeObjectURL(track.coverUrl);
    if (wasCurrent) {
      const next = state.musicQueueIds.map(id => musicLibraryTracks().find(item => item.id === id)).find(Boolean) || musicLibraryTracks()[0] || null;
      state.musicTrack = next ? { id: next.id, title: next.title, artist: next.artist, duration: next.duration } : null;
      state.musicPlaying = false;
      state.musicPlayerOpen = false;
    }
    closeModal();
    renderMusicLibrary();
    renderMusic();
    toast("已从本次内存曲库删除；本机源文件未改变，下次扫描仍可重新导入。");
  }

  function showMusicDeleteDialog(track) {
    if (!track.sourceFile) return;
    const content = element("div", "music-delete-form");
    content.append(element("p", "modal-copy", "将删除本次导入的音频、封面、相关歌单、播放队列和收听记录。此操作无法撤销。"));
    if (track.sourcePath) content.append(element("p", "music-source-path", `源目录：${track.sourcePath}`));
    const sourceOption = element("label", "music-delete-source-option");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.disabled = true;
    sourceOption.append(checkbox, element("span", "", "同时删除音乐源文件（浏览器原型不可用）"));
    content.append(sourceOption, element("p", "modal-copy", "本次只清理内存曲库，不修改本机源文件。Android 可在目录授权后选择同时删除 audio.m4s 和 cover.jpg。"));
    const cancel = element("button", "secondary-button", "取消");
    cancel.addEventListener("click", closeModal);
    const confirm = element("button", "secondary-button danger-button", "从曲库删除");
    confirm.addEventListener("click", () => deleteMusicTrack(track));
    const actions = element("div", "modal-actions");
    actions.append(cancel, confirm);
    content.append(actions);
    showModal(`从曲库删除「${track.title}」？`, content);
  }

  function showMusicEditDialog(track = currentMusicTrack()) {
    if (!track.sourceFile) { toast("示例歌曲不可编辑，请先导入本机音频。"); return; }
    const content = element("div", "music-edit-form");
    const title = element("input");
    title.value = track.title;
    title.maxLength = 80;
    title.setAttribute("aria-label", "歌名");
    const artist = element("input");
    artist.value = track.artist;
    artist.maxLength = 80;
    artist.setAttribute("aria-label", "歌手");
    const coverStatus = element("small", "", "保留当前封面");
    const cover = element("button", "secondary-button", "更换本地封面");
    cover.type = "button";
    cover.addEventListener("click", () => {
      musicCoverDraft = { file: null, previewUrl: "", status: coverStatus };
      $("music-cover-input").click();
    });
    const error = element("p", "field-error");
    error.hidden = true;
    const save = element("button", "primary-button", "保存修改");
    save.addEventListener("click", () => {
      if (!title.value.trim()) { error.textContent = "请输入歌名"; error.hidden = false; return; }
      const oldCover = track.coverUrl;
      const newCover = musicCoverDraft?.previewUrl || oldCover;
      state.musicImportedTracks = state.musicImportedTracks.map(item => item.id === track.id
        ? { ...item, title: title.value.trim(), artist: artist.value.trim() || "未知歌手", coverUrl: newCover } : item);
      if (musicCoverDraft?.previewUrl && oldCover && oldCover !== newCover) URL.revokeObjectURL(oldCover);
      musicCoverDraft = null;
      if (state.musicTrack?.id === track.id) state.musicTrack = { ...state.musicTrack, title: title.value.trim(), artist: artist.value.trim() || "未知歌手" };
      closeModal();
      renderMusicLibrary();
      renderMusic();
      toast("歌曲信息已保存");
    });
    content.append(title, artist, cover, coverStatus, error, save);
    showModal("编辑歌曲信息", content);
  }

  function musicClockText(seconds) {
    const safe = Math.max(0, Math.round(Number(seconds) || 0));
    return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
  }

  function musicImportFileSize(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return bytes > 0 ? `${Math.ceil(bytes / 1024)} KB` : "大小未知";
  }

  function probeMusicFile(file) {
    return new Promise((resolve, reject) => {
      const audio = document.createElement("audio");
      const url = URL.createObjectURL(file);
      let settled = false;
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        audio.removeAttribute("src");
        audio.load();
        URL.revokeObjectURL(url);
        callback(value);
      };
      const timeout = setTimeout(() => finish(reject, new Error("读取音频信息超时")), 12000);
      audio.preload = "metadata";
      audio.addEventListener("loadedmetadata", () => finish(resolve, Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0), { once: true });
      audio.addEventListener("error", () => finish(reject, new Error("浏览器暂时无法识别这段音频")), { once: true });
      audio.src = url;
      audio.load();
    });
  }

  async function readMusicDirectory(handle) {
    const entries = [];
    const allowed = new Set(["entry.json", "cover.jpg", "audio.m4s"]);
    const visit = async (directory, path, depth) => {
      for await (const child of directory.values()) {
        const childPath = `${path}/${child.name}`;
        if (child.kind === "file") {
          if (allowed.has(child.name)) entries.push({ file: await child.getFile(), path: childPath });
        } else if (depth < BILIBILI_MUSIC_CACHE_DEPTH + 1) await visit(child, childPath, depth + 1);
      }
    };
    await visit(handle, handle.name, 0);
    return entries;
  }

  async function prepareMusicEntries(entries, directoryLabel = "") {
    const roots = bilibiliMusicCacheRoots(entries.map(item => item.path));
    const importedCids = importedBilibiliMusicCids(state.musicImportedTracks);
    const candidates = [];
    let skipped = 0;
    for (const root of roots) {
      const rootName = root.split("/").at(-1);
      const directoryCid = bilibiliMusicCacheCid(rootName);
      if (directoryCid > 0 && importedCids.has(directoryCid)) { skipped += 1; continue; }
      const entryFile = entries.find(item => item.path === `${root}/entry.json`)?.file;
      const entryText = entryFile ? await entryFile.text().catch(() => null) : null;
      const metadata = parseBilibiliMusicEntry(entryText, rootName);
      const cid = bilibiliMusicSourceCid(metadata, rootName);
      if (cid > 0 && importedCids.has(cid)) { skipped += 1; continue; }
      const coverFile = entries.find(item => item.path === `${root}/cover.jpg`)?.file || null;
      const audioEntries = entries.filter(item => {
        if (!item.path.startsWith(`${root}/`) || !item.path.endsWith("/audio.m4s")) return false;
        return item.path.slice(root.length + 1).split("/").length === 2;
      }).sort((left, right) => left.path.localeCompare(right.path, "zh-CN"));
      const directories = [...new Set(audioEntries.map(item => item.path.slice(root.length + 1).split("/")[0]))].sort();
      for (const item of audioEntries) {
        const directoryName = item.path.slice(root.length + 1).split("/")[0];
        let seconds = 0;
        let error = !metadata.completed ? "缓存尚未下载完成" : item.file.size <= 0 ? "音频文件为空" : "";
        if (!error) {
          try { seconds = await probeMusicFile(item.file); }
          catch { error = "浏览器暂时无法识别这段音频"; }
        }
        seconds = seconds || metadata.referenceSeconds;
        if (!error && seconds <= 0) error = "无法读取音频时长";
        candidates.push({ sourceId: `${root}/${directoryName}`, directoryName,
          title: bilibiliMusicCandidateTitle(metadata, directoryName, directories.length), artist: metadata.artist,
          durationSeconds: seconds, fileBytes: item.file.size, hasCover: Boolean(coverFile), error,
          selected: !error, audioFile: item.file, coverFile, sourceCid: cid, sourceBvid: metadata.bvid });
      }
    }
    state.musicImportDraft = { candidates, skipped, directoryLabel };
    showMusicImportDialog();
  }

  async function prepareMusicImport(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const allowed = new Set(["entry.json", "cover.jpg", "audio.m4s"]);
    const entries = files.filter(file => allowed.has(file.name))
      .map(file => ({ file, path: file.webkitRelativePath || file.name }));
    await prepareMusicEntries(entries);
  }

  function showMusicSourceDialog() {
    const supported = typeof window.showDirectoryPicker === "function";
    const content = element("div", "music-import-dialog");
    content.append(
      element("p", "modal-copy", "1. 每次可整个复制 B 站 download 文件夹到同一个共享目录，不用逐个寻找新视频；浏览器原型可选择对应的本机目录。也支持多个并列 c_数字 缓存和 av号/c_数字 结构。"),
      element("p", "modal-copy", "已导入缓存自动跳过，写入前再按 SHA-256 去重。目录句柄和音频只驻留内存，刷新全部清空，不代表 Android 持久授权。"));
    const bind = element("button", "primary-button", supported ? "选择并记住（仅当前页面）" : "选择目录");
    const once = element("button", "secondary-button", "仅本次选择");
    const cancel = element("button", "secondary-button", "取消");
    bind.addEventListener("click", () => pickMusicDirectory(supported));
    once.addEventListener("click", () => pickMusicDirectory(false));
    cancel.addEventListener("click", closeModal);
    const actions = element("div", "modal-actions music-source-actions");
    actions.append(bind);
    if (supported) actions.append(once);
    actions.append(cancel);
    content.append(actions);
    showModal("手动复制，自动去重", content);
  }

  async function scanMusicDirectoryHandle(handle, remembered) {
    if (handle.queryPermission && await handle.queryPermission({ mode: "read" }) !== "granted") {
      if (await handle.requestPermission({ mode: "read" }) !== "granted") throw new Error("未获得目录读取权限。");
    }
    const entries = await readMusicDirectory(handle);
    await prepareMusicEntries(entries, remembered ? `内存目录：${handle.name}` : "");
  }

  async function pickMusicDirectory(remember) {
    state.musicImportDraft = null;
    closeModal();
    try {
      if (!remember || typeof window.showDirectoryPicker !== "function") {
        $("music-directory-input").value = "";
        $("music-directory-input").click();
        return;
      }
      const handle = await window.showDirectoryPicker({ mode: "read" });
      if (remember) state.musicDirectoryHandle = handle;
      await scanMusicDirectoryHandle(handle, remember);
    } catch (error) {
      if (error?.name !== "AbortError") toast(error.message || "无法读取所选目录。");
    }
  }

  function showMusicImportDialog() {
    const draft = state.musicImportDraft;
    if (!draft) return;
    const content = element("div", "music-import-dialog");
    content.append(element("p", "modal-copy", "只导入 audio.m4s 和本地 cover.jpg；不会读取视频、弹幕或远程资源。导入内容仅驻留内存，刷新后清空。"));
    const directoryRow = element("div", "music-import-directory");
    directoryRow.append(element("span", "", draft.directoryLabel || "本次选择的目录不会记住"));
    const reselect = element("button", "music-text-button", draft.directoryLabel ? "更换" : "重选");
    reselect.addEventListener("click", () => pickMusicDirectory(Boolean(draft.directoryLabel)));
    directoryRow.append(reselect);
    const directoryButtons = [reselect];
    if (draft.directoryLabel) {
      const unbind = element("button", "music-text-button", "解绑");
      unbind.addEventListener("click", () => {
        state.musicDirectoryHandle = null;
        state.musicImportDraft = null;
        closeModal();
        toast("已解除内存目录绑定；刷新也会清空，不影响已导入内容。");
      });
      directoryRow.append(unbind);
      directoryButtons.push(unbind);
    }
    content.append(directoryRow);
    if (draft.skipped) content.append(element("p", "music-import-skipped", `已自动跳过 ${draft.skipped} 个已导入缓存；写入前仍会校验音频 SHA-256。`));
    const list = element("div", "music-import-list");
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    const confirm = element("button", "primary-button");
    const selected = () => draft.candidates.filter(item => item.selected && !item.error);
    const update = () => {
      confirm.disabled = !selected().length;
      confirm.textContent = `导入 ${selected().length} 首`;
    };
    if (!draft.candidates.length) list.append(element("p", "music-import-empty", draft.skipped
      ? "没有可导入的新音频，所选目录中的缓存均已在内存曲库中。"
      : "没有可导入的新音频，请确认整个 download 或 c_数字 缓存文件夹已复制到所选目录。"));
    draft.candidates.forEach(candidate => {
      const card = element("section", "music-import-item");
      const heading = element("label", "music-import-check");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = candidate.selected;
      checkbox.disabled = Boolean(candidate.error);
      checkbox.addEventListener("change", () => { candidate.selected = checkbox.checked; update(); });
      const summary = element("span", "");
      summary.append(element("strong", "", `目录 ${candidate.directoryName} · ${musicClockText(candidate.durationSeconds)}`),
        element("small", "", `${musicImportFileSize(candidate.fileBytes)}${candidate.hasCover ? " · 含本地封面" : ""}`));
      heading.append(checkbox, summary);
      card.append(heading);
      if (candidate.error) card.append(element("p", "music-import-error", candidate.error));
      else {
        const title = element("label", "field", "歌名");
        const titleInput = document.createElement("input");
        titleInput.value = candidate.title;
        titleInput.maxLength = 80;
        titleInput.addEventListener("input", () => { candidate.title = titleInput.value; });
        title.append(titleInput);
        const artist = element("label", "field", "歌手");
        const artistInput = document.createElement("input");
        artistInput.value = candidate.artist;
        artistInput.maxLength = 80;
        artistInput.placeholder = "未知歌手";
        artistInput.addEventListener("input", () => { candidate.artist = artistInput.value; });
        artist.append(artistInput);
        card.append(title, artist);
      }
      list.append(card);
    });
    cancel.addEventListener("click", () => { state.musicImportDraft = null; closeModal(); });
    confirm.addEventListener("click", async () => {
      confirm.disabled = true;
      cancel.disabled = true;
      directoryButtons.forEach(button => { button.disabled = true; });
      confirm.textContent = "正在导入…";
      try {
        const result = await importMusicCandidates(selected());
        state.musicImportDraft = null;
        closeModal();
        renderMusicLibrary();
        chooseMusicTab("songs");
        let message = `已导入 ${result.imported} 首到内存曲库`;
        if (result.duplicates) message += `，跳过 ${result.duplicates} 首重复音频`;
        if (result.failures.length) message += `；${result.failures[0]}`;
        toast(`${message}。刷新后清空，可在歌曲页播放已导入音频。`);
      } catch (error) {
        toast(error.message || "导入未完成，请重试。");
        cancel.disabled = false;
        directoryButtons.forEach(button => { button.disabled = false; });
        update();
      }
    });
    actions.append(cancel, confirm);
    content.append(list, actions);
    update();
    showModal("导入 B 站音频", content);
  }

  async function musicFileHash(file) {
    if (!window.crypto?.subtle) throw new Error("当前浏览器无法校验音频内容，未导入文件。");
    const digest = await window.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  async function importMusicCandidates(candidates) {
    const result = { imported: 0, duplicates: 0, failures: [] };
    for (const candidate of candidates) {
      const title = candidate.title.trim();
      const artist = candidate.artist.trim() || "未知歌手";
      if (!title || title.length > 80) { result.failures.push(`${candidate.directoryName}：歌名须为 1–80 个字符`); continue; }
      if (artist.length > 80) { result.failures.push(`${candidate.directoryName}：歌手不可超过 80 个字符`); continue; }
      try {
        const contentHash = await musicFileHash(candidate.audioFile);
        if (state.musicImportedTracks.some(track => track.contentHash === contentHash)) { result.duplicates += 1; continue; }
        const id = `music-import-${Date.now()}-${state.nextMusicTrackId++}`;
        state.musicImportedTracks.push({ id, title, artist, seconds: candidate.durationSeconds,
          duration: musicClockText(candidate.durationSeconds), tone: `tone-${["one", "two", "three", "four", "five", "six"][result.imported % 6]}`,
          art: "cover-wave", coverUrl: candidate.coverFile ? URL.createObjectURL(candidate.coverFile) : "", contentHash,
          sourceFile: candidate.audioFile, sourceCid: candidate.sourceCid, sourceBvid: candidate.sourceBvid, sourcePath: candidate.sourceId });
        result.imported += 1;
      } catch (error) {
        result.failures.push(`${candidate.directoryName}：${error.message || "导入失败"}`);
      }
    }
    return result;
  }

  function currentFocusItem() {
    return state.focusItems.find(item => item.id === state.selectedFocusItem);
  }

  function numberLabel(value) { return Number(value.toFixed(2)); }

  function itemDescription(item) {
    return `${TIMING_NAMES[item.timerMode]} · ${item.timerMode === "countup" ? "目标 " : ""}${item.durationMinutes} 分钟`;
  }

  function renderFocusItem() {
    const item = currentFocusItem();
    $("focus-item-name").textContent = item.title;
    $("focus-item-description").textContent = `${item.category} · ${itemDescription(item)}`;
    renderProjectList();
  }

  function resetTimer() {
    timer.reset();
    state.activeFocus = null;
  }

  function applyFocusItem(item) {
    state.selectedFocusItem = item.id;
    timer.configureFocus(item);
    state.activeFocus = null;
    renderFocusItem();
    renderTimer();
  }

  function renderTimer() {
    const isCountup = timer.mode === "focus" && timer.timerMode === "countup";
    const seconds = isCountup ? timer.elapsedSeconds : timer.remainingSeconds;
    $("timer-time").textContent = formatTime(seconds);
    $("timer-time").setAttribute("aria-label", isCountup ? "已专注时间" : "剩余时间");
    const circumference = 2 * Math.PI * UI.ringRadius;
    const tickCircumference = 2 * Math.PI * UI.tickRadius;
    const progress = Math.min(1, timer.elapsedMs / timer.totalMs);
    const visible = isCountup ? progress : 1 - progress;
    $("ring-progress").style.strokeDasharray = circumference;
    $("ring-progress").style.strokeDashoffset = circumference * (1 - visible);
    $("ring-lit-arc").style.strokeDasharray = tickCircumference;
    $("ring-lit-arc").style.strokeDashoffset = tickCircumference * (1 - visible);
    $("ring-head").style.transform = `rotate(${visible * UI.fullCircle}deg)`;
    const phase = timer.completed ? "completed" : timer.running ? "running" : timer.hasProgress ? "paused" : "idle";
    if ($("timer-area").dataset.state !== phase) $("timer-area").dataset.state = phase;
    $("timer-phase").textContent = timer.completed ? "这一段，已记录" : timer.mode !== "focus" ? MODE_NAMES[timer.mode]
      : isCountup && timer.targetReached ? "目标已达成，继续也很好" : timer.running ? "正在专注，不负当下" : "把节奏，交还给自己";
    const remainingMs = Math.max(0, timer.totalMs - timer.elapsedMs);
    const minuteMs = LIMITS.secondsPerMinute * LIMITS.millisecondsPerSecond;
    $("timer-caption").textContent = timer.completed ? (timer.mode === "focus" ? "时长已保存" : "休息好了，再开始下一段")
      : !timer.running && !timer.hasProgress ? (isCountup ? `从零累加 · ${currentFocusItem().durationMinutes} 分钟目标后继续` : timer.mode === "focus" ? "到时自动完成并记录" : "休息不计入专注统计")
      : !timer.running ? "已暂停 · 暂停时间不计入"
      : isCountup ? (timer.targetReached ? "完成后点「结束并记录」" : `还差 ${Math.ceil(remainingMs / minuteMs)} 分钟达到目标`)
      : `预计 ${clockLabel(new Date(Date.now() + remainingMs))} 结束`;
    $("timer-heading").textContent = timer.mode === "focus" ? "专注计时" : MODE_NAMES[timer.mode];
    if ($("page-timer").dataset.dial !== timer.mode) $("page-timer").dataset.dial = timer.mode;
    $("timer-toggle-icon").setAttribute("href", timer.running ? "#i-pause" : "#i-play");
    $("timer-toggle-label").textContent = timer.running ? "暂停计时" : timer.completed ? "再来一段" : timer.hasProgress ? "继续计时" : `开始${MODE_NAMES[timer.mode]}`;
    $("timer-finish").hidden = !isCountup || timer.completed || !timer.hasProgress;
    $("timer-finish").disabled = timer.elapsedSeconds < 1;
    $("focus-config-summary").hidden = timer.mode === "focus";
    $("focus-config-summary").textContent = `${MODE_NAMES[timer.mode]} · ${timer.durations[timer.mode]} 分钟，不计入专注统计`;
    document.querySelectorAll("[data-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === timer.mode)));
    document.querySelectorAll("[data-timing-mode]").forEach(button => {
      const selected = button.dataset.timingMode === timer.timerMode;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    if (state.overviewDay !== localDateKey(new Date())) {
      renderFocusOverview();
      if (!$("page-statistics").hidden) renderAllTimeSummary();
    }
    renderHomeTimerStatus();
  }

  function renderFocusOverview() {
    const now = new Date();
    const records = selectFocusRecords(state.records, { period: "day", anchor: now });
    const summary = focusSummary(records);
    $("focus-minutes").textContent = numberLabel(summary.minutes);
    $("focus-sessions").textContent = summary.count;
    state.overviewDay = localDateKey(now);
    $("focus-date").textContent = `${now.getMonth() + 1}月${now.getDate()}日 ${now.toLocaleDateString("zh-CN", { weekday: "short" })}`;
    renderTodayRibbon(records, now);
  }

  function renderTodayRibbon(records, now) {
    const { start, end } = periodRange("day", now);
    const dayStart = start.getTime();
    const dayMs = end.getTime() - dayStart;
    const spans = focusSpans(records, start, end);
    const marks = spans.map(([from, to], index) => {
      const mark = element("i");
      mark.style.setProperty("--i", index);
      mark.style.left = `${(from - dayStart) / dayMs * 100}%`;
      mark.style.width = `${(to - from) / dayMs * 100}%`;
      return mark;
    });
    const extras = spans.length ? [] : [element("span", "today-empty", "今天还空着，从一个项目开始")];
    $("today-ribbon").replaceChildren(...marks, ...extras, element("b", "today-now"));
    $("today-ribbon").setAttribute("aria-label", spans.length
      ? `今天的专注时段：${spans.map(([from, to]) => `${clockLabel(new Date(from))} 至 ${clockLabel(new Date(to))}`).join("，")}`
      : "今天还没有专注记录");
    updateTodayNow(now);
  }

  function updateTodayNow(now = new Date()) {
    if (localDateKey(now) !== state.overviewDay && state.overviewDay) return renderFocusOverview();
    const { start, end } = periodRange("day", now);
    $("today-ribbon").style.setProperty("--now", `${(now - start) / (end - start) * 100}%`);
  }

  function sessionTime() {
    return Date.parse(state.activeFocus.startedAt) + performance.now() - state.activeFocus.startedMonotonic;
  }

  function startTimer() {
    if (timer.mode === "focus") {
      const item = currentFocusItem();
      if (!state.activeFocus) {
        state.activeFocus = { focusItemId: item.id, focusItemTitle: item.title, category: item.category, timerMode: item.timerMode,
          targetMinutes: item.durationMinutes, startedAt: new Date().toISOString(), startedMonotonic: performance.now(),
          segments: [], segmentStart: null, targetNotified: false };
      }
      state.activeFocus.segmentStart = sessionTime();
      state.activeFocus.expectedEndAt = state.activeFocus.segmentStart + timer.remainingMs;
    }
    timer.start();
  }

  function closeActiveSegment(endedAt) {
    const session = state.activeFocus;
    if (session.segmentStart !== null && endedAt > session.segmentStart) {
      session.segments.push({ startedAt: new Date(session.segmentStart).toISOString(), endedAt: new Date(endedAt).toISOString() });
    }
    session.segmentStart = null;
  }

  function pauseTimer() {
    if (timer.mode === "focus") closeActiveSegment(timer.timerMode === "countup" ? sessionTime() : Math.min(sessionTime(), state.activeFocus.expectedEndAt));
    timer.pause();
  }

  function saveFocusCompletion(completion, endedAt) {
    const session = state.activeFocus;
    const durationSeconds = Math.round(completion.minutes * LIMITS.secondsPerMinute);
    const { focusItemId, focusItemTitle, category, timerMode, targetMinutes, startedAt, segments } = session;
    const record = { id: `session-${state.nextRecordId++}`, focusItemId, focusItemTitle, category, timerMode,
      targetMinutes, startedAt, endedAt: new Date(endedAt).toISOString(), segments,
      durationSeconds, durationMinutes: durationSeconds / LIMITS.secondsPerMinute, source: "session" };
    state.records.push(record);
    state.activeFocus = null;
    renderFocusOverview();
    renderProjectList();
    if (!$("page-statistics").hidden) renderStatistics();
    state.pendingProgressPrompts.push(record.id);
    queueMicrotask(pumpProgressPrompts);
  }

  function finishCountup() {
    if (timer.mode !== "focus" || timer.timerMode !== "countup" || timer.completed || !state.activeFocus) return;
    const wasRunning = timer.running;
    const endedAt = sessionTime();
    const completion = timer.finish();
    if (!completion) return toast("至少专注 1 秒后再记录。");
    if (wasRunning) closeActiveSegment(endedAt);
    saveFocusCompletion(completion, endedAt);
    renderTimer();
    toast("本次正计时已记录，暂停时间不计入专注。");
  }

  function tickTimer() {
    const completion = timer.tick();
    if (completion) {
      if (completion.mode === "focus") {
        closeActiveSegment(state.activeFocus.expectedEndAt);
        saveFocusCompletion(completion, state.activeFocus.expectedEndAt);
      }
      toast(`${MODE_NAMES[completion.mode]}结束。${completion.mode === "focus" ? "这一段已记录，休息一下吧。" : "准备好后，再开始下一段专注。"}`);
    }
    if (timer.mode === "focus" && timer.targetReached && state.activeFocus && !state.activeFocus.targetNotified) {
      state.activeFocus.targetNotified = true;
      toast("目标已达成！计时将继续，完成后点击「结束并记录」。");
    }
    renderTimer();
  }

  function guardedTimerChange(action, message, onCancel = null) {
    tickTimer();
    if (!timer.completed && timer.hasProgress) {
      const advice = timer.mode === "focus" && timer.timerMode === "countup"
        ? "如需保留本次正计时，请先取消，再点击「结束并记录」。"
        : timer.mode === "focus" ? "未完成的倒计时不会计入统计。" : "休息不计入专注统计。";
      confirmAction("放弃当前这段计时？", `${message} ${advice} 确认后会放弃未保存的进度。`, action, "放弃并继续", onCancel);
    } else action();
  }

  function field(form, label, name, value, options = {}) {
    const wrapper = element("label", "field", label);
    const input = element(options.choices ? "select" : options.multiline ? "textarea" : "input");
    input.name = name;
    if (options.choices) options.choices.forEach(choice => {
      const option = element("option", "", choice);
      option.value = choice;
      input.append(option);
    });
    else {
      if (options.multiline) input.rows = 5;
      else input.type = options.type || "text";
      if (options.min !== undefined) input.min = options.min;
      if (options.max !== undefined) input.max = options.max;
      if (options.maxLength) input.maxLength = options.maxLength;
      if (input.type === "number") input.step = "1";
    }
    input.required = true;
    input.value = value;
    wrapper.append(input);
    form.append(wrapper);
    return input;
  }

  function latestRecordProgress(recordId) {
    return state.progressEntries.filter(entry => entry.recordId === recordId).at(-1) || null;
  }

  function currentProjectProgress(focusItemId) {
    const entered = state.progressEntries.filter(entry => entry.focusItemId === focusItemId && !entry.sample);
    return latestProjectProgress(entered.length ? entered : state.progressEntries, focusItemId);
  }

  function progressHistory(focusItemId) {
    return state.progressEntries.filter(entry => entry.focusItemId === focusItemId).reverse()
      .sort((left, right) => Date.parse(right.recordEndedAt) - Date.parse(left.recordEndedAt) || Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
  }

  function localTimestamp(value) {
    const date = new Date(value);
    return `${localDateKey(date)} ${date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
  }

  function renderHomeTimerStatus() {
    $("resume-session").hidden = timer.completed || (!timer.running && !timer.hasProgress);
    const title = `${timer.running ? "正在" : "继续"}${MODE_NAMES[timer.mode]} · ${currentFocusItem().title}`;
    const caption = `${timer.running ? "计时进行中" : "已暂停"} · 点击回到计时页面`;
    if ($("resume-session-title").textContent !== title) $("resume-session-title").textContent = title;
    if ($("resume-session-caption").textContent !== caption) $("resume-session-caption").textContent = caption;
  }

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function morphTo(direction, update, source = null) {
    if (!document.startViewTransition || reducedMotion() || document.hidden) return update();
    const root = document.documentElement;
    if (source) source.style.viewTransitionName = "focus-project";
    root.classList.add(`vt-${direction}`);
    const transition = document.startViewTransition(() => {
      if (source) source.style.viewTransitionName = "";
      update();
    });
    transition.finished.finally(() => root.classList.remove(`vt-${direction}`));
  }

  function openProject(item, card = null) {
    const open = (source = null) => morphTo("forward", () => {
      if (item.id !== state.selectedFocusItem) applyFocusItem(item);
      navigate("timer");
    }, source);
    if (item.id === state.selectedFocusItem || timer.completed || (!timer.running && !timer.hasProgress)) open(card);
    else guardedTimerChange(() => open(), "切换学习项目会重置当前计时。");
  }

  function renderProjectList() {
    $("project-list").replaceChildren(...state.focusItems.map((item, index) => {
      const records = state.records.filter(record => record.focusItemId === item.id);
      const summary = focusSummary(records);
      const latest = currentProjectProgress(item.id);
      const pending = records.filter(record => record.source === "session" && !latestRecordProgress(record.id));
      const isCurrent = item.id === state.selectedFocusItem;
      const live = isCurrent && timer.mode === "focus" && !timer.completed ? timer.running ? "running" : timer.hasProgress ? "paused" : "" : "";
      const card = element("article", `project-card${isCurrent ? " current" : ""}`);
      card.setAttribute("role", "listitem");
      card.dataset.projectId = item.id;
      const row = element("div", "project-row");
      const main = element("button", "project-main");
      main.setAttribute("aria-label", `进入项目：${item.title}`);
      const described = [];
      const head = element("span", "project-head");
      head.append(element("strong", "project-title", item.title));
      if (isCurrent) {
        const status = element("span", `project-status${live ? ` ${live}` : ""}`, live === "running" ? "计时中" : live === "paused" ? "已暂停" : "接着学");
        status.id = `project-status-${index}`;
        described.push(status.id);
        head.append(status);
      }
      const play = element("span", "project-play");
      play.setAttribute("aria-hidden", "true");
      play.append(icon(live === "running" ? "pause" : "play"));
      const total = summary.minutes >= UI.minutesPerHour ? `${Number((summary.minutes / UI.minutesPerHour).toFixed(1))} 小时` : `${numberLabel(summary.minutes)} 分钟`;
      const meta = element("span", "project-meta");
      meta.append(...[itemDescription(item), `累计 ${total}`, `${summary.count} 次`, ...(pending.length ? [`${pending.length} 条待补写`] : [])]
        .map(text => element("span", "", text)));
      main.append(play, head, meta);
      if (latest?.percent != null) {
        const gauge = element("span", "project-gauge");
        const filled = Math.round(latest.percent / 100 * UI.gaugeTicks);
        const ticks = element("span", "project-gauge-ticks");
        ticks.setAttribute("aria-hidden", "true");
        ticks.append(...Array.from({ length: UI.gaugeTicks }, (_, tick) => element("i", tick < filled ? "on" : "")));
        const value = element("span", "project-gauge-value", `${latest.percent}%`);
        value.id = `project-gauge-${index}`;
        described.push(value.id);
        gauge.append(ticks, value);
        main.append(gauge);
      }
      if (described.length) main.setAttribute("aria-describedby", described.join(" "));
      main.addEventListener("click", () => openProject(item, card));
      const expanded = state.openProjects.has(item.id);
      const expand = element("button", "project-expand");
      expand.id = `project-expand-${index}`;
      expand.setAttribute("aria-label", `展开项目详情：${item.title}`);
      expand.setAttribute("aria-expanded", String(expanded));
      expand.setAttribute("aria-controls", `project-details-${index}`);
      expand.append(icon("arrow"));
      expand.addEventListener("click", () => {
        if (expanded) state.openProjects.delete(item.id);
        else state.openProjects.add(item.id);
        renderProjectList();
        document.getElementById(`project-expand-${index}`).focus({ preventScroll: true });
      });
      row.append(main, expand);
      const details = element("div", "project-details");
      details.id = `project-details-${index}`;
      details.hidden = !expanded;
      const heading = element("div", "project-progress-heading");
      heading.append(element("h3", "", "当前学习进度"), element("span", "sample-tag", latest?.percent != null ? `${latest.percent}%` : "未填写完成度"));
      details.append(heading);
      if (latest?.percent != null) {
        const progress = element("progress", "sr-only");
        progress.max = 100;
        progress.value = latest.percent;
        progress.setAttribute("aria-label", `${item.title}完成度 ${latest.percent}%`);
        details.append(progress);
      }
      details.append(element("p", "project-progress-note", latest?.note || "还没有进度记录。完成一次专注后，记下学到了哪里、接下来做什么。"));
      if (latest) details.append(element("p", "project-progress-meta", `专注结束：${localTimestamp(latest.recordEndedAt)} 更新：${localTimestamp(latest.updatedAt)}`));
      pending.forEach(record => {
        const fill = element("button", "project-pending-button", `补写进度 · ${localTimestamp(record.endedAt)} · ${formatTime(record.durationSeconds)}`);
        fill.dataset.recordId = record.id;
        fill.addEventListener("click", () => progressEditor(record.id));
        details.append(fill);
      });
      const actions = element("div", "project-detail-actions");
      const history = element("button", "text-button", `进度历史（${progressHistory(item.id).length}）`);
      history.addEventListener("click", () => showProgressHistory(item));
      const settings = element("button", "text-button", "项目设置");
      settings.setAttribute("aria-label", `编辑项目：${item.title}`);
      settings.addEventListener("click", () => focusItemEditor(item.id));
      actions.append(history, settings);
      if (latest) {
        const edit = element("button", "text-button", "编辑本次进度");
        edit.addEventListener("click", () => progressEditor(latest.recordId));
        actions.append(edit);
      }
      details.append(actions);
      card.append(row, details);
      return card;
    }));
    renderHomeTimerStatus();
  }

  function showProgressHistory(item) {
    const content = element("div");
    const list = element("ol", "project-history");
    progressHistory(item.id).forEach(entry => {
      const row = element("li", "project-history-entry");
      row.append(element("strong", "", entry.percent == null ? "未填写完成度" : `完成度 ${entry.percent}%`),
        element("p", "project-progress-note", entry.note),
        element("p", "project-history-meta", `${entry.sample ? "示例 · " : ""}专注：${localTimestamp(entry.recordEndedAt)}\n更新：${localTimestamp(entry.updatedAt)}`));
      list.append(row);
    });
    if (!list.children.length) content.append(element("p", "data-note", "尚无进度历史。结束专注后可填写，也可以稍后补写。"));
    content.append(list);
    showModal(`${item.title} · 进度历史`, content);
  }

  function pumpProgressPrompts() {
    if (document.hidden || $("modal").open || $("todo-sheet").open) return;
    while (state.pendingProgressPrompts.length) {
      const id = state.pendingProgressPrompts.shift();
      if (!latestRecordProgress(id)) {
        progressEditor(id, true);
        return;
      }
    }
  }

  function progressEditor(recordId, afterSession = false) {
    const record = state.records.find(entry => entry.id === recordId);
    if (!record) return;
    state.pendingProgressPrompts = state.pendingProgressPrompts.filter(id => id !== recordId);
    const previous = latestRecordProgress(recordId) || currentProjectProgress(record.focusItemId);
    const draft = state.progressDrafts.get(recordId);
    const form = element("form", "progress-form");
    form.dataset.recordId = recordId;
    form.append(element("p", "progress-context", `${record.focusItemTitle}\n${TIMING_NAMES[record.timerMode]} · 有效专注 ${formatTime(record.durationSeconds)}\n专注时长已保存，填写进度不会影响统计。`));
    const validation = element("div", "modal-notice");
    validation.hidden = true;
    validation.setAttribute("role", "alert");
    form.append(validation);
    const note = field(form, "目前学到哪里了？", "note", draft?.note ?? previous?.note ?? "", { multiline: true, maxLength: LIMITS.maxProgressNote });
    note.placeholder = "例如：完成登录接口和参数校验；下一步接入 JWT，并补充测试。";
    const percent = field(form, "项目完成度（0–100%，可选）", "percent", draft?.percent ?? previous?.percent ?? "", { type: "number", min: 0, max: 100 });
    percent.required = false;
    form.append(element("p", "progress-help", "每次保存保留历史版本。补写较早的专注不会覆盖较新一次的当前进度；未保存的草稿仅在本次页面中保留。"));
    form.addEventListener("input", () => {
      validation.hidden = true;
      state.progressDrafts.set(recordId, { note: note.value, percent: percent.value });
    });
    const actions = element("div", "modal-actions");
    const skip = element("button", "secondary-button", "稍后再写");
    skip.type = "button";
    skip.addEventListener("click", closeModal);
    const save = element("button", "primary-button", afterSession ? "保存进度并返回项目" : "保存进度");
    save.type = "submit";
    actions.append(skip, save);
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      let progress;
      try { progress = validateProgress({ note: note.value, percent: percent.value }); }
      catch (error) { validation.textContent = error.message; validation.hidden = false; return; }
      const previousRevision = latestRecordProgress(recordId);
      const updatedAt = Math.max(Date.now(), previousRevision && !previousRevision.sample ? Date.parse(previousRevision.updatedAt) : 0);
      const entry = { ...progress, id: `progress-${state.nextProgressId++}`, recordId, focusItemId: record.focusItemId,
        recordEndedAt: record.endedAt, updatedAt: new Date(updatedAt).toISOString(), sample: false };
      state.progressEntries.push(entry);
      record.progress = { ...progress, updatedAt: entry.updatedAt };
      state.progressDrafts.delete(recordId);
      state.openProjects.add(record.focusItemId);
      renderProjectList();
      if (!$("page-statistics").hidden) renderStatistics();
      closeModal();
      toast("学习进度已保存，历史版本保留。");
    });
    showModal(afterSession ? "这一段，推进了什么？" : "编辑学习进度", form);
    $("modal").classList.toggle("after-finish", afterSession && !$("page-timer").hidden && !reducedMotion());
    state.progressDialogRecord = recordId;
    state.progressReturnHome = afterSession;
  }

  function focusItemEditor(id) {
    const item = state.focusItems.find(entry => entry.id === id);
    if (!item && state.focusItems.length >= LIMITS.maxFocusItems) return toast(`最多支持 ${LIMITS.maxFocusItems} 个专注项。`);
    const form = element("form");
    const validation = element("div", "modal-notice");
    validation.setAttribute("role", "alert");
    validation.hidden = true;
    form.append(validation);
    const titleInput = field(form, "专注项名称", "title", item?.title || "", { maxLength: LIMITS.maxTaskTitle });
    titleInput.parentElement.classList.add("focus-title-field");
    titleInput.placeholder = "例如：Spring Boot 实战";

    // 分类与计时方式用点选按钮，值写进隐藏字段，提交仍走 FormData。
    const choiceGroup = (label, name, value, choices, className, onPick) => {
      form.append(element("p", "focus-field-label", label));
      const hidden = element("input");
      hidden.type = "hidden";
      hidden.name = name;
      hidden.value = value;
      const group = element("div", className);
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", label);
      const sync = () => group.querySelectorAll("button").forEach(button => {
        const selected = button.dataset.choice === hidden.value;
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      choices.forEach(choice => {
        const button = taskButton(choice, className === "segmented" ? "" : "category-choice", () => {
          hidden.value = choice;
          sync();
          onPick?.();
          form.dispatchEvent(new Event("input"));
        });
        button.dataset.choice = choice;
        group.append(button);
      });
      sync();
      form.append(hidden, group);
      return hidden;
    };
    choiceGroup("分类", "category", item?.category || CATEGORIES[0], CATEGORIES, "todo-category-choices");
    const modeInput = choiceGroup("计时方式", "timerMode", TIMING_NAMES[item?.timerMode || "countdown"], Object.values(TIMING_NAMES), "segmented", () => updateHint());
    const hint = element("p", "data-note focus-mode-hint");
    form.append(hint);

    const durationLabel = element("p", "focus-field-label");
    const stepper = element("div", "duration-stepper");
    const durationInput = element("input");
    durationInput.type = "number";
    durationInput.name = "durationMinutes";
    durationInput.min = LIMITS.minTimerMinutes;
    durationInput.max = LIMITS.maxTimerMinutes;
    durationInput.step = "1";
    durationInput.required = true;
    durationInput.inputMode = "numeric";
    durationInput.value = item?.durationMinutes || timer.durations.focus;
    durationInput.setAttribute("aria-label", "时长（分钟）");
    const setDuration = minutes => {
      durationInput.value = Math.min(LIMITS.maxTimerMinutes, Math.max(LIMITS.minTimerMinutes, minutes));
      updateDuration();
      form.dispatchEvent(new Event("input"));
    };
    // 先对齐到 5 的倍数再步进，7 分钟按「+」得到 10 而不是 12。
    const minus = taskButton("−", "stepper-button", () => setDuration(Math.ceil(Number(durationInput.value) / DURATION_STEP - 1) * DURATION_STEP));
    const plus = taskButton("+", "stepper-button", () => setDuration(Math.floor(Number(durationInput.value) / DURATION_STEP + 1) * DURATION_STEP));
    minus.setAttribute("aria-label", `减少 ${DURATION_STEP} 分钟`);
    plus.setAttribute("aria-label", `增加 ${DURATION_STEP} 分钟`);
    const value = element("label", "duration-value");
    value.append(durationInput, element("span", "", "分钟"));
    stepper.append(minus, value, plus);
    const presets = element("div", "todo-category-choices focus-presets");
    DURATION_PRESETS.forEach(minutes => {
      const preset = taskButton(`${minutes} 分钟`, "category-choice", () => setDuration(minutes));
      preset.dataset.minutes = minutes;
      presets.append(preset);
    });
    const updateDuration = () => {
      const minutes = Number(durationInput.value);
      minus.disabled = !(minutes > LIMITS.minTimerMinutes);
      plus.disabled = minutes >= LIMITS.maxTimerMinutes;
      presets.querySelectorAll("button").forEach(button => {
        const selected = Number(button.dataset.minutes) === minutes;
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    };
    durationInput.addEventListener("input", updateDuration);
    updateDuration();
    form.append(durationLabel, stepper, presets);
    function updateHint() {
      const countup = modeInput.value === TIMING_NAMES.countup;
      durationLabel.textContent = countup ? "目标时长" : "倒计时时长";
      hint.textContent = countup ? "从 00:00 累加，达到目标只提醒；点「结束并记录」保存实际时长，暂停不计时。"
        : `到零自动完成并记录，可设 ${LIMITS.minTimerMinutes}–${LIMITS.maxTimerMinutes} 分钟。`;
    }
    updateHint();
    form.addEventListener("input", () => { validation.hidden = true; });
    const actions = element("div", "modal-actions sheet-actions");
    if (item) {
      const remove = element("button", "secondary-button danger-button", "删除专注项");
      remove.type = "button";
      remove.disabled = state.focusItems.length === 1;
      remove.title = remove.disabled ? "至少保留一个专注项" : "删除不会影响已保存的专注记录";
      remove.addEventListener("click", () => confirmAction("删除这个专注项？", `删除「${item.title}」不会影响历史记录。若正在使用此项，当前未保存的计时也会放弃。`, () => {
        state.focusItems = state.focusItems.filter(entry => entry.id !== item.id);
        state.openProjects.delete(item.id);
        if (state.selectedFocusItem === item.id) applyFocusItem(state.focusItems[0]);
        navigate("focus");
        toast("项目已删除，专注记录和进度历史保留。");
      }, "确认删除"));
      actions.append(remove);
    }
    const save = element("button", "primary-button", item ? "保存专注项" : "添加项目");
    save.type = "submit";
    actions.append(save);
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      let validated;
      try {
        validated = validateFocusItem({ ...data, timerMode: data.timerMode === TIMING_NAMES.countup ? "countup" : "countdown" });
      } catch (error) {
        validation.textContent = error.message;
        validation.hidden = false;
        return;
      }
      const saveItem = () => {
        if (item) Object.assign(item, validated);
        else state.focusItems.push({ ...validated, id: `focus-custom-${state.nextFocusItemId++}` });
        if (item?.id === state.selectedFocusItem) applyFocusItem(item);
        renderProjectList();
        if (!item) navigate("focus");
        toast("项目配置已保存，点击项目进入计时。");
      };
      closeModal();
      if (item?.id === state.selectedFocusItem) guardedTimerChange(saveItem, "修改当前项目配置会重置当前计时。", () => showModal("项目设置", form, "focus-item-sheet"));
      else saveItem();
    });
    showModal(item ? "项目设置" : "新建学习项目", form, "focus-item-sheet");
  }

  function timerSettings() {
    const form = element("form");
    form.append(element("div", "modal-notice", "专注时长在各专注项中设置；这里仅配置休息时长。休息不会计入专注统计。"));
    ["short", "long"].forEach(key => field(form, `${MODE_NAMES[key]}（分钟）`, key, timer.durations[key], { type: "number", min: LIMITS.minTimerMinutes, max: LIMITS.maxTimerMinutes }));
    const save = element("button", "primary-button", "保存偏好");
    save.type = "submit";
    form.append(save);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const durations = { ...timer.durations, ...Object.fromEntries(new FormData(form)) };
      const saveDurations = () => {
        timer.setDurations(durations);
        state.activeFocus = null;
        $("preferences-caption").textContent = `短休息 ${timer.durations.short} 分钟 / 长休息 ${timer.durations.long} 分钟`;
        renderTimer();
        toast("休息偏好已用于本次演示。");
      };
      closeModal();
      guardedTimerChange(saveDurations, "保存休息偏好会重置当前计时。", () => showModal("休息偏好", form));
    });
    showModal("休息偏好", form);
  }

  function taskButton(label, className, action) {
    const button = element("button", className, label);
    button.type = "button";
    button.addEventListener("click", action);
    return button;
  }

  /** 小步编辑：空白末行是输入占位；回车或整行按钮连续追加，并保留键盘焦点。 */
  function buildStepEditor(draft, locked, onChange) {
    const wrapper = element("details", "step-editor");
    wrapper.open = draft.stepsOpen ?? draft.steps.length > 0;
    const summary = element("summary", "step-editor-title");
    const hint = element("p", "step-editor-hint", "回车添加，空白不保存");
    const list = element("div", "step-editor-list");
    const addBar = $("todo-step-add-bar");
    const newBlankStep = () => ({ id: `step-new-${state.nextStepId++}`, title: "", done: false });
    if (!locked && !draft.steps.length) draft.steps.push(newBlankStep());
    const addBlankStep = () => {
      if (locked || !FocusModel.canAddTaskStep(draft.steps)) return null;
      draft.steps.push(newBlankStep());
      draw();
      const input = list.lastElementChild?.querySelector("input");
      input?.focus();
      input?.scrollIntoView({ block: "nearest" });
      onChange();
      return input;
    };
    const add = taskButton("", "add-step", addBlankStep);
    const syncControls = () => {
      const filled = FocusModel.filledTaskSteps(draft.steps).length;
      const last = draft.steps[draft.steps.length - 1];
      const trailingBlank = Boolean(last && !last.title.trim());
      const full = draft.steps.length >= LIMITS.maxTaskSteps;
      summary.replaceChildren(element("span", "", "小步"),
        element("span", "step-editor-count", `${filled} / ${LIMITS.maxTaskSteps}`));
      addBar.hidden = locked || !wrapper.open;
      add.disabled = !FocusModel.canAddTaskStep(draft.steps);
      add.textContent = trailingBlank ? "先填写当前步" : full ? `最多 ${LIMITS.maxTaskSteps} 步` : `＋ 添加第 ${draft.steps.length + 1} 步`;
    };
    const draw = () => {
      list.replaceChildren(...draft.steps.map((step, index) => {
        const row = element("div", "step-editor-row");
        row.dataset.stepIndex = String(index);
        const rail = element("span", "step-editor-rail");
        rail.setAttribute("aria-hidden", "true");
        rail.append(element("span", "step-editor-number", String(index + 1)));
        const input = element("input");
        input.type = "text";
        input.value = step.title;
        input.maxLength = LIMITS.maxTaskStepTitle;
        input.enterKeyHint = "next";
        input.placeholder = index === 0 ? "第一步要做什么？（可选）" : `第 ${index + 1} 步，写一个具体动作`;
        input.setAttribute("aria-label", `第 ${index + 1} 步`);
        input.addEventListener("input", () => { step.title = input.value; syncControls(); onChange(); });
        input.addEventListener("keydown", event => {
          if (event.key !== "Enter" || event.isComposing) return;
          event.preventDefault();
          if (!step.title.trim()) return input.focus();
          const next = row.nextElementSibling?.querySelector("input");
          if (next) next.focus();
          else if (!locked) addBlankStep();
        });
        row.append(rail, input);
        if (!locked) {
          const remove = taskButton("×", "step-remove", () => {
            draft.steps.splice(index, 1);
            if (!draft.steps.length) draft.steps.push(newBlankStep());
            draw();
            (list.children[Math.min(index, list.children.length - 1)]?.querySelector("input") || add).focus();
            onChange();
          });
          remove.setAttribute("aria-label", `删掉第 ${index + 1} 步`);
          row.append(remove);
        }
        return row;
      }));
      syncControls();
    };
    wrapper.addEventListener("toggle", () => { draft.stepsOpen = wrapper.open; syncControls(); });
    draw();
    wrapper.append(summary, list);
    if (!locked) {
      wrapper.insertBefore(hint, list);
      addBar.replaceChildren(add);
    } else {
      addBar.replaceChildren();
      wrapper.append(element("p", "data-note", "已完成的步骤仅可改名。需要重做时，请在详情中选择「重新打开」。"));
    }
    return wrapper;
  }

  function closeTaskSheet() {
    $("todo-sheet").close();
    queueMicrotask(pumpProgressPrompts);
  }

  function freshTaskDraft(task) {
    return { title: task?.title || "", category: task?.category || state.lastTaskCategory || CATEGORIES[0],
      important: task?.important || false, steps: (task?.steps || []).map(step => ({ ...step })), stepsOpen: !task?.done };
  }

  /** 空白输入行不算改动；其余只比标题、分类、重要、小步 id 与名称。 */
  function sameTaskContent(a, b) {
    return FocusModel.sameTaskDraftContent(a, b);
  }

  /** 先于 validateTask 找出能指到具体输入框的问题；返回 null 时交给模型校验。 */
  function taskFormProblem(draft, locked) {
    if (!draft.title.trim()) return { message: "任务名称不能为空，先写下想做什么。", step: -1 };
    const index = draft.steps.findIndex(step => {
      const length = step.title.trim().length;
      return (locked && !length) || length > LIMITS.maxTaskStepTitle;
    });
    return index < 0 ? null : { message: `第 ${index + 1} 步的小步名称需为 1–${LIMITS.maxTaskStepTitle} 个字。`, step: index };
  }

  function taskEditor(id) {
    const task = state.tasks.find(item => item.id === id);
    if (id && !task) return;
    if (!task && state.tasks.length >= LIMITS.maxTasks) return toast(`演示最多支持 ${LIMITS.maxTasks} 个待办。`);
    closeSwipes();
    if ($("modal").open) closeModal();
    if (!$("todo-sheet").open) state.taskEditorReturn = document.activeElement;
    state.taskEditorId = id || TODO_UI.newDraft;
    const locked = !!task?.done;
    // M：小步是可选的。草稿按待办保留在本页内存中，保存后清除，刷新重置。
    const restored = state.taskDrafts.has(state.taskEditorId) && !sameTaskContent(state.taskDrafts.get(state.taskEditorId), freshTaskDraft(task));
    if (!state.taskDrafts.has(state.taskEditorId)) state.taskDrafts.set(state.taskEditorId, freshTaskDraft(task));
    const draft = state.taskDrafts.get(state.taskEditorId);
    if (locked) draft.steps = (task.steps || []).map(step => ({ ...step, title: draft.steps.find(value => value.id === step.id)?.title ?? step.title }));
    else if (task) draft.steps = draft.steps.map(step => ({ ...step, done: task.steps?.find(value => value.id === step.id)?.done ?? step.done }));
    const body = $("todo-sheet-body");
    body.replaceChildren();
    $("todo-sheet-title").textContent = task ? "编辑待办" : "记下一件事";
    $("save-todo-sheet").textContent = task ? "保存修改" : "添加待办";
    const validation = element("div", "modal-notice todo-error");
    validation.id = "task-validation-error";
    validation.setAttribute("role", "alert");
    validation.hidden = true;
    const titleInput = field(body, "想做什么？", "title", draft.title, { maxLength: LIMITS.maxTaskTitle });
    const titleField = titleInput.parentElement;
    titleField.classList.add("todo-title-field");
    titleInput.placeholder = "从一件具体的小事开始";
    titleInput.setAttribute("aria-describedby", validation.id);
    const counter = element("span", "todo-title-count");
    counter.setAttribute("aria-hidden", "true");
    titleField.append(counter);
    const duplicate = element("p", "todo-title-hint");
    duplicate.setAttribute("aria-live", "polite");
    titleField.after(duplicate);
    const note = $("todo-draft-note");
    const update = () => {
      validation.hidden = true;
      const title = draft.title.trim();
      counter.textContent = `${draft.title.length}/${LIMITS.maxTaskTitle}`;
      $("save-todo-sheet").classList.toggle("is-empty", !title);
      duplicate.textContent = title && state.tasks.some(item => item.id !== id && !item.done && !item.archived && item.title.trim() === title)
        ? "清单里已有同名待办，仍可保存。" : "";
      const changed = !sameTaskContent(draft, freshTaskDraft(task));
      note.hidden = !changed;
      if (!changed) return note.replaceChildren();
      if (!restored) return note.replaceChildren(document.createTextNode("已暂存草稿，关闭不会丢，刷新后重置。"));
      const reset = taskButton(task ? "撤回修改" : "清空重写", "text-button todo-draft-reset", () => {
        state.taskDrafts.delete(state.taskEditorId);
        taskEditor(id);
      });
      note.replaceChildren(document.createTextNode("接着上次没写完的 · "), reset);
    };
    titleInput.addEventListener("input", () => { draft.title = titleInput.value; update(); });
    const categoryLabel = element("p", "todo-field-label", "分类");
    const categories = element("div", "todo-category-choices");
    categories.setAttribute("role", "group");
    categories.setAttribute("aria-label", "待办分类");
    CATEGORIES.forEach(category => {
      const choice = taskButton(category, `category-choice${category === draft.category ? " selected" : ""}`, () => {
        draft.category = category;
        [...categories.children].forEach(button => {
          const selected = button.textContent === category;
          button.classList.toggle("selected", selected);
          button.setAttribute("aria-pressed", String(selected));
        });
        update();
      });
      choice.setAttribute("aria-pressed", String(category === draft.category));
      categories.append(choice);
    });
    const important = element("label", "todo-important");
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.name = "important";
    checkbox.checked = draft.important;
    checkbox.addEventListener("change", () => { draft.important = checkbox.checked; update(); });
    important.append(checkbox, element("span", "", "重要"), element("span", "todo-important-hint", "放在最前面"));
    const stepEditor = buildStepEditor(draft, locked, update);
    const firstStepInput = stepEditor.querySelector("input");
    titleInput.enterKeyHint = firstStepInput ? "next" : "done";
    titleInput.addEventListener("keydown", event => {
      const target = stepEditor.querySelector("input");
      if (event.key !== "Enter" || event.isComposing || !target) return;
      event.preventDefault();
      stepEditor.open = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest" });
    });
    const categoryHeading = element("div", "todo-category-heading");
    categoryHeading.append(categoryLabel, important);
    body.append(categoryHeading, categories, stepEditor);
    if (task) {
      const actions = element("div", "todo-editor-actions");
      actions.append(taskButton("删除待办", "text-button danger-button", () => { closeTaskSheet(); deleteTask(task.id); }));
      body.append(actions);
    }
    const showError = (message, anchor, focusTarget) => {
      anchor.after(validation);
      validation.textContent = message;
      validation.hidden = false;
      focusTarget?.focus({ preventScroll: true });
      validation.scrollIntoView({ block: "nearest" });
    };
    $("todo-form").onsubmit = event => {
      event.preventDefault();
      const problem = taskFormProblem(draft, locked);
      if (problem?.step === -1) return showError(problem.message, titleField, titleInput);
      if (problem) {
        stepEditor.open = true;
        const row = stepEditor.querySelector(`.step-editor-row[data-step-index="${problem.step}"]`);
        return showError(problem.message, row || stepEditor, row?.querySelector("input"));
      }
      try {
        const current = state.tasks.find(item => item.id === id);
        if (id && !current) throw new Error("这件待办已被删除，请关闭面板。");
        // 点了「加一步」却没填的空行直接忽略；已完成项不能删步，空名在上面已拦下。
        const validated = validateTask({ ...draft, steps: locked ? draft.steps : draft.steps.filter(step => step.title.trim()) });
        if (current && sameTaskContent(validated, current)) {
          state.taskDrafts.delete(state.taskEditorId);
          return closeTaskSheet();
        }
        let savedId = id;
        if (current) {
          const next = { ...current, ...validated };
          // 小步被删光时不该把已完成的事回退成未完成。
          if (!current.done && next.steps.length && next.steps.every(step => step.done)) {
            Object.assign(next, FocusModel.completeTask(next));
          }
          state.tasks = state.tasks.map(item => item.id === id ? next : item);
          state.filter = next.archived ? "archived" : next.done ? "done" : "pending";
        } else {
          if (state.tasks.length >= LIMITS.maxTasks) throw new Error(`演示最多支持 ${LIMITS.maxTasks} 个待办。`);
          savedId = `new-${state.nextTaskId++}`;
          state.tasks.push({ ...validated, id: savedId, done: false, completedAt: null,
            createdAt: localDateKey(new Date()), archived: false });
          state.lastTaskCategory = validated.category;
          state.filter = "pending";
        }
        state.taskDrafts.delete(state.taskEditorId);
        state.taskSearch = "";
        $("task-search").value = "";
        closeTaskSheet();
        renderTasks();
        markSavedTask(savedId);
        toast(task ? "修改已保存。" : "记下了，从第一步开始。" );
      } catch (error) {
        showError(error.message, stepEditor);
      }
    };
    update();
    syncTaskViewport();
    if (!$("todo-sheet").open) $("todo-sheet").showModal();
    titleInput.focus();
  }

  /** 保存后把卡片带进视野并轻闪一次；动画只靠 CSS，下次渲染自然清掉。 */
  function markSavedTask(id) {
    const wrapper = [...$("task-list").querySelectorAll(".task-swipe")].find(node => node.dataset.taskId === id);
    if (!wrapper) return;
    wrapper.scrollIntoView({ block: "nearest" });
    wrapper.querySelector(".task-card")?.classList.add("just-saved");
  }

  function syncTaskViewport() {
    const viewport = window.visualViewport;
    $("todo-sheet").style.setProperty("--todo-viewport-height", `${viewport?.height || window.innerHeight}px`);
    $("todo-sheet").style.setProperty("--todo-viewport-top", `${viewport?.offsetTop || 0}px`);
  }

  function taskHistoryView() {
    const key = state.taskSearch ? "search" : state.historyUndated ? "undated" : state.historyMonth;
    if (!state.historyViews.has(key)) state.historyViews.set(key, { limit: TODO_UI.historyPage, scrollTop: 0 });
    return state.historyViews.get(key);
  }

  function rememberTaskHistoryPosition() {
    if (state.taskSection === "todos" && state.filter === "done" && !$("page-tasks").hidden) taskHistoryView().scrollTop = $("phone-content").scrollTop;
  }

  function changeTaskHistory(action) {
    rememberTaskHistoryPosition();
    action();
    closeSwipes();
    renderTasks();
    $("phone-content").scrollTop = state.filter === "done" ? taskHistoryView().scrollTop : 0;
  }

  function taskHistorySelection() {
    return FocusModel.selectCompletedTasks(state.tasks, { month: state.historyMonth, query: state.taskSearch,
      undated: state.historyUndated, limit: taskHistoryView().limit });
  }

  function taskMonthLabel(month) {
    const [year, number] = month.split("-").map(Number);
    return `${year} 年 ${number} 月`;
  }

  function setTaskHistoryMonth(month) {
    const current = localDateKey(new Date()).slice(0, 7);
    if (month > current || month < `${UI.minYear}-01`) return;
    changeTaskHistory(() => {
      state.historyMonth = month;
      state.historyUndated = false;
      state.taskSearch = "";
      $("task-search").value = "";
    });
  }

  function shiftTaskHistoryMonth(offset) {
    const [year, month] = state.historyMonth.split("-").map(Number);
    setTaskHistoryMonth(localDateKey(new Date(year, month - 1 + offset, 1)).slice(0, 7));
  }

  /** 年月面板：待办历史与日记共用，不允许选择未来月份。 */
  function monthPicker({ selected, months, unit, describe, onPick }) {
    const current = new Date();
    const currentMonth = localDateKey(current).slice(0, 7);
    const form = element("div", "task-month-form");
    const years = Array.from({ length: current.getFullYear() - UI.minYear + 1 }, (_, index) => String(current.getFullYear() - index));
    const year = field(form, "选择年份", "historyYear", selected.slice(0, 4), { choices: years });
    const counts = new Map(months.map(month => [month.key, month.count]));
    const grid = element("div", "month-grid");
    const draw = () => {
      grid.replaceChildren(...Array.from({ length: 12 }, (_, index) => {
        const key = `${year.value}-${String(index + 1).padStart(2, "0")}`;
        const button = taskButton("", "month-choice", () => { closeModal(); onPick(key); });
        button.dataset.month = key;
        button.disabled = key > currentMonth;
        button.setAttribute("aria-pressed", String(key === selected));
        button.setAttribute("aria-label", `${year.value}年${index + 1}月${button.disabled ? "，尚未到来" : `，${describe(counts.get(key) || 0)}`}`);
        button.append(element("span", "month-name", `${index + 1} 月`), element("small", "month-count", button.disabled ? "—" : counts.has(key) ? `${counts.get(key)} ${unit}` : "暂无记录"));
        return button;
      }));
    };
    year.addEventListener("change", draw);
    draw();
    const actions = element("div", "month-picker-actions");
    actions.append(taskButton("回到本月", "secondary-button", () => { closeModal(); onPick(currentMonth); }));
    form.append(grid, actions);
    showModal("翻到哪一月？", form);
  }

  function taskMonthPicker() {
    monthPicker({ selected: state.historyMonth, months: taskHistorySelection().months, unit: "件",
      describe: count => `完成 ${count} 件`, onPick: setTaskHistoryMonth });
  }

  function renderTaskHistoryControls(result) {
    const searching = !!state.taskSearch;
    const currentMonth = localDateKey(new Date()).slice(0, 7);
    $("task-month-nav").hidden = searching || state.historyUndated;
    $("task-month-label").textContent = taskMonthLabel(state.historyMonth);
    $("task-month-prev").disabled = state.historyMonth <= `${UI.minYear}-01`;
    $("task-month-next").disabled = state.historyMonth >= currentMonth;
    $("task-month-current").hidden = searching || state.historyUndated || state.historyMonth === currentMonth;
    const [year, month] = state.historyMonth.split("-").map(Number);
    $("task-history-summary").textContent = searching ? `全部时间 · 找到 ${result.total} 件`
      : state.historyUndated ? `完成时间未记录 · ${result.total} 件`
      : `${year}年${month}月 · 完成 ${result.total} 件`;
    $("task-undated").hidden = searching || state.historyUndated || !result.undatedCount;
    $("task-undated").textContent = `时间未记录 · ${result.undatedCount} 件`;
    $("task-known-history").hidden = searching || !state.historyUndated;
    $("task-history-footer").hidden = !result.total;
    $("task-history-more").hidden = result.shown >= result.total;
    $("task-history-count").textContent = `已显示 ${result.shown} / ${result.total} 件`;
  }

  function buildHabitCard(habit, now) {
    const today = localDateKey(now);
    const done = FocusModel.habitChecked(state.habitLogs, habit.id, today);
    const card = element("article", `habit-card${done ? " done" : ""}`);
    card.dataset.habitId = habit.id;
    card.setAttribute("role", "listitem");
    const main = element("div", "habit-main");
    const check = taskButton("", "habit-check", () => {
      const next = !FocusModel.habitChecked(state.habitLogs, habit.id, localDateKey(new Date()));
      try { state.habitLogs = FocusModel.setHabitCheckin(habit, state.habitLogs, new Date(), next); }
      catch (error) { return toast(error.message); }
      renderHabits();
      toast(next ? `已记下今天的「${habit.title}」。` : `已撤销今天的「${habit.title}」。`);
      $("habit-list").querySelector(`[data-habit-check="${habit.id}"]`)?.focus({ preventScroll: true });
    });
    check.dataset.habitCheck = habit.id;
    check.setAttribute("aria-pressed", String(done));
    check.setAttribute("aria-label", `${done ? "撤销今日打卡" : "完成今日习惯"}：${habit.title}`);
    if (done) check.append(icon("check"));
    const copy = element("div", "habit-copy");
    copy.append(element("strong", "habit-title", habit.title), element("small", "habit-meta", `${habit.category} · ${FocusModel.habitFrequency(habit)}`));
    const record = taskButton("记录", "habit-record-button", () => openHabitReview(habit.id));
    record.setAttribute("aria-label", `查看${habit.title}的月度记录`);
    main.append(check, copy, record);
    const week = FocusModel.habitWeek(habit, state.habitLogs, now);
    const trail = element("div", "habit-week-trail");
    trail.setAttribute("role", "img");
    trail.setAttribute("aria-label", `最近七天：${week.map(day => `周${day.label}${day.done ? "已打卡" : day.scheduled ? "未打卡" : "无安排"}`).join("，")}`);
    week.forEach(day => {
      const item = element("span", `habit-week-day${day.scheduled ? " scheduled" : ""}${day.done ? " done" : ""}${day.today ? " today" : ""}`);
      item.setAttribute("aria-hidden", "true");
      item.append(element("small", "", day.today ? "今" : day.label), element("span", "habit-trail-dot", day.done ? "✓" : ""));
      trail.append(item);
    });
    card.append(main, trail);
    return card;
  }

  function renderHabits() {
    const now = new Date();
    const today = localDateKey(now);
    const scheduled = state.habits.filter(habit => FocusModel.isHabitScheduled(habit, now));
    const summary = FocusModel.habitDaySummary(state.habits, state.habitLogs, now);
    $("habit-date").textContent = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${FocusModel.HABIT_WEEKDAYS[(now.getDay() + 6) % 7]}`;
    $("habit-day-count").textContent = `${summary.completed} / ${summary.total}`;
    $("habit-day-count").setAttribute("aria-label", `今天已打卡 ${summary.completed} 项，共 ${summary.total} 项`);
    $("habit-day-note").textContent = !summary.total ? "今天没有安排，给自己留一点空白。"
      : summary.completed === summary.total ? "今天的安排都记下了，剩下的时间留给自己。"
      : "只列出今天安排的习惯，按自己的节奏来。";
    $("habit-list").replaceChildren(...scheduled.map(habit => buildHabitCard(habit, now)));
    if (!scheduled.length) {
      const empty = element("div", "empty-state");
      empty.append(element("strong", "", "今天没有习惯安排"), element("p", "", "可以新建一个习惯，或留一点时间给自己。"));
      $("habit-list").append(empty);
    }
    $("add-habit-inline").hidden = scheduled.length > 0;
    $("open-habit-review").disabled = !state.habits.length;
    if (today.slice(0, 7) !== state.habitReviewMonth && !$("modal").open) state.habitReviewMonth = today.slice(0, 7);
  }

  function openHabitReview(id) {
    if (!state.habits.length) return toast("先添加一个习惯，之后就能在这里回看记录。");
    if (state.habits.some(habit => habit.id === id)) state.habitReviewId = id;
    if (!state.habits.some(habit => habit.id === state.habitReviewId)) state.habitReviewId = state.habits[0].id;
    const now = new Date();
    state.habitReviewMonth = localDateKey(now).slice(0, 7);
    state.habitReviewDate = localDateKey(now);
    state.habitReviewPickerOpen = false;
    const content = element("div", "habit-review");
    function chooseMonth(month, date = "", focusAction = "month-picker") {
      const [year, number] = month.split("-").map(Number);
      const selectedDay = date ? Number(date.slice(-2)) : Number(state.habitReviewDate.slice(-2)) || 1;
      const lastDay = new Date(year, number, 0).getDate();
      state.habitReviewMonth = month;
      state.habitReviewDate = date && date.startsWith(month) ? date : `${month}-${String(Math.min(selectedDay, lastDay)).padStart(2, "0")}`;
      state.habitReviewPickerOpen = false;
      draw(focusAction);
    }
    function drawMonthPicker(habit, focusAction = "") {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = localDateKey(now).slice(0, 7);
      const years = [...state.habits.map(item => item.createdAt), ...state.habitLogs.map(item => item.date)]
        .map(value => Number(String(value || "").slice(0, 4)))
        .filter(year => Number.isInteger(year) && year >= UI.minYear && year <= currentYear);
      const firstYear = Math.min(currentYear, ...years);
      const choices = Array.from({ length: currentYear - firstYear + 1 }, (_, index) => currentYear - index);
      if (!choices.includes(state.habitReviewPickerYear)) state.habitReviewPickerYear = currentYear;
      $("modal-title").textContent = "选择月份";
      content.replaceChildren();
      const toolbar = element("div", "habit-picker-toolbar");
      const back = taskButton("返回记录", "text-button", () => { state.habitReviewPickerOpen = false; draw("month-picker"); });
      back.dataset.habitReviewAction = "back";
      const current = taskButton("回到本月", "text-button", () => chooseMonth(currentMonth, localDateKey(now)));
      current.dataset.habitReviewAction = "current";
      toolbar.append(back, current);
      const yearSelect = element("select", "habit-year-select");
      yearSelect.dataset.habitReviewAction = "year";
      yearSelect.setAttribute("aria-label", "选择年份");
      choices.forEach(year => yearSelect.append(element("option", "", `${year} 年`)));
      choices.forEach((year, index) => { yearSelect.options[index].value = String(year); });
      yearSelect.value = String(state.habitReviewPickerYear);
      yearSelect.addEventListener("change", () => {
        state.habitReviewPickerYear = Number(yearSelect.value);
        drawMonthPicker(habit, "year");
      });
      const grid = element("div", "habit-month-grid");
      grid.id = "habit-month-grid";
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", `${state.habitReviewPickerYear}年月份`);
      const logs = state.habitLogs.filter(log => log.habitId === habit.id);
      for (let month = 1; month <= 12; month += 1) {
        const key = `${state.habitReviewPickerYear}-${String(month).padStart(2, "0")}`;
        const count = new Set(logs.filter(log => log.date?.startsWith(key)).map(log => log.date)).size;
        const future = key > currentMonth;
        const button = taskButton("", `habit-month-choice${key === state.habitReviewMonth ? " selected" : ""}`, () => chooseMonth(key));
        button.dataset.habitMonth = key;
        button.dataset.habitReviewAction = `month-${key}`;
        button.disabled = future;
        button.setAttribute("aria-pressed", String(key === state.habitReviewMonth));
        button.setAttribute("aria-label", `${state.habitReviewPickerYear}年${month}月，${future ? "尚未到来" : count ? `打卡${count}天` : "没有打卡记录"}`);
        button.append(element("span", "", `${month}月`));
        if (count) button.append(element("i", "habit-month-record-dot"));
        grid.append(button);
      }
      content.append(toolbar, yearSelect, grid, element("p", "habit-month-picker-hint", "小圆点表示这个月有打卡记录"));
      if (focusAction) content.querySelector(`[data-habit-review-action="${focusAction}"]`)?.focus({ preventScroll: true });
      else $("modal-title").focus({ preventScroll: true });
    }
    const draw = (focusAction = "") => {
      const habit = state.habits.find(item => item.id === state.habitReviewId) || state.habits[0];
      state.habitReviewId = habit.id;
      if (state.habitReviewPickerOpen) { drawMonthPicker(habit, focusAction); return; }
      $("modal-title").textContent = "月度记录";
      const now = new Date();
      const currentMonth = localDateKey(now).slice(0, 7);
      const result = FocusModel.habitMonth(habit, state.habitLogs, state.habitReviewMonth, now);
      const days = result.cells.filter(Boolean);
      if (!days.some(day => day.date === state.habitReviewDate)) state.habitReviewDate = days[0].date;
      content.replaceChildren();
      const picker = element("select", "habit-review-picker");
      picker.dataset.habitReviewAction = "picker";
      picker.setAttribute("aria-label", "选择要查看的习惯");
      state.habits.forEach(item => picker.append(element("option", "", item.title)));
      state.habits.forEach((item, index) => { picker.options[index].value = item.id; });
      picker.value = habit.id;
      picker.addEventListener("change", () => { state.habitReviewId = picker.value; draw("picker"); });
      const navigation = element("div", "habit-month-nav");
      const shift = offset => {
        const [year, month] = state.habitReviewMonth.split("-").map(Number);
        const nextMonth = localDateKey(new Date(year, month - 1 + offset, 1)).slice(0, 7);
        chooseMonth(nextMonth, "", offset < 0 ? "previous" : "next");
      };
      const previous = taskButton("", "icon-button back-button", () => shift(-1));
      previous.append(icon("arrow"));
      previous.dataset.habitReviewAction = "previous";
      previous.setAttribute("aria-label", "上一月");
      previous.disabled = state.habitReviewMonth <= `${UI.minYear}-01`;
      const [year, month] = state.habitReviewMonth.split("-").map(Number);
      const label = taskButton("", "habit-month-label", () => {
        state.habitReviewPickerYear = year;
        state.habitReviewPickerOpen = true;
        draw();
      });
      label.dataset.habitReviewAction = "month-picker";
      label.setAttribute("aria-label", `选择年月，当前为${year}年${month}月`);
      label.setAttribute("aria-expanded", "false");
      label.append(element("span", "", `${year} 年 ${month} 月`), icon("arrow"));
      const next = taskButton("", "icon-button", () => shift(1));
      next.append(icon("arrow"));
      next.dataset.habitReviewAction = "next";
      next.setAttribute("aria-label", "下一月");
      next.disabled = state.habitReviewMonth >= currentMonth;
      navigation.append(previous, label, next);
      const summary = element("p", "habit-review-summary", `${FocusModel.habitFrequency(habit)} · 本月打卡 ${result.completed} 天`);
      const rhythm = element("div", "habit-rhythm");
      rhythm.style.setProperty("--habit-days", days.length);
      rhythm.tabIndex = 0;
      rhythm.setAttribute("role", "slider");
      rhythm.setAttribute("aria-label", `${habit.title}，${year}年${month}月日期`);
      rhythm.setAttribute("aria-orientation", "horizontal");
      rhythm.setAttribute("aria-valuemin", "1");
      rhythm.setAttribute("aria-valuemax", String(days.length));
      const ticks = days.map(day => {
        const tick = element("span", `habit-rhythm-tick${day.scheduled ? " scheduled" : ""}${day.done ? " done" : ""}${day.today ? " today" : ""}${day.future ? " future" : ""}`);
        tick.setAttribute("aria-hidden", "true");
        rhythm.append(tick);
        return tick;
      });
      const scale = element("div", "habit-rhythm-scale");
      scale.setAttribute("aria-hidden", "true");
      [1, 7, 14, 21, 28].filter(day => day <= days.length).forEach((day, index) => {
        const tickLabel = element("span", index === 0 ? "first" : "", `${day}日`);
        tickLabel.style.left = index === 0 ? "0" : `${(day - .5) / days.length * 100}%`;
        scale.append(tickLabel);
      });
      const detail = element("div", "habit-day-detail");
      detail.setAttribute("aria-live", "polite");
      detail.setAttribute("aria-atomic", "true");
      const detailDate = element("strong", "habit-detail-date");
      const detailStatus = element("span", "habit-day-status");
      detail.append(detailDate, detailStatus);
      const updateDay = date => {
        const selected = days.find(day => day.date === date);
        if (!selected) return;
        state.habitReviewDate = date;
        const selectedDate = new Date(year, month - 1, selected.day);
        const weekday = FocusModel.HABIT_WEEKDAYS[(selectedDate.getDay() + 6) % 7];
        ticks.forEach((tick, index) => tick.classList.toggle("selected", days[index].date === date));
        rhythm.setAttribute("aria-valuenow", String(selected.day));
        rhythm.setAttribute("aria-valuetext", `${month}月${selected.day}日，星期${weekday}，${selected.done ? "已打卡" : selected.future ? "尚未到来" : selected.scheduled ? "没有打卡" : "没有安排"}`);
        detailDate.textContent = `${month}月${selected.day}日 · 星期${weekday}`;
        detailStatus.textContent = selected.done ? "已打卡" : selected.future ? "尚未到来" : !selected.scheduled ? "没有安排" : selected.today ? "今天还未打卡" : "这一天没有打卡";
        detailStatus.className = `habit-day-status${selected.done ? " done" : ""}`;
      };
      const pickPointer = event => {
        const bounds = rhythm.getBoundingClientRect();
        if (!bounds.width) return;
        const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
        updateDay(days[Math.min(days.length - 1, Math.floor(ratio * days.length))].date);
      };
      rhythm.addEventListener("pointerdown", event => {
        event.preventDefault();
        rhythm.focus({ preventScroll: true });
        rhythm.setPointerCapture(event.pointerId);
        pickPointer(event);
      });
      rhythm.addEventListener("pointermove", event => { if (rhythm.hasPointerCapture(event.pointerId)) pickPointer(event); });
      rhythm.addEventListener("keydown", event => {
        const current = days.findIndex(day => day.date === state.habitReviewDate);
        const moves = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: -7, PageDown: 7 };
        if (!(event.key in moves) && !["Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const index = event.key === "Home" ? 0 : event.key === "End" ? days.length - 1 : Math.max(0, Math.min(days.length - 1, current + moves[event.key]));
        updateDay(days[index].date);
      });
      content.append(picker, navigation, summary, rhythm, scale, detail);
      if (state.habitReviewMonth !== currentMonth) {
        const current = taskButton("回到本月", "text-button habit-current-month", () => chooseMonth(currentMonth, localDateKey(new Date())));
        current.dataset.habitReviewAction = "current";
        content.append(current);
      }
      updateDay(state.habitReviewDate);
      if (focusAction) content.querySelector(`[data-habit-review-action="${focusAction}"]`)?.focus({ preventScroll: true });
    };
    draw();
    showModal("月度记录", content, "focus-item-sheet");
    $("modal-title").tabIndex = -1;
    $("modal-title").focus({ preventScroll: true });
  }

  function habitEditor() {
    const form = element("form", "habit-editor");
    form.noValidate = true;
    const validation = formError();
    form.append(validation);
    const title = field(form, "习惯名称", "title", "", { maxLength: LIMITS.maxTaskTitle });
    title.parentElement.classList.add("focus-title-field");
    title.placeholder = "例如：阅读几页书";
    const category = field(form, "分类", "category", CATEGORIES[0], { choices: CATEGORIES });
    const draft = { frequency: "daily", weekdays: [(new Date().getDay() + 6) % 7] };
    form.append(element("p", "focus-field-label", "重复方式"));
    const frequencies = element("div", "segmented habit-frequency");
    frequencies.setAttribute("role", "group");
    frequencies.setAttribute("aria-label", "重复方式");
    const weekdayGroup = element("div", "habit-weekday-choices");
    weekdayGroup.setAttribute("role", "group");
    weekdayGroup.setAttribute("aria-label", "选择每周的安排日");
    const sync = () => {
      frequencies.querySelectorAll("button").forEach(button => {
        const selected = button.dataset.habitFrequency === draft.frequency;
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      weekdayGroup.hidden = draft.frequency !== "weekly";
      weekdayGroup.querySelectorAll("button").forEach(button => {
        const selected = draft.weekdays.includes(Number(button.dataset.weekday));
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    };
    [["daily", "每天"], ["weekly", "指定星期"]].forEach(([value, label]) => {
      const button = taskButton(label, "", () => { draft.frequency = value; sync(); validation.hidden = true; });
      button.dataset.habitFrequency = value;
      frequencies.append(button);
    });
    FocusModel.HABIT_WEEKDAYS.forEach((day, index) => {
      const button = taskButton(day, "habit-weekday", () => {
        draft.weekdays = draft.weekdays.includes(index) ? draft.weekdays.filter(value => value !== index) : [...draft.weekdays, index].sort();
        sync();
        validation.hidden = true;
      });
      button.dataset.weekday = String(index);
      button.setAttribute("aria-label", `每周${day}`);
      weekdayGroup.append(button);
    });
    form.append(frequencies, weekdayGroup, element("p", "data-note habit-editor-note", "每天打卡一次，完成后可以撤销；非计划日不会出现在今日列表。"));
    form.addEventListener("input", () => { validation.hidden = true; });
    const actions = sheetActions("取消", closeModal, "添加习惯");
    actions.classList.add("sheet-actions");
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      let validated;
      try { validated = FocusModel.validateHabit({ title: title.value, category: category.value, ...draft }); }
      catch (error) { showFormError(validation, error); return; }
      const habit = { id: `habit-${state.nextHabitId++}`, createdAt: localDateKey(new Date()), archived: false, ...validated };
      state.habits.push(habit);
      state.habitReviewId = habit.id;
      closeModal();
      renderTasks();
      toast(FocusModel.isHabitScheduled(habit, new Date()) ? `已添加「${habit.title}」，今天就可以开始。` : `已添加「${habit.title}」，下个安排日会出现在这里。`);
      $("habit-list").querySelector(`[data-habit-check="${habit.id}"]`)?.focus({ preventScroll: true });
    });
    sync();
    showModal("新习惯", form, "focus-item-sheet");
  }

  function syncTaskSection() {
    const habits = state.taskSection === "habits";
    $("tasks-heading-label").textContent = habits ? "习惯" : "待办";
    $("task-help").hidden = habits;
    $("add-task").setAttribute("aria-label", habits ? "新增习惯" : "新增待办");
    $("add-task").setAttribute("aria-controls", habits ? "modal" : "todo-sheet");
    $("todo-view").hidden = habits;
    $("habit-view").hidden = !habits;
    document.querySelectorAll("[data-task-section]").forEach(button => {
      const selected = button.dataset.taskSection === state.taskSection;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function renderTasks() {
    syncTaskSection();
    if (state.taskSection === "habits") renderHabits();
    else renderTodos();
  }

  function renderTodos() {
    const focusKey = document.activeElement?.dataset.taskFocus;
    const summary = taskSummary(activeTasks());
    $("pending-count").textContent = summary.total - summary.done;
    $("done-count").textContent = summary.done;
    $("archived-count").textContent = state.tasks.filter(task => task.archived).length;
    $("task-list-heading").textContent = state.filter === "done" ? "走过的路，都算数" : state.filter === "archived" ? "暂时放下，也没关系" : "从眼前的一步开始";
    $("task-search-wrap").hidden = state.filter !== "done";
    $("task-history-controls").hidden = state.filter !== "done";
    $("task-history-footer").hidden = state.filter !== "done";
    $("task-list-intro").hidden = state.filter === "done";
    $("task-list").classList.toggle("history-list", state.filter === "done");
    document.querySelectorAll("[data-filter]").forEach(button => {
      const selected = state.filter === button.dataset.filter;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    const today = localDateKey(new Date());
    const history = state.filter === "done" ? taskHistorySelection() : null;
    const visible = state.tasks.filter(task => state.filter === "archived" ? task.archived : !task.archived && (!task.done || state.finishingTasks.has(task.id)));
    const groups = history ? history.groups : FocusModel.groupTasks(visible);
    if (history) renderTaskHistoryControls(history);
    $("task-list").replaceChildren(...groups.map(group => buildTaskGroup(group, today)));
    if (!groups.length) {
      const empty = element("div", "empty-state");
      empty.append(element("strong", "", state.taskSearch && history ? "没有找到这件事" : state.filter === "pending" ? "给下一步，留一点空间" : history ? state.historyUndated ? "没有时间未记录的事项" : "这一月，还没有完成记录" : "这里暂时是空的"),
        element("p", "", emptyTaskMessage()));
      if (history?.latestMonth && !state.taskSearch && !state.historyUndated && history.latestMonth !== state.historyMonth) {
        empty.append(taskButton("查看最近有记录的月份", "history-latest text-button", () => setTaskHistoryMonth(history.latestMonth)));
      }
      $("task-list").append(empty);
    }
    $("add-task-inline").hidden = groups.length > 0 || state.filter !== "pending";
    if (focusKey) {
      const target = [...$("task-list").querySelectorAll("[data-task-focus]")].find(node => node.dataset.taskFocus === focusKey);
      (target || document.querySelector(`[data-filter="${state.filter}"]`))?.focus({ preventScroll: true });
    }
  }

  /** 重要的事自成一组排在最前，其余按分类分开；已完成的事按日期分隔，不再逐日折叠。 */
  function buildTaskGroup(group, today) {
    const history = state.filter === "done";
    const section = element("div", `task-group${group.key === "important" ? " important" : ""}`);
    section.setAttribute("role", "group");
    const heading = element("div", `task-group-heading${history ? " history-heading" : ""}`);
    heading.append(element("span", "task-group-label", group.label), element("span", "task-group-count", history ? `${group.tasks.length} 件已展示` : `${group.tasks.length}`));
    const list = element("div", "task-group-list");
    list.setAttribute("role", "list");
    list.id = `todo-group-${group.key}`;
    list.append(...group.tasks.map(task => buildTaskCard(task, today, group.key)));
    section.append(heading, list);
    section.setAttribute("aria-label", `${group.label}：${group.tasks.length} 件`);
    return section;
  }

  function activeTasks() {
    return state.tasks.filter(task => !task.archived);
  }

  function emptyTaskMessage() {
    if (state.filter === "done") return state.taskSearch ? "搜索范围是全部时间，换个名称、分类或小步关键词试试。" : state.historyUndated ? "有明确完成时间的事都在对应月份里。" : "可以切换月份回看，或搜索全部时间的完成记录。";
    if (state.filter === "archived") return "放下不是删除，需要时还可以找回。";
    return "记下一件想做的事，也可以把它拆成几个小步。";
  }

  /** L 的发酵状态 + M 的小步路径，都在这张卡片上。 */
  function buildTaskCard(task, today, groupKey = "") {
    const finishing = state.filter === "pending" ? state.finishingTasks.get(task.id) : null;
    if (finishing?.node?.isConnected) return finishing.node;
    const age = FocusModel.taskAge(task, today);
    const progress = FocusModel.taskProgress(task);
    const wrapper = element("div", "task-swipe");
    wrapper.dataset.taskId = task.id;
    wrapper.setAttribute("role", "listitem");
    const remove = taskButton("删除", "task-delete", () => deleteTask(task.id));
    remove.setAttribute("aria-label", `删除待办：${task.title}`);
    bindTouchDelete(remove);
    remove.inert = true;
    remove.setAttribute("aria-hidden", "true");
    const card = element("article", `task-card${task.done ? " done" : ""}${task.archived ? " archived" : ""} age-${age.stage}`);
    const main = element("div", "task-main");
    const check = task.done || task.archived ? element("span", "task-checkbox task-check-static")
      : taskButton("", "task-checkbox", () => toggleTaskDone(task));
    check.setAttribute("aria-label", `${task.done ? "已完成" : task.archived ? "已放下" : "完成待办"}：${task.title}`);
    if (!task.done && !task.archived) {
      check.setAttribute("aria-pressed", "false");
      check.dataset.taskFocus = `complete-${task.id}`;
    }
    if (task.done) check.append(icon("check"));
    const info = taskButton("", "task-info", () => task.done || task.archived ? taskDetails(task.id) : taskEditor(task.id));
    info.setAttribute("aria-label", `${task.done || task.archived ? "查看" : "编辑"}待办：${task.title}`);
    info.dataset.taskFocus = `info-${task.id}`;
    const meta = element("div", "task-meta");
    // 组标题已经说明了重要或分类，卡片上不再重复同一个标签。
    if (task.important && groupKey !== "important") meta.append(element("span", "task-tag important", "重要"));
    if (groupKey === "important" || groupKey !== `category:${task.category}`) meta.append(element("span", "task-tag", task.category));
    if (!task.done && !task.archived) meta.append(element("span", "task-age", age.label));
    if (task.archived) meta.append(element("span", "task-age", "已放下"));
    if (task.done && !task.archived) {
      const completed = FocusModel.completedTaskDate(task);
      meta.append(element("span", "task-age", completed ? `${localDateKey(completed)} 完成` : "完成时间未记录"));
      if (task.steps?.length) meta.append(element("span", "task-step-summary", `${task.steps.length} 个小步已走完`));
    }
    info.append(element("span", "task-title", task.title), meta);
    const body = element("div", "task-body");
    body.append(info);
    const menu = taskButton("···", "task-menu", () => taskDetails(task.id));
    menu.setAttribute("aria-label", `待办详情：${task.title}`);
    menu.dataset.taskFocus = `menu-${task.id}`;
    main.append(check, body, menu);
    card.append(main);
    if (progress.total && (!task.done || (state.filter === "pending" && state.finishingTasks.has(task.id))) && !task.archived) card.append(buildStepPath(task, progress));
    if (!task.done && !task.archived && age.stage !== "fresh") card.append(buildAgeActions(task));
    if (task.archived) {
      const actions = element("div", "age-actions");
      actions.append(taskButton("找回", "age-action", () => restoreTask(task)));
      card.append(actions);
    }
    if (finishing) {
      finishing.node = wrapper;
      card.classList.add("celebrating");
      const note = element("div", "task-finish-note");
      note.setAttribute("role", "status");
      const mark = element("span", "task-finish-mark");
      mark.append(icon("check"));
      const copy = element("span", "task-finish-copy");
      copy.append(element("strong", "", "又走完一件事"), element("small", "", "已收进完成记录，随时可以回看"));
      note.append(mark, copy);
      main.replaceChildren(note);
      wrapper.classList.add("finishing");
      wrapper.style.setProperty("--finish-height", `${finishing.height}px`);
      wrapper.style.setProperty("--todo-finish-delay", `${-Math.max(0, performance.now() - finishing.startedAt)}ms`);
      if (finishing.phase === "exit") wrapper.classList.add("finishing-out");
      wrapper.inert = true;
      card.inert = true;
    }
    wrapper.append(remove, card);
    attachTaskSwipe(wrapper, card, remove);
    return wrapper;
  }

  function setSwipe(wrapper, open) {
    if (open) closeSwipes(wrapper);
    wrapper.classList.toggle("swipe-open", open);
    wrapper.style.setProperty("--swipe-x", `${open ? -TODO_UI.swipeWidth : 0}px`);
    const button = wrapper.querySelector(".task-delete");
    button.inert = !open;
    button.setAttribute("aria-hidden", String(!open));
  }

  function closeSwipes(except = null) {
    document.querySelectorAll(".task-swipe.swipe-open").forEach(wrapper => { if (wrapper !== except) setSwipe(wrapper, false); });
  }

  function bindTouchDelete(button) {
    let start = null;
    button.addEventListener("touchstart", event => {
      start = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
    }, { passive: true });
    button.addEventListener("touchmove", event => {
      const touch = event.touches[0];
      if (!start || !touch || event.touches.length !== 1) { start = null; return; }
      if (Math.abs(touch.clientX - start.x) > TODO_UI.swipeSlop || Math.abs(touch.clientY - start.y) > TODO_UI.swipeSlop) start = null;
    }, { passive: true });
    button.addEventListener("touchcancel", () => { start = null; });
    button.addEventListener("touchend", event => {
      const touch = event.changedTouches[0];
      const tapped = start && touch && event.touches.length === 0 && Math.abs(touch.clientX - start.x) <= TODO_UI.swipeSlop && Math.abs(touch.clientY - start.y) <= TODO_UI.swipeSlop;
      start = null;
      if (!tapped || button.inert) return;
      event.preventDefault();
      button.click();
    }, { passive: false });
  }

  function attachTaskSwipe(wrapper, card, remove) {
    let gesture = null;
    let suppressClick = false;
    card.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || state.finishingTasks.has(wrapper.dataset.taskId)) return;
      suppressClick = false;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, open: wrapper.classList.contains("swipe-open"), locked: false, offset: 0 };
    });
    card.addEventListener("pointermove", event => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.locked) {
        if (Math.abs(dy) > TODO_UI.swipeSlop && Math.abs(dy) >= Math.abs(dx)) { gesture = null; return; }
        if (Math.abs(dx) < TODO_UI.swipeSlop || Math.abs(dx) < Math.abs(dy) * TODO_UI.swipeRatio) return;
        gesture.locked = true;
        closeSwipes(wrapper);
        card.setPointerCapture(event.pointerId);
        card.classList.add("swiping");
      }
      event.preventDefault();
      gesture.offset = Math.max(-TODO_UI.swipeWidth, Math.min(0, (gesture.open ? -TODO_UI.swipeWidth : 0) + dx));
      wrapper.style.setProperty("--swipe-x", `${gesture.offset}px`);
    });
    const end = (event, cancelled) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      if (gesture.locked) {
        suppressClick = true;
        card.classList.remove("swiping");
        setSwipe(wrapper, cancelled ? gesture.open : gesture.offset <= -TODO_UI.swipeThreshold);
        if (card.hasPointerCapture(event.pointerId)) card.releasePointerCapture(event.pointerId);
      }
      gesture = null;
    };
    card.addEventListener("pointerup", event => end(event, false));
    card.addEventListener("pointercancel", event => end(event, true));
    card.addEventListener("click", event => {
      if (suppressClick || wrapper.classList.contains("swipe-open")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!suppressClick) setSwipe(wrapper, false);
        suppressClick = false;
      }
    }, true);
    card.addEventListener("keydown", event => {
      if (event.key === "ArrowLeft") { event.preventDefault(); setSwipe(wrapper, true); remove.focus(); }
    });
    wrapper.addEventListener("keydown", event => {
      if (event.key === "Escape" || event.key === "ArrowRight") {
        if (!wrapper.classList.contains("swipe-open")) return;
        event.preventDefault();
        setSwipe(wrapper, false);
        card.querySelector(".task-info, .diary-open").focus();
      }
    });
  }

  /** M：一条横向的小路，走过的点是实心的。路径只展示进展，展开后整行操作小步。 */
  function buildStepPath(task, progress) {
    const path = element("div", "step-path");
    const expanded = state.taskExpanded.has(task.id);
    const list = element("div", "step-list");
    list.id = `todo-steps-${task.id}`;
    list.hidden = !expanded;
    const expand = taskButton("", "step-expand", () => {
      if (state.taskExpanded.has(task.id)) state.taskExpanded.delete(task.id);
      else state.taskExpanded.add(task.id);
      renderTasks();
    });
    expand.setAttribute("aria-expanded", String(expanded));
    expand.setAttribute("aria-controls", list.id);
    expand.dataset.taskFocus = `expand-${task.id}`;
    const next = FocusModel.nextStep(task);
    expand.append(element("span", "step-count", `小步 ${progress.walked} / ${progress.total}`),
      element("span", "step-caption", next ? `下一步 · ${next.title}` : "每一步都走完了"), element("span", "step-toggle-label", expanded ? "收起" : "展开"));
    const track = element("div", "step-track");
    track.setAttribute("aria-hidden", "true");
    task.steps.forEach((step, index) => {
      if (index > 0) track.append(element("span", `step-link${step.done && task.steps[index - 1].done ? " walked" : ""}`));
      track.append(element("span", `step-dot${step.done ? " walked" : ""}`));
      const row = taskButton("", `step-row${step.done ? " walked" : ""}`, () => toggleStep(task, step));
      row.setAttribute("role", "checkbox");
      row.setAttribute("aria-checked", String(step.done));
      row.setAttribute("aria-label", step.title);
      row.dataset.taskFocus = `step-${task.id}-${step.id}`;
      const check = element("span", "step-check", step.done ? "✓" : "");
      check.setAttribute("aria-hidden", "true");
      row.append(check, element("span", "step-label", step.title));
      list.append(row);
    });
    path.append(expand, track, list);
    return path;
  }

  /** L：躺久了的事给两个出口——续一天，或放下。 */
  function buildAgeActions(task) {
    const row = element("div", "age-actions");
    const renew = taskButton("续一天", "age-action", () => {
      changeTask(task, { ...task, createdAt: localDateKey(new Date()) }, "已续到今天");
    });
    renew.setAttribute("aria-label", `把「${task.title}」重新放到今天`);
    const release = taskButton("放下", "age-action quiet", () => changeTask(task, { ...task, archived: true }, "已放下"));
    release.setAttribute("aria-label", `放下「${task.title}」`);
    row.append(renew, release);
    return row;
  }

  /* 日记：首页（按月回看、搜索文字或日期、左滑删除进回收站）、详情页、全屏编辑页与回收站。 */
  function diarySelection() {
    return FocusModel.selectDiaryEntries(state.diaryEntries, { month: state.diaryMonth, query: state.diarySearch });
  }

  function diaryTime(entry) {
    const date = FocusModel.diaryEntryDate(entry);
    return date ? clockLabel(date) : "时间未记录";
  }

  function diaryName(entry) {
    const text = (entry.title || entry.text || "").trim().replace(/\s+/g, " ");
    if (text) return text.length > DIARY_UI.nameLength ? `${text.slice(0, DIARY_UI.nameLength)}…` : text;
    return entry.audios.length ? "一段语音" : entry.photos.length ? "照片日记" : "日记";
  }

  function diaryAttachments(entry) {
    return [entry.photos.length && `${entry.photos.length} 张照片`, entry.audios.length && `${entry.audios.length} 段语音`].filter(Boolean).join(" · ");
  }

  function syncDiaryChrome() {
    DIARY_VIEWS.forEach(name => { $(`diary-${name}`).hidden = name !== state.diaryView; });
    document.querySelector(".phone").classList.toggle("diary-editing", !$("page-diary").hidden && state.diaryView === "editor");
  }

  function showDiaryView(view) {
    if (state.diaryView === "home" && view !== "home") state.diaryHomeScroll = $("phone-content").scrollTop;
    state.diaryView = view;
    closeSwipes();
    syncDiaryChrome();
  }

  /** 编辑页只在打开时构建，重新渲染不会打断正在输入的内容。 */
  function renderDiary() {
    syncDiaryChrome();
    if (state.diaryView === "trash") renderDiaryTrash();
    else if (state.diaryView === "drafts") renderDiaryDrafts();
    else if (state.diaryView === "detail") renderDiaryDetail();
    else if (state.diaryView === "home") renderDiaryHome();
  }

  function renderDiaryHome() {
    const result = diarySelection();
    const searching = !!state.diarySearch.trim();
    const currentMonth = localDateKey(new Date()).slice(0, 7);
    const [year, month] = state.diaryMonth.split("-").map(Number);
    $("diary-month-nav").hidden = searching;
    $("diary-month-label").textContent = taskMonthLabel(state.diaryMonth);
    $("diary-month-prev").disabled = state.diaryMonth <= `${UI.minYear}-01`;
    $("diary-month-next").disabled = state.diaryMonth >= currentMonth;
    $("diary-month-current").hidden = searching || state.diaryMonth === currentMonth;
    $("diary-summary").textContent = !searching ? `${year}年${month}月 · ${result.total} 条日记`
      : result.dateLabel ? `按日期「${result.dateLabel}」或文字 · 找到 ${result.total} 条` : `全部时间 · 找到 ${result.total} 条`;
    $("diary-list").replaceChildren(...result.groups.map(buildDiaryGroup));
    if (result.groups.length) return;
    const empty = element("div", "empty-state diary-empty");
    if (searching) empty.append(element("strong", "", "没有找到相关日记"), element("p", "", "可以搜索标题、正文或日期（如 9月27日、2026-09-27、昨天），不包含语音与照片内容。"));
    else if (!result.months.length) {
      empty.append(element("strong", "", "还没有日记"), element("p", "", "记下今天发生的一件小事，文字、照片或一段语音都可以。"),
        taskButton("记一条", "history-latest", startDiaryEntry));
    } else {
      empty.append(element("strong", "", "这一月还没有日记"), element("p", "", "可以切换月份回看，或搜索全部时间的文字。"));
      if (result.latestMonth && result.latestMonth !== state.diaryMonth) {
        empty.append(taskButton("查看最近有日记的月份", "history-latest", () => setDiaryMonth(result.latestMonth)));
      }
    }
    $("diary-list").append(empty);
  }

  function buildDiaryGroup(group) {
    const section = element("section", "diary-group");
    section.setAttribute("aria-label", `${group.label}：${group.entries.length} 条`);
    const heading = element("div", "diary-day");
    heading.append(element("h3", "", group.label), element("small", "", `${group.entries.length} 条`));
    const list = element("div", "diary-group-list");
    list.setAttribute("role", "list");
    list.append(...group.entries.map(buildDiaryCard));
    section.append(heading, list);
    return section;
  }

  function buildDiaryCard(entry) {
    const wrapper = element("div", "task-swipe diary-swipe");
    wrapper.dataset.diaryId = entry.id;
    wrapper.setAttribute("role", "listitem");
    const remove = taskButton("删除", "task-delete", () => trashDiary(entry.id));
    remove.setAttribute("aria-label", `删除日记：${diaryName(entry)}（移入回收站）`);
    bindTouchDelete(remove);
    remove.inert = true;
    remove.setAttribute("aria-hidden", "true");
    const card = element("article", "diary-card");
    const open = taskButton("", "diary-open", () => openDiaryDetail(entry.id));
    const attachments = diaryAttachments(entry);
    open.setAttribute("aria-label", `查看日记：${diaryTime(entry)} ${diaryName(entry)}${attachments ? `，${attachments}` : ""}`);
    open.append(element("span", "diary-time", diaryTime(entry)));
    if (entry.title) open.append(element("strong", "diary-title", entry.title));
    if (entry.text) open.append(element("span", "diary-text", entry.text));
    if (entry.photos.length) {
      const photos = element("span", "diary-photos");
      photos.setAttribute("aria-hidden", "true");
      entry.photos.slice(0, DIARY_UI.visiblePhotos).forEach((photo, index) => {
        const tile = element("span", `diary-photo tone-${index % DIARY_UI.photoTones}`);
        const extra = entry.photos.length - DIARY_UI.visiblePhotos;
        if (index === DIARY_UI.visiblePhotos - 1 && extra > 0) tile.append(element("span", "diary-photo-more", `+${extra}`));
        photos.append(tile);
      });
      open.append(photos);
    }
    card.append(open, ...entry.audios.map(audio => buildVoiceButton(audio)));
    wrapper.append(remove, card);
    attachTaskSwipe(wrapper, card, remove);
    return wrapper;
  }

  function buildVoiceButton(audio) {
    const voice = taskButton("", "diary-voice", () => toast("原型未接入录音文件，正式版在此回放原声"));
    voice.setAttribute("aria-label", `回放原声，时长 ${formatTime(audio.seconds)}`);
    const play = element("span", "diary-voice-play");
    play.append(icon("play"));
    voice.append(play, element("span", "diary-voice-label", "原声"), element("span", "diary-voice-wave"), element("span", "diary-voice-time", formatTime(audio.seconds)));
    return voice;
  }

  function findDiaryEntry(id) {
    return state.diaryEntries.find(entry => entry.id === id && !entry.deletedAt) ?? null;
  }

  function clockLabel(date) {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }

  function stampLabel(value) {
    const date = new Date(value ?? "");
    return Number.isFinite(date.getTime()) ? `${localDateKey(date)} ${clockLabel(date)}` : "未记录";
  }

  function localDateTimeValue(date) {
    return `${localDateKey(date)}T${clockLabel(date)}`;
  }

  /* 详情页：阅读全文、看照片、回放原声；编辑与删除入口。 */
  function openDiaryDetail(id) {
    state.diaryDetailId = id;
    showDiaryView("detail");
    renderDiaryDetail();
    $("phone-content").scrollTop = 0;
    $("diary-detail-heading").focus({ preventScroll: true });
  }

  /**
   * 已在日记页时再点「日记」：草稿箱、回收站、详情等二级页直接回首页，编辑中的内容先存入草稿；已在首页则回到顶部。
   * 从别的页签切回日记时不走这里，仍回到离开时的页面。
   */
  function reselectDiaryTab() {
    if (state.diaryView === "home") {
      $("phone-content").scrollTop = 0;
      return;
    }
    if (state.diaryEditor) {
      stopDiaryRecording("回到首页前已停止录音，已录内容保留在草稿中");
      const kept = storeDiaryDraft();
      state.diaryEditor = null;
      if (kept) toast("已存入草稿，可在「更多 · 草稿」继续写");
    }
    backToDiaryHome();
  }

  function backToDiaryHome(focusId = null) {
    showDiaryView("home");
    renderDiaryHome();
    $("phone-content").scrollTop = state.diaryHomeScroll;
    const card = [...document.querySelectorAll(".diary-swipe")].find(node => node.dataset.diaryId === focusId);
    (card?.querySelector(".diary-open") || $("add-diary")).focus({ preventScroll: true });
  }

  function renderDiaryDetail() {
    const entry = findDiaryEntry(state.diaryDetailId);
    if (!entry) { backToDiaryHome(); return; }
    const date = FocusModel.diaryEntryDate(entry);
    $("diary-detail-heading").textContent = date ? `${date.getMonth() + 1}月${date.getDate()}日 ${date.toLocaleDateString("zh-CN", { weekday: "short" })}` : "时间未记录";
    const nodes = [element("p", "diary-detail-meta", date ? `${date.getFullYear()}年 · ${clockLabel(date)}` : "记录时间未知")];
    if (entry.title) nodes.push(element("h3", "diary-detail-title", entry.title));
    if (entry.text) nodes.push(element("p", "diary-detail-text", entry.text));
    if (entry.photos.length) {
      const grid = element("div", "diary-photo-grid");
      entry.photos.forEach((photo, index) => {
        const tile = taskButton("", `diary-photo tone-${index % DIARY_UI.photoTones}`, () => diaryPhotoViewer(entry.photos, index));
        tile.setAttribute("aria-label", `查看照片 ${index + 1} / ${entry.photos.length}${photo.label ? `：${photo.label}` : ""}`);
        grid.append(tile);
      });
      nodes.push(element("h4", "diary-section-title", `照片 · ${entry.photos.length} 张`), grid);
    }
    if (entry.audios.length) {
      const list = element("div", "diary-audio-list");
      list.append(...entry.audios.map(audio => buildVoiceButton(audio)));
      nodes.push(element("h4", "diary-section-title", `原声 · ${entry.audios.length} 段`), list);
    }
    const edited = entry.updatedAt && entry.updatedAt !== entry.createdAt;
    nodes.push(element("p", "diary-detail-foot", `写于 ${stampLabel(entry.createdAt)}${edited ? ` · 最后修改 ${stampLabel(entry.updatedAt)}` : ""}`));
    $("diary-detail-body").replaceChildren(...nodes);
  }

  function diaryPhotoViewer(photos, index) {
    const photo = photos[index];
    const content = element("div", "diary-viewer");
    const nav = element("div", "modal-actions");
    const previous = taskButton("上一张", "secondary-button", () => diaryPhotoViewer(photos, index - 1));
    const next = taskButton("下一张", "secondary-button", () => diaryPhotoViewer(photos, index + 1));
    previous.disabled = index === 0;
    next.disabled = index === photos.length - 1;
    nav.append(previous, next);
    content.append(element("div", `diary-photo diary-viewer-photo tone-${index % DIARY_UI.photoTones}`),
      element("p", "diary-viewer-caption", `${photo.label || "照片"} · 第 ${index + 1} / ${photos.length} 张 · 原型占位图`), nav);
    showModal("查看照片", content);
  }

  function trashDiaryFromDetail() {
    const id = state.diaryDetailId;
    state.diaryEntries = state.diaryEntries.map(entry => entry.id === id ? FocusModel.moveDiaryToTrash(entry) : entry);
    backToDiaryHome();
    toast("已移入回收站，可在「更多 · 回收站」恢复");
  }

  /*
   * 全屏编辑页：编辑的是工作副本 editor.draft；返回、切到其他页面或退到后台时，有改动就存入草稿箱。
   * 新日记每次都是独立草稿（new-N），修改已有日记每条最多一份（edit:ID）。保存成功后移出草稿箱。
   */
  function diaryDraftFrom(entry) {
    const date = entry ? FocusModel.diaryEntryDate(entry) : null;
    return { title: entry?.title ?? "", text: entry?.text ?? "", occurredAt: localDateTimeValue(date ?? new Date()),
      photos: (entry?.photos ?? []).map(photo => ({ ...photo })), audios: (entry?.audios ?? []).map(audio => ({ ...audio })) };
  }

  function cloneDiaryDraft(draft) {
    return { title: draft.title, text: draft.text, occurredAt: draft.occurredAt,
      photos: draft.photos.map(photo => ({ ...photo })), audios: draft.audios.map(audio => ({ ...audio })) };
  }

  function currentDiaryDraft() {
    return state.diaryEditor?.draft ?? null;
  }

  function diaryDraftChanged(editor, draft) {
    const base = diaryDraftFrom(editor.id ? findDiaryEntry(editor.id) : null);
    if (!editor.id) base.occurredAt = draft.occurredAt;
    return JSON.stringify(base) !== JSON.stringify(cloneDiaryDraft(draft));
  }

  /** 有改动就写入草稿箱，没改动（或改回原样）就移出草稿箱。返回是否存为草稿。 */
  function storeDiaryDraft() {
    const editor = state.diaryEditor;
    if (!editor) return false;
    if (!diaryDraftChanged(editor, editor.draft)) {
      state.diaryDrafts.delete(editor.key);
      return false;
    }
    editor.savedAt = new Date().toISOString();
    state.diaryDrafts.set(editor.key, { ...cloneDiaryDraft(editor.draft), key: editor.key, entryId: editor.id, updatedAt: editor.savedAt });
    return true;
  }

  /** 离开日记页或退到后台：先停录音，再把没写完的内容存入草稿；编辑页保持打开，回来可以接着写。 */
  function suspendDiaryEditor(reason) {
    if (!state.diaryEditor) return;
    stopDiaryRecording(`${reason}已停止录音，已录内容保留在草稿中`);
    if (storeDiaryDraft()) toast(`${reason}已自动存入草稿`);
  }

  function startDiaryEntry() {
    openDiaryEditor(null);
  }

  function beginDiaryEditor(editor) {
    state.diaryEditor = editor;
    showDiaryView("editor");
    renderDiaryEditor();
    $("phone-content").scrollTop = 0;
    $("diary-editor-title").focus({ preventScroll: true });
  }

  function openDiaryEditor(id) {
    const key = id ? `edit:${id}` : `new-${state.nextDiaryDraftId++}`;
    const stored = id ? state.diaryDrafts.get(key) : null;
    beginDiaryEditor({ key, id, returnTo: state.diaryView === "detail" && id ? "detail" : "home", restored: !!stored,
      savedAt: stored?.updatedAt ?? null, orphan: false, draft: stored ? cloneDiaryDraft(stored) : diaryDraftFrom(id ? findDiaryEntry(id) : null) });
  }

  function openDiaryDraft(key) {
    const item = FocusModel.listDiaryDrafts([...state.diaryDrafts.values()], state.diaryEntries).find(value => value.draft.key === key);
    if (!item) return;
    beginDiaryEditor({ key, id: item.entry?.id ?? null, returnTo: "drafts", restored: true, savedAt: item.draft.updatedAt,
      orphan: item.kind === "orphan", draft: cloneDiaryDraft(item.draft) });
  }

  function renderDiaryEditor() {
    const editor = state.diaryEditor;
    const draft = currentDiaryDraft();
    $("diary-editor-title").textContent = editor.id ? "编辑日记" : "记一条";
    const nodes = [];
    if (editor.restored) {
      const banner = element("div", "diary-draft-banner");
      banner.setAttribute("role", "status");
      banner.append(element("span", "", editor.orphan ? "原日记已删除，保存时将另存为新日记" : `继续草稿 · 最后编辑 ${stampLabel(editor.savedAt)}`),
        taskButton("放弃草稿", "text-button", discardDiaryDraft));
      nodes.push(banner);
    }
    const bind = (node, key) => node.addEventListener("input", () => { draft[key] = node.value; hideDiaryError(); });
    const when = element("label", "diary-when");
    const whenInput = element("input");
    whenInput.type = "datetime-local";
    whenInput.id = "diary-occurred-at";
    whenInput.value = draft.occurredAt;
    whenInput.max = localDateTimeValue(new Date());
    bind(whenInput, "occurredAt");
    when.append(element("span", "", "记录时间"), whenInput, element("small", "", "可补写过去的经历"));
    const title = element("input", "diary-title-input");
    title.id = "diary-title-input";
    title.placeholder = "标题（可选）";
    title.setAttribute("aria-label", "标题（可选）");
    title.maxLength = FocusModel.DIARY_LIMITS.maxTitle;
    title.value = draft.title;
    bind(title, "title");
    const text = element("textarea", "diary-text-input");
    text.id = "diary-text-input";
    text.placeholder = "今天发生了什么？有什么感受？";
    text.setAttribute("aria-label", "正文");
    text.maxLength = FocusModel.DIARY_LIMITS.maxText;
    text.value = draft.text;
    bind(text, "text");
    nodes.push(when, title, text);
    $("diary-editor-body").replaceChildren(...nodes);
    hideDiaryError();
    renderDiaryAttachments();
    renderDiaryRecording();
  }

  function renderDiaryAttachments() {
    const box = $("diary-editor-attachments");
    const draft = currentDiaryDraft();
    if (!draft) return;
    const saved = new Set((state.diaryEditor.id ? findDiaryEntry(state.diaryEditor.id)?.audios ?? [] : []).map(audio => audio.id));
    const nodes = [];
    if (draft.photos.length) {
      const grid = element("div", "diary-photo-grid");
      draft.photos.forEach((photo, index) => {
        const tile = element("div", `diary-photo tone-${index % DIARY_UI.photoTones}`);
        const remove = taskButton("×", "diary-photo-remove", () => { draft.photos.splice(index, 1); renderDiaryAttachments(); });
        remove.setAttribute("aria-label", `移除第 ${index + 1} 张照片`);
        tile.append(remove);
        grid.append(tile);
      });
      nodes.push(element("h4", "diary-section-title", `照片 · ${draft.photos.length} 张`), grid);
    }
    if (draft.audios.length) {
      const list = element("div", "diary-audio-list");
      draft.audios.forEach((audio, index) => {
        const row = element("div", "diary-audio-row");
        const remove = taskButton("移除", "diary-audio-remove", () => { draft.audios.splice(index, 1); renderDiaryAttachments(); });
        remove.setAttribute("aria-label", `移除第 ${index + 1} 段原声`);
        row.append(buildVoiceButton(audio), remove);
        list.append(row);
      });
      nodes.push(element("h4", "diary-section-title", `原声 · ${draft.audios.length} 段`), list);
      if (draft.audios.some(audio => !saved.has(audio.id))) nodes.push(element("p", "diary-draft-hint", "新录音已停止，目前在草稿中；保存日记后才成为正式记录。"));
    }
    box.replaceChildren(...nodes);
  }

  function showDiaryError(message) {
    $("diary-editor-error").textContent = message;
    $("diary-editor-error").hidden = false;
    $("diary-editor-error").scrollIntoView({ block: "nearest" });
  }

  function hideDiaryError() {
    $("diary-editor-error").hidden = true;
  }

  function discardDiaryDraft() {
    confirmAction("放弃这份草稿？", "未保存的修改会被丢弃，已保存的日记不受影响。", () => {
      const editor = state.diaryEditor;
      cancelDiaryRecording();
      state.diaryDrafts.delete(editor.key);
      editor.draft = diaryDraftFrom(editor.id ? findDiaryEntry(editor.id) : null);
      editor.restored = false;
      editor.orphan = false;
      renderDiaryEditor();
    }, "放弃草稿");
  }

  /** 有目标日记时回到它的详情页；从草稿箱进入的回草稿箱；否则回首页并恢复阅读位置。 */
  function leaveDiaryEditor(targetId, returnTo = "home") {
    state.diaryEditor = null;
    if (!targetId && returnTo === "drafts") openDiaryDrafts();
    else if (targetId && findDiaryEntry(targetId)) {
      state.diaryDetailId = targetId;
      showDiaryView("detail");
      renderDiaryDetail();
      $("phone-content").scrollTop = 0;
      $("diary-detail-heading").focus({ preventScroll: true });
    } else backToDiaryHome();
  }

  function closeDiaryEditor() {
    stopDiaryRecording("返回前已停止录音，已录内容保留在草稿中");
    const editor = state.diaryEditor;
    const kept = storeDiaryDraft();
    leaveDiaryEditor(editor.returnTo === "detail" ? editor.id : null, editor.returnTo);
    if (kept) toast("已存入草稿，可在「更多 · 草稿」继续写");
  }

  function saveDiaryEditor() {
    stopDiaryRecording("录音已停止");
    const editor = state.diaryEditor;
    const draft = currentDiaryDraft();
    const original = editor.id ? findDiaryEntry(editor.id) : null;
    const originalDate = original && FocusModel.diaryEntryDate(original);
    const keepTime = originalDate && localDateTimeValue(originalDate) === draft.occurredAt;
    let valid;
    try {
      if (editor.id && !original) throw new Error("这条日记已不在列表中，无法保存修改。");
      valid = FocusModel.validateDiaryEntry({ ...draft, occurredAt: keepTime ? original.occurredAt : new Date(draft.occurredAt) });
    } catch (error) {
      showDiaryError(error.message);
      return;
    }
    const now = new Date().toISOString();
    const saved = original ? { ...original, ...valid, updatedAt: now }
      : { id: `diary-${state.nextDiaryId++}`, ...valid, createdAt: now, updatedAt: now, deletedAt: null };
    state.diaryEntries = original ? state.diaryEntries.map(entry => entry.id === saved.id ? saved : entry) : [saved, ...state.diaryEntries];
    if (!original && !state.diarySearch.trim()) state.diaryMonth = localDateKey(new Date(saved.occurredAt)).slice(0, 7);
    state.diaryDrafts.delete(editor.key);
    leaveDiaryEditor(saved.id);
    toast(original ? "已保存修改" : "已保存");
  }

  function pickDiaryPhotos() {
    stopDiaryRecording("选图前已停止录音，已录内容保留在草稿中");
    const content = element("div", "modal-copy");
    content.append(element("p", "", "原型不读取相册，用占位图模拟系统选图的结果。正式版只读取你主动选中的照片。"));
    const actions = element("div", "modal-actions");
    actions.append(...DIARY_UI.pickCounts.map(count => taskButton(`选择 ${count} 张`, "secondary-button", () => {
      closeModal();
      const draft = currentDiaryDraft();
      if (!draft) return;
      for (let index = 0; index < count; index += 1) draft.photos.push({ id: `diary-photo-${state.nextDiaryAttachmentId++}`, label: `新照片 ${draft.photos.length + 1}` });
      hideDiaryError();
      renderDiaryAttachments();
    })));
    const cancel = taskButton("取消选择", "text-button", () => { closeModal(); toast("未选择照片，已输入的内容都还在"); });
    content.append(actions, cancel);
    showModal("模拟系统选图", content);
  }

  /* 模拟录音：点一次开始、再点一次结束；切出、离开、选图、返回都会先停止并保留。 */
  function requestDiaryRecording() {
    if (state.diaryRecording) { stopDiaryRecording(); return; }
    const grant = () => { state.micPermission = MIC.granted; beginDiaryRecording(); };
    if (state.micPermission === MIC.granted) grant();
    else if (state.micPermission === MIC.denied) {
      confirmAction("麦克风权限未开启", "正式版会引导你到系统设置中开启，不会反复弹出授权。文字和照片不受影响。", grant, "模拟已在设置中开启");
    } else {
      confirmAction("允许录音？", "模拟系统授权：只在你点击录音时使用麦克风，离开日记或锁屏就停止，不在后台录音。", grant, "允许", () => {
        state.micPermission = MIC.denied;
        toast("未获得麦克风权限，文字和照片仍可使用");
      });
    }
  }

  function recordingSeconds() {
    return Math.floor((performance.now() - state.diaryRecording.startedAt) / LIMITS.millisecondsPerSecond);
  }

  function beginDiaryRecording() {
    if (state.diaryRecording || !state.diaryEditor || $("page-diary").hidden) return;
    const time = element("span", "diary-recording-time", formatTime(0));
    state.diaryRecording = { startedAt: performance.now(), interval: setInterval(() => { time.textContent = formatTime(recordingSeconds()); }, UI.tickMs) };
    const stop = taskButton("停止", "diary-recording-stop", () => stopDiaryRecording());
    $("diary-recording-bar").replaceChildren(element("span", "diary-recording-dot"), element("strong", "", "正在录音"), time, stop);
    renderDiaryRecording();
  }

  function cancelDiaryRecording() {
    if (!state.diaryRecording) return;
    clearInterval(state.diaryRecording.interval);
    state.diaryRecording = null;
    renderDiaryRecording();
  }

  function stopDiaryRecording(message = "录音已停止，已放入草稿") {
    if (!state.diaryRecording) return false;
    const seconds = recordingSeconds();
    cancelDiaryRecording();
    const draft = currentDiaryDraft();
    if (!draft || seconds < FocusModel.DIARY_LIMITS.minAudioSeconds) toast("录音不足 1 秒，未保留");
    else {
      draft.audios.push({ id: `diary-audio-${state.nextDiaryAttachmentId++}`, seconds });
      hideDiaryError();
      toast(message);
    }
    renderDiaryAttachments();
    return true;
  }

  function renderDiaryRecording() {
    const recording = !!state.diaryRecording;
    $("diary-record").setAttribute("aria-pressed", String(recording));
    $("diary-record").classList.toggle("recording", recording);
    $("diary-record-label").textContent = recording ? "停止录音" : "录音";
    $("diary-recording-bar").hidden = !recording;
  }

  function keepDiaryScroll(action) {
    const scroll = $("phone-content").scrollTop;
    action();
    closeSwipes();
    renderDiary();
    $("phone-content").scrollTop = scroll;
  }

  function trashDiary(id) {
    keepDiaryScroll(() => {
      state.diaryEntries = state.diaryEntries.map(entry => entry.id === id ? FocusModel.moveDiaryToTrash(entry) : entry);
    });
    toast("已移入回收站，可在「更多 · 回收站」恢复");
  }

  function setDiaryMonth(month) {
    const current = localDateKey(new Date()).slice(0, 7);
    if (month > current || month < `${UI.minYear}-01`) return;
    state.diaryMonth = month;
    state.diarySearch = "";
    $("diary-search").value = "";
    closeSwipes();
    renderDiary();
    $("phone-content").scrollTop = 0;
  }

  function shiftDiaryMonth(offset) {
    const [year, month] = state.diaryMonth.split("-").map(Number);
    setDiaryMonth(localDateKey(new Date(year, month - 1 + offset, 1)).slice(0, 7));
  }

  function diaryMonthPicker() {
    monthPicker({ selected: state.diaryMonth, months: diarySelection().months, unit: "条",
      describe: count => `${count} 条日记`, onPick: setDiaryMonth });
  }

  function diaryMoreRow(iconName, title, caption, action) {
    const row = taskButton("", "settings-row", () => { closeModal(); action(); });
    const iconWrap = element("span", "setting-icon");
    iconWrap.append(icon(iconName));
    const copy = element("div");
    copy.append(element("strong", "", title), element("small", "", caption));
    const arrow = icon("arrow");
    arrow.classList.add("arrow");
    row.append(iconWrap, copy, arrow);
    return row;
  }

  function diaryMore() {
    const content = element("div", "modal-copy");
    const group = element("div", "settings-group");
    group.append(
      diaryMoreRow("edit", "草稿", `${state.diaryDrafts.size} 份 · 没写完离开时自动保存`, openDiaryDrafts),
      diaryMoreRow("trash", "回收站", `${FocusModel.trashedDiaryEntries(state.diaryEntries).length} 条 · 不会自动清空`, openDiaryTrash));
    content.append(group, element("p", "", "首版不设日记独立锁；语音转文字与日记导出尚未接入，录音只保存原声。"));
    showModal("更多", content);
  }

  function openDiaryDrafts() {
    showDiaryView("drafts");
    renderDiary();
    $("phone-content").scrollTop = 0;
    $("diary-drafts-heading").focus({ preventScroll: true });
  }

  function renderDiaryDrafts() {
    const items = FocusModel.listDiaryDrafts([...state.diaryDrafts.values()], state.diaryEntries);
    $("diary-drafts-list").replaceChildren(...items.map(({ draft, entry, kind }) => {
      const item = element("article", "diary-trash-item diary-draft-item");
      item.setAttribute("role", "listitem");
      const label = kind === "new" ? "新日记" : kind === "edit" ? `修改：${diaryName(entry)}` : "原日记已删除 · 将另存为新日记";
      const attachments = diaryAttachments({ photos: draft.photos, audios: draft.audios });
      const summary = draft.title.trim() || draft.text.trim() || attachments || "空白草稿";
      const open = taskButton("", "diary-draft-open", () => openDiaryDraft(draft.key));
      open.setAttribute("aria-label", `继续写草稿：${label}，${summary}`);
      open.append(element("span", `diary-draft-kind ${kind}`, label),
        element("span", "diary-time", `最后编辑 ${stampLabel(draft.updatedAt)} · 记录时间 ${draft.occurredAt.replace("T", " ")}`));
      if (draft.title.trim()) open.append(element("strong", "diary-title", draft.title.trim()));
      open.append(element("span", "diary-text", draft.text.trim() || (draft.title.trim() ? "" : summary)));
      if (attachments) open.append(element("span", "diary-trash-attachments", attachments));
      const actions = element("div", "diary-trash-actions");
      const remove = taskButton("删除草稿", "age-action danger", () => confirmAction("删除这份草稿？",
        `${label}的草稿会被删除${attachments ? `，其中新添加的照片与录音也会一并删除` : ""}；已保存的日记不受影响。`, () => {
          state.diaryDrafts.delete(draft.key);
          renderDiary();
          toast("已删除草稿");
        }, "删除草稿"));
      remove.setAttribute("aria-label", `删除草稿：${summary}`);
      actions.append(taskButton("继续写", "age-action", () => openDiaryDraft(draft.key)), remove);
      item.append(open, actions);
      return item;
    }));
    if (!items.length) {
      const empty = element("div", "empty-state");
      empty.append(element("strong", "", "没有草稿"), element("p", "", "没写完就离开时，日记会自动存到这里。"));
      $("diary-drafts-list").append(empty);
    }
  }

  function openDiaryTrash() {
    showDiaryView("trash");
    renderDiary();
    $("phone-content").scrollTop = 0;
    $("diary-trash-heading").focus({ preventScroll: true });
  }

  function closeDiaryTrash() {
    backToDiaryHome();
    $("diary-more").focus({ preventScroll: true });
  }

  function renderDiaryTrash() {
    const entries = FocusModel.trashedDiaryEntries(state.diaryEntries);
    $("diary-trash-list").replaceChildren(...entries.map(entry => {
      const item = element("article", "diary-trash-item");
      item.setAttribute("role", "listitem");
      const date = FocusModel.diaryEntryDate(entry);
      const deleted = new Date(entry.deletedAt);
      item.append(element("span", "diary-time", `${date ? `${localDateKey(date)} ${diaryTime(entry)}` : "时间未记录"} · ${Number.isFinite(deleted.getTime()) ? `${localDateKey(deleted)} 删除` : "删除时间未记录"}`));
      if (entry.title) item.append(element("strong", "diary-title", entry.title));
      item.append(element("span", "diary-text", entry.text || diaryName(entry)));
      const attachments = diaryAttachments(entry);
      if (attachments) item.append(element("span", "diary-trash-attachments", attachments));
      const actions = element("div", "diary-trash-actions");
      const restore = taskButton("恢复", "age-action", () => {
        state.diaryEntries = state.diaryEntries.map(current => current.id === entry.id ? FocusModel.restoreDiaryEntry(current) : current);
        renderDiary();
        toast(`已恢复到 ${date ? localDateKey(date) : "原日期"}`);
      });
      restore.setAttribute("aria-label", `恢复日记：${diaryName(entry)}`);
      const destroy = taskButton("永久删除", "age-action danger", () => confirmAction("永久删除这条日记？",
        `「${diaryName(entry)}」${attachments ? `及其 ${attachments}` : ""}将被永久删除，无法恢复。`, () => {
          state.diaryEntries = state.diaryEntries.filter(current => current.id !== entry.id);
          renderDiary();
          toast("已永久删除");
        }, "永久删除"));
      destroy.setAttribute("aria-label", `永久删除日记：${diaryName(entry)}`);
      actions.append(restore, destroy);
      item.append(actions);
      return item;
    }));
    if (!entries.length) {
      const empty = element("div", "empty-state");
      empty.append(element("strong", "", "回收站是空的"), element("p", "", "删除的日记会先放到这里，需要时可以恢复。"));
      $("diary-trash-list").append(empty);
    }
  }

  function showTaskUndo() {
    const last = state.taskUndo.at(-1);
    $("task-undo").hidden = !last || $("page-tasks").hidden || state.taskSection !== "todos";
    $("task-undo-message").textContent = last ? `${last.label} · ${last.task.title}${state.taskUndo.length > 1 ? `（可依次撤销 ${state.taskUndo.length} 次）` : ""}` : "";
  }

  function cancelTaskFinish(id) {
    const animation = state.finishingTasks.get(id);
    if (!animation) return;
    clearTimeout(animation.holdTimer);
    clearTimeout(animation.exitTimer);
    state.finishingTasks.delete(id);
  }

  function taskHistorySnapshot() {
    if (state.filter !== "done") return null;
    return { month: state.historyMonth, undated: state.historyUndated, query: state.taskSearch,
      limit: taskHistoryView().limit, scrollTop: $("phone-content").scrollTop };
  }

  function changeTask(task, next, label, celebrate = false, history = taskHistorySnapshot()) {
    if (!state.tasks.includes(task)) return;
    const source = [...$("task-list").querySelectorAll(".task-swipe")].find(node => node.dataset.taskId === task.id);
    const height = source?.getBoundingClientRect().height;
    cancelTaskFinish(task.id);
    const index = state.tasks.indexOf(task);
    state.tasks[index] = next;
    state.taskUndo.push({ task, next, index, label, filter: task.archived ? "archived" : task.done ? "done" : "pending", history });
    const motion = celebrate && height && state.filter === "pending" && !$("page-tasks").hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animation = motion ? { height, startedAt: performance.now(), phase: "hold", holdTimer: null, exitTimer: null } : null;
    if (animation) state.finishingTasks.set(task.id, animation);
    renderTasks();
    showTaskUndo();
    if (!animation) return;
    $("done-count").classList.remove("pulse");
    void $("done-count").offsetWidth;
    $("done-count").classList.add("pulse");
    animation.holdTimer = setTimeout(() => {
      if (state.finishingTasks.get(task.id) !== animation) return;
      animation.phase = "exit";
      const wrapper = [...$("task-list").querySelectorAll(".task-swipe.finishing")].find(node => node.dataset.taskId === task.id);
      if (wrapper) { void wrapper.offsetHeight; wrapper.classList.add("finishing-out"); }
    }, TODO_UI.finishHoldMs);
    animation.exitTimer = setTimeout(() => {
      if (state.finishingTasks.get(task.id) !== animation) return;
      state.finishingTasks.delete(task.id);
      renderTasks();
    }, TODO_UI.finishHoldMs + TODO_UI.finishCollapseMs);
  }

  function deleteTask(id) {
    const index = state.tasks.findIndex(task => task.id === id);
    if (index < 0) return;
    const [task] = state.tasks.splice(index, 1);
    cancelTaskFinish(id);
    state.taskUndo.push({ task, next: null, index, label: "已删除", filter: state.filter, history: taskHistorySnapshot() });
    renderTasks();
    showTaskUndo();
    $("undo-task").focus({ preventScroll: true });
  }

  function undoTaskAction() {
    const last = state.taskUndo.at(-1);
    if (!last) return;
    const current = state.tasks.find(task => task.id === last.task.id);
    if ((last.next && current !== last.next) || (!last.next && current)) {
      state.taskUndo.pop();
      showTaskUndo();
      return toast("这件事之后已有修改，为避免覆盖，未撤销该操作。");
    }
    if (!last.next && state.tasks.length >= LIMITS.maxTasks) return toast("清单已满，腾出一个位置后可撤销删除。");
    if (last.next) state.tasks = state.tasks.map(task => task.id === last.task.id ? last.task : task);
    else state.tasks.splice(Math.min(last.index, state.tasks.length), 0, last.task);
    state.taskUndo.pop();
    cancelTaskFinish(last.task.id);
    state.filter = last.filter;
    if (state.filter === "done") {
      if (last.history) {
        state.historyMonth = last.history.month;
        state.historyUndated = last.history.undated;
        state.taskSearch = last.history.query;
        Object.assign(taskHistoryView(), { limit: last.history.limit, scrollTop: last.history.scrollTop });
      } else {
        const date = FocusModel.completedTaskDate(last.task);
        state.taskSearch = "";
        state.historyUndated = !date;
        if (date) state.historyMonth = localDateKey(date).slice(0, 7);
      }
      $("task-search").value = state.taskSearch;
    }
    renderTasks();
    showTaskUndo();
    if (state.filter === "done") $("phone-content").scrollTop = taskHistoryView().scrollTop;
    const wrapper = [...$("task-list").querySelectorAll(".task-swipe")].find(node => node.dataset.taskId === last.task.id);
    (wrapper?.querySelector(".task-info") || document.querySelector(`[data-filter="${state.filter}"]`)).focus({ preventScroll: true });
  }

  function toggleTaskDone(task) {
    if (task.done || task.archived) return;
    // 勾掉父任务时把没走完的小步一并算走过，避免进度和状态互相矛盾。
    changeTask(task, FocusModel.completeTask(task), "已完成", true);
  }

  function toggleStep(task, step) {
    if (task.done || task.archived) return;
    // 小步全部走完，父任务随之完成；已完成的事须显式重新打开后才允许回退。
    const next = FocusModel.setTaskStep(task, step.id, !step.done);
    changeTask(task, next, next.done ? "已完成" : step.done ? "已退回一步" : "走过了一步", next.done);
    if (!step.done && !next.done) {
      const wrapper = [...$("task-list").querySelectorAll(".task-swipe")].find(node => node.dataset.taskId === task.id);
      const index = task.steps.findIndex(item => item.id === step.id);
      wrapper?.querySelectorAll(".step-dot")[index]?.classList.add("just-walked");
      wrapper?.querySelectorAll(".step-row")[index]?.classList.add("just-walked");
    }
  }

  function restoreTask(task) {
    state.filter = task.done ? "done" : "pending";
    changeTask(task, { ...task, archived: false, createdAt: localDateKey(new Date()) }, "已找回");
  }

  function taskDetails(id) {
    const task = state.tasks.find(item => item.id === id);
    if (!task) return;
    closeSwipes();
    const content = element("div", "task-detail");
    content.append(element("p", "data-note", `${task.category} · ${task.archived ? "已放下" : task.done ? "已完成" : "待完成"}`));
    if (task.done) content.append(element("p", "data-note", FocusModel.completedTaskDate(task) ? `完成于 ${localTimestamp(task.completedAt)}` : "这条历史没有记录完成时间。"));
    if (task.steps?.length) {
      const steps = element("ul", "task-detail-steps");
      task.steps.forEach(step => steps.append(element("li", "", `${step.done ? "已走过" : "还没走"} · ${step.title}`)));
      content.append(steps);
    }
    const actions = element("div", "task-detail-actions");
    actions.append(taskButton("编辑待办", "secondary-button", () => taskEditor(id)));
    if (task.archived) actions.append(taskButton("找回", "primary-button", () => { closeModal(); restoreTask(task); }));
    else if (task.done) actions.append(taskButton("重新打开", "secondary-button", () => reopenTaskDialog(task)));
    else {
      actions.append(taskButton(task.important ? "取消重要" : "标为重要", "secondary-button", () => { closeModal(); changeTask(task, { ...task, important: !task.important }, "已更新重要标记"); }));
      actions.append(taskButton("放下", "secondary-button", () => { closeModal(); changeTask(task, { ...task, archived: true }, "已放下"); }));
    }
    actions.append(taskButton("删除待办", "secondary-button danger-button", () => { closeModal(); deleteTask(id); }));
    content.append(actions, element("p", "data-note", "也可以左滑卡片，再点击删除。删除后可在底部撤销；关闭提示或刷新后不再保留撤销记录。"));
    showModal(task.title, content);
  }

  function reopenTaskDialog(task) {
    const form = element("form", "reopen-task-form");
    const selected = new Set();
    form.append(element("p", "modal-copy", task.steps?.length ? "选择要重做的小步，其余已走过的进度会保留。" : "确认后，这件事会回到待完成清单。"));
    (task.steps || []).forEach(step => {
      const row = element("label", "redo-step-row");
      const input = element("input");
      input.type = "checkbox";
      input.addEventListener("change", () => { if (input.checked) selected.add(step.id); else selected.delete(step.id); });
      row.append(input, document.createTextNode(step.title));
      form.append(row);
    });
    const error = element("p", "modal-notice");
    error.setAttribute("role", "alert");
    error.hidden = true;
    const actions = element("div", "modal-actions");
    actions.append(taskButton("取消", "secondary-button", () => taskDetails(task.id)));
    const confirm = element("button", "primary-button", "确认重新打开");
    confirm.type = "submit";
    actions.append(confirm);
    form.append(error, actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      try {
        const current = state.tasks.find(item => item.id === task.id);
        if (!current) throw new Error("这件待办已被删除，无法重新打开。");
        const next = FocusModel.reopenTask(current, [...selected]);
        const history = taskHistorySnapshot();
        closeModal();
        state.filter = "pending";
        state.taskExpanded.add(task.id);
        changeTask(current, next, "已重新打开", false, history);
      } catch (exception) { error.textContent = exception.message; error.hidden = false; }
    });
    showModal("重新打开这件事？", form);
  }

  function durationLabel(minutes) {
    const hours = Math.floor(minutes / LIMITS.secondsPerMinute);
    const remainder = minutes % LIMITS.secondsPerMinute;
    return [hours ? `${hours} 小时` : "", remainder ? `${remainder} 分钟` : ""].filter(Boolean).join(" ") || "0 分钟";
  }

  function sourceRecords() {
    return state.includeSamples ? state.records : state.records.filter(record => record.source !== "sample");
  }

  function totalDurationLabel(minutes) {
    const seconds = Math.round(minutes * LIMITS.secondsPerMinute);
    const hours = Math.floor(seconds / (LIMITS.secondsPerMinute * LIMITS.secondsPerMinute));
    const remainder = Math.floor(seconds / LIMITS.secondsPerMinute) % LIMITS.secondsPerMinute;
    const finalSeconds = seconds % LIMITS.secondsPerMinute;
    return [hours ? `${hours} 小时` : "", remainder ? `${remainder} 分钟` : "", finalSeconds ? `${finalSeconds} 秒` : ""].filter(Boolean).join(" ") || "0 分钟";
  }

  function renderAllTimeSummary() {
    const summary = allTimeFocusSummary(sourceRecords());
    $("alltime-duration").textContent = totalDurationLabel(summary.minutes);
    $("alltime-duration").dataset.minutes = summary.minutes;
    $("alltime-calendar-average").textContent = numberLabel(summary.calendarAverageMinutes);
    $("alltime-active-average").textContent = numberLabel(summary.activeAverageMinutes);
  }

  function showAllTimeHelp() {
    const summary = allTimeFocusSummary(sourceRecords());
    const today = localDateKey(new Date());
    information("累计统计说明", [
      summary.firstDate ? `统计范围：${summary.firstDate} 至 ${today} · ${summary.count} 次专注。` : `统计范围：截至 ${today} 暂无记录 · ${summary.count} 次专注。完成一次专注后开始积累。`,
      `累计总时长：${totalDurationLabel(summary.minutes)}。汇总当前来源中截至今天已完成的全部专注，不含暂停、休息和放弃的计时；有效时长精确到秒。`,
      `自然日均 = 累计专注分钟数 ÷ 自然日天数。分母：${summary.calendarDays} 个自然日，从首次完成日至今天，首尾均计入，包含没有专注的空白日。当前自然日均：${numberLabel(summary.calendarAverageMinutes)} 分钟。`,
      `活跃日均 = 累计专注分钟数 ÷ 有专注记录的天数。分母：${summary.activeDays} 个活跃日，只计有完成记录的日期。当前活跃日均：${numberLabel(summary.activeAverageMinutes)} 分钟。`,
      "日期按本地完成日期计算，自然日天数按日历差计算；日均分钟数四舍五入至两位小数，没有记录时三项指标均为 0。",
      `当前数据来源：${state.includeSamples ? "示例 + 本次计时（含演示记录）" : "仅本次计时（不含示例）"}。原型数据仅驻留内存，刷新恢复示例，不代表真实设备使用数据。`,
      "「全部」汇总当前来源截至今天的全部历史，遵循数据来源筛选，不受日、周、月、年的所选日期影响。",
    ]);
  }

  function selectedRecords() {
    if (state.statsPeriod === "all") return allTimeRecords(sourceRecords());
    return selectFocusRecords(state.records, { period: state.statsPeriod, anchor: state.statsAnchor, includeSamples: state.includeSamples });
  }

  function statsRange() {
    return state.statsPeriod === "all" ? allTimeRange(sourceRecords()) : periodRange(state.statsPeriod, state.statsAnchor);
  }

  function rangeLabel() {
    const range = statsRange();
    if (!range) return "暂无记录";
    const lastDay = new Date(range.end);
    lastDay.setDate(lastDay.getDate() - 1);
    return state.statsPeriod === "day" ? localDateKey(range.start) : `${localDateKey(range.start)} — ${localDateKey(lastDay)}`;
  }

  function isCurrentStatsPeriod(now = new Date()) {
    if (state.statsPeriod === "all") return true;
    return localDateKey(periodRange(state.statsPeriod, state.statsAnchor).start) === localDateKey(periodRange(state.statsPeriod, now).start);
  }

  function weekdayLabel(date) {
    return date.toLocaleDateString("zh-CN", { weekday: "short" });
  }

  function statsPeriodText(now = new Date()) {
    const period = state.statsPeriod;
    if (period === "all") {
      const summary = allTimeFocusSummary(sourceRecords(), now);
      return summary.firstDate ? `${summary.firstDate} 起 · 共 ${summary.calendarDays} 天` : "还没有专注记录";
    }
    const { start, end } = periodRange(period, state.statsAnchor);
    const last = new Date(end);
    last.setDate(last.getDate() - 1);
    const year = date => date.getFullYear() === now.getFullYear() ? "" : `${date.getFullYear()}年`;
    const monthDay = date => `${date.getMonth() + 1}月${date.getDate()}日`;
    const text = period === "day" ? `${year(start)}${monthDay(start)} ${weekdayLabel(start)}`
      : period === "week" ? `${year(start)}${monthDay(start)}–${start.getMonth() === last.getMonth() ? `${last.getDate()}日` : `${start.getFullYear() === last.getFullYear() ? "" : year(last)}${monthDay(last)}`}`
      : period === "month" ? `${start.getFullYear()}年${start.getMonth() + 1}月` : `${start.getFullYear()}年`;
    return isCurrentStatsPeriod(now) ? `${STAT_PERIOD_NAMES[period].current} · ${text}` : text;
  }

  function minutesText(minutes) {
    if (minutes > 0 && minutes < 1) return `${Math.round(minutes * LIMITS.secondsPerMinute)} 秒`;
    return minutes >= UI.minutesPerHour * 10 ? `${Number((minutes / UI.minutesPerHour).toFixed(1))} 小时` : `${Number(minutes.toFixed(1))} 分钟`;
  }

  function recordSecondsOf(record) {
    return record.durationSeconds ?? Math.round(record.durationMinutes * LIMITS.secondsPerMinute);
  }

  function changeStatsPeriod(period) {
    state.statsPeriod = period;
    state.recordLimit = UI.recordPageSize;
    state.statsPickerOpen = false;
    renderStatistics();
  }

  function shiftStatsPeriod(direction) {
    const start = shiftPeriodAnchor(state.statsPeriod, state.statsAnchor, direction);
    if (start.getFullYear() < UI.minYear || start.getFullYear() > UI.maxYear) return toast("日期范围为 1900–2100 年。");
    state.statsAnchor = start;
    state.recordLimit = UI.recordPageSize;
    state.statsPickerOpen = false;
    renderStatistics();
  }

  function setStatsAnchor(date) {
    if (date.getFullYear() < UI.minYear || date.getFullYear() > UI.maxYear) return toast("日期范围为 1900–2100 年。");
    state.statsAnchor = date;
    state.recordLimit = UI.recordPageSize;
    state.statsPickerOpen = false;
    renderStatistics();
    $("statistics-period-label").focus({ preventScroll: true });
  }

  function toggleStatsPicker(open = !state.statsPickerOpen) {
    state.statsPickerOpen = open && state.statsPeriod !== "all";
    if (state.statsPickerOpen) {
      const anchor = state.statsAnchor;
      const lastYear = Math.max(anchor.getFullYear(), Math.min(new Date().getFullYear(), anchor.getFullYear() + UI.pickerYears - 1));
      state.statsPickerCursor = state.statsPeriod === "month" ? new Date(anchor.getFullYear(), 0, 1)
        : state.statsPeriod === "year" ? new Date(Math.min(UI.maxYear, lastYear), 0, 1) : new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    }
    renderStatsNav();
  }

  function renderStatsNav() {
    const all = state.statsPeriod === "all";
    document.querySelectorAll("[data-stat-period]").forEach(button => {
      const selected = button.dataset.statPeriod === state.statsPeriod;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    $("statistics-period-text").textContent = statsPeriodText();
    $("statistics-period-label").disabled = all;
    $("statistics-period-label").setAttribute("aria-expanded", String(state.statsPickerOpen));
    $("statistics-previous").hidden = all;
    $("statistics-next").hidden = all;
    $("statistics-today").hidden = all || isCurrentStatsPeriod();
    if (!all) $("statistics-today").textContent = `回到${STAT_PERIOD_NAMES[state.statsPeriod].current}`;
    $("statistics-anchor").value = localDateKey(state.statsAnchor);
    $("statistics-picker").hidden = !state.statsPickerOpen;
    if (state.statsPickerOpen) renderStatsPicker();
    $("page-statistics").style.setProperty("--stats-bar-height", `${$("statistics-bar").offsetHeight}px`);
  }

  function dailyFocusMinutes() {
    const days = new Map();
    for (const record of sourceRecords()) {
      const key = localDateKey(new Date(record.endedAt));
      days.set(key, (days.get(key) || 0) + recordSecondsOf(record) / LIMITS.secondsPerMinute);
    }
    return days;
  }

  function heatLevel(minutes, peak) {
    return minutes ? Math.max(1, Math.ceil(minutes / peak * UI.heatLevels)) : 0;
  }

  function pickerButton(className, label, pressed, onPick) {
    const button = element("button", className);
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(pressed));
    button.addEventListener("click", onPick);
    return button;
  }

  function renderStatsPicker() {
    const period = state.statsPeriod;
    const cursor = state.statsPickerCursor;
    const days = dailyFocusMinutes();
    const head = element("div", "picker-head");
    const step = period === "year" ? UI.pickerYears : 1;
    const shift = direction => {
      const next = new Date(cursor);
      if (period === "day" || period === "week") next.setMonth(next.getMonth() + direction);
      else next.setFullYear(next.getFullYear() + direction * step);
      if (next.getFullYear() < UI.minYear || next.getFullYear() > UI.maxYear) return toast("日期范围为 1900–2100 年。");
      state.statsPickerCursor = next;
      renderStatsPicker();
    };
    const previous = element("button", "icon-button back-button");
    previous.type = "button";
    previous.setAttribute("aria-label", period === "year" ? "更早的年份" : period === "month" ? "上一年" : "上一月");
    previous.append(icon("arrow"));
    previous.addEventListener("click", () => shift(-1));
    const next = element("button", "icon-button");
    next.type = "button";
    next.setAttribute("aria-label", period === "year" ? "更晚的年份" : period === "month" ? "下一年" : "下一月");
    next.append(icon("arrow"));
    next.addEventListener("click", () => shift(1));
    const firstYear = cursor.getFullYear() - UI.pickerYears + 1;
    head.append(previous, element("strong", "", period === "year" ? `${Math.max(UI.minYear, firstYear)}–${cursor.getFullYear()} 年`
      : period === "month" ? `${cursor.getFullYear()} 年` : `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`), next);
    const body = element("div", `picker-body picker-body--${period}`);
    const anchorKey = localDateKey(state.statsAnchor);
    if (period === "day" || period === "week") {
      const weekdays = element("div", "calendar-weekdays");
      weekdays.setAttribute("aria-hidden", "true");
      weekdays.append(...["一", "二", "三", "四", "五", "六", "日"].map(name => element("span", "", name)));
      const first = periodRange("week", cursor).start;
      const monthEnd = periodRange("month", cursor).end;
      const weeks = [];
      for (const date = new Date(first); date < monthEnd; date.setDate(date.getDate() + UI.weekDays)) weeks.push(new Date(date));
      const cells = weeks.flatMap(week => Array.from({ length: UI.weekDays }, (_, offset) => new Date(week.getFullYear(), week.getMonth(), week.getDate() + offset)));
      const peak = Math.max(0, ...cells.map(date => days.get(localDateKey(date)) || 0));
      const cell = (date, tag) => {
        const key = localDateKey(date);
        const minutes = days.get(key) || 0;
        const node = tag === "button"
          ? pickerButton("picker-day", `${key}，专注 ${minutesText(minutes)}`, key === anchorKey, () => setStatsAnchor(date))
          : element("span", "picker-day");
        node.append(document.createTextNode(String(date.getDate())));
        node.dataset.level = heatLevel(minutes, peak);
        node.classList.toggle("outside", date.getMonth() !== cursor.getMonth());
        node.classList.toggle("today", key === localDateKey(new Date()));
        return node;
      };
      body.append(weekdays);
      if (period === "day") {
        const grid = element("div", "picker-grid");
        grid.append(...cells.map(date => cell(date, "button")));
        body.append(grid);
      } else {
        const selectedWeek = localDateKey(periodRange("week", state.statsAnchor).start);
        body.append(...weeks.map(week => {
          const end = new Date(week.getFullYear(), week.getMonth(), week.getDate() + UI.weekDays - 1);
          const minutes = Array.from({ length: UI.weekDays }, (_, offset) => days.get(localDateKey(new Date(week.getFullYear(), week.getMonth(), week.getDate() + offset))) || 0).reduce((sum, value) => sum + value, 0);
          const row = pickerButton("picker-week", `${localDateKey(week)} 至 ${localDateKey(end)}，专注 ${minutesText(minutes)}`, localDateKey(week) === selectedWeek, () => setStatsAnchor(week));
          row.append(...Array.from({ length: UI.weekDays }, (_, offset) => cell(new Date(week.getFullYear(), week.getMonth(), week.getDate() + offset), "span")));
          return row;
        }));
      }
    } else if (period === "month") {
      const totals = Array.from({ length: 12 }, (_, month) => [...days].filter(([key]) => key.startsWith(`${cursor.getFullYear()}-${String(month + 1).padStart(2, "0")}`)).reduce((sum, [, value]) => sum + value, 0));
      const peak = Math.max(0, ...totals);
      body.append(...totals.map((minutes, month) => {
        const date = new Date(cursor.getFullYear(), month, 1);
        const button = pickerButton("picker-month", `${cursor.getFullYear()} 年 ${month + 1} 月，专注 ${minutesText(minutes)}`, localDateKey(date) === localDateKey(periodRange("month", state.statsAnchor).start), () => setStatsAnchor(date));
        button.dataset.level = heatLevel(minutes, peak);
        button.append(element("strong", "", `${month + 1}月`), element("small", "", minutes ? minutesText(minutes) : "—"));
        return button;
      }));
    } else {
      const years = Array.from({ length: UI.pickerYears }, (_, index) => firstYear + index).filter(year => year >= UI.minYear && year <= UI.maxYear);
      const totals = years.map(year => [...days].filter(([key]) => key.startsWith(`${year}-`)).reduce((sum, [, value]) => sum + value, 0));
      const peak = Math.max(0, ...totals);
      body.append(...years.map((year, index) => {
        const button = pickerButton("picker-month", `${year} 年，专注 ${minutesText(totals[index])}`, year === state.statsAnchor.getFullYear(), () => setStatsAnchor(new Date(year, 0, 1)));
        button.dataset.level = heatLevel(totals[index], peak);
        button.append(element("strong", "", `${year}`), element("small", "", totals[index] ? minutesText(totals[index]) : "—"));
        return button;
      }));
    }
    $("statistics-picker-grid").replaceChildren(head, body);
  }

  function renderStatistics() {
    renderAllTimeSummary();
    const records = selectedRecords();
    const summary = focusSummary(records);
    const all = state.statsPeriod === "all";
    state.statsSelection = { trend: null, hours: null, timeline: null };
    renderStatsNav();
    $("statistics-source").value = state.includeSamples ? "all" : "session";
    $("statistics-total").hidden = all;
    $("statistics-alltime").hidden = !all;
    $("statistics-average-metric").hidden = all;
    $("statistics-total-label").textContent = isCurrentStatsPeriod() ? `${STAT_PERIOD_NAMES[state.statsPeriod].current}专注` : `${STAT_PERIOD_NAMES[state.statsPeriod].other}专注`;
    $("statistics-minutes").textContent = numberLabel(summary.minutes);
    $("statistics-count").textContent = summary.count;
    $("statistics-days").textContent = summary.activeDays;
    $("statistics-average").textContent = numberLabel(summary.averageMinutes);
    renderStatsComparison();
    const sampleCount = records.filter(record => record.source === "sample").length;
    $("statistics-source-note").textContent = `示例 ${sampleCount} 条 / 本次计时 ${records.length - sampleCount} 条 · 刷新重置`;
    $("export-statistics").disabled = records.length === 0;
    $("statistics-timeline-section").hidden = state.statsPeriod !== "day";
    $("statistics-month-section").hidden = state.statsPeriod !== "month";
    $("statistics-trend-section").hidden = ["day", "month"].includes(state.statsPeriod);
    if (state.statsPeriod === "day") renderDayTimeline(records);
    renderFocusTrend(records);
    renderHourDistribution(records);
    renderFocusCategories(records, summary.minutes);
    if (state.statsPeriod === "month") renderFocusCalendar();
    renderFocusRanking(records);
    renderFocusRecords(records);
    updateStatsJumps();
  }

  function renderStatsComparison() {
    const compare = $("statistics-compare");
    if (state.statsPeriod === "all") return void (compare.hidden = true);
    const { current, previous, difference } = comparePeriods(state.records, { period: state.statsPeriod, anchor: state.statsAnchor, includeSamples: state.includeSamples });
    const names = STAT_PERIOD_NAMES[state.statsPeriod];
    const name = isCurrentStatsPeriod() ? names.previous : names.before;
    compare.hidden = !current && !previous;
    const rounded = Math.round(difference);
    compare.textContent = !previous ? `${name}没有记录` : rounded === 0 ? `与${name}持平` : `比${name}${rounded > 0 ? "多" : "少"} ${minutesText(Math.abs(rounded))}`;
    compare.dataset.trend = !previous || rounded === 0 ? "flat" : rounded > 0 ? "up" : "down";
  }

  function dayTimelineSegments(records) {
    const { start, end } = periodRange("day", state.statsAnchor);
    return records.flatMap(record => (record.segments?.length ? record.segments : [record]).map(segment => ({
      record, from: Math.max(start.getTime(), Date.parse(segment.startedAt)), to: Math.min(end.getTime(), Date.parse(segment.endedAt)),
    }))).filter(segment => segment.to > segment.from).sort((left, right) => left.from - right.from);
  }

  function renderDayTimeline(records) {
    const { start, end } = periodRange("day", state.statsAnchor);
    const dayMs = end - start;
    const segments = dayTimelineSegments(records);
    state.statsBins.timeline = segments;
    const marks = segments.map((segment, index) => {
      const mark = element("i");
      mark.style.left = `${(segment.from - start) / dayMs * 100}%`;
      mark.style.width = `${(segment.to - segment.from) / dayMs * 100}%`;
      mark.dataset.index = index;
      return mark;
    });
    const now = Date.now();
    if (now >= start && now < end) {
      const nowMark = element("b", "stats-now");
      nowMark.style.left = `${(now - start) / dayMs * 100}%`;
      marks.push(nowMark);
    }
    $("statistics-timeline").replaceChildren(...marks);
    renderChartSelection("timeline");
  }

  function renderFocusTrend(records) {
    const trend = state.statsPeriod === "all" ? focusMonthlyTrend(sourceRecords())
      : ["week", "year"].includes(state.statsPeriod) ? focusTrend(records, state.statsPeriod, state.statsAnchor) : [];
    state.statsBins.trend = trend;
    const peak = Math.max(0, ...trend.map(bin => bin.minutes));
    const total = trend.reduce((sum, bin) => sum + bin.minutes, 0);
    $("statistics-trend-title").textContent = state.statsPeriod === "all" ? "每月专注时长" : "专注时长趋势";
    $("statistics-trend").dataset.peak = peak ? minutesText(peak) : "";
    $("statistics-trend").replaceChildren(...trend.map(bin => {
      const column = element("div", "trend-column");
      const bar = element("div", `trend-bar${bin.minutes === 0 ? " empty" : bin.minutes === peak ? " peak" : ""}`);
      bar.style.height = `${peak ? bin.minutes / peak * 100 : 0}%`;
      column.append(bar);
      return column;
    }));
    const labels = trend.length <= UI.weekDays ? trend : Array.from({ length: UI.chartAxisLabels }, (_, index) => trend[Math.round(index * (trend.length - 1) / (UI.chartAxisLabels - 1))]);
    $("statistics-axis").replaceChildren(...labels.map(bin => element("span", "", bin.label)));
    $("statistics-trend-note").textContent = total ? "按专注结束时刻汇总；点按或左右滑动查看每一项。" : "这个周期还没有已完成记录。开始一段专注，让这里慢慢充实。";
    renderChartSelection("trend");
  }

  function renderHourDistribution(records) {
    const bins = focusHourDistribution(records);
    state.statsBins.hours = bins;
    const peak = Math.max(0, ...bins.map(bin => bin.minutes));
    $("statistics-hours").dataset.peak = peak ? minutesText(peak) : "";
    $("statistics-hours").replaceChildren(...bins.map(bin => {
      const column = element("div", "trend-column");
      const bar = element("div", `trend-bar hour-bar${bin.minutes === 0 ? " empty" : bin.minutes === peak ? " peak" : ""}`);
      bar.style.height = `${peak ? bin.minutes / peak * 100 : 0}%`;
      bar.dataset.minutes = bin.minutes;
      column.append(bar);
      return column;
    }));
    $("statistics-hours-note").textContent = records.length ? "按实际专注区间逐小时拆分，暂停时间不计入；点按或左右滑动查看具体时段。" : "当前周期暂无已完成的专注时段。";
    renderChartSelection("hours");
  }

  function hourLabel(hour) {
    return `${String(hour).padStart(2, "0")}:00–${String(hour + 1).padStart(2, "0")}:00`;
  }

  function defaultChartIndex(kind) {
    const bins = state.statsBins[kind] || [];
    if (kind === "timeline" || !bins.length) return null;
    const peak = Math.max(0, ...bins.map(bin => bin.minutes));
    return peak ? bins.findIndex(bin => bin.minutes === peak) : null;
  }

  function renderChartSelection(kind) {
    const bins = state.statsBins[kind] || [];
    const chart = $({ trend: "statistics-trend", hours: "statistics-hours", timeline: "statistics-timeline" }[kind]);
    const selected = state.statsSelection[kind];
    const index = selected ?? defaultChartIndex(kind);
    let text;
    if (kind === "timeline") {
      const segment = bins[index];
      text = segment ? `${clockLabel(new Date(segment.from))}–${clockLabel(new Date(segment.to))} · ${segment.record.focusItemTitle} · ${minutesText((segment.to - segment.from) / LIMITS.millisecondsPerSecond / LIMITS.secondsPerMinute)}`
        : bins.length ? `${bins.length} 段专注 · ${clockLabel(new Date(bins[0].from))} 开始 · ${clockLabel(new Date(bins.at(-1).to))} 结束` : "这一天没有专注记录";
      chart.querySelectorAll("i").forEach(mark => mark.classList.toggle("selected", Number(mark.dataset.index) === selected));
    } else {
      const bin = bins[index];
      const label = bin ? (kind === "hours" ? hourLabel(index) : bin.label) : "";
      text = !bin ? (kind === "hours" ? "这个周期还没有专注时段" : "这个周期还没有专注记录")
        : selected === null ? `${kind === "hours" ? "最专注" : "最多"} ${label} · ${minutesText(bin.minutes)}` : `${label} · ${minutesText(bin.minutes)}`;
      chart.querySelectorAll(".trend-bar").forEach((bar, barIndex) => bar.classList.toggle("selected", barIndex === selected));
    }
    chart.classList.toggle("has-selection", selected !== null);
    $({ trend: "statistics-trend-readout", hours: "statistics-hours-readout", timeline: "statistics-timeline-readout" }[kind]).textContent = text;
    chart.setAttribute("aria-valuemax", String(Math.max(0, bins.length - 1)));
    chart.setAttribute("aria-valuenow", String(index ?? 0));
    chart.setAttribute("aria-valuetext", text);
  }

  function bindChartScrub(chart, kind) {
    const count = () => (state.statsBins[kind] || []).length;
    const pick = event => {
      const box = chart.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      if (kind !== "timeline") return Math.min(count() - 1, Math.floor(ratio * count()));
      const { start, end } = periodRange("day", state.statsAnchor);
      const time = start.getTime() + ratio * (end - start);
      const segments = state.statsBins.timeline;
      const distance = segment => time < segment.from ? segment.from - time : time > segment.to ? time - segment.to : 0;
      return segments.reduce((best, segment, index) => distance(segment) < distance(segments[best]) ? index : best, 0);
    };
    const choose = index => {
      if (!count()) return;
      state.statsSelection[kind] = index;
      renderChartSelection(kind);
    };
    chart.addEventListener("pointerdown", event => {
      if (!count()) return;
      chart.setPointerCapture(event.pointerId);
      choose(pick(event));
    });
    chart.addEventListener("pointermove", event => {
      if (chart.hasPointerCapture(event.pointerId) || event.pointerType === "mouse") choose(pick(event));
    });
    chart.addEventListener("keydown", event => {
      const total = count();
      if (!total) return;
      const current = state.statsSelection[kind] ?? defaultChartIndex(kind) ?? -1;
      const next = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1, ArrowUp: current + 1, Home: 0, End: total - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      choose(Math.max(0, Math.min(total - 1, next)));
    });
  }

  function updateStatsJumps() {
    if ($("page-statistics").hidden) return;
    const buttons = [...document.querySelectorAll("[data-stats-jump]")];
    const limit = $("statistics-bar").getBoundingClientRect().bottom + UI.jumpOffset;
    const content = $("phone-content");
    let active = buttons[0];
    for (const button of buttons) if (document.getElementById(button.dataset.statsJump).getBoundingClientRect().top <= limit) active = button;
    if (content.scrollTop > 0 && content.scrollTop + content.clientHeight >= content.scrollHeight - 2) active = buttons.at(-1);
    buttons.forEach(button => button === active ? button.setAttribute("aria-current", "true") : button.removeAttribute("aria-current"));
  }

  function renderFocusCategories(records, total) {
    const categories = focusBreakdown(records, "category");
    let angle = 0;
    const segments = categories.map((category, index) => {
      const start = angle;
      angle += category.minutes / total * UI.fullCircle;
      return `${CATEGORY_COLORS[index % CATEGORY_COLORS.length]} ${start}deg ${angle}deg`;
    });
    const hours = total >= UI.minutesPerHour * 10;
    $("statistics-donut-total").textContent = hours ? Number((total / UI.minutesPerHour).toFixed(1)) : Math.round(total);
    $("statistics-donut-unit").textContent = hours ? "小时" : "分钟";
    $("statistics-donut").style.background = segments.length ? `conic-gradient(${segments.join(",")})` : "#f2f2f2";
    $("statistics-donut").setAttribute("aria-label", categories.length ? `共 ${minutesText(total)}：${categories.map(item => `${item.name} ${numberLabel(item.minutes)} 分钟`).join("；")}` : "暂无分类统计");
    $("statistics-categories").replaceChildren(...categories.map((category, index) => {
      const item = element("div", "category-item");
      const heading = element("div");
      const dot = element("i");
      dot.style.background = CATEGORY_COLORS[index % CATEGORY_COLORS.length];
      heading.append(dot, element("span", "", category.name));
      item.append(heading, element("small", "", `${numberLabel(category.minutes)} 分钟 · ${Math.round(category.minutes / total * 100)}%`));
      return item;
    }));
    if (!categories.length) $("statistics-categories").append(element("p", "data-note", "完成专注后，查看你把时间留给了什么。"));
  }

  function renderFocusCalendar() {
    const days = monthActivity(sourceRecords(), state.statsAnchor);
    const first = new Date(state.statsAnchor.getFullYear(), state.statsAnchor.getMonth(), 1);
    const offset = (first.getDay() + UI.weekDays - 1) % UI.weekDays;
    const peak = Math.max(0, ...days.map(day => day.minutes));
    const cells = Array.from({ length: offset }, () => element("span"));
    const today = localDateKey(new Date());
    $("statistics-calendar-title").textContent = `${first.getFullYear()} 年 ${first.getMonth() + 1} 月`;
    days.forEach((day, index) => {
      const cell = element("button", "calendar-day", index + 1);
      cell.dataset.level = heatLevel(day.minutes, peak);
      cell.classList.toggle("today", day.date === today);
      cell.setAttribute("aria-label", `${day.date}，专注 ${numberLabel(day.minutes)} 分钟，${day.count} 次专注`);
      cell.title = `${day.date} · ${day.minutes} 分钟`;
      cell.addEventListener("click", () => {
        state.statsAnchor = new Date(first.getFullYear(), first.getMonth(), index + 1);
        changeStatsPeriod("day");
        $("phone-content").scrollTop = 0;
        $("statistics-heading").focus({ preventScroll: true });
      });
      cells.push(cell);
    });
    $("statistics-calendar").replaceChildren(...cells);
  }

  function renderFocusRanking(records) {
    const ranking = focusBreakdown(records, "focusItemTitle");
    const maximum = ranking[0]?.minutes || 1;
    $("statistics-ranking").replaceChildren(...ranking.map((item, index) => {
      const row = element("li");
      const detail = element("div", "rank-detail");
      const heading = element("div", "rank-heading");
      heading.append(element("span", "", item.name), element("small", "", `${numberLabel(item.minutes)} 分钟 / ${item.count} 次`));
      const track = element("div", "rank-track");
      const fill = element("div");
      fill.style.width = `${item.minutes / maximum * 100}%`;
      track.append(fill);
      detail.append(heading, track);
      row.append(element("span", "rank-number", String(index + 1)), detail);
      return row;
    }));
    if (!ranking.length) $("statistics-ranking").append(element("li", "data-note", "暂无专注项投入记录。"));
  }

  function recordDayHeading(date) {
    const prefix = localDateKey(date) === localDateKey(new Date()) ? "今天 · " : "";
    return `${prefix}${date.getFullYear() === new Date().getFullYear() ? "" : `${date.getFullYear()}年`}${date.getMonth() + 1}月${date.getDate()}日 ${weekdayLabel(date)}`;
  }

  function recordRow(record) {
    const row = element("li", "record-row");
    row.dataset.recordId = record.id;
    const ended = new Date(record.endedAt);
    const started = new Date(record.startedAt);
    const expanded = state.openRecords.has(record.id);
    const toggle = element("button", "record-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", String(expanded));
    const crossDay = localDateKey(started) !== localDateKey(ended);
    const heading = element("span", "record-heading");
    heading.append(element("strong", "", record.focusItemTitle), element("span", "", formatTime(recordSecondsOf(record))));
    toggle.append(element("span", "record-time", `${crossDay ? `${started.getMonth() + 1}/${started.getDate()} ` : ""}${clockLabel(started)}–${clockLabel(ended)}`), heading);
    if (record.source === "session" && !record.progress) toggle.append(element("span", "record-flag", "待补写"));
    toggle.append(icon("arrow"));
    const detail = element("div", "record-detail");
    detail.hidden = !expanded;
    const timeOptions = { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false };
    detail.append(element("div", "record-meta", `${TIMING_NAMES[record.timerMode || "countdown"]} · ${record.category} · ${record.source === "sample" ? "示例记录" : "本次计时"}\n${crossDay ? `${localDateKey(started)} ` : ""}${started.toLocaleTimeString("zh-CN", timeOptions)} — ${ended.toLocaleTimeString("zh-CN", timeOptions)}`));
    if (record.progress) detail.append(element("p", "project-progress-note", `${record.progress.percent == null ? "" : `完成度 ${record.progress.percent}% · `}${record.progress.note}`));
    const progress = element("button", "text-button record-progress-button", record.progress ? "编辑进度" : "补写进度");
    progress.dataset.recordId = record.id;
    progress.addEventListener("click", () => progressEditor(record.id));
    detail.append(progress);
    toggle.addEventListener("click", () => {
      const open = detail.hidden;
      detail.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) state.openRecords.add(record.id);
      else state.openRecords.delete(record.id);
    });
    row.append(toggle, detail);
    return row;
  }

  function renderFocusRecords(records) {
    $("statistics-record-count").textContent = `${records.length} 条记录`;
    const totals = new Map();
    for (const record of records) {
      const key = localDateKey(new Date(record.endedAt));
      const total = totals.get(key) || { count: 0, seconds: 0 };
      totals.set(key, { count: total.count + 1, seconds: total.seconds + recordSecondsOf(record) });
    }
    let currentDay = null;
    const items = [];
    for (const record of records.slice(0, state.recordLimit)) {
      const ended = new Date(record.endedAt);
      const key = localDateKey(ended);
      if (key !== currentDay) {
        currentDay = key;
        const total = totals.get(key);
        const header = element("li", "record-day");
        header.append(element("strong", "", recordDayHeading(ended)), element("span", "", `${total.count} 次 · ${minutesText(total.seconds / LIMITS.secondsPerMinute)}`));
        items.push(header);
      }
      items.push(recordRow(record));
    }
    $("statistics-records").replaceChildren(...items);
    if (!records.length) $("statistics-records").append(element("li", "data-note", "暂无记录；可切换日期或选择包含示例数据。"));
    $("statistics-more").hidden = records.length <= state.recordLimit;
    $("statistics-more").textContent = `查看更多记录（已显示 ${Math.min(records.length, state.recordLimit)} / ${records.length}）`;
  }

  function exportStatistics() {
    tickTimer();
    const records = selectedRecords();
    if (!records.length) return toast("当前范围没有可导出的专注记录。");
    const range = statsRange();
    const summary = focusSummary(records);
    const sampleCount = records.filter(record => record.source === "sample").length;
    const form = element("form");
    form.append(element("p", "export-summary", `${rangeLabel()}\n${records.length} 条记录，共 ${numberLabel(summary.minutes)} 分钟。`));
    form.append(element("div", "modal-notice", `本次导出含 ${sampleCount} 条示例、${records.length - sampleCount} 条本次计时记录。文件会标注来源；如只需自己的计时，请先将数据范围切换为「仅本次计时」。`));
    field(form, "文件格式", "format", "CSV（Excel 可打开）", { choices: ["CSV（Excel 可打开）", "JSON（明细与汇总）"] });
    form.append(element("p", "data-note", "点击下载时重新汇总最新完成记录，不受明细分页影响。CSV 使用 UTF-8 编码及本地时区；JSON 包含统计口径与范围，不是完整 APP 备份。"));
    const button = element("button", "primary-button", "下载统计文件");
    button.type = "submit";
    form.append(button);
    form.addEventListener("submit", event => {
      event.preventDefault();
      tickTimer();
      const records = selectedRecords();
      const summary = focusSummary(records);
      const sampleCount = records.filter(record => record.source === "sample").length;
      const isCsv = new FormData(form).get("format").startsWith("CSV");
      const payload = isCsv ? exportFocusCsv(records) : JSON.stringify({ schemaVersion: 1, kind: "focus-statistics",
        exportedAt: new Date().toISOString(), period: state.statsPeriod, range: { start: range.start.toISOString(), endExclusive: range.end.toISOString() },
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, grouping: "local-completion-date", activeDayAverage: true,
        includesSamples: sampleCount > 0, summary, allTimeSummary: allTimeFocusSummary(sourceRecords()),
        allTimeScope: "all-records-matching-source-filter-through-today", hourDistribution: focusHourDistribution(records),
        hourDistributionBasis: "completed-records-active-segments-local-hour", records,
        progressHistory: state.progressEntries.filter(entry => records.some(record => record.id === entry.recordId)) }, null, UI.jsonIndent);
      const blob = new Blob([payload], { type: isCsv ? "text/csv;charset=utf-8" : "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = element("a");
      link.href = url;
      link.download = `专注统计_${localDateKey(range.start)}_${state.statsPeriod}_${sampleCount ? "含示例" : "本次计时"}.${isCsv ? "csv" : "json"}`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), UI.exportReleaseMs);
      closeModal();
      toast("已发起统计文件下载，请在浏览器下载列表查看。");
    });
    showModal("导出专注统计", form);
  }

  function renderUsage() {
    const now = new Date();
    const period = USAGE_PERIODS.includes(state.period) ? state.period : "today";
    const today = usagePeriodSummary(state.records, "today", now);
    const data = period === "today" ? today : usagePeriodSummary(state.records, period, now);
    const names = { today: "今日", week: "本周", month: "本月", year: "全年" };
    $("usage-total-label").textContent = `${names[period]}屏幕使用`;
    $("usage-total").replaceChildren(element("strong", "", Math.floor(data.total / LIMITS.secondsPerMinute)), document.createTextNode(" 小时 "), element("strong", "", data.total % LIMITS.secondsPerMinute), document.createTextNode(" 分钟"));
    const average = Math.round(data.total / Math.max(1, data.bars.length));
    $("usage-comparison").textContent = period === "today" ? "比昨日少 36 分钟，继续保持"
      : period === "year" ? `月均约 ${durationLabel(average)} · 示例统计`
      : `日均约 ${durationLabel(average)} · 示例统计`;
    document.querySelectorAll("[data-period]").forEach(button => {
      const selected = button.dataset.period === period;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    $("usage-day").hidden = period !== "today";
    $("usage-week").hidden = period === "today";
    $("usage-week").dataset.range = period;
    $("usage-week").classList.toggle("dense", period === "month");
    if (period === "today") renderUsageRibbon(today, now);
    else renderUsageChart(data, period);
    renderGoalRing(today.total);
    renderNightCard(data.nightMinutes, period === "today" ? today.lastNightUse : null, period);
    $("usage-list-caption").textContent = period === "today" ? "按使用时长 · 示例" : `${names[period]}累计 · 示例`;
    const glyphs = new Map(USAGE.today.apps.map(app => [app.name, app]));
    const apps = data.apps.map(app => ({ ...glyphs.get(app.name), ...app }));
    $("usage-apps").replaceChildren(...apps.map(app => {
      const row = element("div", "app-row");
      const avatar = element("div", "app-avatar", app.glyph);
      avatar.style.background = app.color;
      avatar.style.color = app.ink;
      const details = element("div", "app-details");
      const heading = element("div");
      heading.append(element("span", "", app.name), element("small", "", durationLabel(app.minutes)));
      const filled = data.total ? Math.round(app.minutes / data.total * UI.gaugeTicks) : 0;
      const ticks = element("span", "project-gauge-ticks app-ticks");
      ticks.setAttribute("aria-hidden", "true");
      ticks.append(...Array.from({ length: UI.gaugeTicks }, (_, tick) => element("i", tick < filled ? "on" : "")));
      details.append(heading, ticks);
      row.append(avatar, details);
      return row;
    }));
  }

  /** 今日双轨刻度尺：上轨示例用屏，下轨本次会话里真实的专注片段；夜间区段由 CSS 铺底。 */
  function renderUsageRibbon(day, now) {
    const { start, end } = periodRange("day", now);
    const dayMs = end - start;
    const focus = focusSpans(state.records, start, end);
    const marks = spans => spans.map(([from, to], index) => {
      const mark = element("i");
      mark.style.setProperty("--i", index);
      mark.style.left = `${(from - start) / dayMs * 100}%`;
      mark.style.width = `${(to - from) / dayMs * 100}%`;
      return mark;
    });
    $("usage-screen-track").replaceChildren(...marks(day.spans.map(span => [span.from, span.to])));
    $("usage-focus-track").replaceChildren(...marks(focus));
    const focusMinutes = Math.round(focus.reduce((sum, [from, to]) => sum + to - from, 0) / (LIMITS.secondsPerMinute * LIMITS.millisecondsPerSecond));
    $("usage-ribbon").setAttribute("aria-label", `今天示例用屏 ${durationLabel(day.total)}，专注 ${durationLabel(focusMinutes)}，专注期间拿起手机 ${day.overlapCount} 次。点按放大查看细节`);
    const legend = [element("i", "screen"), document.createTextNode(`用屏 ${durationLabel(day.total)}`), element("i", "focus"), document.createTextNode(`专注 ${durationLabel(focusMinutes)}`)];
    if (focus.length) legend.push(element("span", "usage-overlap", day.overlapCount ? `专注时拿起手机 ${day.overlapCount} 次` : "专注时没有拿起手机"));
    $("usage-focus-legend").replaceChildren(...legend);
  }

  /**
   * 刻度尺放大面板：上方是可左右滚动的放大时间轴（每小时 56px，由 CSS 的 --hours 决定总宽），
   * 下方按时间顺序列出每段用屏与专注，与专注重叠的用屏标出「专注中」。点轴上片段跳到对应行。
   */
  function usageRibbonDetail() {
    const now = new Date();
    const { start, end } = periodRange("day", now);
    const minuteMs = LIMITS.secondsPerMinute * LIMITS.millisecondsPerSecond;
    const focusRecords = selectFocusRecords(state.records, { period: "day", anchor: now });
    const focus = focusRecords.flatMap(record => focusSpans([record], start, end).map(([from, to]) => ({ from, to, title: record.focusItemTitle || "专注" })));
    const day = usageDaySummary(sampleUsageSegments(now), focus.map(span => [span.from, span.to]), now);
    const events = [
      ...day.spans.map(span => ({ ...span, kind: "screen", title: span.app, overlap: focus.some(item => span.from < item.to && item.from < span.to) })),
      ...focus.map(span => ({ ...span, kind: "focus" })),
    ].sort((left, right) => left.from - right.from || (left.kind === "focus" ? -1 : 1));
    const hourMs = UI.minutesPerHour * minuteMs;
    const hours = Math.round((end - start) / hourMs);
    const content = element("div", "usage-zoom");
    const scroller = element("div", "usage-zoom-scroll");
    const axis = element("div", "usage-zoom-axis");
    axis.style.setProperty("--hours", hours);
    const lanes = { screen: element("div", "usage-zoom-lane screen"), focus: element("div", "usage-zoom-lane focus") };
    const list = element("ol", "usage-zoom-list");
    const rows = events.map((event, index) => {
      const label = `${clockLabel(new Date(event.from))}–${clockLabel(new Date(event.to))}`;
      const minutes = Math.max(1, Math.round((event.to - event.from) / minuteMs));
      const mark = element("button", "usage-zoom-mark");
      mark.type = "button";
      mark.style.left = `${(event.from - start) / hourMs * 100 / hours}%`;
      mark.style.width = `${(event.to - event.from) / hourMs * 100 / hours}%`;
      mark.setAttribute("aria-label", `${label} ${event.kind === "focus" ? "专注" : "用屏"} ${event.title} ${durationLabel(minutes)}`);
      lanes[event.kind].append(mark);
      const row = element("li", `usage-zoom-row ${event.kind}${event.overlap ? " overlap" : ""}`);
      row.id = `usage-zoom-row-${index}`;
      const name = element("strong", "", event.title);
      if (event.overlap) name.append(element("em", "", "专注中"));
      row.append(element("span", "usage-zoom-time", label), element("i"), name, element("small", "", durationLabel(minutes)));
      mark.addEventListener("click", () => {
        list.querySelector(".selected")?.classList.remove("selected");
        axis.querySelector(".usage-zoom-mark.selected")?.classList.remove("selected");
        row.classList.add("selected");
        mark.classList.add("selected");
        row.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      });
      return row;
    });
    const hourLabels = element("div", "usage-zoom-hours");
    hourLabels.setAttribute("aria-hidden", "true");
    hourLabels.append(...Array.from({ length: hours + 1 }, (_, hour) => {
      const label = element("span", "", String(hour));
      label.style.left = `${hour / hours * 100}%`;
      return label;
    }));
    const nowLine = element("b", "usage-zoom-now");
    nowLine.style.left = `${(now - start) / hourMs * 100 / hours}%`;
    axis.append(lanes.screen, lanes.focus, nowLine, hourLabels);
    scroller.append(axis);
    const summary = element("p", "usage-zoom-summary");
    summary.append(element("i", "screen"), document.createTextNode(`用屏 ${day.spans.length} 段 · ${durationLabel(day.total)}`),
      element("i", "focus"), document.createTextNode(`专注 ${focus.length} 段 · ${durationLabel(Math.round(focus.reduce((sum, span) => sum + span.to - span.from, 0) / minuteMs))}`));
    list.append(...rows);
    if (!rows.length) list.append(element("li", "usage-zoom-empty", "今天还没有记录。"));
    content.append(summary, scroller, element("p", "usage-zoom-hint", "左右滑动查看全天，点片段定位到下方明细。用屏为示例数据。"), list);
    showModal(`${now.getMonth() + 1}月${now.getDate()}日 · 时间细节`, content, "usage-zoom-sheet");
    scroller.scrollLeft = Math.max(0, (now - start) / (end - start) * scroller.scrollWidth - scroller.clientWidth * 0.6);
  }

  function usageBarCaption(bar, period) {
    const name = period === "week" ? `周${bar.label}` : period === "month" ? `${bar.label}日` : bar.label;
    return `${name} · 用屏 ${durationLabel(bar.minutes)} · 专注 ${durationLabel(bar.focusMinutes)}`;
  }

  /** 本周/本月按日、全年按月：灰色示例用屏，暖橙同一档真实专注，共用纵轴；当前档深灰。轴上标出每一档日期，点柱显示该档用屏与专注。 */
  function renderUsageChart(data, period) {
    const names = { week: "本周", month: "本月", year: "全年" };
    const maximum = Math.max(1, ...data.bars.flatMap(bar => [bar.minutes, bar.focusMinutes]));
    const currentIndex = data.bars.findIndex(bar => bar.current);
    let selected = state.usageChartSelection;
    if (!Number.isInteger(selected) || selected < 0 || selected >= data.bars.length) {
      selected = currentIndex < 0 ? 0 : currentIndex;
      state.usageChartSelection = selected;
    }
    $("usage-week").style.setProperty("--bars", data.bars.length);
    $("usage-chart").classList.toggle("dense", period === "month");
    $("usage-chart").classList.toggle("year-bars", period === "year");
    $("chart-labels").classList.toggle("dense", period === "month");
    $("usage-chart").replaceChildren(...data.bars.map((bar, index) => {
      const column = element("div", `bar-column${index === selected ? " selected" : ""}`);
      column.setAttribute("role", "listitem");
      column.tabIndex = 0;
      column.setAttribute("aria-label", usageBarCaption(bar, period));
      const screen = element("div", `chart-bar${bar.current ? " highlight" : ""}`);
      screen.style.height = `${bar.minutes / maximum * 100}%`;
      const focusBar = element("div", "chart-focus");
      focusBar.style.height = `${bar.focusMinutes / maximum * 100}%`;
      focusBar.hidden = !bar.focusMinutes;
      column.append(screen, focusBar);
      const pick = () => {
        if (state.usageChartSelection === index) return;
        state.usageChartSelection = index;
        renderUsageChart(data, period);
      };
      column.addEventListener("click", pick);
      column.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(); } });
      return column;
    }));
    $("usage-chart").setAttribute("aria-label", `示例${names[period]}用屏与专注柱状图，点柱查看具体时长`);
    $("chart-labels").replaceChildren(...data.bars.map((bar, index) => element("span", index === selected ? "on" : "", bar.label)));
    $("chart-caption").textContent = usageBarCaption(data.bars[selected], period);
    if (period === "month") {
      const scroller = $("usage-chart").parentElement;
      const mark = $("usage-chart").children[selected];
      if (scroller && mark) scroller.scrollLeft = Math.max(0, mark.offsetLeft - scroller.clientWidth / 2 + mark.offsetWidth / 2);
    }
  }

  /** 目标刻度环：40 格按已用 / 目标点亮，超出部分从起点再走一圈并换深色。 */
  function renderGoalRing(used) {
    const ratio = used / state.goal;
    const lit = Math.min(UI.goalTicks, Math.round(ratio * UI.goalTicks));
    const over = Math.min(UI.goalTicks, Math.round(Math.max(0, ratio - 1) * UI.goalTicks));
    $("goal-ring-ticks").replaceChildren(...Array.from({ length: UI.goalTicks }, (_, tick) => {
      const mark = element("i", tick < over ? "over" : tick < lit ? "on" : "");
      mark.style.setProperty("--k", tick);
      return mark;
    }));
    $("goal-percent").textContent = `${Math.round(ratio * 100)}%`;
    $("goal-target").textContent = `目标 ${durationLabel(state.goal)}`;
    $("edit-goal").setAttribute("aria-label", `每日使用目标 ${durationLabel(state.goal)}，已用 ${Math.round(ratio * 100)}%，点按修改`);
    const remaining = state.goal - used;
    $("goal-summary").textContent = remaining > 0 ? `今天还剩 ${durationLabel(remaining)}，留一点时间给生活。` : remaining === 0 ? "今天已达到目标时长，休息一下吧。" : `今天已超出目标 ${durationLabel(-remaining)}，给眼睛一点休息。`;
  }

  function renderNightCard(minutes, lastUse, period) {
    const isToday = period === "today";
    const rangeName = { today: "昨夜", week: "本周", month: "本月", year: "全年" }[period];
    $("night-card").classList.toggle("quiet", minutes === 0);
    $("night-title").textContent = isToday ? `昨夜足迹 · ${minutes ? durationLabel(minutes) : "没有"}` : `${rangeName}夜间足迹 · ${durationLabel(minutes)}`;
    $("night-summary").textContent = !minutes ? "23 点到 5 点没有拿起手机，昨晚睡得很安静。"
      : isToday ? `最后一次放下手机是 ${clockLabel(lastUse)}，今晚试着早一点说晚安。`
      : `${rangeName} 23 点到 5 点共用了 ${durationLabel(minutes)}，夜里的时间留给睡眠吧。`;
  }

  /**
   * 目标时长滚轮：小时 0–24、分钟按 5 分钟一档，两列 scroll-snap 各自滚动，
   * 停下后吸附到正中的格子。方向键 / PageUp / PageDown 逐格移动，点格子直接选中。
   */
  function wheelColumn(label, values, selected, format) {
    const column = element("div", "goal-wheel-column");
    const list = element("div", "goal-wheel-list");
    list.tabIndex = 0;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", label);
    const options = values.map(value => {
      const option = element("div", "goal-wheel-option", format(value));
      option.setAttribute("role", "option");
      option.dataset.value = value;
      option.addEventListener("click", () => select(value, true));
      return option;
    });
    list.append(element("div", "goal-wheel-pad"), ...options, element("div", "goal-wheel-pad"));
    column.append(list, element("span", "goal-wheel-unit", label));
    let current = selected;
    const smooth = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    function mark(value) {
      current = value;
      options.forEach(option => {
        const on = Number(option.dataset.value) === value;
        option.classList.toggle("selected", on);
        option.setAttribute("aria-selected", String(on));
      });
      column.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function select(value, animate) {
      const index = values.indexOf(value);
      list.scrollTo({ top: index * options[0].offsetHeight, behavior: animate ? smooth() : "auto" });
      mark(value);
    }
    let settle = null;
    list.addEventListener("scroll", () => {
      const index = Math.min(values.length - 1, Math.max(0, Math.round(list.scrollTop / options[0].offsetHeight)));
      if (values[index] !== current) mark(values[index]);
      clearTimeout(settle);
      settle = setTimeout(() => select(current, true), 120);
    });
    list.addEventListener("keydown", event => {
      const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3 }[event.key];
      if (!step) return;
      event.preventDefault();
      select(values[Math.min(values.length - 1, Math.max(0, values.indexOf(current) + step))], true);
    });
    return { column, value: () => current, select: value => select(value, false) };
  }

  function goalSettings() {
    const form = element("form", "goal-form");
    const maxHours = LIMITS.maxGoalMinutes / UI.minutesPerHour;
    const minuteStep = 5;
    const hours = wheelColumn("小时", Array.from({ length: maxHours + 1 }, (_, value) => value), Math.floor(state.goal / UI.minutesPerHour), String);
    const minutes = wheelColumn("分钟", Array.from({ length: UI.minutesPerHour / minuteStep }, (_, index) => index * minuteStep),
      Math.round(state.goal % UI.minutesPerHour / minuteStep) * minuteStep % UI.minutesPerHour, value => String(value).padStart(2, "0"));
    const wheels = element("div", "goal-wheels");
    wheels.append(hours.column, minutes.column);
    const preview = element("p", "goal-wheel-preview");
    const total = () => hours.value() * UI.minutesPerHour + minutes.value();
    const actions = element("div", "goal-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const save = element("button", "primary-button", "保存目标");
    save.type = "submit";
    actions.append(cancel, save);
    form.addEventListener("change", () => {
      const goal = total();
      const valid = integerInRange(goal, LIMITS.minGoalMinutes, LIMITS.maxGoalMinutes);
      preview.textContent = valid ? `每天 ${durationLabel(goal)}` : "目标需在 30 分钟到 24 小时之间";
      preview.classList.toggle("invalid", !valid);
      save.disabled = !valid;
    });
    form.append(element("div", "modal-notice", "使用固定的示例数据演示目标进度，不会限制任何应用。"), wheels, preview, actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const goal = total();
      if (!integerInRange(goal, LIMITS.minGoalMinutes, LIMITS.maxGoalMinutes)) return toast("每日目标需在 30 分钟到 24 小时之间。");
      state.goal = goal;
      closeModal();
      renderUsage();
      toast("目标已更新，仅用于本次演示。");
    });
    showModal("给屏幕时间一点边界", form);
    hours.select(hours.value());
    minutes.select(minutes.value());
  }

  document.documentElement.style.setProperty("--todo-finish-hold", `${TODO_UI.finishHoldMs}ms`);
  document.documentElement.style.setProperty("--todo-finish-collapse", `${TODO_UI.finishCollapseMs}ms`);
  document.documentElement.style.setProperty("--finish-reveal", `${UI.finishRevealMs}ms`);
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", event => {
    if (!event.matches) return;
    [...state.finishingTasks.keys()].forEach(cancelTaskFinish);
    $("done-count").classList.remove("pulse");
    renderTasks();
  });
  $("done-count").addEventListener("animationend", () => $("done-count").classList.remove("pulse"));
  $("close-modal").addEventListener("click", closeModal);
  /* 我的：净资产、心愿与生活概览。金额只在内存，隐藏金额只影响显示。 */
  const MONEY = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });

  function money(value, { sign = false } = {}) {
    if (state.hideAmounts) return "¥ ••••";
    const prefix = sign && value > 0 ? "+" : value < 0 ? "−" : "";
    return `${prefix}¥${MONEY.format(Math.abs(value))}`;
  }

  function shownAssetMoney(value, { sign = false } = {}) {
    return state.hideAmounts ? "金额已隐藏" : money(value, { sign });
  }

  function assetAccount(id) {
    return state.assetAccounts.find(account => account.id === id);
  }

  function formError() {
    const validation = element("div", "modal-notice");
    validation.hidden = true;
    validation.setAttribute("role", "alert");
    return validation;
  }

  function showFormError(validation, error) {
    validation.textContent = error.message;
    validation.hidden = false;
  }

  function sheetActions(cancelLabel, onCancel, saveLabel) {
    const actions = element("div", "modal-actions");
    const save = element("button", "primary-button", saveLabel);
    save.type = "submit";
    actions.append(taskButton(cancelLabel, "secondary-button", onCancel), save);
    return actions;
  }

  function sparkline(series, selectedIndex, compact = false) {
    const ns = "http://www.w3.org/2000/svg";
    const width = 360;
    const height = compact ? 32 : 80;
    const pad = 8;
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const known = series.map((point, index) => ({ point, index })).filter(item => item.point.known);
    if (!known.length) return svg;
    if (!compact) {
      [0.25, 0.5, 0.75].forEach(fraction => {
        const grid = document.createElementNS(ns, "line");
        grid.setAttribute("x1", "0");
        grid.setAttribute("x2", String(width));
        grid.setAttribute("y1", String((height * fraction).toFixed(1)));
        grid.setAttribute("y2", String((height * fraction).toFixed(1)));
        grid.setAttribute("class", "asset-gridline");
        svg.append(grid);
      });
    }
    const values = known.map(item => item.point.net);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const x = index => (index + 0.5) * width / series.length;
    const y = value => max === min
      ? height / 2
      : height - pad - (value - min) / span * (height - pad * 2);
    const points = known.map(({ point, index }) => [x(index), y(point.net), point, index]);
    if (!compact && selectedIndex !== null && selectedIndex !== undefined && series[selectedIndex]?.known) {
      const selectedPoint = points.find(([, , , index]) => index === selectedIndex);
      if (selectedPoint) {
        const guide = document.createElementNS(ns, "line");
        guide.setAttribute("x1", selectedPoint[0].toFixed(1));
        guide.setAttribute("x2", selectedPoint[0].toFixed(1));
        guide.setAttribute("y1", String(pad));
        guide.setAttribute("y2", String(height - pad));
        guide.setAttribute("class", "asset-selection-guide");
        svg.append(guide);
      }
    }
    if (points.length > 1) {
      const line = document.createElementNS(ns, "polyline");
      line.setAttribute("points", points.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" "));
      line.setAttribute("class", "asset-line");
      svg.append(line);
    }
    points.forEach(([px, py, point, index]) => {
      if (index === selectedIndex) {
        const halo = document.createElementNS(ns, "circle");
        halo.setAttribute("cx", px.toFixed(1));
        halo.setAttribute("cy", py.toFixed(1));
        halo.setAttribute("r", "8");
        halo.setAttribute("class", "asset-dot-halo");
        svg.append(halo);
      }
      const dot = document.createElementNS(ns, "circle");
      dot.setAttribute("cx", px.toFixed(1));
      dot.setAttribute("cy", py.toFixed(1));
      dot.setAttribute("r", point.notes.length ? "4" : "3");
      dot.setAttribute("class", point.notes.length ? "asset-dot noted" : "asset-dot");
      svg.append(dot);
    });
    return svg;
  }

  function activeAssetSeries(now = new Date()) {
    if (state.assetPeriod === "year") return FocusModel.netWorthYearSummary(state.assetAccounts, state.assetSnapshots, state.assetYear, now).points;
    return FocusModel.netWorthSeries(state.assetAccounts, state.assetSnapshots, FocusModel.ASSET_LIMITS.trendMonths, now);
  }

  function renderAssetChart(now = new Date()) {
    const series = activeAssetSeries(now);
    const known = series.map((point, index) => ({ point, index })).filter(item => item.point.known);
    let selected = state.assetSelection;
    if (selected === null || !series[selected]?.known) selected = known.at(-1)?.index ?? null;
    state.assetSelection = selected;
    const chart = $("asset-sparkline");
    chart.hidden = !known.length;
    chart.replaceChildren(sparkline(series, selected));
    const miniSeries = FocusModel.netWorthSeries(state.assetAccounts, state.assetSnapshots, FocusModel.ASSET_LIMITS.trendMonths, now);
    const mini = $("asset-mini-trend");
    mini.replaceChildren(sparkline(miniSeries, null, true));
    mini.hidden = !miniSeries.some(item => item.known);
    chart.setAttribute("aria-valuemax", String(Math.max(0, series.length - 1)));
    chart.setAttribute("aria-valuenow", String(selected ?? 0));
    const point = selected === null ? null : series[selected];
    const label = point ? `${Number(point.month.slice(5))}月` : "暂无记录";
    const value = point && !state.hideAmounts ? money(point.net) : state.hideAmounts && point ? "金额已隐藏" : "暂无记录";
    const readout = $("asset-chart-readout");
    const comparison = point ? FocusModel.assetMonthComparison(state.assetAccounts, state.assetSnapshots, point.month, now) : null;
    const comparisonText = !comparison || comparison.monthChange === null ? "较上月暂无对比"
      : state.hideAmounts ? "较上月 · 金额及百分比已隐藏"
        : `较上月 ${comparison.monthChange > 0 ? "↑" : comparison.monthChange < 0 ? "↓" : "→"} ${money(comparison.monthChange, { sign: true })}${comparison.monthPct === null ? "" : ` · ${(comparison.monthPct * 100).toFixed(1)}%`}`;
    readout.textContent = point ? `${point.month.slice(0, 4)}年${label} · ${value} · ${comparisonText}` : "还没有余额记录。添加账户并记下余额后，这里会显示历史。";
    chart.setAttribute("aria-valuetext", readout.textContent);
    chart.setAttribute("aria-label", `${state.assetPeriod === "year" ? `${state.assetYear}年` : "近 6 个月"}净资产走势。${readout.textContent}`);
    chart.tabIndex = state.assetTrendOpen && known.length ? 0 : -1;
    const chartNote = $("asset-chart-note");
    const chartHelp = $("asset-chart-help");
    chartNote.textContent = !known.length ? "记下余额后即可开始查看历史。" : known.length === 1 ? "已显示单月余额" : "点选图表或月份查看净资产";
    chartHelp.hidden = known.length !== 1;
    const labels = $("asset-labels");
    labels.replaceChildren(...series.map((item, index) => {
      const button = taskButton("", `asset-label${index === selected ? " selected" : ""}`, () => chooseAssetPoint(index));
      button.textContent = `${Number(item.month.slice(5))}月`;
      button.disabled = !item.known;
      button.setAttribute("aria-pressed", String(index === selected));
      button.setAttribute("aria-label", `${item.month}，${item.known ? state.hideAmounts ? "金额已隐藏" : money(item.net) : "暂无记录"}`);
      return button;
    }));
  }

  function chooseAssetPoint(index) {
    const series = activeAssetSeries();
    if (!series[index]?.known) return;
    state.assetSelection = index;
    renderAssetChart();
  }

  function jobStatusLabel(status) {
    const STATUS = FocusModel.JOB_ASSIST_STATUS;
    if (status === STATUS.copied) return "文案已复制 · 待本人处理";
    if (status === STATUS.appliedSelfReported) return "已沟通 · 本人记录";
    if (status === STATUS.autoContacted) return "自动化已发起沟通";
    if (status === STATUS.autoResumeSent) return "自动化已发送简历";
    if (status === STATUS.autoApplied) return "自动化已投递（智联）";
    return "准备中";
  }

  // 模拟的职位列表，仅用于演示规则匹配；不代表真实职位。智联用另一组卡片，演示两个平台分开去重。
  const AUTO_APPLY_SAMPLE_CARDS = Object.freeze([
    { position: "Android 开发工程师", company: "示例科技", salary: "15-25K·13薪", city: "上海" },
    { position: "Kotlin 客户端开发", company: "演示网络", salary: "20-30K", city: "上海" },
    { position: "iOS 开发工程师", company: "样例互动", salary: "18-28K", city: "上海" },
    { position: "Android 实习生", company: "示例外包服务", salary: "150-200元/天", city: "上海" },
    { position: "移动端开发（Android）", company: "演示数据", salary: "12-15K", city: "杭州" },
  ]);
  const ZHAOPIN_SAMPLE_CARDS = Object.freeze([
    { position: "Android 开发工程师", company: "示例科技", salary: "1.5-2.5万", city: "上海" },
    { position: "Android 高级工程师", company: "样例软件", salary: "2-3万", city: "上海" },
    { position: "前端开发工程师", company: "演示网络", salary: "1.2-2万", city: "上海" },
    { position: "Kotlin 开发（外包）", company: "示例外包服务", salary: "1-1.5万", city: "上海" },
  ]);

  // 原型没有真实消息页：已模拟沟通的公司中，排在单数位的视为“对方有新消息”，用于演示发简历流程。
  function autoResumeSampleConversations(records) {
    return FocusModel.awaitingResume(records).map((record, index) => ({ company: record.company, unread: index % 2 === 0 }));
  }

  function autoApplyLog(line) {
    const stamp = new Date().toTimeString().slice(0, 8);
    state.autoApply.log = [...state.autoApply.log, `${stamp}  ${line}`].slice(-80);
  }

  const AUTO_TASK_LABELS = Object.freeze({ contact: "自动沟通中", resume: "自动发简历中", apply: "智联投递中" });
  const AUTO_RESULT_LABELS = Object.freeze({ contacted: "已沟通", already: "之前沟通过", failed: "失败", "resume-sent": "已发简历", applied: "已投递", unavailable: "职位已下线" });

  /** 运行中以任务平台为准，空闲时用设置里选中的平台。 */
  function autoPlatform(auto) {
    return auto.run?.platform ?? auto.settings.platform;
  }

  function renderAutoPlatform(auto) {
    const current = autoPlatform(auto);
    document.querySelectorAll("[data-platform]").forEach(button => {
      const active = button.dataset.platform === current;
      button.setAttribute("aria-checked", String(active));
      button.tabIndex = active ? 0 : -1;
      button.disabled = Boolean(auto.run);
    });
    autoHint("auto-platform-hint", auto.run ? "运行中不能切换平台" : null);
  }

  function chooseAutoPlatform(platform, focus = false) {
    const auto = state.autoApply;
    if (auto.run || auto.settings.platform === platform) return;
    auto.settings = { ...auto.settings, platform };
    auto.preview = [];
    renderAutoApply();
    if (focus) document.querySelector(`[data-platform="${platform}"]`).focus();
  }
  const AUTO_SHOWN_RECORDS = 30;

  function autoHint(id, reason) {
    $(id).hidden = !reason;
    $(id).textContent = reason ?? "";
  }

  function renderAutoStatus(auto, settings, today) {
    const run = auto.run;
    const card = $("auto-status");
    card.classList.toggle("running", Boolean(run));
    const platform = autoPlatform(auto);
    const zhaopin = platform === "zhaopin";
    const short = FocusModel.JOB_PLATFORMS[platform].short;
    const limit = FocusModel.autoApplyLimit(settings, platform);
    renderAutoPlatform(auto);
    $("auto-status-headline").textContent = run ? (run.paused ? "已暂停" : AUTO_TASK_LABELS[run.kind]) : "空闲";
    const detail = run
      ? run.paused ? `原型模拟暂停。Android 上触碰${short}、离开${short}或熄屏也会暂停，可从悬浮按钮继续或停止。`
        : `原型每 ${settings.stepDelaySeconds} 秒模拟一步，还剩 ${run.queue.length} 步；Android 运行中保持亮屏，可从悬浮按钮暂停或停止。`
      : auto.stopReason ? `最近停止：${auto.stopReason}` : "";
    $("auto-status-detail").hidden = !detail;
    $("auto-status-detail").textContent = detail;
    $("auto-apply-count").textContent = `${FocusModel.autoApplyContactedOn(auto.records, today, platform)}/${limit}`;
    $("auto-apply-count-label").textContent = zhaopin ? "今日投递" : "今日沟通";
    // 智联只做投递，没有回复后发简历的计数。
    $("auto-resume-count-cell").hidden = zhaopin;
    $("auto-awaiting-count-cell").hidden = zhaopin;
    $("auto-resume-count").textContent = `${FocusModel.resumesSentOn(auto.records, today)}/${settings.dailyLimit}`;
    $("auto-awaiting-count").textContent = String(FocusModel.awaitingResume(auto.records).length);
    $("auto-status-actions").hidden = !run;
    $("auto-pause").textContent = run?.paused ? "继续" : "暂停";
  }

  function renderAutoReadiness(auto, settings) {
    const running = Boolean(auto.run);
    const platform = settings.platform;
    const { label, short } = FocusModel.JOB_PLATFORMS[platform];
    const calibrated = auto.calibrated[platform];
    const steps = [
      [false, `原型未检测${label}（Android 读取已安装版本）`, null],
      [false, "原型无无障碍服务（Android 需在系统设置中手动开启）", null],
      [settings.riskAccepted, settings.riskAccepted ? "已确认风险" : "阅读并确认自动化风险", ["auto-apply-risk", "确认", autoApplyRiskDialog, true]],
      [calibrated, calibrated ? "已试运行" : `在${short}职位列表页做一次试运行`, ["auto-ready-dry-run", "试运行", () => runAutoApply(true), settings.riskAccepted]],
    ];
    $("auto-ready-heading").textContent = `准备 ${steps.filter(step => step[0]).length}/${steps.length}`;
    $("auto-apply-checklist").replaceChildren(...steps.map(([ok, text, action], index) => {
      const item = element("li", ok ? "done" : "");
      item.append(element("span", "auto-step-number", ok ? "✓" : String(index + 1)), element("span", "auto-step-text", text));
      if (!ok && action) {
        const [id, label, handler, enabled] = action;
        const button = element("button", "secondary-button", label);
        button.type = "button";
        button.id = id;
        button.disabled = running || !enabled;
        button.addEventListener("click", handler);
        item.append(button);
      }
      return item;
    }));
  }

  function renderAutoTabs(auto) {
    document.querySelectorAll("[data-job-tab]").forEach(tab => {
      const active = tab.dataset.jobTab === auto.tab;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      $(tab.getAttribute("aria-controls")).hidden = !active;
    });
  }

  function chooseJobTab(tab, focus = false) {
    state.autoApply.tab = tab;
    renderAutoTabs(state.autoApply);
    if (focus) $(`job-tab-${tab}`).focus();
  }

  function renderAutoContact(auto, settings, today) {
    const running = Boolean(auto.run);
    const platform = settings.platform;
    const zhaopin = platform === "zhaopin";
    const calibrated = auto.calibrated[platform];
    const limit = FocusModel.autoApplyLimit(settings, platform);
    $("auto-contact-title").textContent = zhaopin ? "智联自动投递" : "自动沟通";
    $("auto-contact-intro").textContent = zhaopin
      ? "在智联职位列表里按规则打开职位、点“申请职位”；需要选简历时优先按「我的简历」选择，未配置时使用智联当前选中的默认简历。遇到验证、登录或次数上限立即停止，不识别验证码。"
      : "在职位推荐列表里按规则打开职位、点“立即沟通”并发送招呼语。遇到验证、登录或次数上限立即停止，不识别验证码。";
    $("auto-rules-title").textContent = zhaopin ? "投递规则 ›" : "沟通规则 ›";
    $("auto-apply-start").textContent = zhaopin ? "开始投递" : "开始沟通";
    $("auto-apply-today").textContent = `今日 ${FocusModel.autoApplyContactedOn(auto.records, today, platform)}/${limit}`;
    $("auto-apply-rules").textContent = [
      settings.includeKeywords.length ? `关键词：${settings.includeKeywords.join("、")}` : "关键词：不限",
      settings.excludeKeywords.length ? `排除：${settings.excludeKeywords.join("、")}` : null,
      settings.minSalaryK !== null ? `最低 ${settings.minSalaryK}K` : null,
      settings.city ? `城市：${settings.city}` : null,
      settings.companyBlacklist.length ? `黑名单 ${settings.companyBlacklist.length} 家` : null,
      `每日 ${limit} 条`,
      `间隔 ${settings.stepDelaySeconds} 秒`,
      // 智联投递不发招呼语。
      zhaopin ? null : settings.greeting ? "自定义招呼语" : "BOSS 默认招呼语",
    ].filter(Boolean).join(" · ");
    renderAutoPresets(auto, settings);
    const hideTarget = $("auto-hide-target-page");
    const showOverlay = $("auto-show-overlay");
    if (hideTarget) hideTarget.checked = settings.hideTargetPage !== false;
    if (showOverlay) showOverlay.checked = settings.showOverlay !== false;
    $("auto-apply-edit-rules").disabled = running;
    $("auto-apply-dry-run").disabled = running;
    $("auto-apply-start").disabled = running || !calibrated;
    autoHint("auto-apply-hint", running ? "有任务在运行，先暂停或停止" : !calibrated ? `先在${FocusModel.JOB_PLATFORMS[platform].short}职位列表页试运行一次，核对清单后才能开始` : null);
    const preview = $("auto-apply-preview");
    preview.hidden = !auto.preview.length;
    preview.replaceChildren(...(auto.preview.length ? [element("strong", "", "试运行清单（未点击）")] : []),
      ...auto.preview.map(item => element("p", item.apply ? "apply" : "", `${item.apply ? (zhaopin ? "会投递" : "会沟通") : "跳过"} · ${item.card.position} · ${item.card.company} · ${item.card.salary}${item.apply ? "" : `（${item.reason}）`}`)));
  }

  function renderAutoPresets(auto, settings) {
    const running = Boolean(auto.run);
    const chips = settings.presets.map(preset => {
      const chip = element("button", "auto-preset-chip", preset.name);
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(preset.id === settings.activePresetId));
      chip.disabled = running;
      chip.addEventListener("click", () => {
        if (preset.id === settings.activePresetId) return;
        state.autoApply.settings = FocusModel.applyAutoApplyPreset(state.autoApply.settings, preset.id);
        renderAutoApply();
        toast(`已切换到方案「${preset.name}」`);
      });
      return chip;
    });
    const add = element("button", "auto-preset-chip auto-preset-add", settings.presets.length ? "管理方案" : "＋ 存为方案");
    add.type = "button";
    add.id = "auto-preset-manage";
    add.disabled = running;
    add.addEventListener("click", autoPresetDialog);
    $("auto-presets").replaceChildren(...chips, add);
    autoHint("auto-presets-hint", running && settings.presets.length ? "运行中不能切换方案" : null);
  }

  /** 方案管理：把当前规则存为新方案或覆盖同名方案，也可删除已有方案。 */
  function autoPresetDialog() {
    const settings = state.autoApply.settings;
    const L = FocusModel.AUTO_APPLY_LIMITS;
    const form = element("form", "job-assist-form");
    const field = element("label", "field job-assist-field", `方案名称（最多 ${L.maxPresetName} 字，同名覆盖）`);
    const input = element("input");
    input.name = "presetName";
    input.maxLength = L.maxPresetName;
    input.value = FocusModel.activePresetName(settings);
    field.append(input);
    form.append(field, element("p", "job-assist-privacy", "方案保存岗位关键词、排除词、最低月薪、城市和招呼语；黑名单、每日上限、间隔和简历对所有方案通用。"));
    if (settings.presets.length) {
      const list = element("ul", "auto-resume-list auto-preset-list");
      settings.presets.forEach(preset => {
        const item = element("li", "");
        item.append(element("span", "", preset.name));
        const remove = element("button", "secondary-button danger-button", "删除");
        remove.type = "button";
        remove.setAttribute("aria-label", `删除方案「${preset.name}」`);
        remove.addEventListener("click", () => confirmAction("删除方案？", `删除「${preset.name}」后，当前规则保持不变。`, () => {
          state.autoApply.settings = FocusModel.deleteAutoApplyPreset(state.autoApply.settings, preset.id);
          renderAutoApply();
          toast("方案已删除");
        }, "删除"));
        item.append(remove);
        list.append(item);
      });
      form.append(list);
    }
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const save = element("button", "primary-button", "保存当前规则");
    save.type = "submit";
    actions.append(cancel, save);
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      try {
        if (!input.value.trim()) throw new Error("请输入方案名称。");
        const next = FocusModel.saveAutoApplyPreset(state.autoApply.settings, input.value, `preset-${state.autoApply.nextPresetId}`);
        state.autoApply.settings = FocusModel.validateAutoApplySettings(next);
        if (next.presets.length > settings.presets.length) state.autoApply.nextPresetId++;
        closeModal();
        renderAutoApply();
        toast(`方案「${FocusModel.activePresetName(next)}」已保存`);
      } catch (error) { toast(error.message); }
    });
    showModal("筛选方案", form);
  }

  function renderAutoResume(auto, settings, today) {
    const running = Boolean(auto.run);
    const resumes = settings.resumes;
    const zhaopin = settings.platform === "zhaopin";
    $("auto-resume-title").textContent = zhaopin ? "投递用简历" : "自动发简历";
    $("auto-resume-intro").textContent = zhaopin
      ? "智联投递时直接附带简历，不需要等回复。优先按岗位关键词和默认配置选择；未配置时使用智联当前选中的默认简历。配置后找不到同名简历会停止，不投递。"
      : "对方回复后才能发附件简历。只处理本应用自动沟通过、会话有新消息的公司，不读消息内容；按岗位关键词选简历，没命中用默认简历。";
    // 智联没有回复后发简历，只管理两个平台共用的「我的简历」。
    $("auto-resume-actions").hidden = zhaopin;
    $("auto-resume-default-hint").textContent = zhaopin ? "没有默认简历：关键词都没命中时使用智联当前选中的默认简历。" : "没有默认简历：关键词都没命中的会话会跳过。";
    $("auto-resume-today").textContent = zhaopin ? "两个平台共用" : `今日 ${FocusModel.resumesSentOn(auto.records, today)}/${settings.dailyLimit} · 待回复 ${FocusModel.awaitingResume(auto.records).length}`;
    $("auto-resume-total").textContent = `${resumes.length}/${FocusModel.AUTO_APPLY_LIMITS.maxResumes}`;
    const list = $("auto-resume-list");
    if (!resumes.length) list.replaceChildren(element("li", "auto-resume-empty", zhaopin
      ? "还没有配置简历。智联会使用弹窗中当前选中的默认简历；如需按岗位指定，请添加同名简历。"
      : "还没有简历。名称要和 BOSS 附件里的文件名一致，例如「张三-Android.pdf」。"));
    else list.replaceChildren(...resumes.map((resume, index) => {
      const item = element("li", "auto-resume-item");
      const head = element("div", "auto-resume-item-head");
      const name = element("strong", "", resume.name);
      head.append(name);
      if (resume.isDefault) head.append(element("span", "auto-resume-badge", "默认"));
      const tools = element("div", "auto-resume-tools");
      [["↑", `提高「${resume.name}」的优先级`, index === 0, () => {
        state.autoApply.settings = { ...state.autoApply.settings, resumes: FocusModel.moveResume(state.autoApply.settings.resumes, resume.id, true) };
        renderAutoApply();
      }], ["编辑", `编辑「${resume.name}」`, false, () => resumeEditor(resume)],
      ["删除", `删除「${resume.name}」`, false, () => confirmAction("删除简历？", `“${resume.name}”将从「我的简历」移除，只删除本应用里的名称和关键词，不影响 BOSS 里的附件。`, () => {
        state.autoApply.settings = { ...state.autoApply.settings, resumes: state.autoApply.settings.resumes.filter(entry => entry.id !== resume.id) };
        renderAutoApply();
        toast("简历已删除");
      }, "删除")]].forEach(([label, aria, disabled, handler]) => {
        const button = element("button", "text-button", label);
        button.type = "button";
        button.setAttribute("aria-label", aria);
        button.disabled = running || disabled;
        button.addEventListener("click", handler);
        tools.append(button);
      });
      head.append(tools);
      const chips = element("div", "auto-chips");
      if (resume.keywords.length) chips.append(...resume.keywords.map(word => element("span", "auto-chip", word)));
      else chips.append(element("small", "", "无关键词 · 只在其他简历都不命中时使用"));
      item.append(head, chips);
      return item;
    }));
    $("auto-resume-add").disabled = running || resumes.length >= FocusModel.AUTO_APPLY_LIMITS.maxResumes;
    $("auto-resume-default-hint").hidden = !resumes.length || resumes.some(resume => resume.isDefault);
    $("auto-resume-dry-run").disabled = running || !resumes.length;
    $("auto-resume-start").disabled = running || !resumes.length || !auto.resumeCalibrated;
    autoHint("auto-resume-hint", zhaopin ? null : running ? "有任务在运行，先暂停或停止" : !resumes.length ? "先添加至少一份简历" : !auto.resumeCalibrated ? "先做一次发简历试运行，核对清单后才能开始" : null);
    const resumePreview = $("auto-resume-preview");
    resumePreview.hidden = zhaopin || auto.resumePreview === null;
    resumePreview.replaceChildren(...(auto.resumePreview === null ? [] : [
      element("strong", "", "发简历试运行清单（未点击）"),
      ...(auto.resumePreview.length ? auto.resumePreview.map(item => element("p", item.resumeName ? "apply" : "",
        item.resumeName ? `会发送「${item.resumeName}」 · ${item.position} · ${item.company}` : `跳过 · ${item.position} · ${item.company}（${item.reason}）`))
        : [element("p", "", "没有找到自动沟通过且有新消息的会话")]),
    ]));
  }

  function renderAutoRecords(auto) {
    const records = [...auto.records].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
    $("auto-records-count").textContent = `共 ${records.length} 条`;
    const list = $("auto-records-list");
    if (!records.length) list.replaceChildren(element("li", "auto-resume-empty", "还没有记录。自动沟通、发简历和智联投递的结果会出现在这里。"));
    else list.replaceChildren(...records.slice(0, AUTO_SHOWN_RECORDS).map(record => {
      const item = element("li", "");
      const head = element("div", "auto-record-head");
      head.append(element("strong", "", `${record.position} · ${record.company}`), element("span", record.result === "failed" ? "failed" : "", AUTO_RESULT_LABELS[record.result] ?? record.result));
      const time = record.at ? new Date(record.at) : null;
      const stamp = time ? `${String(time.getMonth() + 1).padStart(2, "0")}-${String(time.getDate()).padStart(2, "0")} ${time.toTimeString().slice(0, 5)}` : record.day;
      item.append(head, element("small", "", [stamp, FocusModel.JOB_PLATFORMS[record.platform ?? "boss"].short, record.salary, record.note].filter(Boolean).join(" · ")));
      return item;
    }));
    autoHint("auto-records-more", records.length > AUTO_SHOWN_RECORDS ? `只显示最近 ${AUTO_SHOWN_RECORDS} 条` : null);
    $("auto-records-clear").disabled = Boolean(auto.run) || !records.length;
    const log = $("auto-apply-log");
    log.replaceChildren(...(auto.log.length ? [...auto.log].reverse().slice(0, 30).map(line => element("li", "", line)) : [element("li", "", "还没有运行日志")]));
  }

  function renderJobReview(auto) {
    const review = FocusModel.jobReviewSummary(auto.records, state.jobOpportunities, new Date(), auto.reviewDays);
    document.querySelectorAll("[data-review-days]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.reviewDays) === auto.reviewDays)));
    const steps = [["联系", review.funnel.contacted], ["已发简历", review.funnel.resumes], ["面试", review.funnel.interviews], ["Offer", review.funnel.offers]];
    $("job-review-funnel").replaceChildren(...steps.map(([label, count]) => {
      const item = element("li", "");
      item.append(element("strong", "", String(count)), element("small", "", label));
      return item;
    }), (() => { const item = element("li", "closed"); item.append(element("strong", "", String(review.funnel.closed)), element("small", "", "不合适")); return item; })());
    const peak = Math.max(0, ...review.dailyContacted);
    const total = review.dailyContacted.reduce((sum, count) => sum + count, 0);
    $("job-review-peak").textContent = total ? `共 ${total} 次 · 单日最多 ${peak}` : "这段时间没有联系";
    const chart = $("job-review-chart");
    chart.setAttribute("aria-label", `近 ${auto.reviewDays} 天每日联系，共 ${total} 次`);
    chart.replaceChildren(...review.dailyContacted.map((count, index) => {
      const column = element("div", "trend-column");
      column.title = `${review.days[index].slice(5)} · ${count} 次`;
      const bar = element("div", `trend-bar${count === 0 ? " empty" : count === peak ? " peak" : ""}`);
      bar.style.height = `${peak ? count / peak * 100 : 0}%`;
      column.append(bar);
      return column;
    }));
    $("job-review-presets").replaceChildren(...(review.byPreset.length ? review.byPreset.map(row => {
      const item = element("li", "");
      item.append(element("span", "", row.preset || "未用方案"), element("strong", "", `${row.contacted} · ${row.resumes}`));
      return item;
    }) : [element("li", "auto-resume-empty", "还没有自动沟通或投递记录。")]));
  }

  function renderAutoApply() {
    const auto = state.autoApply;
    const today = localDateKey(new Date());
    const settings = auto.settings;
    renderAutoStatus(auto, settings, today);
    renderAutoReadiness(auto, settings);
    renderAutoTabs(auto);
    renderAutoContact(auto, settings, today);
    renderAutoResume(auto, settings, today);
    renderAutoRecords(auto);
    renderJobReview(auto);
    renderJobEntry();
  }

  /** 「我的」页入口卡与全局状态条：运行或暂停时在详情页以外的页面显示状态条。 */
  function renderJobEntry() {
    const auto = state.autoApply;
    const today = localDateKey(new Date());
    const platform = autoPlatform(auto);
    const entry = FocusModel.autoApplyEntry({
      task: auto.run?.kind ?? null, paused: Boolean(auto.run?.paused), stopReason: auto.stopReason,
      contacted: FocusModel.autoApplyContactedOn(auto.records, today, platform), resumes: FocusModel.resumesSentOn(auto.records, today),
      awaiting: FocusModel.awaitingResume(auto.records).length, limit: FocusModel.autoApplyLimit(auto.settings, platform), platform,
    });
    $("job-entry-card").dataset.state = entry.state;
    $("job-entry-badge").textContent = entry.label;
    $("job-entry-summary").textContent = entry.summary;
    $("job-entry-card").setAttribute("aria-label", `求职辅助，${entry.label}，${entry.summary}`);
    const bar = $("job-run-bar");
    bar.hidden = !auto.run || !$("page-job-assist").hidden;
    bar.dataset.state = entry.state;
    $("job-run-bar-text").textContent = `${entry.label} · ${entry.summary}`;
    $("job-run-bar-open").setAttribute("aria-label", `${entry.label}，打开求职辅助`);
    $("job-run-bar-pause").textContent = auto.run?.paused ? "继续" : "暂停";
  }

  function autoApplyRiskDialog() {
    const content = element("div", "modal-copy auto-apply-risk-dialog");
    [
      "自动操作招聘 App 可能违反 BOSS 直聘、智联招聘等平台的用户协议，账号可能被限制沟通、投递或封禁，后果由你自行承担。",
      "本功能不会识别或绕过验证码、不伪装设备、不随机化节奏；平台出现验证、登录或次数上限时会立即停止。",
      "运行中会保持亮屏，建议插上充电器；触碰招聘 App 界面、离开它或熄屏会暂停，可从悬浮按钮继续。",
      "只操作你手机上已登录的 BOSS 直聘或智联招聘，不联网、不读取或保存账号与 Cookie。",
      "“自动化已发起沟通”“自动化已投递”只表示界面上已发出，不代表对方已读。",
    ].forEach(text => content.append(element("p", "", `· ${text}`)));
    const label = element("label", "auto-apply-check");
    const box = element("input");
    box.type = "checkbox";
    box.id = "auto-apply-risk-check";
    label.append(box, document.createTextNode("我已了解并自行承担风险"));
    content.append(label);
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const confirm = element("button", "primary-button", "确认");
    confirm.type = "button";
    confirm.id = "auto-apply-risk-confirm";
    confirm.disabled = true;
    box.addEventListener("change", () => { confirm.disabled = !box.checked; });
    confirm.addEventListener("click", () => {
      state.autoApply.settings = { ...state.autoApply.settings, riskAccepted: true };
      closeModal();
      renderAutoApply();
      toast("已确认风险。建议先试运行。");
    });
    actions.append(cancel, confirm);
    content.append(actions);
    showModal("自动投递风险", content);
  }

  function autoApplyRulesDialog() {
    const settings = state.autoApply.settings;
    const L = FocusModel.AUTO_APPLY_LIMITS;
    const zhaopin = settings.platform === "zhaopin";
    const limitKey = zhaopin ? "zhaopinDailyLimit" : "dailyLimit";
    const form = element("form", "job-assist-form");
    const fields = [
      ["includeKeywords", "岗位关键词（逗号分隔，留空不限）", settings.includeKeywords.join("，")],
      ["excludeKeywords", "排除词", settings.excludeKeywords.join("，")],
      ["minSalaryK", "最低月薪（K，留空不限）", settings.minSalaryK ?? ""],
      ["city", "城市（留空不限）", settings.city],
      ["companyBlacklist", "公司黑名单", settings.companyBlacklist.join("，")],
      [limitKey, `${FocusModel.JOB_PLATFORMS[settings.platform].short} 每日上限（1–${L.maxDailyLimit}）`, settings[limitKey]],
      ["stepDelaySeconds", `步骤最短间隔（${L.minStepDelaySeconds}–${L.maxStepDelaySeconds} 秒，固定不随机）`, settings.stepDelaySeconds],
      // 智联投递不发招呼语。
      ...(zhaopin ? [] : [["greeting", "自定义招呼语（留空用 BOSS 默认）", settings.greeting]]),
    ];
    const inputs = {};
    fields.forEach(([key, label, value]) => {
      const field = element("label", "field job-assist-field", label);
      const input = key === "greeting" ? element("textarea") : element("input");
      input.name = key;
      input.value = String(value);
      if (key !== "greeting") input.type = ["minSalaryK", limitKey, "stepDelaySeconds"].includes(key) ? "number" : "text";
      if (key === "greeting") input.maxLength = L.maxGreeting;
      if (key === "city") input.maxLength = L.maxCity;
      field.append(input);
      form.append(field);
      inputs[key] = input;
    });
    form.append(element("p", "job-assist-privacy", "Android 上界面一变化就进入下一步，两步之间至少间隔上面的秒数。关键词、黑名单和间隔两个平台共用，每日上限按平台分开。"));
    form.append(element("p", "job-assist-privacy", zhaopin ? "同一职位只投递一次，同一公司每天只投一次；智联记录不影响 BOSS 的去重和计数。"
      : "同一职位只沟通一次、只发一次简历，同一公司每天只联系一次；每日上限对沟通和发简历分别计算。"));
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const save = element("button", "primary-button", "保存");
    save.type = "submit";
    actions.append(cancel, save);
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const number = value => value.trim() === "" ? null : Number(value);
      try {
        const edited = {
          ...settings,
          includeKeywords: FocusModel.parseKeywordList(inputs.includeKeywords.value),
          excludeKeywords: FocusModel.parseKeywordList(inputs.excludeKeywords.value),
          minSalaryK: number(inputs.minSalaryK.value),
          city: inputs.city.value,
          companyBlacklist: FocusModel.parseKeywordList(inputs.companyBlacklist.value),
          [limitKey]: number(inputs[limitKey].value) ?? 0,
          stepDelaySeconds: number(inputs.stepDelaySeconds.value) ?? 0,
          greeting: inputs.greeting?.value ?? settings.greeting,
        };
        // 有当前方案时同步更新该方案，避免切换回来时丢失刚改的规则。
        const active = FocusModel.activePresetName(settings);
        state.autoApply.settings = FocusModel.validateAutoApplySettings(active ? FocusModel.saveAutoApplyPreset(edited, active, settings.activePresetId) : edited);
        closeModal();
        renderAutoApply();
        toast(active ? `规则已保存，并更新方案「${active}」` : "规则已保存");
      } catch (error) { toast(error.message); }
    });
    showModal(zhaopin ? "投递规则" : "沟通规则", form);
  }

  function resumeEditor(existing = null) {
    const L = FocusModel.AUTO_APPLY_LIMITS;
    const form = element("form", "job-assist-form");
    const nameField = element("label", "field job-assist-field", "简历名称（与 BOSS 附件简历文件名或智联简历名称一致，可省略扩展名）");
    const name = element("input");
    name.name = "resumeName";
    name.maxLength = L.maxResumeName;
    name.placeholder = "张三-Android.pdf";
    name.value = existing?.name ?? "";
    nameField.append(name);
    const keywordField = element("label", "field job-assist-field", "岗位关键词（逗号分隔，岗位名包含任一个就用这份）");
    const keywords = element("input");
    keywords.name = "resumeKeywords";
    keywords.placeholder = "Android，Kotlin";
    keywords.value = existing?.keywords.join("，") ?? "";
    keywordField.append(keywords);
    const defaultLabel = element("label", "auto-apply-check");
    const isDefault = element("input");
    isDefault.type = "checkbox";
    isDefault.name = "resumeDefault";
    isDefault.checked = Boolean(existing?.isDefault);
    defaultLabel.append(isDefault, document.createTextNode("设为默认简历（关键词都没命中时使用）"));
    form.append(nameField, keywordField, defaultLabel, element("p", "job-assist-privacy", "按列表顺序取第一份关键词命中的简历；只能有一份默认简历，设为默认会取消其他简历的默认。"));
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const save = element("button", "primary-button", "保存");
    save.type = "submit";
    actions.append(cancel, save);
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const auto = state.autoApply;
      const value = { id: existing?.id ?? `resume-${auto.nextResumeId}`, name: name.value, keywords: FocusModel.parseKeywordList(keywords.value), isDefault: isDefault.checked };
      try {
        const resumes = FocusModel.upsertResume(auto.settings.resumes, value);
        auto.settings = FocusModel.validateAutoApplySettings({ ...auto.settings, resumes });
        if (!existing) auto.nextResumeId += 1;
        closeModal();
        renderAutoApply();
        toast(existing ? "简历已更新" : "简历已添加");
      } catch (error) { toast(error.message); }
    });
    showModal(existing ? "编辑简历" : "添加简历", form);
  }

  function markJobs(record) {
    const next = FocusModel.upsertJobFromRecord(state.jobOpportunities, record, `job-${state.nextJobOpportunityId}`);
    if (next.length > state.jobOpportunities.length) state.nextJobOpportunityId++;
    state.jobOpportunities = next;
  }

  function runAutoApply(dryRun) {
    const auto = state.autoApply;
    if (auto.run) return;
    if (!auto.settings.riskAccepted) { autoApplyRiskDialog(); return; }
    const today = localDateKey(new Date());
    const platform = auto.settings.platform;
    const zhaopin = platform === "zhaopin";
    const limit = FocusModel.autoApplyLimit(auto.settings, platform);
    autoApplyLog(dryRun ? `${FocusModel.JOB_PLATFORMS[platform].short} 试运行：只读取模拟职位列表，不点击任何按钮` : zhaopin ? `开始模拟智联投递，每日上限 ${limit} 条` : `开始模拟沟通，每日上限 ${limit} 条`);
    const result = FocusModel.simulateAutoApply(zhaopin ? ZHAOPIN_SAMPLE_CARDS : AUTO_APPLY_SAMPLE_CARDS, auto.settings, auto.records, today, dryRun, platform);
    if (!dryRun) { startAutoRun(zhaopin ? "apply" : "contact", result, platform); return; }
    auto.preview = result.preview;
    auto.calibrated = { ...auto.calibrated, [platform]: true };
    auto.stopReason = result.stopReason;
    autoApplyLog(result.stopReason);
    renderJobAssist();
    toast("试运行完成（原型模拟）。");
  }

  function runAutoResume(dryRun) {
    const auto = state.autoApply;
    if (auto.run) return;
    if (!auto.settings.riskAccepted) { autoApplyRiskDialog(); return; }
    const today = localDateKey(new Date());
    autoApplyLog(dryRun ? "发简历试运行：只读取模拟消息列表，不点击任何按钮" : `开始模拟发简历，每日上限 ${auto.settings.dailyLimit} 份`);
    const result = FocusModel.simulateResumeRun(autoResumeSampleConversations(auto.records), auto.settings, auto.records, today, dryRun);
    if (!dryRun) {
      result.preview.filter(item => !item.resumeName).forEach(item => autoApplyLog(`没有匹配的简历，跳过「${item.position} · ${item.company}」`));
      startAutoRun("resume", result, "boss");
      return;
    }
    auto.resumePreview = result.preview;
    auto.resumeCalibrated = true;
    auto.stopReason = result.stopReason;
    autoApplyLog(result.stopReason);
    renderJobAssist();
    toast("发简历试运行完成（原型模拟）。");
  }

  // 原型一次算好本次结果，再按步骤间隔逐条写入，用来演示暂停与继续；不操作任何 App。
  function startAutoRun(kind, result, platform) {
    state.autoApply.run = { kind, platform, queue: [...result.records], stopReason: result.stopReason, paused: false, timer: null };
    if (result.records.length) scheduleAutoStep();
    else finishAutoRun(result.stopReason);
    renderJobAssist();
  }

  function scheduleAutoStep() {
    const run = state.autoApply.run;
    if (!run || run.paused) return;
    clearTimeout(run.timer);
    run.timer = setTimeout(autoStep, state.autoApply.settings.stepDelaySeconds * 1000);
  }

  function autoStep() {
    const auto = state.autoApply;
    const run = auto.run;
    if (!run || run.paused) return;
    const record = run.queue.shift();
    if (record) {
      const committed = { ...record, at: Date.now() };
      auto.records = [...auto.records, committed];
      if (run.kind === "contact") autoApplyLog(`已发起沟通「${record.position} · ${record.company}」（模拟）`);
      else if (run.kind === "apply") autoApplyLog(`已投递「${record.position} · ${record.company}」，${record.note}（模拟）`);
      else autoApplyLog(`已发送简历「${record.note.replace("简历：", "")}」给「${record.position} · ${record.company}」（模拟）`);
      markJobs(committed);
    }
    if (run.queue.length) scheduleAutoStep();
    else finishAutoRun(run.stopReason);
    renderJobAssist();
  }

  function finishAutoRun(reason) {
    const auto = state.autoApply;
    clearTimeout(auto.run?.timer);
    auto.run = null;
    auto.stopReason = reason;
    autoApplyLog(reason);
  }

  function toggleAutoPause() {
    const run = state.autoApply.run;
    if (!run) return;
    run.paused = !run.paused;
    if (run.paused) clearTimeout(run.timer);
    autoApplyLog(run.paused ? "已暂停（模拟）" : "已继续（模拟）");
    scheduleAutoStep();
    renderAutoApply();
  }

  function stopAutoRun() {
    if (!state.autoApply.run) return;
    finishAutoRun("已手动停止");
    renderJobAssist();
  }

  function renderJobStageFilter() {
    const counts = Object.fromEntries(FocusModel.JOB_STAGES.map(stage => [stage.id, 0]));
    state.jobOpportunities.forEach(job => { counts[FocusModel.jobStage(job)]++; });
    const options = [{ id: "all", label: "全部", count: state.jobOpportunities.length }, ...FocusModel.JOB_STAGES.map(stage => ({ ...stage, count: counts[stage.id] }))];
    $("job-stage-filter").replaceChildren(...options.map(option => {
      const chip = element("button", "auto-preset-chip", `${option.label} ${option.count}`);
      chip.type = "button";
      chip.dataset.stage = option.id;
      chip.setAttribute("aria-pressed", String(state.autoApply.stageFilter === option.id));
      chip.addEventListener("click", () => { state.autoApply.stageFilter = option.id; renderJobAssist(); });
      return chip;
    }));
  }

  function jobStageDialog(id) {
    const job = state.jobOpportunities.find(item => item.id === id);
    if (!job) { toast("职位记录已不存在。"); return; }
    const form = element("form", "job-assist-form");
    const group = element("fieldset", "job-stage-options");
    group.append(element("legend", "", "结果（由你标记，自动记录不会覆盖）"));
    const options = [[null, `自动阶段：${jobStatusLabel(job.status)}`], ["interview", "面试"], ["offer", "Offer"], ["closed", "不合适"]];
    options.forEach(([value, label]) => {
      const row = element("label", "job-stage-option");
      const radio = element("input");
      radio.type = "radio";
      radio.name = "outcome";
      radio.value = value ?? "";
      radio.checked = job.outcome === value;
      row.append(radio, element("span", "", label));
      group.append(row);
    });
    const noteField = element("label", "field job-assist-field", `备注（最多 ${FocusModel.JOB_ASSIST_LIMITS.maxNote} 字）`);
    const note = element("textarea");
    note.name = "note";
    note.maxLength = FocusModel.JOB_ASSIST_LIMITS.maxNote;
    note.value = job.note;
    noteField.append(note);
    form.append(group, noteField);
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const save = element("button", "primary-button", "保存");
    save.type = "submit";
    actions.append(cancel, save);
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      try {
        const picked = form.querySelector('input[name="outcome"]:checked')?.value || null;
        const value = FocusModel.setJobOutcome(job, picked, note.value);
        state.jobOpportunities = state.jobOpportunities.map(item => item.id === id ? value : item);
        closeModal();
        renderJobAssist();
        toast("阶段已更新");
      } catch (error) { toast(error.message); }
    });
    showModal(`${job.position} · ${job.company}`, form);
  }

  function renderJobAssist() {
    renderAutoApply();
    renderJobStageFilter();
    const list = $("job-assist-list");
    const filter = state.autoApply.stageFilter;
    const shown = state.jobOpportunities.filter(job => filter === "all" || FocusModel.jobStage(job) === filter);
    if (state.jobOpportunities.length && !shown.length) {
      list.replaceChildren(element("p", "auto-resume-empty", "这个阶段还没有职位。"));
      return;
    }
    if (!state.jobOpportunities.length) {
      const empty = element("div", "job-assist-empty");
      empty.append(element("strong", "", "还没有职位"), element("p", "", "开始自动沟通或投递后，职位会出现在这里；自己联系或内推的职位，可点右上角“手动添加”。"));
      list.replaceChildren(empty);
      return;
    }
    const stageLabel = Object.fromEntries(FocusModel.JOB_STAGES.map(stage => [stage.id, stage.label]));
    list.replaceChildren(...shown.map(job => {
      const stage = FocusModel.jobStage(job);
      const card = element("article", `job-assist-card stage-${stage}`);
      const heading = element("div", "job-assist-card-heading");
      const title = element("div");
      title.append(element("strong", "", job.position), element("small", "", [job.company, job.salary].filter(Boolean).join(" · ")));
      heading.append(title, element("span", "job-assist-status", job.outcome ? stageLabel[stage] : jobStatusLabel(job.status)));
      card.append(heading);
      card.append(element("small", "job-assist-meta", [job.source === "auto" ? `${FocusModel.JOB_PLATFORMS[job.platform ?? "boss"].short} 自动加入` : "手动添加", job.preset ? `方案 ${job.preset}` : null].filter(Boolean).join(" · ")));
      if (job.note) card.append(element("p", "job-assist-note", job.note));
      const actions = element("div", "job-assist-actions");
      const stageButton = element("button", "secondary-button", "阶段与备注");
      stageButton.addEventListener("click", () => jobStageDialog(job.id));
      actions.append(stageButton);
      // 自动建档的职位按公司+岗位与记录对应，不允许改名。
      if (job.source !== "auto") {
        const edit = element("button", "secondary-button", "编辑");
        edit.addEventListener("click", () => jobOpportunityEditor(job.id));
        actions.append(edit);
      }
      const remove = element("button", "secondary-button danger-button", "删除");
      remove.addEventListener("click", () => confirmJobDelete(job.id));
      actions.append(remove);
      card.append(actions);
      return card;
    }));
  }

  function jobOpportunityEditor(id = null) {
    const original = state.jobOpportunities.find(item => item.id === id);
    if (id && !original) { toast("职位记录已不存在。"); return; }
    const form = element("form", "job-assist-form");
    const L = FocusModel.JOB_ASSIST_LIMITS;
    const fields = [
      ["company", "公司", original?.company ?? "", "text", L.maxCompany],
      ["position", "岗位", original?.position ?? "", "text", L.maxPosition],
      ["note", `备注（可选，最多 ${L.maxNote} 字）`, original?.note ?? "", "textarea", L.maxNote],
    ];
    const inputs = {};
    fields.forEach(([key, label, value, type, max]) => {
      const field = element("label", "field job-assist-field", label);
      const input = type === "textarea" ? element("textarea") : element("input");
      input.name = key;
      input.value = value;
      input.maxLength = max;
      if (type !== "textarea") input.type = "text";
      field.append(input);
      form.append(field);
      inputs[key] = input;
    });
    form.append(element("p", "job-assist-privacy", "用来跟踪你自己在招聘平台上联系或被内推的职位，记为“已沟通 · 本人记录”，本应用无法核验。之后可在“阶段与备注”里标面试、Offer 或不合适。"));
    const actions = element("div", "modal-actions");
    const cancel = element("button", "secondary-button", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeModal);
    const save = element("button", "primary-button", "保存");
    save.type = "submit";
    actions.append(cancel, save);
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const now = new Date().toISOString();
      try {
        const value = FocusModel.validateJobOpportunity({ ...original, id: original?.id ?? `job-${state.nextJobOpportunityId}`, company: inputs.company.value, position: inputs.position.value, note: inputs.note.value,
          status: original?.status ?? FocusModel.JOB_ASSIST_STATUS.appliedSelfReported, createdAt: original?.createdAt ?? now, updatedAt: now });
        if (original) state.jobOpportunities = state.jobOpportunities.map(item => item.id === original.id ? value : item);
        else { state.nextJobOpportunityId++; state.jobOpportunities.unshift(value); }
        closeModal();
        renderJobAssist();
        toast("职位已保存。刷新页面后会清空。");
      } catch (error) { toast(error.message); }
    });
    showModal(original ? "编辑职位" : "手动添加职位", form);
  }

  function confirmJobDelete(id) {
    const job = state.jobOpportunities.find(item => item.id === id);
    if (!job) return;
    confirmAction("删除职位记录？", `“${job.company} · ${job.position}”将从当前演示中删除，投递记录不受影响。`, () => {
      state.jobOpportunities = state.jobOpportunities.filter(item => item.id !== id);
      renderJobAssist();
    }, "删除");
  }

  function renderProfile() {
    const now = new Date();
    const summary = FocusModel.assetSummary(state.assetAccounts, state.assetSnapshots, now);
    if (state.assetYear > now.getFullYear()) state.assetYear = now.getFullYear();
    const annual = state.assetPeriod === "year" ? FocusModel.netWorthYearSummary(state.assetAccounts, state.assetSnapshots, state.assetYear, now) : null;
    const pct = summary.monthPct === null || state.hideAmounts ? "" : ` · ${(summary.monthPct * 100).toFixed(1)}%`;
    $("asset-net").textContent = shownAssetMoney(summary.net);
    $("asset-change").textContent = summary.monthChange === null ? "本月暂无对比"
      : state.hideAmounts ? "本月变化 · 金额已隐藏"
        : `本月 ${summary.monthChange >= 0 ? "↑" : "↓"} ${shownAssetMoney(summary.monthChange, { sign: true })}${pct}`;
    $("asset-change").classList.toggle("down", (summary.monthChange ?? 0) < 0);
    $("asset-total").textContent = shownAssetMoney(summary.assets);
    $("asset-debt").textContent = shownAssetMoney(summary.debts);
    $("asset-net").setAttribute("aria-label", state.hideAmounts ? "净资产金额已隐藏" : `净资产 ${money(summary.net)}`);
    $("asset-change").setAttribute("aria-label", state.hideAmounts ? "本月变化金额已隐藏" : $("asset-change").textContent);
    $("asset-split").setAttribute("aria-label", state.hideAmounts
      ? "资产与负债金额已隐藏"
      : `资产 ${money(summary.assets)} · 负债 ${money(summary.debts)}`);
    $("asset-hide").textContent = state.hideAmounts ? "显示金额" : "隐藏金额";
    $("asset-hide").setAttribute("aria-pressed", String(state.hideAmounts));
    $("asset-year-control").hidden = state.assetPeriod !== "year";
    $("asset-year").textContent = `${state.assetYear} 年`;
    $("asset-year-next").disabled = state.assetYear >= now.getFullYear();
    $("asset-period-summary").textContent = annual
      ? annual.yearChange === null ? "年度变化 · 暂无年初对比" : state.hideAmounts ? "年度变化 · 金额已隐藏" : `年度变化 ${money(annual.yearChange, { sign: true })}`
      : "余额历史 · 非收支统计";
    $("asset-period-summary").setAttribute("aria-label", $("asset-period-summary").textContent);
    const trendDetail = $("asset-trend-detail");
    const trendToggle = $("asset-trend-toggle");
    $("asset-card").classList.toggle("expanded", state.assetTrendOpen);
    trendDetail.hidden = !state.assetTrendOpen;
    trendToggle.setAttribute("aria-expanded", String(state.assetTrendOpen));
    trendToggle.textContent = state.assetTrendOpen ? "收起趋势" : "查看趋势";
    trendToggle.setAttribute("aria-label", state.assetTrendOpen ? "收起资产趋势" : "查看资产趋势");
    document.querySelectorAll("[data-asset-period]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.assetPeriod === state.assetPeriod)));
    renderAssetChart(now);
    renderWishes(now);
    const week = focusSummary(selectFocusRecords(state.records, { period: "week", anchor: now }));
    $("life-focus").textContent = durationLabel(week.minutes);
    const month = localDateKey(now).slice(0, 7);
    const done = state.tasks.filter(task => {
      const date = FocusModel.completedTaskDate(task, now);
      return task.done && date && localDateKey(date).slice(0, 7) === month;
    }).length;
    $("life-tasks").textContent = `${done} 件`;
    $("life-diary").textContent = `${FocusModel.diaryStreak(state.diaryEntries, now)} 天`;
    const day = usageDaySummary(sampleUsageSegments(now), focusSpans(state.records, periodRange("day", now).start, periodRange("day", now).end), now);
    $("life-usage").textContent = durationLabel(day.total);
  }

  function renderWishes(now) {
    const wishes = state.wishes.filter(wish => !wish.archived);
    const cards = wishes.map(wish => {
      const progress = FocusModel.wishProgress(wish, state.assetSnapshots, now, state.assetAccounts);
      const card = taskButton("", `wish-card${progress.reached ? " reached" : ""}`, () => wishEditor(wish.id));
      const bar = element("span", "wish-bar");
      const fill = element("i");
      fill.style.width = state.hideAmounts ? "0%" : `${Math.round(progress.percent * 100)}%`;
      bar.append(fill);
      const status = progress.reached ? "已达成"
        : progress.overdue ? "已过截止日期"
          : progress.monthlyNeeded !== null ? `还剩 ${progress.daysLeft} 天 · 每月还需 ${shownAssetMoney(progress.monthlyNeeded)}`
            : `还差 ${shownAssetMoney(progress.remaining)}`;
      card.append(element("strong", "", wish.name), element("small", "wish-scope", wish.scope === "all" ? "所有资产" : `攒在${assetAccount(wish.accountId)?.name ?? "账户"}`), bar,
        element("span", "wish-amount", `${shownAssetMoney(progress.saved)} / ${shownAssetMoney(wish.target)}`), element("small", "", status));
      card.setAttribute("aria-label", `${wish.name}，${state.hideAmounts ? "进度金额已隐藏" : `已存 ${Math.round(progress.percent * 100)}%`}，${status}`);
      return card;
    });
    const add = taskButton("＋ 新心愿", "wish-card wish-add", () => wishEditor());
    add.hidden = wishes.length >= FocusModel.ASSET_LIMITS.maxWishes;
    $("wish-list").replaceChildren(...cards, add);
  }

  function assetRow(account, now) {
    const latest = FocusModel.latestSnapshot(state.assetSnapshots, account.id, localDateKey(now));
    const row = taskButton("", "asset-row", () => accountDetail(account.id));
    const info = element("div");
    info.append(element("strong", "", account.name), element("small", "", `${FocusModel.assetKind(account.kind).label} · ${latest ? `${latest.date} 更新` : "还没有记录"}`));
    const amount = element("span", "asset-row-amount", shownAssetMoney(latest?.amount ?? 0));
    amount.setAttribute("aria-label", state.hideAmounts ? "金额已隐藏" : money(latest?.amount ?? 0));
    row.append(info, amount, icon("arrow"));
    return row;
  }

  function assetSheet(historyYear = new Date().getFullYear()) {
    const now = new Date();
    const content = element("div", "asset-sheet-body");
    const summary = FocusModel.assetSummary(state.assetAccounts, state.assetSnapshots, now);
    const notice = element("div", "modal-notice", `净资产 ${shownAssetMoney(summary.net)} = 资产 ${shownAssetMoney(summary.assets)} − 负债 ${shownAssetMoney(summary.debts)}。示例数据只在本页内存，刷新恢复。`);
    if (state.hideAmounts) notice.setAttribute("aria-label", "净资产、资产与负债金额已隐藏。示例数据只在本页内存，刷新恢复。");
    content.append(notice);
    const history = FocusModel.netWorthYearSummary(state.assetAccounts, state.assetSnapshots, historyYear, now).points;
    const historyGroup = element("div", "asset-group");
    const historyHeader = element("div", "asset-history-year");
    const previousYear = taskButton("‹", "secondary-button", () => assetSheet(historyYear - 1));
    previousYear.setAttribute("aria-label", "上一年");
    previousYear.disabled = historyYear <= 1;
    const nextYear = taskButton("›", "secondary-button", () => assetSheet(historyYear + 1));
    nextYear.setAttribute("aria-label", "下一年");
    nextYear.disabled = historyYear >= now.getFullYear();
    historyHeader.append(previousYear, element("h3", "", `${historyYear} 年净资产`), nextYear);
    historyGroup.append(historyHeader);
    const knownHistory = history.filter(point => point.known).reverse();
    if (!knownHistory.length) historyGroup.append(element("p", "modal-copy", "暂无历史余额"));
    knownHistory.forEach(point => {
      const row = element("div", "asset-month-row");
      const amount = element("strong", "", shownAssetMoney(point.net));
      amount.setAttribute("aria-label", state.hideAmounts ? "金额已隐藏" : money(point.net));
      row.append(element("span", "", point.month.replace("-", "年") + "月"), amount);
      historyGroup.append(row);
    });
    content.append(historyGroup);
    [["资产", false], ["负债", true]].forEach(([label, liability]) => {
      const accounts = state.assetAccounts.filter(account => Boolean(FocusModel.assetKind(account.kind)?.liability) === liability);
      if (!accounts.length) return;
      const group = element("div", "asset-group");
      group.append(element("h3", "", label), ...accounts.map(account => assetRow(account, now)));
      content.append(group);
    });
    const actions = element("div", "modal-actions");
    const add = taskButton("＋ 添加账户", "secondary-button", () => accountEditor());
    add.disabled = state.assetAccounts.length >= FocusModel.ASSET_LIMITS.maxAccounts;
    actions.append(add, taskButton("更新余额", "primary-button", balanceUpdater));
    content.append(actions);
    showModal("我的资产", content, "asset-sheet");
  }

  function accountEditor(id = null) {
    const account = id ? assetAccount(id) : null;
    const form = element("form");
    const validation = formError();
    form.append(validation);
    const name = field(form, "账户名称", "name", account?.name ?? "", { maxLength: FocusModel.ASSET_LIMITS.maxName });
    const kind = field(form, "类型", "kind", FocusModel.assetKind(account?.kind ?? "bank").label, { choices: FocusModel.ASSET_KINDS.map(item => item.label) });
    const opening = account ? null : field(form, "当前余额（元）", "amount", "");
    if (opening) opening.inputMode = "decimal";
    form.append(sheetActions("取消", () => account ? accountDetail(id) : assetSheet(), account ? "保存" : "添加账户"));
    form.addEventListener("submit", event => {
      event.preventDefault();
      let validated;
      let snapshot = null;
      try {
        validated = FocusModel.validateAssetAccount({ name: name.value, kind: FocusModel.ASSET_KINDS.find(item => item.label === kind.value)?.id });
        if (opening) snapshot = FocusModel.validateAssetSnapshot({ amount: opening.value, date: localDateKey(new Date()) });
      } catch (error) { return showFormError(validation, error); }
      if (account) state.assetAccounts = state.assetAccounts.map(item => item.id === id ? { ...item, ...validated } : item);
      else {
        const newId = `asset-${state.nextAssetId++}`;
        state.assetAccounts = [...state.assetAccounts, { id: newId, ...validated }];
        state.assetSnapshots = [...state.assetSnapshots, { id: `asset-snap-${state.nextAssetId++}`, accountId: newId, ...snapshot }];
      }
      renderProfile();
      if (account) accountDetail(id);
      else assetSheet();
      toast(account ? "账户已更新，仅本次演示。" : "账户已添加，仅本次演示，刷新恢复示例。");
    });
    showModal(account ? "编辑账户" : "添加账户", form, "asset-sheet");
  }

  function accountDetail(id) {
    const account = assetAccount(id);
    if (!account) return assetSheet();
    const today = localDateKey(new Date());
    const content = element("div", "asset-sheet-body");
    const history = state.assetSnapshots.map((snapshot, index) => ({ snapshot, index })).filter(item => item.snapshot.accountId === id)
      .sort((a, b) => b.snapshot.date.localeCompare(a.snapshot.date) || b.index - a.index).map(item => item.snapshot);
    const form = element("form", "asset-record");
    const validation = formError();
    form.append(validation);
    const amount = field(form, "记一次余额（元）", "amount", history[0]?.amount ?? "");
    amount.inputMode = "decimal";
    const date = field(form, "日期", "date", today, { type: "date", min: `${UI.minYear}-01-01`, max: today });
    const note = field(form, "备注（可空）", "note", "", { maxLength: FocusModel.ASSET_LIMITS.maxNote });
    note.required = false;
    note.placeholder = "发工资、买基金……";
    const save = element("button", "primary-button", "记下这笔");
    save.type = "submit";
    form.append(save);
    form.addEventListener("submit", event => {
      event.preventDefault();
      let snapshot;
      try { snapshot = FocusModel.validateAssetSnapshot({ amount: amount.value, date: date.value, note: note.value }); }
      catch (error) { return showFormError(validation, error); }
      state.assetSnapshots = [...state.assetSnapshots, { id: `asset-snap-${state.nextAssetId++}`, accountId: id, ...snapshot }];
      renderProfile();
      accountDetail(id);
      toast("余额已记下，仅本次演示。");
    });
    const list = element("div", "asset-history");
    if (!history.length) list.append(element("p", "modal-copy", "还没有记录。"));
    history.forEach((snapshot, index) => {
      const previous = history[index + 1];
      const row = element("div", "asset-history-row");
      const info = element("div");
      const change = previous ? shownAssetMoney(snapshot.amount - previous.amount, { sign: true }) : "首次记录";
      const amount = element("strong", "", shownAssetMoney(snapshot.amount));
      amount.setAttribute("aria-label", state.hideAmounts ? "金额已隐藏" : money(snapshot.amount));
      const details = element("small", "", [snapshot.date, change, snapshot.note].filter(Boolean).join(" · "));
      if (state.hideAmounts && previous) details.setAttribute("aria-label", [snapshot.date, "金额已隐藏", snapshot.note].filter(Boolean).join(" · "));
      info.append(amount, details);
      const remove = taskButton("", "asset-remove", () => {
        state.assetSnapshots = state.assetSnapshots.filter(item => item.id !== snapshot.id);
        renderProfile();
        accountDetail(id);
        toast("已删除这条记录。");
      });
      remove.setAttribute("aria-label", `删除 ${snapshot.date} 的记录`);
      remove.append(icon("trash"));
      row.append(info, remove);
      list.append(row);
    });
    const actions = element("div", "modal-actions");
    actions.append(taskButton("返回", "secondary-button", assetSheet), taskButton("编辑账户", "secondary-button", () => accountEditor(id)),
      taskButton("删除账户", "secondary-button", () => {
        const linked = state.wishes.some(wish => wish.scope !== "all" && wish.accountId === id && !wish.archived);
        const allWishes = state.wishes.some(wish => wish.scope === "all" && !wish.archived);
        confirmAction("删除账户", `删除「${account.name}」和它的全部余额记录？${linked ? "关联的单账户心愿也会一并移除。" : ""}${allWishes ? "按所有资产计算的心愿会保留，并按剩余账户计算。" : ""}`, () => {
          state.assetAccounts = state.assetAccounts.filter(item => item.id !== id);
          state.assetSnapshots = state.assetSnapshots.filter(item => item.accountId !== id);
          state.wishes = state.wishes.filter(wish => wish.scope === "all" || wish.accountId !== id);
          renderProfile();
          toast("账户已删除。");
        }, "删除", () => accountDetail(id));
      }));
    content.append(form, element("h3", "asset-history-title", "余额记录"), list, actions);
    showModal(account.name, content, "asset-sheet");
  }

  function balanceUpdater() {
    const today = localDateKey(new Date());
    const form = element("form");
    const validation = formError();
    form.append(element("div", "modal-notice", "只有改动过的账户会记下新余额；负债填欠款金额。"), validation);
    const inputs = state.assetAccounts.map(account => {
      const current = FocusModel.latestBalance(state.assetSnapshots, account.id, today);
      const input = field(form, `${account.name}（${FocusModel.assetKind(account.kind).label}）`, account.id, current);
      input.inputMode = "decimal";
      return { account, input, current };
    });
    const note = field(form, "这次的备注（可空）", "note", "", { maxLength: FocusModel.ASSET_LIMITS.maxNote });
    note.required = false;
    form.append(sheetActions("取消", closeModal, "保存"));
    form.addEventListener("submit", event => {
      event.preventDefault();
      let snapshots;
      try {
        snapshots = inputs.filter(({ input, current }) => !input.value.trim() || Number(input.value) !== current).map(({ account, input }) => {
          try { return { accountId: account.id, ...FocusModel.validateAssetSnapshot({ amount: input.value, date: today, note: note.value }) }; }
          catch (error) { throw new Error(`${account.name}：${error.message}`); }
        });
      } catch (error) { return showFormError(validation, error); }
      closeModal();
      if (!snapshots.length) return;
      state.assetSnapshots = [...state.assetSnapshots, ...snapshots.map(snapshot => ({ id: `asset-snap-${state.nextAssetId++}`, ...snapshot }))];
      renderProfile();
      toast(`已更新 ${snapshots.length} 个账户，仅本次演示。`);
    });
    showModal("更新余额", form, "asset-sheet");
  }

  function wishEditor(id = null) {
    const wish = id ? state.wishes.find(item => item.id === id) : null;
    const accounts = state.assetAccounts.filter(account => !FocusModel.assetKind(account.kind)?.liability);
    const form = element("form");
    const validation = formError();
    form.append(element("div", "modal-notice", "可按单个资产账户或所有资产的当前余额计算；负债不计入所有资产。"), validation);
    const name = field(form, "心愿", "name", wish?.name ?? "", { maxLength: FocusModel.ASSET_LIMITS.maxWishName });
    const target = field(form, "目标金额（元）", "target", wish?.target ?? "");
    target.inputMode = "decimal";
    const deadline = field(form, "截止日期（可空）", "deadline", wish?.deadline ?? "", { type: "date" });
    deadline.required = false;
    const scope = field(form, "攒钱范围", "scope", wish?.scope === "all" || (!wish && !accounts.length) ? "所有资产" : "单个账户", { choices: ["单个账户", "所有资产"] });
    const account = accounts.length ? field(form, "攒在哪个账户", "account", assetAccount(wish?.accountId)?.name ?? accounts[0].name, { choices: accounts.map(item => item.name) }) : null;
    const updateScope = () => { if (account) account.closest(".field").hidden = scope.value !== "单个账户"; };
    scope.addEventListener("change", updateScope);
    updateScope();
    const actions = sheetActions("取消", closeModal, wish ? "保存" : "添加心愿");
    if (wish) actions.prepend(taskButton("归档", "secondary-button", () => {
      state.wishes = state.wishes.map(item => item.id === id ? { ...item, archived: true } : item);
      closeModal();
      renderProfile();
      toast("心愿已归档。");
    }));
    form.append(actions);
    form.addEventListener("submit", event => {
      event.preventDefault();
      let validated;
      try {
        validated = FocusModel.validateWish({ name: name.value, target: target.value, deadline: deadline.value,
          scope: scope.value === "所有资产" ? "all" : "account", accountId: scope.value === "所有资产" ? null : accounts.find(item => item.name === account.value)?.id });
      } catch (error) { return showFormError(validation, error); }
      state.wishes = wish ? state.wishes.map(item => item.id === id ? { ...item, ...validated } : item)
        : [...state.wishes, { id: `wish-${state.nextAssetId++}`, archived: false, ...validated }];
      closeModal();
      renderProfile();
      toast(wish ? "心愿已更新。" : "心愿已添加，仅本次演示。");
    });
    showModal(wish ? "编辑心愿" : "新心愿", form, "asset-sheet");
  }

  $("modal").addEventListener("close", () => {
    if (!$("modal").open) finishModalClose();
  });
  $("modal").addEventListener("click", event => {
    if (event.target !== $("modal")) return;
    const box = $("modal").getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeModal();
  });
  document.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.page === "diary" && !$("page-diary").hidden) reselectDiaryTab();
    else navigate(button.dataset.page);
  }));
  document.querySelectorAll("[data-music-tab]").forEach(tab => {
    tab.addEventListener("click", () => chooseMusicTab(tab.dataset.musicTab));
    tab.addEventListener("keydown", event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const index = MUSIC_TABS.indexOf(tab.dataset.musicTab);
      chooseMusicTab(MUSIC_TABS[(index + step + MUSIC_TABS.length) % MUSIC_TABS.length], true);
    });
  });
  document.querySelectorAll("[data-music-open]").forEach(button => button.addEventListener("click", () => chooseMusicTab(button.dataset.musicOpen)));
  document.querySelectorAll("[data-music-history-period]").forEach(button => button.addEventListener("click", () => {
    if (!MUSIC_HISTORY_PERIODS.includes(button.dataset.musicHistoryPeriod)) return;
    state.musicHistoryPeriod = button.dataset.musicHistoryPeriod;
    state.musicHistoryPickerOpen = false;
    resetMusicHistoryView();
    renderMusicHistory();
  }));
  $("music-history-prev").addEventListener("click", () => {
    state.musicHistoryAnchor = shiftPeriodAnchor(state.musicHistoryPeriod, state.musicHistoryAnchor, -1);
    state.musicHistoryPickerOpen = false;
    resetMusicHistoryView();
    renderMusicHistory();
  });
  $("music-history-next").addEventListener("click", () => {
    if (isCurrentMusicHistoryPeriod()) return;
    state.musicHistoryAnchor = shiftPeriodAnchor(state.musicHistoryPeriod, state.musicHistoryAnchor, 1);
    state.musicHistoryPickerOpen = false;
    resetMusicHistoryView();
    renderMusicHistory();
  });
  $("music-history-today").addEventListener("click", () => setMusicHistoryAnchor(new Date()));
  $("music-history-anchor").addEventListener("click", () => toggleMusicHistoryPicker());
  $("music-history-date-jump").addEventListener("change", event => {
    if (!event.target.value) return;
    const date = musicHistoryDateFromInput("day", event.target.value);
    if (!date) {
      toast("请输入有效日期。");
      renderMusicHistory();
      return;
    }
    setMusicHistoryAnchor(date);
  });
  $("music-history-picker").addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    toggleMusicHistoryPicker(false);
    $("music-history-anchor").focus({ preventScroll: true });
  });
  bindMusicTrendChart();
  $("music-history-more").addEventListener("click", () => {
    state.musicRankLimit += UI.musicRankPageSize;
    renderMusicHistory();
    if ($("music-history-more").hidden) $("music-history-collapse").focus({ preventScroll: true });
  });
  $("music-history-collapse").addEventListener("click", () => {
    state.musicRankLimit = UI.musicRankPageSize;
    renderMusicHistory();
    $("music-history-more").focus({ preventScroll: true });
  });
  document.querySelectorAll("[data-music-track]").forEach(button => button.addEventListener("click", () => selectMusicTrack(button)));
  $("music-playlist-back").addEventListener("click", closeMusicPlaylist);
  $("music-play-all").addEventListener("click", () => {
    const playlist = currentMusicPlaylist();
    if (playlist) playMusicPlaylist(playlist);
  });
  $("music-playlist-edit").addEventListener("click", () => {
    const playlist = currentMusicPlaylist();
    if (playlist) showMusicPlaylistEditor(playlist);
  });
  $("music-playlist-add").addEventListener("click", () => {
    const playlist = currentMusicPlaylist();
    if (playlist) showMusicPlaylistEditor(playlist);
  });
  $("music-playlist-delete").addEventListener("click", deleteCurrentMusicPlaylist);
  $("music-search").addEventListener("input", event => {
    state.musicSearch = event.target.value;
    if (state.musicSearch.trim()) state.musicTab = "songs";
    filterMusicSongs();
    renderMusic();
  });
  $("music-main-toggle").addEventListener("click", toggleMusicPlayback);
  $("music-main-previous").addEventListener("click", () => stepMusic(-1));
  $("music-main-next").addEventListener("click", () => stepMusic(1));
  $("music-featured-refresh").addEventListener("click", () => {
    const total = musicLibraryTracks().length;
    if (!total) return;
    state.musicFeaturedOffset = (state.musicFeaturedOffset + 6) % total;
    renderMusicFeatured();
    toast(total <= 6 ? "当前曲库只有这些歌曲" : "已换一批精选歌曲");
  });
  $("music-mini-toggle").addEventListener("click", toggleMusicPlayback);
  $("music-player-toggle").addEventListener("click", toggleMusicPlayback);
  $("music-current-open").addEventListener("click", openMusicPlayer);
  $("music-mini-open").addEventListener("click", openMusicPlayer);
  $("music-player-back").addEventListener("click", closeMusicPlayer);
  $("music-player-previous").addEventListener("click", () => stepMusic(-1));
  $("music-player-next").addEventListener("click", () => stepMusic(1));
  $("music-mode").addEventListener("click", showMusicModeDialog);
  $("music-queue").addEventListener("click", () => {
    state.musicQueuePlayedOpen = false;
    showMusicQueueDialog();
  });
  $("music-edit").addEventListener("click", () => showMusicTrackActions(currentMusicTrack()));
  function bindMusicProgressControl(rangeId, positionId) {
    $(rangeId).addEventListener("input", event => {
      musicProgressDragging = true;
      paintMusicProgressRange(event.target);
      $(positionId).textContent = musicClockText(Number(event.target.value) / 1000);
    });
    $(rangeId).addEventListener("change", event => {
      if (musicAudio) musicAudio.currentTime = Number(event.target.value) / 1000;
      musicProgressDragging = false;
      renderMusicProgress();
    });
  }
  bindMusicProgressControl("music-player-progress", "music-player-position");
  bindMusicProgressControl("music-main-progress", "music-main-position");
  $("music-cover-input").addEventListener("change", event => {
    const file = event.target.files[0];
    if (file && musicCoverDraft) {
      if (musicCoverDraft.previewUrl) URL.revokeObjectURL(musicCoverDraft.previewUrl);
      musicCoverDraft.file = file;
      musicCoverDraft.previewUrl = URL.createObjectURL(file);
      musicCoverDraft.status.textContent = `新封面：${file.name}`;
    }
    event.target.value = "";
  });
  $("music-add").addEventListener("click", async () => {
    if (!state.musicDirectoryHandle) { showMusicSourceDialog(); return; }
    try { await scanMusicDirectoryHandle(state.musicDirectoryHandle, true); }
    catch (error) { toast(error.message || "无法读取已选择的目录，请重选。"); }
  });
  $("music-directory-input").addEventListener("change", async event => {
    try { await prepareMusicImport(event.target.files); }
    catch (error) { toast(error.message || "无法读取所选目录。"); }
    finally { event.target.value = ""; }
  });
  $("music-new-playlist").addEventListener("click", () => showMusicPlaylistEditor());
  window.addEventListener("hashchange", () => navigate(location.hash.slice(1), false));
  document.querySelectorAll("[data-mode]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.mode === timer.mode) return;
    guardedTimerChange(() => {
      timer.selectMode(button.dataset.mode);
      state.activeFocus = null;
      renderTimer();
    }, "切换专注或休息会重置当前计时。");
  }));
  document.querySelectorAll("[data-timing-mode]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.timingMode === timer.timerMode && timer.mode === "focus") return;
    guardedTimerChange(() => {
      const item = currentFocusItem();
      item.timerMode = button.dataset.timingMode;
      applyFocusItem(item);
    }, "更换计时方向会重置当前计时，并保存为此专注项的默认模式。");
  }));
  document.querySelectorAll("[data-task-section]").forEach(button => button.addEventListener("click", () => {
    state.taskSection = button.dataset.taskSection;
    closeSwipes();
    $("phone-content").scrollTop = 0;
    renderTasks();
    showTaskUndo();
  }));
  document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click", () => changeTaskHistory(() => { state.filter = button.dataset.filter; })));
  $("phone-content").addEventListener("scroll", rememberTaskHistoryPosition, { passive: true });
  $("task-search").addEventListener("input", event => changeTaskHistory(() => {
    state.taskSearch = event.target.value.trim();
    state.historyViews.delete("search");
  }));
  $("diary-month-prev").addEventListener("click", () => shiftDiaryMonth(-1));
  $("diary-month-next").addEventListener("click", () => shiftDiaryMonth(1));
  $("diary-month-picker").addEventListener("click", diaryMonthPicker);
  $("diary-month-current").addEventListener("click", () => setDiaryMonth(localDateKey(new Date()).slice(0, 7)));
  $("diary-search").addEventListener("input", event => { state.diarySearch = event.target.value; closeSwipes(); renderDiary(); });
  $("diary-more").addEventListener("click", diaryMore);
  $("add-diary").addEventListener("click", startDiaryEntry);
  $("diary-trash-back").addEventListener("click", closeDiaryTrash);
  $("diary-detail-back").addEventListener("click", () => backToDiaryHome(state.diaryDetailId));
  $("diary-detail-edit").addEventListener("click", () => openDiaryEditor(state.diaryDetailId));
  $("diary-detail-delete").addEventListener("click", trashDiaryFromDetail);
  $("diary-editor-cancel").addEventListener("click", closeDiaryEditor);
  $("diary-editor-save").addEventListener("click", saveDiaryEditor);
  $("diary-add-photo").addEventListener("click", pickDiaryPhotos);
  $("diary-record").addEventListener("click", requestDiaryRecording);
  document.addEventListener("visibilitychange", () => { if (document.hidden && !$("page-diary").hidden) suspendDiaryEditor("退到后台时"); });
  $("diary-drafts-back").addEventListener("click", () => { backToDiaryHome(); $("diary-more").focus({ preventScroll: true }); });
  $("task-month-prev").addEventListener("click", () => shiftTaskHistoryMonth(-1));
  $("task-month-next").addEventListener("click", () => shiftTaskHistoryMonth(1));
  $("task-month-picker").addEventListener("click", taskMonthPicker);
  $("task-month-current").addEventListener("click", () => setTaskHistoryMonth(localDateKey(new Date()).slice(0, 7)));
  $("task-undated").addEventListener("click", () => changeTaskHistory(() => { state.historyUndated = true; }));
  $("task-known-history").addEventListener("click", () => changeTaskHistory(() => { state.historyUndated = false; }));
  $("task-history-more").addEventListener("click", () => {
    const scroll = $("phone-content").scrollTop;
    taskHistoryView().limit += TODO_UI.historyPage;
    renderTasks();
    $("phone-content").scrollTop = scroll;
  });
  $("task-help").addEventListener("click", () => {
    const content = element("div", "todo-guide-content");
    [
      ["拆成小步", "点进度展开，每一步整行都能勾选。"],
      ["删除与撤销", "左滑后点删除，可在底部撤销；关闭撤销提示后失效。"],
      ["回看与重做", "已完成按月查看，搜索覆盖全部时间；重做请到详情中「重新打开」。"],
      ["暂时放下", "放下不是删除，需要时可以找回。"],
    ].forEach(([title, description]) => {
      const section = element("section");
      section.append(element("h3", "", title), element("p", "", description));
      content.append(section);
    });
    content.append(taskButton("知道了", "primary-button", closeModal));
    showModal("待办怎么用", content, "todo-guide-sheet");
  });
  $("close-todo-sheet").addEventListener("click", closeTaskSheet);
  $("todo-sheet").addEventListener("cancel", event => { event.preventDefault(); closeTaskSheet(); });
  $("todo-sheet").addEventListener("close", () => {
    if ($("todo-sheet").open) return;
    if (!$("modal").open && !$("page-tasks").hidden) {
      const returnTo = state.taskEditorReturn;
      if (returnTo?.isConnected && returnTo.getClientRects().length) returnTo.focus({ preventScroll: true });
      else $("add-task").focus({ preventScroll: true });
    }
    queueMicrotask(pumpProgressPrompts);
  });
  $("todo-sheet").addEventListener("click", event => {
    if (event.target !== $("todo-sheet")) return;
    const bounds = $("todo-sheet").getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeTaskSheet();
  });
  window.visualViewport?.addEventListener("resize", syncTaskViewport);
  window.visualViewport?.addEventListener("scroll", syncTaskViewport);
  window.addEventListener("resize", syncTaskViewport);
  $("undo-task").addEventListener("click", undoTaskAction);
  $("dismiss-task-undo").addEventListener("click", () => {
    state.taskUndo = [];
    state.taskDrafts.forEach((draft, id) => { if (id !== TODO_UI.newDraft && !state.tasks.some(task => task.id === id)) state.taskDrafts.delete(id); });
    showTaskUndo();
    document.querySelector(`[data-filter="${state.filter}"]`).focus();
  });
  document.addEventListener("pointerdown", event => { if (!event.target.closest(".task-swipe.swipe-open")) closeSwipes(); });
  document.querySelectorAll("[data-period]").forEach(button => button.addEventListener("click", () => {
    const next = button.dataset.period;
    if (state.period !== next) state.usageChartSelection = null;
    state.period = next;
    renderUsage();
  }));
  $("timer-toggle").addEventListener("click", () => {
    const wasRunning = timer.running;
    tickTimer();
    if (wasRunning && timer.completed) return;
    if (timer.running) pauseTimer();
    else { if (timer.completed) resetTimer(); startTimer(); }
    renderTimer();
  });
  setInterval(() => { if (!$("page-focus").hidden) updateTodayNow(); }, LIMITS.secondsPerMinute * LIMITS.millisecondsPerSecond);
  $("timer-finish").addEventListener("click", finishCountup);
  $("timer-reset").addEventListener("click", () => guardedTimerChange(() => { resetTimer(); renderTimer(); }, "重置会放弃当前进度。"));
  $("add-focus-item").addEventListener("click", () => focusItemEditor());
  $("select-focus-item").addEventListener("click", () => navigate("focus"));
  $("timer-back").addEventListener("click", () => morphTo("back", () => navigate("focus")));
  $("resume-session").addEventListener("click", () => navigate("timer"));
  $("timer-statistics").addEventListener("click", () => navigate("statistics"));
  $("open-statistics").addEventListener("click", () => navigate("statistics"));
  $("statistics-back").addEventListener("click", () => navigate("focus"));
  $("export-statistics").addEventListener("click", exportStatistics);
  $("alltime-help").addEventListener("click", showAllTimeHelp);
  $("statistics-previous").addEventListener("click", () => shiftStatsPeriod(-1));
  $("statistics-next").addEventListener("click", () => shiftStatsPeriod(1));
  $("statistics-today").addEventListener("click", () => {
    state.statsAnchor = new Date();
    changeStatsPeriod(state.statsPeriod);
    $("statistics-period-label").focus({ preventScroll: true });
  });
  $("statistics-period-label").addEventListener("click", () => toggleStatsPicker());
  $("statistics-bar").addEventListener("keydown", event => {
    if (event.key !== "Escape" || !state.statsPickerOpen) return;
    event.preventDefault();
    toggleStatsPicker(false);
    $("statistics-period-label").focus();
  });
  document.querySelectorAll("[data-stats-jump]").forEach(button => button.addEventListener("click", () => {
    document.getElementById(button.dataset.statsJump).scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  }));
  let statsJumpFrame = 0;
  $("phone-content").addEventListener("scroll", () => {
    if ($("page-statistics").hidden || statsJumpFrame) return;
    statsJumpFrame = requestAnimationFrame(() => { statsJumpFrame = 0; updateStatsJumps(); });
  }, { passive: true });
  bindChartScrub($("statistics-trend"), "trend");
  bindChartScrub($("statistics-hours"), "hours");
  bindChartScrub($("statistics-timeline"), "timeline");
  $("statistics-source").addEventListener("change", event => {
    state.includeSamples = event.target.value === "all";
    state.recordLimit = UI.recordPageSize;
    renderStatistics();
  });
  $("statistics-anchor").addEventListener("change", event => {
    const [year, month, day] = event.target.value.split("-").map(Number);
    if (!event.target.validity.valid || !year || year < UI.minYear || year > UI.maxYear) {
      event.target.value = localDateKey(state.statsAnchor);
      return toast("请选择 1900–2100 年内的有效日期。");
    }
    setStatsAnchor(new Date(year, month - 1, day));
  });
  document.querySelectorAll("[data-stat-period]").forEach(button => button.addEventListener("click", () => changeStatsPeriod(button.dataset.statPeriod)));
  $("statistics-more").addEventListener("click", () => {
    state.recordLimit += UI.recordPageSize;
    renderFocusRecords(selectedRecords());
  });
  $("timer-settings").addEventListener("click", () => focusItemEditor(state.selectedFocusItem));
  $("preferences-button").addEventListener("click", timerSettings);
  $("asset-open").addEventListener("click", () => assetSheet());
  $("asset-open-history").addEventListener("click", () => assetSheet());
  $("asset-trend-toggle").addEventListener("click", () => {
    const detail = $("asset-trend-detail");
    const collapsing = state.assetTrendOpen;
    if (collapsing && detail.contains(document.activeElement)) $("asset-trend-toggle").focus({ preventScroll: true });
    state.assetTrendOpen = !state.assetTrendOpen;
    renderProfile();
  });
  $("asset-chart-help").addEventListener("click", () => information("为什么图表只有一个点？", ["目前只有一个月份有可用的余额记录，因此图表显示单点。记录更多月份后，才能看到变化趋势。", "这里展示的是账户余额变化，不是收入、支出或投资收益统计。"]));
  $("asset-update").addEventListener("click", balanceUpdater);
  $("asset-hide").addEventListener("click", () => { state.hideAmounts = !state.hideAmounts; renderProfile(); });
  document.querySelectorAll("[data-asset-period]").forEach(button => button.addEventListener("click", () => {
    state.assetPeriod = button.dataset.assetPeriod;
    state.assetSelection = null;
    renderProfile();
  }));
  $("asset-year-prev").addEventListener("click", () => { state.assetYear -= 1; state.assetSelection = null; renderProfile(); });
  $("asset-year-next").addEventListener("click", () => { if (state.assetYear < new Date().getFullYear()) { state.assetYear += 1; state.assetSelection = null; renderProfile(); } });
  const assetChart = $("asset-sparkline");
  const pickAssetChartIndex = event => {
    const series = activeAssetSeries();
    const box = assetChart.getBoundingClientRect();
    if (!box.width) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const xFor = index => (index + 0.5) / series.length;
    let nearest = null;
    series.forEach((point, index) => {
      if (point.known && (nearest === null || Math.abs(xFor(index) - ratio) < Math.abs(xFor(nearest) - ratio))) nearest = index;
    });
    if (nearest !== null) chooseAssetPoint(nearest);
  };
  assetChart.addEventListener("pointerdown", event => { assetChart.setPointerCapture(event.pointerId); pickAssetChartIndex(event); });
  assetChart.addEventListener("pointermove", event => { if (assetChart.hasPointerCapture(event.pointerId) || event.pointerType === "mouse") pickAssetChartIndex(event); });
  assetChart.addEventListener("keydown", event => {
    const series = activeAssetSeries();
    const keys = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
    if (keys[event.key] === undefined && !["Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = state.assetSelection ?? 0;
    const direction = event.key === "Home" ? 1 : event.key === "End" ? -1 : keys[event.key];
    let index = event.key === "Home" ? 0 : event.key === "End" ? series.length - 1 : current + direction;
    index = Math.max(0, Math.min(series.length - 1, index));
    while (index >= 0 && index < series.length && !series[index].known) index += direction;
    if (series[index]?.known) chooseAssetPoint(index);
  });
  document.querySelectorAll("[data-life-page]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.lifePage === "tasks") { state.filter = "done"; state.taskSection = "todos"; }
    navigate(button.dataset.lifePage);
  }));
  $("add-task").addEventListener("click", () => state.taskSection === "habits" ? habitEditor() : taskEditor());
  $("add-habit-inline").addEventListener("click", habitEditor);
  $("open-habit-review").addEventListener("click", () => openHabitReview(state.habitReviewId));
  $("add-task-inline").addEventListener("click", () => taskEditor());
  $("edit-goal").addEventListener("click", goalSettings);
  $("usage-ribbon").addEventListener("click", usageRibbonDetail);
  $("reminder-switch").addEventListener("click", () => {
    state.reminders = !state.reminders;
    $("reminder-switch").setAttribute("aria-checked", String(state.reminders));
    $("reminder-caption").textContent = state.reminders ? "演示已开启 · 不发送通知，不后台检测" : "仅演示开关，不发送系统通知";
    toast(state.reminders ? "演示已开启。正式版需通知授权，提醒及时性受系统省电策略影响。" : "已关闭提醒演示。");
  });
  const permissions = () => information("权限由你掌控", [
    "使用情况访问权限：正式版需在 Android 系统设置中手动授权，才能统计各应用的使用时长。",
    "通知权限：正式版用于计时结束和超时提醒；是否及时送达受系统后台与省电策略影响。",
    "本原型不会申请上述权限，也不需要无障碍、root 或读取其他应用内容。",
  ]);
  $("usage-permission").addEventListener("click", permissions);
  $("permissions-button").addEventListener("click", permissions);
  $("backup-button").addEventListener("click", () => information("备份与恢复 · 流程预览", [
    "导出：选择保存位置，将待办、习惯、专注记录和个人偏好写入 JSON 文件。",
    "恢复：选择备份文件，校验格式和版本，预览数据数量，再确认恢复。正式版会在覆盖前提示风险。",
    "这里仅展示计划中的流程，不读写文件。本原型的改动只保留在当前页面，刷新后恢复示例。",
  ]));
  $("job-entry-card").addEventListener("click", () => navigate("job-assist"));
  $("job-run-bar-open").addEventListener("click", () => navigate("job-assist"));
  $("job-run-bar-pause").addEventListener("click", toggleAutoPause);
  $("job-assist-back").addEventListener("click", () => navigate("profile"));
  $("job-assist-add").addEventListener("click", () => jobOpportunityEditor());
  document.querySelectorAll("[data-job-tab]").forEach(tab => {
    tab.addEventListener("click", () => chooseJobTab(tab.dataset.jobTab));
    tab.addEventListener("keydown", event => {
      const tabs = [...document.querySelectorAll("[data-job-tab]")].map(node => node.dataset.jobTab);
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      chooseJobTab(tabs[(tabs.indexOf(tab.dataset.jobTab) + step + tabs.length) % tabs.length], true);
    });
  });
  $("auto-pause").addEventListener("click", toggleAutoPause);
  $("auto-stop").addEventListener("click", stopAutoRun);
  $("auto-apply-edit-rules").addEventListener("click", autoApplyRulesDialog);
  $("auto-keep-enabled").addEventListener("click", () => {
    const body = element("div", "job-assist-form");
    body.append(
      element("p", "job-assist-privacy", "Android 系统会在应用更新、崩溃或被清理后关闭无障碍。电脑连接手机（开启 USB 调试）执行一次下面的命令，之后回到应用即可自动恢复开启："),
      element("code", "auto-command", "adb shell pm grant com.focusassistant.app android.permission.WRITE_SECURE_SETTINGS"),
      element("p", "job-assist-privacy", "同时建议在系统设置里把专注助手设为「省电无限制 / 允许自启动」。原型仅展示说明，不读写系统设置。"));
    showModal("免重复开启无障碍", body);
  });
  $("auto-hide-target-page").addEventListener("change", event => {
    state.autoApply.settings = FocusModel.validateAutoApplySettings({ ...state.autoApply.settings, hideTargetPage: event.target.checked });
    renderAutoApply();
  });
  $("auto-show-overlay").addEventListener("change", event => {
    state.autoApply.settings = FocusModel.validateAutoApplySettings({ ...state.autoApply.settings, showOverlay: event.target.checked });
    renderAutoApply();
  });
  $("auto-apply-dry-run").addEventListener("click", () => runAutoApply(true));
  document.querySelectorAll("[data-platform]").forEach(button => {
    button.addEventListener("click", () => chooseAutoPlatform(button.dataset.platform));
    button.addEventListener("keydown", event => {
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const platforms = Object.keys(FocusModel.JOB_PLATFORMS);
      chooseAutoPlatform(platforms[(platforms.indexOf(button.dataset.platform) + step + platforms.length) % platforms.length], true);
    });
  });
  $("auto-apply-start").addEventListener("click", () => {
    const settings = state.autoApply.settings;
    const platform = settings.platform;
    const left = Math.max(FocusModel.autoApplyLimit(settings, platform) - FocusModel.autoApplyContactedOn(state.autoApply.records, localDateKey(new Date()), platform), 0);
    if (platform === "zhaopin") {
      confirmAction("开始智联自动投递？", `Android 版将切换到智联招聘，界面变化后执行下一步（两步至少间隔 ${settings.stepDelaySeconds} 秒），今天最多再投递 ${left} 个职位；未配置简历时使用智联当前选中的默认简历，配置后找不到同名简历会停止。运行中保持亮屏；触碰智联、离开智联或熄屏会暂停，可从悬浮按钮继续或停止。原型只模拟结果，不操作任何 App。`, () => runAutoApply(false), "开始");
      return;
    }
    confirmAction("开始自动沟通？", `Android 版将切换到 BOSS 直聘，界面变化后执行下一步（两步至少间隔 ${settings.stepDelaySeconds} 秒），今天最多再发起 ${left} 条沟通。运行中保持亮屏；触碰 BOSS、离开 BOSS 或熄屏会暂停，可从悬浮按钮继续或停止。原型只模拟结果，不操作任何 App。`, () => runAutoApply(false), "开始");
  });
  $("auto-resume-add").addEventListener("click", () => resumeEditor());
  $("auto-resume-dry-run").addEventListener("click", () => runAutoResume(true));
  $("auto-resume-start").addEventListener("click", () => {
    const settings = state.autoApply.settings;
    const left = Math.max(settings.dailyLimit - FocusModel.resumesSentOn(state.autoApply.records, localDateKey(new Date())), 0);
    confirmAction("开始自动发简历？", `Android 版将切换到 BOSS 直聘消息页，只处理本应用自动沟通过、且对方有新消息的会话，按岗位选择简历后发送；今天最多再发 ${left} 份。不读取聊天内容；找不到同名附件简历会停止。运行中保持亮屏；触碰 BOSS、离开 BOSS 或熄屏会暂停，可从悬浮按钮继续或停止。原型只模拟结果，不操作任何 App。`, () => runAutoResume(false), "开始");
  });
  document.querySelectorAll("[data-review-days]").forEach(button => button.addEventListener("click", () => {
    state.autoApply.reviewDays = Number(button.dataset.reviewDays);
    renderAutoApply();
  }));
  $("auto-records-clear").addEventListener("click", () => confirmAction("清空投递记录？", `将删除全部 ${state.autoApply.records.length} 条记录。清空后去重和今日计数一并重置：之前沟通过的职位可能再次沟通，等待回复的会话也不会再自动发简历。此操作无法撤销。`, () => {
    state.autoApply.records = [];
    renderAutoApply();
    toast("投递记录已清空");
  }, "清空"));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { tickTimer(); queueMicrotask(pumpProgressPrompts); }
  });
  window.addEventListener("pagehide", () => {
    stopMusicAudio();
    clearTimeout(toastTimeout);
    $("toast").classList.remove("visible");
    $("toast").textContent = "";
  });
  renderMusicLibrary();
  renderTasks();
  renderUsage();
  renderProfile();
  applyFocusItem(currentFocusItem());
  navigate(location.hash.slice(1), false);
  setInterval(tickTimer, UI.tickMs);
  setInterval(() => {
    if (musicAudio && !musicAudio.paused) { persistMusicListening(); renderMusicProgress(); }
  }, 1000);
})();
