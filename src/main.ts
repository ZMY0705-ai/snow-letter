import "@fontsource-variable/noto-serif-sc/index.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/montserrat/latin-400.css";
import "@fontsource/montserrat/latin-500.css";
import "./style.css";

import { film, novel, voucher } from "./content";
import { startSnowfall } from "./snow";

type Scene = "cover" | "letter" | "film" | "gift" | "ticket";

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required element #${id}`);
  return element as T;
}

const app = byId<HTMLDivElement>("app");
const stageCover = byId<HTMLElement>("stage-cover");
const stageLetter = byId<HTMLElement>("stage-letter");
const stageGift = byId<HTMLElement>("stage-gift");
const openEnvelopeBtn = byId<HTMLButtonElement>("open-envelope");
const letterTitle = byId<HTMLHeadingElement>("letter-heading");
const letterBody = byId<HTMLDivElement>("letter-body");
const letterEnd = byId<HTMLDivElement>("letter-end");
const revealCameraBtn = byId<HTMLButtonElement>("reveal-camera");
const openFilmBtn = byId<HTMLButtonElement>("open-film");
const readingProgressBar = byId<HTMLSpanElement>("reading-progress-bar");
const chapterIndicator = byId<HTMLSpanElement>("chapter-indicator");
const giftBtn = byId<HTMLButtonElement>("open-gift");
const filmLayer = byId<HTMLDivElement>("film-layer");
const closeFilmBtn = byId<HTMLButtonElement>("close-film");
const player = byId<HTMLDivElement>("player");
const video = byId<HTMLVideoElement>("film-video");
const playerCover = byId<HTMLDivElement>("player-cover");
const bigPlayBtn = byId<HTMLButtonElement>("film-big-play");
const togglePlayBtn = byId<HTMLButtonElement>("toggle-play");
const seekInput = byId<HTMLInputElement>("seek");
const timeCurrent = byId<HTMLSpanElement>("time-current");
const timeTotal = byId<HTMLSpanElement>("time-total");
const muteBtn = byId<HTMLButtonElement>("mute-btn");
const fullscreenBtn = byId<HTMLButtonElement>("fullscreen-btn");
const playerError = byId<HTMLDivElement>("player-error");
const retryVideoBtn = byId<HTMLButtonElement>("retry-video");
const continueBtn = byId<HTMLButtonElement>("continue-btn");
const ticketLayer = byId<HTMLDivElement>("ticket-layer");
const ticketDialog = byId<HTMLDivElement>("ticket-dialog");
const replayBtn = byId<HTMLButtonElement>("replay-button");
const liveRegion = byId<HTMLDivElement>("live-region");
const musicToggle = byId<HTMLButtonElement>("music-toggle");
const bgMusic = byId<HTMLAudioElement>("bg-music");

let scene: Scene = "cover";
let openingEnvelope = false;
let cameraRevealed = false;
let giftOpening = false;
let filmFinished = false;
let letterScrollY = 0;
let chapterActive = -1;
let liveTimer = 0;
let videoSourceAssigned = false;
let sectionElements: HTMLElement[] = [];
let musicWanted = true;
let videoIsPlaying = false;
let musicFadeTimer = 0;
let musicPlayPending = false;

const MUSIC_VOLUME = 0.26;

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

function prefersReducedMotion(): boolean {
  return motionPreference.matches;
}

function wait(ms: number): number {
  return prefersReducedMotion() ? Math.min(ms, 50) : ms;
}

function announce(message: string): void {
  window.clearTimeout(liveTimer);
  liveRegion.textContent = "";
  liveTimer = window.setTimeout(() => {
    liveRegion.textContent = message;
  }, 40);
}

function setAppInert(value: boolean): void {
  if (value) {
    app.setAttribute("inert", "");
    app.setAttribute("aria-hidden", "true");
  } else {
    app.removeAttribute("inert");
    app.removeAttribute("aria-hidden");
  }
}

function renderLetter(): void {
  const fragment = document.createDocumentFragment();
  let paragraphCount = 0;

  novel.sections.forEach((section, sectionIndex) => {
    const sectionEl = document.createElement("section");
    sectionEl.className = "letter-section";
    sectionEl.dataset.section = section.id;
    sectionEl.setAttribute("aria-label", `信笺 · 第 ${sectionIndex + 1} 部分`);

    section.paragraphs.forEach((text) => {
      const p = document.createElement("p");
      if (paragraphCount === 0) p.className = "drop-cap";
      p.textContent = text;
      sectionEl.append(p);
      paragraphCount += 1;
    });

    fragment.append(sectionEl);

    if (sectionIndex < novel.sections.length - 1) {
      const nextOrdinal = novel.sections[sectionIndex + 1].ordinal;
      const divider = document.createElement("div");
      divider.className = "scene-break";
      divider.setAttribute("aria-hidden", "true");
      divider.innerHTML = `<span></span><svg aria-hidden="true"><use href="#i-sparkle"></use></svg><em>${nextOrdinal}</em><svg aria-hidden="true"><use href="#i-sparkle"></use></svg><span></span>`;
      fragment.append(divider);
    }
  });

  letterBody.replaceChildren(fragment);
  sectionElements = Array.from(letterBody.querySelectorAll<HTMLElement>(".letter-section"));

  const finalOrdinal = novel.sections[novel.sections.length - 1].ordinal;
  chapterIndicator.innerHTML = `${novel.sections[0].ordinal} <i>/</i> ${finalOrdinal}`;
  letterBody.dataset.paragraphCount = String(paragraphCount);
}

/* --------------------------------------------------------------------------
   Reading progress & chapter marker
   -------------------------------------------------------------------------- */

function updateChapter(index: number): void {
  if (index === chapterActive) return;
  chapterActive = index;
  const current = novel.sections[index] ?? novel.sections[0];
  const finalOrdinal = novel.sections[novel.sections.length - 1].ordinal;
  chapterIndicator.innerHTML = `${current.ordinal} <i>/</i> ${finalOrdinal}`;
}

function updateReadingUI(): void {
  if (scene !== "letter") return;

  const documentHeight = document.documentElement.scrollHeight;
  const maxScroll = Math.max(0, documentHeight - window.innerHeight);
  const scrollTop = Math.min(Math.max(window.scrollY, 0), maxScroll);
  const progress = maxScroll > 0 ? scrollTop / maxScroll : 1;
  readingProgressBar.style.width = `${(progress * 100).toFixed(2)}%`;

  const readingLine = window.innerHeight * 0.42;
  let activeIndex = 0;
  sectionElements.forEach((section, index) => {
    if (section.getBoundingClientRect().top <= readingLine) activeIndex = index;
  });
  updateChapter(activeIndex);
}

let scrollTicking = false;
function onReadingScroll(): void {
  if (scene !== "letter" || scrollTicking) return;
  scrollTicking = true;
  window.requestAnimationFrame(() => {
    scrollTicking = false;
    updateReadingUI();
  });
}

/* --------------------------------------------------------------------------
   01 → 02 · Opening the envelope
   -------------------------------------------------------------------------- */

function openEnvelope(): void {
  if (openingEnvelope || scene !== "cover") return;
  openingEnvelope = true;
  openEnvelopeBtn.disabled = true;
  stageCover.classList.add("is-opening");

  const settle = (): void => {
    stageCover.classList.add("is-leaving");
    app.dataset.scene = "letter";
  };

  const swap = (): void => {
    stageCover.hidden = true;
    stageCover.classList.remove("is-opening", "is-leaving");
    openEnvelopeBtn.disabled = false;
    openEnvelopeBtn.removeAttribute("aria-expanded");
    stageLetter.hidden = false;
    scene = "letter";
    app.dataset.scene = "letter";
    window.scrollTo(0, 0);
    chapterActive = -1;
    updateReadingUI();
    letterTitle.focus({ preventScroll: true });
    openingEnvelope = false;
    announce("信纸展开了。慢慢读，读到最后还有一个小小的惊喜。");
  };

  if (prefersReducedMotion()) {
    settle();
    swap();
    return;
  }

  window.setTimeout(settle, 760);
  window.setTimeout(swap, 1480);
}

/* --------------------------------------------------------------------------
   02 → 03 · Revealing the camera & warming the film
   -------------------------------------------------------------------------- */

function warmVideo(): void {
  if (videoSourceAssigned) return;
  const source = video.dataset.src;
  if (!source) return;
  videoSourceAssigned = true;
  video.preload = "metadata";
  video.src = source;
  try {
    video.load();
  } catch {
    // The error event shows a friendly retry message if the browser cannot load it.
  }
}

function revealCamera(): void {
  if (cameraRevealed || scene !== "letter") return;
  cameraRevealed = true;
  letterEnd.classList.add("is-revealed");
  revealCameraBtn.setAttribute("aria-expanded", "true");
  openFilmBtn.tabIndex = 0;
  openFilmBtn.removeAttribute("aria-hidden");
  warmVideo();
  announce("信纸末尾出现了一台小小电影机。轻触它，可以打开雪夜放映室。");

  window.setTimeout(() => {
    if (scene !== "letter") return;
    openFilmBtn.focus({ preventScroll: true });
    letterEnd.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
  }, wait(540));
}

/* --------------------------------------------------------------------------
   Player helpers
   -------------------------------------------------------------------------- */

function formatTime(seconds: number, roundUp = false): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const whole = roundUp ? Math.ceil(safe) : Math.floor(safe);
  const minutes = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateTimeline(): void {
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
  const percent = duration > 0 ? Math.min(100, Math.max(0, (current / duration) * 100)) : 0;
  seekInput.value = String(current);
  seekInput.style.setProperty("--played", `${percent}%`);
  timeCurrent.textContent = formatTime(current);
  if (duration > 0) timeTotal.textContent = formatTime(duration, true);
}

function isFullscreen(): boolean {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

function updateControlLabels(): void {
  const ended = player.classList.contains("is-ended");
  const playing = player.classList.contains("is-playing");
  togglePlayBtn.setAttribute("aria-label", ended ? "重播短片" : playing ? "暂停" : "播放");
  bigPlayBtn.setAttribute("aria-label", ended ? "重播短片" : `播放短片《${film.title}》`);
  muteBtn.setAttribute("aria-label", video.muted ? "取消静音" : "静音");
  fullscreenBtn.setAttribute("aria-label", isFullscreen() ? "退出全屏" : "全屏播放");
  player.classList.toggle("is-muted", video.muted);
}

function setContinueVisible(visible: boolean): void {
  continueBtn.classList.toggle("is-visible", visible);
  continueBtn.disabled = !visible;
  if (visible) {
    continueBtn.removeAttribute("aria-hidden");
  } else {
    continueBtn.setAttribute("aria-hidden", "true");
  }
}

function hideVideoError(): void {
  playerError.hidden = true;
  player.classList.remove("is-error");
}

function showVideoError(): void {
  playerError.hidden = false;
  player.classList.add("is-error");
  player.classList.remove("is-buffering", "is-playing");
  seekInput.disabled = true;
  announce("短片没能加载出来，请轻触再试一次。");
}

function requestPlayback(): void {
  hideVideoError();
  seekInput.disabled = false;
  const started = video.play();
  if (started && typeof started.catch === "function") {
    started.catch((error: DOMException) => {
      if (error.name === "AbortError") return;
      if (error.name === "NotAllowedError") {
        announce("浏览器这次没有允许播放，请再轻触一次播放按钮。");
      } else {
        showVideoError();
      }
    });
  }
}

function togglePlayback(): void {
  if (video.paused) {
    requestPlayback();
  } else {
    video.pause();
  }
}

function resetPlayerForOpen(): void {
  video.preload = "auto";
  hideVideoError();
  player.classList.remove("is-playing", "is-ended", "is-buffering", "is-started", "is-error");
  seekInput.disabled = false;
  seekInput.value = "0";
  seekInput.style.setProperty("--played", "0%");
  timeCurrent.textContent = "00:00";
  timeTotal.textContent = "02:52";
  setContinueVisible(filmFinished);
  if (videoSourceAssigned) {
    try {
      video.load();
    } catch {
      // The error event handles any browser-level load failure.
    }
  }
  updateControlLabels();
}

function trapFocus(event: KeyboardEvent, container: HTMLElement): void {
  if (event.key !== "Tab") return;
  const containerCandidates = Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(
    (el) =>
      el instanceof HTMLElement &&
      el.getClientRects().length > 0 &&
      window.getComputedStyle(el).visibility !== "hidden",
  );
  // The music control is a global, always-available button. Keep it reachable
  // while a dialog is open, after the dialog's own controls in the tab cycle.
  const candidates = [...containerCandidates, musicToggle];
  const active = document.activeElement as HTMLElement | null;

  if (candidates.length === 0) {
    event.preventDefault();
    return;
  }

  const first = candidates[0];
  const last = candidates[candidates.length - 1];
  const activeIndex = active ? candidates.indexOf(active) : -1;
  if (event.shiftKey) {
    if (activeIndex <= 0) {
      event.preventDefault();
      last.focus();
    }
  } else if (activeIndex === -1 || activeIndex === candidates.length - 1) {
    event.preventDefault();
    first.focus();
  }
}

/* --------------------------------------------------------------------------
   02 → 03 · Cinema overlay
   -------------------------------------------------------------------------- */

function openFilm(): void {
  if (scene !== "letter") return;
  letterScrollY = window.scrollY;
  scene = "film";
  app.dataset.scene = "film";
  filmLayer.hidden = false;
  filmLayer.scrollTop = 0;
  setAppInert(true);
  document.documentElement.classList.add("is-locked");

  warmVideo();
  resetPlayerForOpen();

  announce("雪夜放映室已经打开。轻触播放按钮，开始观看短片。");
  window.setTimeout(() => {
    if (scene !== "film" || filmLayer.hidden) return;
    if (player.classList.contains("is-playing")) {
      togglePlayBtn.focus({ preventScroll: true });
    } else {
      bigPlayBtn.focus({ preventScroll: true });
    }
  }, wait(480));
}

function closeFilm(): void {
  if (scene !== "film") return;
  if (!video.paused) video.pause();
  scene = "letter";
  app.dataset.scene = "letter";
  filmLayer.hidden = true;
  setAppInert(false);
  document.documentElement.classList.remove("is-locked");
  window.scrollTo(0, letterScrollY);
  openFilmBtn.focus({ preventScroll: true });
  announce("已回到信笺。");
}

function goToGift(): void {
  if (scene !== "film" || !filmFinished) return;
  if (!video.paused) video.pause();
  filmLayer.hidden = true;
  setAppInert(false);
  document.documentElement.classList.remove("is-locked");
  stageLetter.hidden = true;
  stageGift.hidden = false;
  scene = "gift";
  app.dataset.scene = "gift";
  setContinueVisible(false);
  window.scrollTo(0, 0);
  announce("还有最后一份礼物，在等你拆开。轻触礼盒。");
  window.setTimeout(() => {
    if (scene === "gift") giftBtn.focus({ preventScroll: true });
  }, wait(900));
}

/* --------------------------------------------------------------------------
   03 → 04 → 05 · Gift & voucher
   -------------------------------------------------------------------------- */

function openGift(): void {
  if (scene !== "gift" || giftOpening) return;
  giftOpening = true;
  giftBtn.disabled = true;
  stageGift.classList.add("is-opening");
  announce("礼盒正在打开。");

  window.setTimeout(() => {
    scene = "ticket";
    app.dataset.scene = "ticket";
    ticketLayer.hidden = false;
    ticketLayer.scrollTop = 0;
    setAppInert(true);
    document.documentElement.classList.add("is-locked");
    ticketDialog.focus({ preventScroll: true });
    giftOpening = false;
    announce(`礼物券出现了。${voucher.headline}。`);
  }, wait(680));
}

function resetExperience(): void {
  if (scene !== "ticket") return;

  ticketLayer.hidden = true;
  stageGift.hidden = true;
  stageGift.classList.remove("is-opening");
  giftBtn.disabled = false;
  giftOpening = false;

  setAppInert(false);
  document.documentElement.classList.remove("is-locked");

  if (!video.paused) video.pause();
  filmFinished = false;
  player.classList.remove("is-playing", "is-ended", "is-buffering", "is-started", "is-error", "is-muted");
  hideVideoError();
  video.muted = false;
  try {
    video.currentTime = 0;
  } catch {
    // The player will start from the beginning when it is opened again.
  }
  seekInput.disabled = false;
  seekInput.value = "0";
  seekInput.style.setProperty("--played", "0%");
  timeCurrent.textContent = "00:00";
  timeTotal.textContent = "02:52";
  setContinueVisible(false);
  updateControlLabels();

  cameraRevealed = false;
  letterEnd.classList.remove("is-revealed");
  revealCameraBtn.removeAttribute("aria-expanded");
  openFilmBtn.tabIndex = -1;
  openFilmBtn.setAttribute("aria-hidden", "true");

  openingEnvelope = false;
  openEnvelopeBtn.disabled = false;
  stageCover.classList.remove("is-opening", "is-leaving");
  stageCover.hidden = false;
  stageLetter.hidden = true;
  filmLayer.hidden = true;

  chapterActive = -1;
  readingProgressBar.style.width = "0%";
  chapterIndicator.innerHTML = `${novel.sections[0].ordinal} <i>/</i> ${novel.sections[novel.sections.length - 1].ordinal}`;

  window.scrollTo(0, 0);
  scene = "cover";
  app.dataset.scene = "cover";
  announce("故事回到了雪夜的信封前。");
  window.setTimeout(() => {
    if (scene === "cover") openEnvelopeBtn.focus({ preventScroll: true });
  }, wait(300));
}

/* --------------------------------------------------------------------------
   Fullscreen
   -------------------------------------------------------------------------- */

type WebkitVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };
type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

async function toggleFullscreen(): Promise<void> {
  const webkitDoc = document as WebkitDocument;
  try {
    if (isFullscreen()) {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (webkitDoc.webkitExitFullscreen) {
        await webkitDoc.webkitExitFullscreen();
      }
      return;
    }

    if (typeof player.requestFullscreen === "function") {
      await player.requestFullscreen();
    } else {
      (video as WebkitVideo).webkitEnterFullscreen?.();
    }
  } catch {
    const webkitVideo = video as WebkitVideo;
    if (webkitVideo.webkitEnterFullscreen) webkitVideo.webkitEnterFullscreen();
  }
  updateControlLabels();
}

/* --------------------------------------------------------------------------
   Video events
   -------------------------------------------------------------------------- */

function bindVideoEvents(): void {
  video.addEventListener("loadedmetadata", () => {
    if (Number.isFinite(video.duration)) {
      seekInput.max = String(video.duration);
      timeTotal.textContent = formatTime(video.duration, true);
    }
    updateTimeline();
    updateControlLabels();
  });

  video.addEventListener("durationchange", () => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      seekInput.max = String(video.duration);
      timeTotal.textContent = formatTime(video.duration, true);
    }
  });

  video.addEventListener("timeupdate", updateTimeline);

  video.addEventListener("play", () => {
    player.classList.remove("is-ended", "is-buffering");
    player.classList.add("is-playing", "is-started");
    setContinueVisible(false);
    setVideoPlayingState(true);
    updateControlLabels();
    if (document.activeElement === bigPlayBtn) {
      togglePlayBtn.focus({ preventScroll: true });
    }
  });

  video.addEventListener("playing", () => {
    player.classList.remove("is-buffering");
  });

  video.addEventListener("canplay", () => {
    player.classList.remove("is-buffering");
  });

  video.addEventListener("waiting", () => {
    if (!video.paused) player.classList.add("is-buffering");
  });

  video.addEventListener("seeking", () => {
    if (!video.paused) player.classList.add("is-buffering");
  });

  video.addEventListener("seeked", () => {
    player.classList.remove("is-buffering");
    updateTimeline();
  });

  video.addEventListener("pause", () => {
    player.classList.remove("is-playing", "is-buffering");
    updateControlLabels();
    setVideoPlayingState(false);
  });

  video.addEventListener("ended", () => {
    filmFinished = true;
    player.classList.remove("is-playing", "is-buffering");
    player.classList.add("is-ended");
    setContinueVisible(true);
    updateControlLabels();
    setVideoPlayingState(false);
    announce("短片播放完毕。右下角出现了 CONTINUE，点击继续。");
  });

  video.addEventListener("error", () => {
    showVideoError();
    updateControlLabels();
    setVideoPlayingState(false);
  });

  video.addEventListener("volumechange", updateControlLabels);

  video.addEventListener("click", togglePlayback);

  playerCover.addEventListener("click", (event) => {
    // The large play button lives inside the clickable cover; one click handler is enough.
    event.preventDefault();
    requestPlayback();
  });

  togglePlayBtn.addEventListener("click", togglePlayback);

  seekInput.addEventListener("input", () => {
    const next = Number(seekInput.value);
    if (Number.isFinite(next) && Number.isFinite(video.duration)) {
      try {
        video.currentTime = next;
      } catch {
        // Ignore a seek requested before metadata is available.
      }
      updateTimeline();
    }
  });

  muteBtn.addEventListener("click", () => {
    video.muted = !video.muted;
    if (!video.muted && video.volume === 0) video.volume = 1;
    updateControlLabels();
  });

  fullscreenBtn.addEventListener("click", () => {
    void toggleFullscreen();
  });

  retryVideoBtn.addEventListener("click", () => {
    hideVideoError();
    if (!videoSourceAssigned) warmVideo();
    video.preload = "auto";
    try {
      video.load();
    } catch {
      // ignore
    }
    requestPlayback();
  });

  closeFilmBtn.addEventListener("click", closeFilm);
  continueBtn.addEventListener("click", goToGift);
}

/* --------------------------------------------------------------------------
   Background music · Anson Seabra — Christmas List
   -------------------------------------------------------------------------- */

function updateMusicUI(): void {
  const playing = !bgMusic.paused && !bgMusic.ended;
  musicToggle.classList.toggle("is-on", musicWanted);
  musicToggle.classList.toggle("is-playing", musicWanted && playing && !videoIsPlaying);
  musicToggle.classList.toggle("is-waiting", musicWanted && !playing && !videoIsPlaying);
  musicToggle.setAttribute("aria-pressed", String(musicWanted));

  let label: string;
  if (!musicWanted) {
    label = "打开背景音乐：Anson Seabra《Christmas List》";
  } else if (videoIsPlaying) {
    label = "短片播放中，背景音乐已暂停；点击关闭背景音乐";
  } else if (playing) {
    label = "暂停背景音乐：Anson Seabra《Christmas List》";
  } else {
    label = "播放背景音乐：Anson Seabra《Christmas List》";
  }
  musicToggle.setAttribute("aria-label", label);
}

/**
 * Fade the music element towards a volume. When the fade reaches silence the
 * element can be paused, so a video play event never leaves a stray loop audible.
 */
function fadeMusicTo(target: number, duration: number, pauseWhenSilent = false): void {
  window.clearInterval(musicFadeTimer);
  musicFadeTimer = 0;
  const from = bgMusic.volume;
  const startedAt = performance.now();

  const finish = (): void => {
    bgMusic.volume = Math.max(0, Math.min(1, target));
    if (pauseWhenSilent) bgMusic.pause();
    updateMusicUI();
  };

  if (duration <= 0) {
    finish();
    return;
  }

  musicFadeTimer = window.setInterval(() => {
    const progress = Math.min(1, (performance.now() - startedAt) / duration);
    const eased = progress * progress * (3 - 2 * progress);
    bgMusic.volume = Math.max(0, Math.min(1, from + (target - from) * eased));
    if (progress >= 1) {
      window.clearInterval(musicFadeTimer);
      musicFadeTimer = 0;
      finish();
    }
  }, 24);
}

function removeMusicUnlockListeners(): void {
  window.removeEventListener("pointerdown", unlockMusic, true);
  window.removeEventListener("touchstart", unlockMusic, true);
  window.removeEventListener("keydown", unlockMusic, true);
}

/**
 * Browsers may refuse an audible autoplay before any gesture. In that case the
 * first pointer/touch/key interaction unlocks the song; the dedicated music
 * toggle is excluded so its own click can start or stop the music deliberately.
 */
function unlockMusic(event: Event): void {
  const target = event.target;
  if (target instanceof Element && target.closest("#music-toggle")) return;
  if (!musicWanted || videoIsPlaying) return;
  startMusic();
}

function startMusic(): void {
  if (!musicWanted || videoIsPlaying) {
    updateMusicUI();
    return;
  }

  if (!bgMusic.paused) {
    fadeMusicTo(MUSIC_VOLUME, 900);
    updateMusicUI();
    return;
  }

  if (musicPlayPending) return;
  musicPlayPending = true;
  let playResult: Promise<void> | undefined;
  try {
    playResult = bgMusic.play();
  } catch {
    musicPlayPending = false;
    updateMusicUI();
    return;
  }

  if (!playResult || typeof playResult.then !== "function") {
    // Older browsers without a play() promise: the element starts immediately.
    musicPlayPending = false;
    removeMusicUnlockListeners();
    if (musicWanted && !videoIsPlaying) fadeMusicTo(MUSIC_VOLUME, 1200);
    updateMusicUI();
    return;
  }

  playResult
    .then(() => {
      musicPlayPending = false;
      removeMusicUnlockListeners();
      if (!musicWanted || videoIsPlaying) {
        bgMusic.pause();
        bgMusic.volume = 0;
        updateMusicUI();
        return;
      }
      fadeMusicTo(MUSIC_VOLUME, 1200);
      updateMusicUI();
    })
    .catch((error: DOMException) => {
      musicPlayPending = false;
      // NotAllowedError is expected on first load in browsers with strict
      // autoplay policies; the next gesture (or the music button) retries.
      if (error.name !== "AbortError" && error.name !== "NotAllowedError") {
        console.warn(`Background music could not play: ${error.name}`);
      }
      updateMusicUI();
    });
  updateMusicUI();
}

function toggleMusic(): void {
  const playing = !bgMusic.paused && !bgMusic.ended;

  if (musicWanted && !videoIsPlaying && !playing) {
    // The song is wanted but the browser held back autoplay. A click on the
    // control starts it instead of turning the user's preference off.
    startMusic();
    return;
  }

  musicWanted = !musicWanted;
  if (musicWanted) {
    startMusic();
  } else {
    fadeMusicTo(0, 320, true);
  }
  updateMusicUI();
}

/**
 * Called from the film's play/pause/ended/error events. While the film is
 * playing the background song fades out and pauses; as soon as the film stops
 * it fades back in from where it left off (provided the user kept music on).
 */
function setVideoPlayingState(playing: boolean): void {
  if (videoIsPlaying === playing) return;
  videoIsPlaying = playing;
  if (playing) {
    fadeMusicTo(0, 320, true);
    updateMusicUI();
  } else {
    updateMusicUI();
    if (musicWanted) startMusic();
  }
}

function initBackgroundMusic(): void {
  bgMusic.loop = true;
  bgMusic.volume = 0;
  updateMusicUI();

  bgMusic.addEventListener("play", updateMusicUI);
  bgMusic.addEventListener("pause", updateMusicUI);
  bgMusic.addEventListener("ended", updateMusicUI);

  musicToggle.addEventListener("click", toggleMusic);
  window.addEventListener("pointerdown", unlockMusic, { capture: true, passive: true });
  window.addEventListener("touchstart", unlockMusic, { capture: true, passive: true });
  window.addEventListener("keydown", unlockMusic, true);

  // Best-effort immediate autoplay. If the browser blocks audible autoplay the
  // rejected promise is handled quietly and the first gesture starts the song.
  startMusic();
}

/* --------------------------------------------------------------------------
   General events & boot
   -------------------------------------------------------------------------- */

function bindEvents(): void {
  openEnvelopeBtn.addEventListener("click", openEnvelope);
  revealCameraBtn.addEventListener("click", revealCamera);
  openFilmBtn.addEventListener("click", openFilm);
  giftBtn.addEventListener("click", openGift);
  replayBtn.addEventListener("click", resetExperience);

  window.addEventListener("scroll", onReadingScroll, { passive: true });
  window.addEventListener("resize", onReadingScroll);

  document.addEventListener("fullscreenchange", updateControlLabels);
  document.addEventListener("webkitfullscreenchange", updateControlLabels);

  const onVisibilityChange = (): void => {
    if (document.hidden && !video.paused) video.pause();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  document.addEventListener("keydown", (event) => {
    if (scene === "film") {
      if (event.key === "Escape") {
        event.preventDefault();
        closeFilm();
        return;
      }
      if (event.key === "Tab") trapFocus(event, filmLayer);
    } else if (scene === "ticket" && event.key === "Tab") {
      trapFocus(event, ticketLayer);
    }
  });

  bindVideoEvents();
}

function boot(): void {
  document.title = `${novel.title}｜雪夜来信`;
  renderLetter();
  startSnowfall(byId<HTMLCanvasElement>("snowfall"));
  video.setAttribute("aria-label", `微短片《${film.title}》`);
  bindEvents();
  initBackgroundMusic();
  updateControlLabels();

  if (document.fonts && typeof document.fonts.ready?.then === "function") {
    document.fonts.ready.then(() => {
      if (scene === "letter") updateReadingUI();
    });
  }
}

boot();
