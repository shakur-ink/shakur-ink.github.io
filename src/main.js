import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { FILM, AUDIO, PANORAMA, ARTISTS, STORE, PRIVATE } from './config.js';
import { bookingConfigured, bookingMessage, bookingNumber, esc, localDate, privateArtists, privateMessage, privateNumber, storeMessage, storeNumber, validateBooking, validatePrivate, validateStoreEnquiry, waLink } from './content.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phoneLayout = matchMedia('(max-width: 820px), (hover: none) and (pointer: coarse) and (orientation: landscape) and (max-height: 500px)');
const mobile = () => phoneLayout.matches;
const connection = navigator.connection;
const saveData = connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '');
const clamp = THREE.MathUtils.clamp;
const remap = (value, start, end) => clamp((value - start) / (end - start), 0, 1);
const smooth = (p) => (1 - Math.cos(Math.PI * p)) / 2;
const damping = (rate, dt) => 1 - Math.exp(-rate * dt);
const body = document.body;
const canvas = $('#studio');
const film = $('#film');
let lenis;
let renderer;
let scene;
let camera;
let material;
let dust;
let textureA;
let textureB;
let textureMix = 1;
let texturePatch = null;
let texturePatchLight = null;
let textureLight = null;
let textureLightMap = null;
let patchMix = 0;
let patchLoading = false;
let lightAssetsLoading = null;
let lightReady = false;
let theme = 'dark';
const themeAnim = { dark: 1 };
let quality = 'none';
let contextLost = false;
let capture = null;
let filmReady = false;
let filmTrigger;
let filmOpacity = 0;
let filmObjectURL;
let mode = 'hero';
let activeStation = -1;
let dragging = null;
let viewWidth = innerWidth;
let viewHeight = innerHeight;
let chapters = [];
const intro = { fov: reduced ? 0 : 22 };
const drag = { lon: 0, lat: 0, targetLon: 0, targetLat: 0 };
const pointer = { x: 0, y: 0 };
const look = { current: new THREE.Vector3(), projected: new THREE.Vector3(), forward: new THREE.Vector3() };
const hotEls = $$('.hotspot[data-hot]');
const storeHotEl = $('[data-store-hot]');
const privateHotEl = $('[data-private-hot]');
// Private-suite curtain: 0 open (stacked beside Braxy) … 1 drawn closed around Shakur's and Braxy's stations.
const curtain = { value: 0, lag: 0, peek: 0 };

function announce(message) {
  $('#studioStatus').textContent = message;
  $('#studioStatus').hidden = !message;
}

function direction(lon, lat, out) {
  const a = THREE.MathUtils.degToRad(lon);
  const b = THREE.MathUtils.degToRad(lat);
  return out.set(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));
}

const shots = {
  hero: () => ({ lon: mobile() ? 169 : 146, lat: mobile() ? 12 : 32, fov: mobile() ? 94 : 74, ambient: .85, spotLon: 166, spotLat: 48, spotSize: .9 }),
  film: () => ({ lon: 112, lat: 0, fov: 80, ambient: .8, spotLon: 104, spotLat: -8, spotSize: 1 }),
  lounge: () => ({ lon: mobile() ? 104 : 108, lat: mobile() ? -6 : -4, fov: mobile() ? 78 : 70, ambient: .62, spotLon: 100, spotLat: -12, spotSize: .75 }),
  station: (i) => {
    const h = ARTISTS[i].hot;
    return { lon: h.lon + (mobile() ? 0 : -16), lat: h.lat + (mobile() ? -14 : 12), fov: mobile() ? 66 : 56, ambient: .42, spotLon: h.lon, spotLat: h.lat + 6, spotSize: .42 };
  },
  store: () => {
    const h = STORE.hot;
    return { lon: h.lon + (mobile() ? 0 : -16), lat: h.lat + (mobile() ? -8 : 4), fov: mobile() ? 66 : 56, ambient: .52, spotLon: h.lon, spotLat: h.lat + 4, spotSize: .48 };
  },
  private: () => ({ lon: mobile() ? 253 : 266, lat: mobile() ? -2 : 8, fov: mobile() ? 82 : 64, ambient: .5, spotLon: 258, spotLat: 0, spotSize: .8 }),
  explore: () => ({ lon: mobile() ? 225 : 205, lat: mobile() ? -18 : -2, fov: mobile() ? 82 : 76, ambient: .9, spotLon: 205, spotLat: 0, spotSize: 1.4 }),
};
const cam = { ...shots.hero() };
const shotFor = (el) => shots[el.dataset.shot](Number(el.dataset.index));
function drift(shot, name, progress) {
  const next = { ...shot };
  if (!reduced) {
    if (name === 'lounge') { next.lon -= progress * 4; next.fov -= progress * 3; }
    if (name === 'station' || name === 'store') { next.lon += progress * 3; next.fov -= progress * 4; }
    if (name === 'private') { next.lon += progress * 2; next.fov -= progress * 3; }
    if (name === 'explore') next.lon += progress * 6;
  }
  return next;
}
function interpolate(from, to, p) {
  const result = {};
  for (const key of Object.keys(from)) {
    // Use the shortest rotation, including a reverse scroll across the panorama seam.
    const delta = key === 'lon' || key === 'spotLon'
      ? ((to[key] - from[key] + 540) % 360) - 180 : to[key] - from[key];
    result[key] = from[key] + delta * p;
  }
  return result;
}
function targetShot() {
  let target = shots.hero();
  for (let i = 1; i < chapters.length; i++) {
    const item = chapters[i];
    if (item.transition.progress <= 0) break;
    const previous = chapters[i - 1].el;
    const from = drift(shotFor(previous), previous.dataset.shot, 1);
    if (item.el.dataset.shot === 'film') {
      target = item.transition.progress < .5 ? shots.hero() : shots.film();
    } else {
      const to = shotFor(item.el);
      target = item.transition.progress < 1
        ? interpolate(from, to, smooth(item.transition.progress))
        : drift(to, item.el.dataset.shot, item.hold.progress);
    }
  }
  return target;
}

// Scrolling into the private chapter draws the curtain; scrolling on to the next stop opens it again.
function curtainTarget() {
  const i = chapters.findIndex((item) => item.el.dataset.shot === 'private');
  if (i < 0) return 0;
  const close = smooth(remap(chapters[i].transition.progress, .18, .92));
  const next = chapters[i + 1];
  const reopen = next ? smooth(remap(next.transition.progress, 0, .6)) : 0;
  return close * (1 - reopen) * (1 - curtain.peek);
}

function setupScroll() {
  if (!reduced) {
    lenis = new Lenis({ lerp: .085, wheelMultiplier: .9 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  chapters = $$('#journey .chapter')
    .filter((el) => el.dataset.shot !== 'film' || filmReady)
    .map((el, index, list) => createChapter(el, index, list));
  ScrollTrigger.create({
    trigger: '#journey', start: 'bottom bottom', end: 'max',
    onUpdate: (st) => body.classList.toggle('past-journey', st.progress > 0),
  });
  ScrollTrigger.create({
    trigger: '.chapter--station', start: 'top 60%', endTrigger: '#explore', end: 'bottom 40%',
    toggleClass: { targets: '#rail', className: 'is-on' },
  });
  if (!reduced) {
    const line = $('#needleLine');
    const length = line.getTotalLength();
    gsap.set(line, { strokeDasharray: length, strokeDashoffset: length });
    gsap.to(line, { strokeDashoffset: 0, ease: 'none', scrollTrigger: {
      trigger: '.process', start: 'top 70%', end: 'bottom 70%', scrub: true,
    } });
    gsap.from('.process__steps li', { y: 40, opacity: 0, stagger: .12, duration: .8,
      scrollTrigger: { trigger: '.process__steps', start: 'top 85%' } });
    gsap.from('.cta h2, .cta .btn', { y: 40, opacity: 0, stagger: .12, duration: .8,
      scrollTrigger: { trigger: '.cta', start: 'top 85%' } });
  }
  body.classList.add('is-enhanced');
  const panels = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const height = entry.borderBoxSize?.[0]?.blockSize || entry.target.getBoundingClientRect().height;
      entry.target.style.setProperty('--panel-height', `${height}px`);
    }
  });
  $$('.panel').forEach((panel) => panels.observe(panel));
  ScrollTrigger.refresh();
}

function createChapter(el, index, list) {
  const isFilm = el.dataset.shot === 'film';
  const previous = list[index - 1]?.el;
  const transition = index ? ScrollTrigger.create({
    trigger: el,
    start: isFilm ? 'top top' : 'top bottom',
    end: isFilm ? 'bottom bottom' : 'top 15%',
  }) : null;
  if (isFilm) filmTrigger = transition;
  const hold = ScrollTrigger.create({
    trigger: el,
    start: isFilm ? 'top top' : 'top 15%',
    end: 'bottom bottom',
  });
  const panel = $('.panel', el);
  if (panel) ScrollTrigger.create({
    trigger: el, start: 'top 80%', end: 'bottom 20%',
    toggleClass: { targets: panel, className: 'is-in' },
  });
  return { el, transition, hold, previous };
}
function registerFilmChapter() {
  if (!filmReady || !chapters.length || chapters.some((item) => item.el.dataset.shot === 'film')) return;
  const el = $('#filmChapter');
  const transition = ScrollTrigger.create({
    trigger: el, start: 'top top', end: 'bottom bottom',
  });
  const hold = ScrollTrigger.create({ trigger: el, start: 'top top', end: 'bottom bottom' });
  chapters.splice(1, 0, { el, transition, hold, previous: chapters[0].el });
  ScrollTrigger.refresh();
}

function navSection(hash) {
  const id = hash === '#artists' ? `station-${ARTISTS[0].id}` : hash.slice(1);
  return document.getElementById(id);
}
function navigate(hash, immediate = false) {
  const workId = hash.startsWith('#work-') && selectWork(hash.slice(6)) ? (mobile() ? 'workTabs' : 'portfolios') : null;
  const target = workId ? document.getElementById(workId) : navSection(hash);
  if (!target) return;
  const id = target.id;
  const headerOffset = mobile() ? $('.nav').offsetHeight + 12 : 90;
  const y = id === 'top' ? 0 : target.getBoundingClientRect().top + scrollY
    + (target.classList.contains('chapter') ? innerHeight * .05 : -headerOffset);
  if (lenis) lenis.scrollTo(y, { immediate, duration: 1.4 });
  else scrollTo({ top: y, behavior: immediate || reduced ? 'instant' : 'smooth' });
  history.replaceState(null, '', hash);
}

const workTabs = $$('[data-work-tab]');
const workPanel = (tab) => document.getElementById(tab.getAttribute('aria-controls'));
function selectWork(id, focus = false) {
  const tab = workTabs.find((t) => t.dataset.workTab === id);
  if (!tab || !$('#portfolios').classList.contains('has-tabs')) return false;
  const section = $('#portfolios');
  const before = section.offsetHeight;
  for (const t of workTabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    workPanel(t).hidden = !on;
  }
  if (focus) tab.focus();
  if (section.offsetHeight !== before) ScrollTrigger.refresh();
  return true;
}
if (workTabs.length) {
  const list = $('#workTabs');
  list.setAttribute('role', 'tablist');
  for (const tab of workTabs) {
    tab.setAttribute('role', 'tab');
    const panel = workPanel(tab);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
  }
  list.hidden = false;
  $('#portfolios').classList.add('has-tabs');
  selectWork(workTabs[0].dataset.workTab);
  list.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-work-tab]');
    if (tab) selectWork(tab.dataset.workTab);
  });
  list.addEventListener('keydown', (e) => {
    const i = workTabs.indexOf(document.activeElement);
    if (i < 0) return;
    const next = {
      ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: workTabs.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    selectWork(workTabs[(next + workTabs.length) % workTabs.length].dataset.workTab, true);
  });
}

const navLinks = $$('.nav__links a');
const menu = $('.nav__toggle');
menu.hidden = false;
function closeMenu() {
  menu.setAttribute('aria-expanded', 'false');
}
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
});
phoneLayout.addEventListener('change', () => {
  closeMenu();
  if (mobile() && textureA && !texturePatch && !patchLoading) void loadMobilePatch();
  if (mobile() && lightReady && !texturePatchLight) void loadLightMobilePatch();
});

const themeBtn = $('#themeToggle');
const themeMeta = $('meta[name="theme-color"]');
function readSavedTheme() {
  try { return localStorage.getItem('shakur-theme') === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
}
const THEME_SECONDS = 1.45;
// The shader rolls the blinds while uDark moves through [0, BLINDS_END] (blindsP = smoothstep(0, 0.62, uDark)).
const BLINDS_END = 0.62;
let themeRequest = 0;
let themeShift = null;
let themeShiftFrom = 0;
let veilBlinds = -1;
const veilEl = $('.veil');
const heroEl = $('.hero');
function blindsAt(dark) {
  const x = clamp(dark / BLINDS_END, 0, 1);
  return x * x * (3 - 2 * x);
}
// Page daylight amount implied by the rendered blinds: 0 fully down (dark), 1 fully up (light).
const daylightAt = (dark) => 1 - blindsAt(dark);
// The hero veil crossfades with exactly the blind coverage rendered in the shader.
function syncVeil(dark) {
  const value = Math.round(blindsAt(dark) * 1000) / 1000;
  if (value === veilBlinds || !veilEl) return;
  veilBlinds = value;
  veilEl.style.setProperty('--blinds', String(value));
  heroEl.style.setProperty('--blinds', String(value));
}
function syncThemeControl() {
  if (!themeBtn) return;
  const isLight = theme === 'light';
  themeBtn.hidden = false;
  themeBtn.setAttribute('aria-pressed', String(isLight));
  themeBtn.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to daylight mode');
  $('.theme-toggle__icon', themeBtn).textContent = isLight ? '☾' : '☀';
  $('.theme-toggle__label', themeBtn).textContent = isLight ? 'Night' : 'Day';
}
function setPageTheme() {
  document.documentElement.dataset.theme = theme;
  if (themeMeta) themeMeta.content = theme === 'light' ? '#f3eee5' : '#0b0a09';
}
function endThemeShift() {
  if (!themeShift) return;
  clearTimeout(themeShift.timer);
  themeShift.anims.forEach(([anim]) => { try { anim.finish(); } catch { /* already replaced */ } });
  // Offscreen content can start its theme transitions late; settle those too.
  if (themeShift.before) {
    document.getAnimations().forEach((anim) => {
      if (anim instanceof CSSTransition && !themeShift.before.has(anim)) { try { anim.finish(); } catch { /* idle */ } }
    });
  }
  themeShift = null;
  document.documentElement.classList.remove('theme-shift');
}
function applyPageTheme() {
  endThemeShift();
  setPageTheme();
  syncVeil(themeAnim.dark);
}
// Flips the page theme with its colour transitions paused, so each frame can scrub them to the blinds.
function startThemeShift(from) {
  // Paused transitions from an interrupted shift are replaced by the browser from their current colour.
  if (themeShift) clearTimeout(themeShift.timer);
  themeShift = null;
  const root = document.documentElement;
  const scrub = typeof document.getAnimations === 'function' && typeof CSSTransition === 'function';
  const before = scrub ? new Set(document.getAnimations()) : null;
  root.style.setProperty('--theme-shift-ease', scrub ? 'linear' : 'ease-in-out');
  root.classList.add('theme-shift');
  setPageTheme();
  const anims = scrub
    ? document.getAnimations().filter((anim) => anim instanceof CSSTransition && !before.has(anim))
      .map((anim) => { anim.pause(); return [anim, Number(anim.effect.getComputedTiming().duration) || 0]; })
    : [];
  themeShift = { dir: theme, from, anims, before, timer: scrub ? 0 : setTimeout(endThemeShift, 900) };
}
// Called on every tween update: the page theme flips when the blinds start moving and tracks their travel.
function stepThemeShift() {
  syncVeil(themeAnim.dark);
  const light = daylightAt(themeAnim.dark);
  const root = document.documentElement;
  if (root.dataset.theme !== theme) {
    const moving = theme === 'light' ? light > themeShiftFrom + 0.002 : light < themeShiftFrom - 0.002;
    if (!moving) return;
    startThemeShift(themeShiftFrom);
  }
  if (!themeShift || themeShift.dir !== theme) return;
  const { from } = themeShift;
  const span = theme === 'light' ? 1 - from : from;
  const progress = span > 1e-4 ? clamp(theme === 'light' ? (light - from) / span : (from - light) / span, 0, 1) : 1;
  for (const [anim, duration] of themeShift.anims) {
    try { anim.currentTime = progress * duration; } catch { /* replaced by a newer transition */ }
  }
}
async function setTheme(next, immediate = false) {
  theme = next === 'light' ? 'light' : 'dark';
  const request = ++themeRequest;
  syncThemeControl();
  try { localStorage.setItem('shakur-theme', theme); } catch { /* private mode */ }
  const target = theme === 'dark' ? 1 : 0;
  if (theme === 'light' && !lightReady) {
    themeBtn?.setAttribute('aria-busy', 'true');
    await loadLightAssets(true);
    if (request === themeRequest) themeBtn?.removeAttribute('aria-busy');
  }
  if (request !== themeRequest) return;
  if (!lightReady || immediate || reduced) {
    gsap.killTweensOf(themeAnim);
    themeAnim.dark = target;
    applyPageTheme();
    return;
  }
  // A shift already heading this way keeps its own start point; otherwise start from the current blinds.
  if (!(themeShift && themeShift.dir === theme)) themeShiftFrom = daylightAt(themeAnim.dark);
  gsap.to(themeAnim, {
    dark: target, duration: THEME_SECONDS, ease: 'power2.inOut', overwrite: true,
    onUpdate: stepThemeShift,
    onComplete() {
      stepThemeShift();
      endThemeShift();
      if (document.documentElement.dataset.theme !== theme) applyPageTheme();
    },
  });
}
theme = readSavedTheme();
themeAnim.dark = theme === 'dark' ? 1 : 0;
syncThemeControl();
applyPageTheme();
themeBtn?.addEventListener('click', () => { void setTheme(theme === 'dark' ? 'light' : 'dark'); });
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('.nav')) closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});
if ('IntersectionObserver' in window) {
  const inView = new Set();
  const sections = navLinks.map((link) => [link, navSection(link.hash)]);
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) inView[entry.isIntersecting ? 'add' : 'delete'](entry.target.id);
    for (const [link, section] of sections) {
      if (section && inView.has(section.id)) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }, { rootMargin: '-45% 0px -54% 0px' });
  sections.forEach(([, section]) => {
    if (section) observer.observe(section);
  });
}

const dialog = $('#booking');
const form = $('#bookingForm');
const recipientEl = $('#bookingRecipient');
const lightbox = $('#lightbox');
const stationHud = $('#stationHud');
const stationHudLabel = $('#stationHudLabel');
const exploreCue = $('#exploreCue');
if (exploreCue && matchMedia('(hover: none) and (pointer: coarse)').matches) {
  $('.explore-cue__text', exploreCue).textContent = 'Swipe the room · 360°';
}
let returnFocus;
let bookingScrollY = 0;
let bookingActive = false;
let backdropDown = false;
let fallbackInert = [];
const field = (name) => form.elements.namedItem(name);
function updateBookingRecipient() {
  if (!recipientEl) return;
  const checked = [...field('artist')].find((r) => r.checked)?.value || '';
  const artist = ARTISTS.find((a) => a.id === checked);
  if (artist) {
    recipientEl.textContent = `Direct WhatsApp enquiry · ${artist.name} (${artist.style})`;
    recipientEl.classList.add('is-ready');
  } else if (checked === 'any') {
    recipientEl.textContent = 'Direct WhatsApp enquiry · Studio inbox (Any artist)';
    recipientEl.classList.add('is-ready');
  } else {
    recipientEl.textContent = 'Select an artist above to route your WhatsApp enquiry.';
    recipientEl.classList.remove('is-ready');
  }
}
function openBooking(id, opener = document.activeElement) {
  bookingActive = true;
  returnFocus = opener;
  bookingScrollY = scrollY;
  returnFocus?.focus({ preventScroll: true });
  form.hidden = false;
  $('#bookingDone').hidden = true;
  dialog.setAttribute('aria-labelledby', 'bookingTitle');
  const selected = ARTISTS.some((a) => a.id === id) ? id : bookingConfigured() ? 'any' : '';
  for (const radio of field('artist')) radio.checked = radio.value === selected;
  updateBookingRecipient();
  field('date').min = localDate();
  $('#bookingError').textContent = '';
  $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else {
    dialog.setAttribute('open', '');
    dialog.classList.add('fallback');
    dialog.setAttribute('aria-modal', 'true');
    fallbackInert = [...body.children].filter((el) => el !== dialog).map((el) => [el, el.inert]);
    fallbackInert.forEach(([el]) => { el.inert = true; });
  }
  dialog.scrollTop = 0;
  document.documentElement.classList.add('dialog-open');
  lenis?.stop();
  renderStoreBag();
  (mobile() ? $('.booking__close') : selected ? field('name') : field('artist')[0]).focus({ preventScroll: true });
}
function afterClose() {
  if (!bookingActive) return;
  bookingActive = false;
  document.documentElement.classList.remove('dialog-open');
  fallbackInert.forEach(([el, inert]) => { el.inert = inert; });
  fallbackInert = [];
  lenis?.start();
  renderStoreBag();
  returnFocus?.focus({ preventScroll: true });
  // Native dialog focus restoration can scroll sticky mobile controls into view.
  if (lenis) lenis.scrollTo(bookingScrollY, { immediate: true, force: true });
  else scrollTo({ top: bookingScrollY, behavior: 'instant' });
}
function closeBooking() {
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
  // The native close event is queued; unlock the page before its next paint.
  afterClose();
}
dialog.addEventListener('close', () => { if (!dialog.open) afterClose(); });
dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeBooking(); });
dialog.addEventListener('pointerdown', (e) => { backdropDown = e.target === dialog; });
dialog.addEventListener('click', (e) => {
  if ((e.target === dialog && backdropDown) || e.target.closest('[data-close]')) closeBooking();
});
dialog.addEventListener('keydown', (e) => {
  if (!dialog.classList.contains('fallback')) return;
  if (e.key === 'Escape') { e.preventDefault(); closeBooking(); }
  if (e.key === 'Tab') {
    const controls = $$('a[href], button, input, select, textarea', dialog).filter((el) => el.offsetParent && !el.disabled);
    const first = controls[0], last = controls.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
form.addEventListener('change', (e) => {
  if (e.target.name === 'artist') updateBookingRecipient();
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const invalid = validateBooking(data);
  if (invalid) {
    $('#bookingError').textContent = invalid.message;
    const input = field(invalid.field);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'bookingError');
    input.focus();
    return;
  }
  if (!data.artist) {
    $('#bookingError').textContent = 'Choose an artist to receive your enquiry.';
    field('artist')[0].focus();
    return;
  }
  const number = bookingNumber(data.artist);
  if (!bookingConfigured(number)) {
    $('#bookingError').textContent = 'This WhatsApp number is unavailable. No enquiry has been sent.';
    return;
  }
  const url = waLink(bookingMessage(data), number);
  $('#waLink').href = url;
  // Synchronous link activation preserves the user gesture; the visible link handles blocked popups.
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  body.append(link);
  link.click();
  link.remove();
  form.hidden = true;
  $('#bookingDone').hidden = false;
  dialog.setAttribute('aria-labelledby', 'bookingDoneTitle');
  dialog.scrollTop = 0;
  $('#bookingDoneTitle').focus();
});

let lbState = null;
let lbActive = false;
let lbScrollY = 0;
let lbReturnFocus = null;
let lbBackdropDown = false;
let lbSwipeX = null;
let lbInert = [];
function renderLightbox() {
  if (!lbState) return;
  const artist = ARTISTS.find((a) => a.id === lbState.artistId);
  const work = artist?.work?.[lbState.index];
  if (!artist || !work) return;
  $('#lightboxKicker').textContent = `Station ${artist.station} · ${artist.style}`;
  $('#lightboxTitle').textContent = artist.name;
  $('#lightboxCount').textContent = `${lbState.index + 1} / ${artist.work.length}`;
  const img = $('#lightboxImg');
  img.src = work.src;
  img.alt = work.alt;
  $('#lightboxDesc').textContent = work.alt;
  $('#lightboxDate').textContent = work.posted;
  $('#lightboxIg').href = `https://www.instagram.com/${encodeURIComponent(artist.instagram)}/p/${encodeURIComponent(work.post)}/`;
  $('#lightboxBook').textContent = `Book with ${artist.name}`;
}
function stepLightbox(delta) {
  if (!lbState) return;
  const artist = ARTISTS.find((a) => a.id === lbState.artistId);
  if (!artist?.work?.length) return;
  lbState.index = (lbState.index + delta + artist.work.length) % artist.work.length;
  renderLightbox();
}
function openLightbox(artistId, index, opener) {
  if (!lightbox) return;
  lbState = { artistId, index };
  lbActive = true;
  lbScrollY = scrollY;
  lbReturnFocus = opener;
  renderLightbox();
  if (typeof lightbox.showModal === 'function') lightbox.showModal();
  else {
    lightbox.setAttribute('open', '');
    lightbox.classList.add('fallback');
    lightbox.setAttribute('aria-modal', 'true');
    lbInert = [...body.children].filter((el) => el !== lightbox).map((el) => [el, el.inert]);
    lbInert.forEach(([el]) => { el.inert = true; });
  }
  document.documentElement.classList.add('dialog-open');
  lenis?.stop();
  renderStoreBag();
  $('.lightbox__close', lightbox).focus({ preventScroll: true });
}
function afterLightboxClose(restoreFocus = true) {
  if (!lbActive) return;
  lbActive = false;
  document.documentElement.classList.remove('dialog-open');
  lbInert.forEach(([el, inert]) => { el.inert = inert; });
  lbInert = [];
  lenis?.start();
  renderStoreBag();
  if (restoreFocus) {
    lbReturnFocus?.focus({ preventScroll: true });
    if (lenis) lenis.scrollTo(lbScrollY, { immediate: true, force: true });
    else scrollTo({ top: lbScrollY, behavior: 'instant' });
  }
}
function closeLightbox(restoreFocus = true) {
  if (typeof lightbox.close === 'function') lightbox.close();
  else lightbox.removeAttribute('open');
  afterLightboxClose(restoreFocus);
}
if (lightbox) {
  lightbox.addEventListener('close', () => { if (!lightbox.open) afterLightboxClose(true); });
  lightbox.addEventListener('cancel', (e) => { e.preventDefault(); closeLightbox(); });
  lightbox.addEventListener('pointerdown', (e) => { lbBackdropDown = e.target === lightbox; });
  lightbox.addEventListener('click', (e) => {
    if ((e.target === lightbox && lbBackdropDown) || e.target.closest('[data-lightbox-close]')) {
      closeLightbox();
      return;
    }
    const step = e.target.closest('[data-lightbox-step]');
    if (step) { stepLightbox(Number(step.dataset.lightboxStep)); return; }
    if (e.target.closest('#lightboxBook') && lbState) {
      const targetArtist = lbState.artistId;
      const opener = lbReturnFocus;
      closeLightbox(false);
      openBooking(targetArtist, opener);
    }
  });
  lightbox.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
    else if (e.key === 'Escape' && lightbox.classList.contains('fallback')) { e.preventDefault(); closeLightbox(); }
  });
  const stage = $('#lightboxStage');
  stage.addEventListener('touchstart', (e) => { if (e.touches.length === 1) lbSwipeX = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (lbSwipeX === null || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - lbSwipeX;
    lbSwipeX = null;
    if (Math.abs(dx) > 40) stepLightbox(dx < 0 ? 1 : -1);
  }, { passive: true });
}

const storeDialog = $('#storeDialog');
const storeForm = $('#storeForm');
const storeBar = $('#storeBar');
const storeBag = [];
let storeActive = false;
let storeScrollY = 0;
let storeReturnFocus = null;
let storeBackdropDown = false;
let storeInert = [];
const storeOwner = ARTISTS.find((a) => a.id === STORE.ownerId)?.name || 'Shakur';
const storeField = (name) => storeForm?.elements.namedItem(name);
const totalStoreQty = () => storeBag.reduce((sum, item) => sum + item.qty, 0);

function renderStoreBag() {
  const total = totalStoreQty();
  const headCount = $('#storeHeadCount');
  if (headCount) headCount.textContent = String(total);
  if (storeBar) {
    storeBar.hidden = total === 0 || storeActive || bookingActive || lbActive || privateActive;
    $('#storeBarCount').textContent = `${total} ${total === 1 ? 'item' : 'items'}`;
    const preview = storeBag.slice(0, 2).map((item) => {
      const p = STORE.products.find((x) => x.id === item.id);
      return `${item.qty}× ${p ? p.name : item.id}`;
    }).join(' · ');
    $('#storeBarSummary').textContent = storeBag.length > 2 ? `${preview} +${storeBag.length - 2} more` : preview || `Ready to send to ${storeOwner}`;
  }
  const listEl = $('#storeBagList');
  if (!listEl) return;
  if (!storeBag.length) {
    listEl.innerHTML = `<p class="store-bag__empty">No items added yet. Describe what you need below—${esc(storeOwner)} can check stock and quote bulk or unlisted items.</p>`;
    return;
  }
  listEl.innerHTML = storeBag.map((item, i) => {
    const p = STORE.products.find((x) => x.id === item.id);
    return `<div class="store-bag__row">
      <div class="store-bag__meta">
        <b>${esc(p ? `${p.brand} — ${p.name}` : item.id)}</b>
        ${item.variant ? `<small>${esc(item.variant)}</small>` : ''}
      </div>
      <div class="store-bag__ctrl">
        <button type="button" data-bag-qty="${i}" data-delta="-1" aria-label="Decrease quantity">−</button>
        <span class="store-bag__qty">${item.qty}</span>
        <button type="button" data-bag-qty="${i}" data-delta="1" aria-label="Increase quantity">+</button>
        <button type="button" data-bag-remove="${i}" aria-label="Remove item">×</button>
      </div>
    </div>`;
  }).join('');
}

function addToStoreBag(productId, variant, triggerBtn) {
  const existing = storeBag.find((item) => item.id === productId && item.variant === variant);
  if (existing) existing.qty += 1;
  else storeBag.push({ id: productId, variant, qty: 1 });
  renderStoreBag();
  if (triggerBtn) {
    const prev = triggerBtn.dataset.origLabel || triggerBtn.textContent;
    triggerBtn.dataset.origLabel = prev;
    triggerBtn.textContent = 'Added ✓';
    triggerBtn.classList.add('is-added');
    clearTimeout(Number(triggerBtn.dataset.timerId));
    triggerBtn.dataset.timerId = String(setTimeout(() => {
      triggerBtn.textContent = prev;
      triggerBtn.classList.remove('is-added');
    }, 1100));
  }
}

function openStoreDialog(opener = document.activeElement) {
  if (!storeDialog) return;
  storeActive = true;
  storeReturnFocus = opener;
  storeScrollY = scrollY;
  storeForm.hidden = false;
  $('#storeDone').hidden = true;
  storeDialog.setAttribute('aria-labelledby', 'storeDialogTitle');
  $('#storeError').textContent = '';
  $$('[aria-invalid]', storeForm).forEach((el) => el.removeAttribute('aria-invalid'));
  renderStoreBag();
  if (typeof storeDialog.showModal === 'function') storeDialog.showModal();
  else {
    storeDialog.setAttribute('open', '');
    storeDialog.classList.add('fallback');
    storeDialog.setAttribute('aria-modal', 'true');
    storeInert = [...body.children].filter((el) => el !== storeDialog).map((el) => [el, el.inert]);
    storeInert.forEach(([el]) => { el.inert = true; });
  }
  storeDialog.scrollTop = 0;
  document.documentElement.classList.add('dialog-open');
  lenis?.stop();
  (mobile() ? $('[data-store-close]', storeDialog) : storeField('name')).focus({ preventScroll: true });
}
function afterStoreClose() {
  if (!storeActive) return;
  storeActive = false;
  document.documentElement.classList.remove('dialog-open');
  storeInert.forEach(([el, inert]) => { el.inert = inert; });
  storeInert = [];
  lenis?.start();
  renderStoreBag();
  storeReturnFocus?.focus({ preventScroll: true });
  if (lenis) lenis.scrollTo(storeScrollY, { immediate: true, force: true });
  else scrollTo({ top: storeScrollY, behavior: 'instant' });
}
function closeStoreDialog() {
  if (typeof storeDialog.close === 'function') storeDialog.close();
  else storeDialog.removeAttribute('open');
  afterStoreClose();
}
if (storeDialog) {
  storeDialog.addEventListener('close', () => { if (!storeDialog.open) afterStoreClose(); });
  storeDialog.addEventListener('cancel', (e) => { e.preventDefault(); closeStoreDialog(); });
  storeDialog.addEventListener('pointerdown', (e) => { storeBackdropDown = e.target === storeDialog; });
  storeDialog.addEventListener('click', (e) => {
    if ((e.target === storeDialog && storeBackdropDown) || e.target.closest('[data-store-close]')) {
      closeStoreDialog();
      return;
    }
    const qtyBtn = e.target.closest('[data-bag-qty]');
    if (qtyBtn) {
      const idx = Number(qtyBtn.dataset.bagQty);
      const item = storeBag[idx];
      if (!item) return;
      item.qty += Number(qtyBtn.dataset.delta);
      if (item.qty <= 0) storeBag.splice(idx, 1);
      renderStoreBag();
      return;
    }
    const rmBtn = e.target.closest('[data-bag-remove]');
    if (rmBtn) {
      storeBag.splice(Number(rmBtn.dataset.bagRemove), 1);
      renderStoreBag();
    }
  });
  storeDialog.addEventListener('keydown', (e) => {
    if (!storeDialog.classList.contains('fallback')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeStoreDialog(); }
  });
  storeForm.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  storeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(storeForm));
    const invalid = validateStoreEnquiry(data, storeBag);
    if (invalid) {
      $('#storeError').textContent = invalid.message;
      const input = storeField(invalid.field);
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', 'storeError');
      input.focus();
      return;
    }
    const number = storeNumber();
    if (!bookingConfigured(number)) {
      $('#storeError').textContent = 'WhatsApp destination is unavailable right now.';
      return;
    }
    const url = waLink(storeMessage(data, storeBag), number);
    $('#storeWaLink').href = url;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    body.append(link);
    link.click();
    link.remove();
    storeForm.hidden = true;
    $('#storeDone').hidden = false;
    storeDialog.setAttribute('aria-labelledby', 'storeDoneTitle');
    storeDialog.scrollTop = 0;
    $('#storeDoneTitle').focus();
  });
}

const privateDialog = $('#privateDialog');
const privateForm = $('#privateForm');
const peekBtn = $('[data-curtain-peek]');
let privateActive = false;
let privateScrollY = 0;
let privateReturnFocus = null;
let privateBackdropDown = false;
let privateInert = [];
const privateField = (name) => privateForm?.elements.namedItem(name);
function updatePrivateRecipient() {
  const el = $('#privateRecipient');
  if (!el || !privateForm) return;
  const id = [...privateField('artist')].find((r) => r.checked)?.value;
  const artist = privateArtists().find((a) => a.id === id);
  el.textContent = artist ? `Straight to ${artist.name}’s WhatsApp · Station ${artist.station}` : 'Choose who should receive your request.';
}
function openPrivateDialog(id, opener = document.activeElement) {
  if (!privateDialog) return;
  privateActive = true;
  privateReturnFocus = opener;
  privateScrollY = scrollY;
  privateForm.hidden = false;
  $('#privateDone').hidden = true;
  privateDialog.setAttribute('aria-labelledby', 'privateDialogTitle');
  $('#privateError').textContent = '';
  $$('[aria-invalid]', privateForm).forEach((el) => el.removeAttribute('aria-invalid'));
  const radios = [...privateField('artist')];
  if (radios.some((r) => r.value === id)) radios.forEach((r) => { r.checked = r.value === id; });
  updatePrivateRecipient();
  privateField('date').min = localDate();
  if (typeof privateDialog.showModal === 'function') privateDialog.showModal();
  else {
    privateDialog.setAttribute('open', '');
    privateDialog.classList.add('fallback');
    privateDialog.setAttribute('aria-modal', 'true');
    privateInert = [...body.children].filter((el) => el !== privateDialog).map((el) => [el, el.inert]);
    privateInert.forEach(([el]) => { el.inert = true; });
  }
  privateDialog.scrollTop = 0;
  document.documentElement.classList.add('dialog-open');
  lenis?.stop();
  renderStoreBag();
  (mobile() ? $('[data-private-close]', privateDialog) : privateField('name')).focus({ preventScroll: true });
}
function afterPrivateClose() {
  if (!privateActive) return;
  privateActive = false;
  document.documentElement.classList.remove('dialog-open');
  privateInert.forEach(([el, inert]) => { el.inert = inert; });
  privateInert = [];
  lenis?.start();
  renderStoreBag();
  privateReturnFocus?.focus({ preventScroll: true });
  if (lenis) lenis.scrollTo(privateScrollY, { immediate: true, force: true });
  else scrollTo({ top: privateScrollY, behavior: 'instant' });
}
function closePrivateDialog() {
  if (typeof privateDialog.close === 'function') privateDialog.close();
  else privateDialog.removeAttribute('open');
  afterPrivateClose();
}
if (privateDialog) {
  privateDialog.addEventListener('close', () => { if (!privateDialog.open) afterPrivateClose(); });
  privateDialog.addEventListener('cancel', (e) => { e.preventDefault(); closePrivateDialog(); });
  privateDialog.addEventListener('pointerdown', (e) => { privateBackdropDown = e.target === privateDialog; });
  privateDialog.addEventListener('click', (e) => {
    if ((e.target === privateDialog && privateBackdropDown) || e.target.closest('[data-private-close]')) closePrivateDialog();
  });
  privateDialog.addEventListener('keydown', (e) => {
    if (!privateDialog.classList.contains('fallback')) return;
    if (e.key === 'Escape') { e.preventDefault(); closePrivateDialog(); }
  });
  privateForm.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  privateForm.addEventListener('change', (e) => { if (e.target.name === 'artist') updatePrivateRecipient(); });
  privateForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const formData = new FormData(privateForm);
    const data = Object.fromEntries(formData);
    const invalid = validatePrivate(data);
    if (invalid) {
      $('#privateError').textContent = invalid.message;
      const input = invalid.field === 'artist' ? privateField('artist')[0] : privateField(invalid.field);
      if (invalid.field !== 'artist') {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'privateError');
      }
      input.focus();
      return;
    }
    const number = privateNumber(data.artist);
    if (!bookingConfigured(number)) {
      $('#privateError').textContent = 'This WhatsApp number is unavailable. No request has been sent.';
      return;
    }
    const url = waLink(privateMessage(data, formData.getAll('needs')), number);
    $('#privateWaLink').href = url;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    body.append(link);
    link.click();
    link.remove();
    privateForm.hidden = true;
    $('#privateDone').hidden = false;
    privateDialog.setAttribute('aria-labelledby', 'privateDoneTitle');
    privateDialog.scrollTop = 0;
    $('#privateDoneTitle').focus();
  });
}
// "Peek inside" pulls the drawn curtain back while the visitor stays on the private stop.
function setPeek(open) {
  if (!peekBtn) return;
  peekBtn.setAttribute('aria-pressed', String(open));
  peekBtn.textContent = open ? 'Draw the curtain' : 'Peek inside';
  gsap.to(curtain, { peek: open ? 1 : 0, duration: reduced ? 0 : 1.6, ease: 'power2.inOut', overwrite: true });
}
if (peekBtn) peekBtn.hidden = false;

document.addEventListener('click', (e) => {
  if (!e.target.closest('.nav__toggle')) closeMenu();
  const filterBtn = e.target.closest('[data-store-filter]');
  if (filterBtn) {
    const cat = filterBtn.dataset.storeFilter;
    $$('[data-store-filter]').forEach((el) => el.setAttribute('aria-pressed', String(el === filterBtn)));
    $$('.product-card[data-product]').forEach((card) => {
      card.hidden = cat !== 'all' && card.dataset.category !== cat;
    });
    ScrollTrigger.refresh();
    return;
  }
  const variantBtn = e.target.closest('[data-variant]');
  if (variantBtn) {
    const card = variantBtn.closest('.product-card');
    if (card) {
      $$('[data-variant]', card).forEach((el) => el.setAttribute('aria-pressed', String(el === variantBtn)));
      const product = STORE.products.find((p) => p.id === card.dataset.product);
      const ask = $('[data-ask-product]', card);
      if (product && ask) {
        ask.href = waLink(
          `Hi ${storeOwner}! I'd like to ask about stock and pricing for: ${product.brand} — ${product.name} (${variantBtn.dataset.variant}).`,
          storeNumber(),
        );
      }
    }
    return;
  }
  const addBtn = e.target.closest('[data-add-product]');
  if (addBtn) {
    const card = addBtn.closest('.product-card');
    const activeVariant = card ? $('[data-variant][aria-pressed="true"]', card)?.dataset.variant || '' : '';
    addToStoreBag(addBtn.dataset.addProduct, activeVariant, addBtn);
    return;
  }
  const openBag = e.target.closest('[data-open-store-bag]');
  if (openBag) { e.preventDefault(); openStoreDialog(openBag); return; }
  const storeHot = e.target.closest('[data-store-hot]');
  if (storeHot) { e.preventDefault(); navigate('#store'); return; }
  const privateOpen = e.target.closest('[data-private-open], [data-private-hot]');
  if (privateOpen && privateDialog) { e.preventDefault(); openPrivateDialog(privateOpen.dataset.privateOpen, privateOpen); return; }
  if (e.target.closest('[data-curtain-peek]')) { setPeek(curtain.peek < .5); return; }
  const stepBtn = e.target.closest('[data-station-step]');
  if (stepBtn && (activeStation >= 0 || mode === 'store' || mode === 'private')) {
    const stops = [...ARTISTS.map((a) => `#station-${a.id}`), '#private-stop', '#store-stop'];
    const cur = mode === 'store' ? stops.length - 1 : mode === 'private' ? stops.length - 2 : activeStation;
    const next = (cur + Number(stepBtn.dataset.stationStep) + stops.length) % stops.length;
    navigate(stops[next]);
    return;
  }
  const tileLink = e.target.closest('.portfolio-gallery a');
  if (tileLink && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
    const panel = tileLink.closest('.work-panel');
    const artistId = panel?.id.replace(/^work-/, '');
    const links = panel ? $$('.portfolio-gallery a', panel) : [];
    const index = links.indexOf(tileLink);
    if (artistId && index >= 0) {
      e.preventDefault();
      openLightbox(artistId, index, tileLink);
      return;
    }
  }
  const book = e.target.closest('[data-book], [data-hot]');
  if (book) { e.preventDefault(); openBooking(book.dataset.book || book.dataset.hot, book); return; }
  const chip = e.target.closest('[data-look]');
  if (chip) {
    const target = targetShot();
    drag.targetLon = ((Number(chip.dataset.lon) - target.lon + 540) % 360) - 180;
    // Keep the subject in the unobstructed upper half on phones.
    drag.targetLat = Number(chip.dataset.lat) - target.lat - (mobile() ? 16 : 0);
    $$('[data-look]').forEach((el) => el.setAttribute('aria-pressed', String(el === chip)));
    return;
  }
  const anchor = e.target.closest('a[href^="#"]');
  if (anchor && anchor.hash.length > 1) {
    e.preventDefault();
    navigate(anchor.hash);
    if (anchor.classList.contains('skip-link') || (mobile() && navLinks.includes(anchor))) {
      const section = navSection(anchor.hash);
      if (!section) return;
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
    }
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (dialog.open || lightbox?.open || storeDialog?.open || privateDialog?.open || e.button !== 0) return;
  dragging = { x: e.clientX, y: e.clientY, lon: drag.targetLon, lat: drag.targetLat, type: e.pointerType, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
  body.classList.add('is-dragging');
});
addEventListener('pointermove', (e) => {
  pointer.x = e.clientX / viewWidth * 2 - 1;
  pointer.y = e.clientY / viewHeight * 2 - 1;
  if (!dragging) return;
  const k = cam.fov / viewHeight;
  drag.targetLon = dragging.lon - (e.clientX - dragging.x) * k;
  if (dragging.type !== 'touch') drag.targetLat = clamp(dragging.lat + (e.clientY - dragging.y) * k, -70, 70);
  if (Math.hypot(e.clientX - dragging.x, e.clientY - dragging.y) > 12) exploreCue?.classList.add('is-done');
  $$('[data-look]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
});
function endDrag() {
  if (dragging && canvas.hasPointerCapture(dragging.id)) canvas.releasePointerCapture(dragging.id);
  dragging = null;
  body.classList.remove('is-dragging');
}
canvas.addEventListener('lostpointercapture', endDrag);
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

async function mediaExists(url, type, signal) {
  const response = await fetch(url, { method: 'HEAD', signal });
  return response.ok && (response.headers.get('content-type') || '').startsWith(`${type}/`);
}
async function setupFilm() {
  if (saveData || reduced) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  const src = mobile() ? FILM.mobile : FILM.desktop;
  try {
    if (!await mediaExists(src, 'video', controller.signal)) return false;
    const response = await fetch(src, { signal: controller.signal });
    if (!response.ok) throw new Error(`Film response ${response.status}`);
    filmObjectURL = URL.createObjectURL(await response.blob());
    await new Promise((resolve, reject) => {
      const cleanup = () => {
        film.removeEventListener('loadeddata', loaded);
        film.removeEventListener('error', failed);
        controller.signal.removeEventListener('abort', aborted);
      };
      const loaded = () => { cleanup(); resolve(); };
      const failed = () => { cleanup(); reject(new Error('Film could not be decoded')); };
      const aborted = () => { cleanup(); reject(new Error('Film loading timed out')); };
      film.addEventListener('loadeddata', loaded);
      film.addEventListener('error', failed);
      controller.signal.addEventListener('abort', aborted, { once: true });
      if (controller.signal.aborted) { aborted(); return; }
      film.src = filmObjectURL;
      film.load();
    });
    if (!Number.isFinite(film.duration) || film.duration <= 0) throw new Error('Invalid film duration');
    filmReady = true;
    body.classList.add('has-film');
    film.play().then(() => film.pause()).catch((error) => console.info('Muted film unlock deferred until interaction.', error.name));
    return true;
  } catch (error) {
    console.warn('Optional studio film unavailable; using the panorama.', error);
    film.removeAttribute('src');
    film.load();
    if (filmObjectURL) URL.revokeObjectURL(filmObjectURL);
    return false;
  } finally { clearTimeout(timer); }
}

let sound;
let soundWanted = false;
let playAttempt = 0;
async function setupAudio() {
  if (saveData) return;
  try {
    if (!await mediaExists(AUDIO, 'audio', AbortSignal.timeout(4000))) return;
    sound = new Audio(AUDIO);
    sound.loop = true;
    sound.preload = 'none';
    const toggle = $('#soundToggle');
    toggle.hidden = false;
    const failure = (error) => {
      console.warn('Studio audio could not play.', error);
      soundWanted = false;
      toggle.setAttribute('aria-pressed', 'false');
      toggle.textContent = 'Sound off';
      announce('Sound could not play. The studio tour is still available.');
    };
    const start = async () => {
      const attempt = ++playAttempt;
      try {
        sound.volume = 0;
        await sound.play();
        if (attempt === playAttempt && soundWanted && !document.hidden) {
          gsap.to(sound, { volume: .45, duration: .7, overwrite: true });
        }
      } catch (error) {
        if (error.name === 'AbortError' && attempt !== playAttempt) return;
        failure(error);
      }
    };
    sound.addEventListener('error', failure);
    toggle.addEventListener('click', () => {
      soundWanted = !soundWanted;
      toggle.setAttribute('aria-pressed', String(soundWanted));
      toggle.textContent = soundWanted ? 'Sound on' : 'Sound off';
      if (soundWanted) void start();
      else { playAttempt++; gsap.killTweensOf(sound); sound.pause(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { playAttempt++; sound.pause(); }
      else if (soundWanted) void start();
    });
  } catch (error) { console.warn('Optional studio audio unavailable.', error); }
}

// Private-suite curtain track, fitted to the two visible rod segments in the panorama (lon 196–214 and 291–311)
// and joined by a tangent-matched curve across the blurred span. Plan distance r and arc length s (from the
// curtain stack, + toward Shakur) are polynomials in t = (lon - 255) / 63, in units of the rod's height above
// the camera. The drawn curtain spans lon 311.5 (stack) to 222.8, clear of the chair in front of the platform.
const CURTAIN = {
  r: [1.656312, -0.214609, 0.909326, -0.177801, 0.478282, -0.347326, -0.056827, 0.353900, 0.435304, -0.366665],
  s: [1.996965, -1.835163, 0.203039, -0.626007, 0.331375, -0.387287, -0.270649, 0.122028, 0.388266, -0.348876],
  span: 3.1043, hem: 2.22, rod: 0.0085,
  rings: [[232.7, 0.6, 0.066], [269.1, -4.6, 0.06]],
};
const glslFloat = (v) => {
  const text = String(+v.toFixed(6));
  return /[.e]/.test(text) ? text : `${text}.0`;
};
const glslPoly = (c) => c.slice(0, -1).reduceRight((acc, k) => `(${glslFloat(k)} + t * ${acc})`, glslFloat(c.at(-1)));
const glslDir = (lon, lat) => {
  const v = direction(lon, lat, new THREE.Vector3());
  return `vec3(${glslFloat(v.x)}, ${glslFloat(v.y)}, ${glslFloat(v.z)})`;
};

function initScene() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, .1, 30);
  const geometry = new THREE.SphereGeometry(10, 64, 40);
  geometry.scale(-1, 1, 1);
  material = new THREE.ShaderMaterial({
    uniforms: {
      uTexA: { value: null }, uTexB: { value: null }, uMix: { value: 0 },
      uTexLight: { value: null }, uLightMap: { value: null }, uHasLight: { value: 0 }, uDark: { value: 1 }, uMood: { value: 0 },
      uPatch: { value: null }, uPatchLight: { value: null }, uPatchRect: { value: new THREE.Vector4(...PANORAMA.mobilePatchRect) }, uPatchMix: { value: 0 },
      uBiasA: { value: 4.5 }, uBiasB: { value: 4.5 }, uBiasLight: { value: 5.5 },
      uSpot: { value: new THREE.Vector3() }, uAmbient: { value: .85 },
      uSpotSize: { value: .9 }, uTime: { value: 0 },
      uCurtain: { value: 0 }, uCurtainLag: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uTexA, uTexB, uTexLight, uLightMap, uPatch, uPatchLight;
      uniform vec4 uPatchRect;
      uniform float uMix, uHasLight, uDark, uMood, uPatchMix, uBiasA, uBiasB, uBiasLight, uAmbient, uSpotSize, uTime;
      uniform float uCurtain, uCurtainLag;
      uniform vec3 uSpot;
      varying vec3 vDir;
      float trackR(float t) { return ${glslPoly(CURTAIN.r)}; }
      float trackS(float t) { return ${glslPoly(CURTAIN.s)}; }
      float hash12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      // Fold displacement (about -1..1) along the fabric at normalised height h (1 heading ... 0 hem):
      // rounded crests, tight dark troughs, irregular widths that wander slightly toward the hem.
      float folds(float m, float h) {
        float p = m * 33.0;
        float w = p + 1.1 * sin(p * 0.29 + 1.7) + 0.6 * sin(p * 0.113 + 4.0) + (1.0 - h) * 0.8 * sin(m * 3.1 + h * 2.3);
        float amp = 0.62 + 0.38 * sin(p * 0.21 + 0.6) * sin(p * 0.077 + 2.0);
        float body = (cos(w) - 0.28 * cos(2.0 * w)) * amp + 0.16 * sin(p * 2.63 + 0.9 + h * 3.0) * (1.0 - h);
        float head = cos(p) - 0.28 * cos(2.0 * p);
        return mix(body, head, smoothstep(0.7, 0.955, h));
      }
      // A ring light behind the drawn fabric: wide scatter, a brighter core and a faint blurred ring.
      float ringGlow(vec3 d, vec3 ringDir, float radius) {
        float a = length(d - ringDir);
        return exp(-pow(a / 0.11, 2.0)) * 0.55 + exp(-pow(a / 0.3, 2.0)) * 0.3 + exp(-pow((a - radius) / 0.04, 2.0)) * 0.22;
      }
      void main() {
        vec3 d = normalize(vDir);
        vec2 uv = vec2(atan(d.z, d.x) / 6.28318530718, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265359);
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= floor(dx.x + 0.5);
        dy.x -= floor(dy.x + 0.5);
        vec3 a = textureGrad(uTexA, uv, dx, dy).rgb;
        vec3 b = textureGrad(uTexB, uv, dx, dy).rgb;
        vec3 cDark = mix(a, b, uMix);
        vec3 glowDark = mix(texture2D(uTexA, uv, uBiasA).rgb, texture2D(uTexB, uv, uBiasB).rgb, uMix);
        float pm = 0.0;
        vec2 puv = vec2(0.0);
        vec2 pdx = vec2(0.0);
        vec2 pdy = vec2(0.0);
        if (uPatchMix > 0.0) {
          puv = (vec2(fract(uv.x), uv.y) - uPatchRect.xy) / uPatchRect.zw;
          if (puv.x > 0.0 && puv.x < 1.0 && puv.y > 0.0 && puv.y < 1.0) {
            vec2 edge = min(puv, 1.0 - puv);
            pm = smoothstep(0.003, 0.022, edge.x) * smoothstep(0.006, 0.042, edge.y) * uPatchMix;
            pdx = dx / uPatchRect.zw;
            pdy = dy / uPatchRect.zw;
            cDark = mix(cDark, textureGrad(uPatch, puv, pdx, pdy).rgb, pm);
            glowDark = mix(glowDark, textureGrad(uPatch, puv, pdx * 45.2548, pdy * 45.2548).rgb, pm);
          }
        }
        // ---- Private suite: ceiling track (always) and the drawn curtain (uCurtain > 0) ----
        // y is the ray's height where it meets the track's vertical plane; the rod sits at y = 1.
        float lonD = fract(uv.x) * 360.0;
        float hz = max(length(d.xz), 0.05);
        float tt = (lonD - 255.0) / 63.0;
        float tr = trackR(tt);
        float ts = trackS(tt);
        float ty = tr * d.y / hz;
        float fy = fwidth(ty);
        float fs = fwidth(ts);
        float span = lonD > 192.0 && lonD < 318.0 ? 1.0 : 0.0;
        float rodW = ${glslFloat(CURTAIN.rod)} / hz;
        float ry = (ty - 1.0) / rodW;
        float rodA = span * (1.0 - smoothstep(rodW - fy, rodW + fy, abs(ty - 1.0)))
          * smoothstep(211.5, 215.5, lonD) * (1.0 - smoothstep(289.0, 293.0, lonD));
        vec3 rodCol = vec3(0.0032, 0.003, 0.0029) + vec3(0.075, 0.064, 0.052) * exp(-pow((ry - 0.42) / 0.24, 2.0))
          + vec3(0.01) * exp(-pow((ry + 0.55) / 0.3, 2.0));
        float cA = 0.0;
        float shadeOpen = 1.0;
        float poolC = 0.5;
        float lit = 0.0;
        vec3 fabD = vec3(0.0), fabL = vec3(0.0), haloG = vec3(0.0), leakD = vec3(0.0);
        if (uCurtain > 0.001 && span > 0.5) {
          float yTop = 0.966, yHem = -${glslFloat(CURTAIN.hem)};
          float hN = clamp((ty - yHem) / (yTop - yHem), 0.0, 1.0);
          float lead = uCurtain * ${glslFloat(CURTAIN.span)} - uCurtainLag * (1.0 - hN) * (1.0 - hN);
          float full = mix(1.6, 1.0, uCurtain);
          float m = (lead - ts) * full + 0.37;
          float fC = folds(m, hN);
          float depth = mix(0.03, 0.042, 1.0 - hN) * (1.0 - 0.5 * smoothstep(0.86, 1.0, hN)) * mix(1.45, 1.0, uCurtain);
          float sl = (folds(m + 0.003, hN) - folds(m - 0.003, hN)) / 0.006 * depth * full;
          float yC = (tr - fC * depth) * d.y / hz;
          float topY = yTop - 0.0025 * (0.5 - 0.5 * cos(m * 33.0));
          float inS = smoothstep(-0.055, 0.02, ts) * (1.0 - smoothstep(lead - fs * 1.5, lead + fs * 1.5, ts));
          float inY = smoothstep(yHem - fy, yHem + fy, yC) * (1.0 - smoothstep(topY - fy, topY + fy, yC));
          // Glider hooks between the heading and the rod, one per pleat.
          float hookPh = abs(fract(m * 33.0 / 6.28318530718 + 0.5) - 0.5);
          float hookA = inS * (1.0 - smoothstep(0.018, 0.03, hookPh)) * step(topY, yC) * (1.0 - smoothstep(1.0 - rodW * 0.6 - fy, 1.0 - rodW * 0.6 + fy, ty));
          cA = max(inS * inY, hookA);
          vec2 nrm = normalize(vec2(-sl, 1.0));
          float key = max(dot(nrm, vec2(0.55, 0.835)), 0.0);
          float fill = max(dot(nrm, vec2(-0.42, 0.907)), 0.0);
          float ao = mix(0.18, 1.0, smoothstep(-1.15, 0.55, fC));
          float sheen = pow(1.0 - abs(nrm.y), 2.2);
          float lightV = mix(0.62, 1.08, smoothstep(0.0, 0.9, hN)) * (1.0 - 0.38 * smoothstep(0.95, 0.99, hN));
          float lightS = mix(0.82, 1.16, smoothstep(0.4, 3.0, ts));
          float grainAA = 1.0 - smoothstep(0.002, 0.012, fs * full);
          float grain = (vnoise(vec2(m * 240.0, ty * 30.0)) - 0.5) * 0.1 * grainAA + (vnoise(vec2(m * 17.0, ty * 1.6)) - 0.5) * 0.14;
          float edge = smoothstep(lead - 0.045, lead - 0.006, ts) * (1.0 - smoothstep(lead - 0.006, lead, ts) * 0.6);
          float hemLine = exp(-pow((hN - 0.03) / 0.007, 2.0)) * 0.4;
          float shade = (key * 0.9 + fill * 0.2) * ao * lightV * lightS * (1.0 + 0.5 * edge) * (1.0 - hemLine);
          vec3 fab = mix(vec3(0.0018, 0.0017, 0.0019), vec3(0.078, 0.071, 0.065), shade * shade * 1.25)
            + vec3(0.04, 0.037, 0.035) * sheen * ao * lightV;
          fab *= 1.0 + grain;
          fab = mix(fab, vec3(0.0012), hookA * (1.0 - inS * inY));
          // Dark mode: the two ring lights behind the fabric glow through it as soft halos.
          float halo = ringGlow(d, ${glslDir(CURTAIN.rings[0][0], CURTAIN.rings[0][1])}, ${glslFloat(CURTAIN.rings[0][2])})
            + ringGlow(d, ${glslDir(CURTAIN.rings[1][0], CURTAIN.rings[1][1])}, ${glslFloat(CURTAIN.rings[1][2])});
          float trans = (0.72 + 0.28 * smoothstep(-1.0, 0.8, fC)) * (0.95 + 0.05 * sin(uTime * 0.8)) * (1.0 - hookA * (1.0 - inS * inY));
          vec3 haloC = vec3(1.0, 0.6, 0.3) * halo * trans;
          fabD = fab + haloC * 0.14;
          fabL = fab * vec3(0.58, 0.59, 0.61) * mix(0.9, 1.25, smoothstep(0.8, 3.0, ts)) + haloC * 0.004;
          haloG = haloC * 0.55;
          poolC = 0.4 + 0.6 * clamp(halo * trans, 0.0, 1.0);
          // Light slipping under the hem and a soft shadow on the alcove beside the leading edge.
          float under = inS * smoothstep(yHem + 0.02, yHem - 0.005, yC) * exp(-max(yHem - yC, 0.0) / 0.07);
          leakD = vec3(1.0, 0.6, 0.3) * under * 0.05;
          lit = under;
          float beside = step(lead, ts) * (1.0 - smoothstep(${glslFloat(CURTAIN.span)}, ${glslFloat(CURTAIN.span)} + 0.15, ts))
            * smoothstep(yHem, yHem + 0.15, ty) * (1.0 - smoothstep(yTop - 0.08, yTop, ty));
          shadeOpen = 1.0 - 0.32 * uCurtain * beside * exp(-max(ts - lead, 0.0) / 0.14);
        }
        cDark = mix(mix(cDark * shadeOpen, rodCol, rodA), fabD, cA) + leakD;
        glowDark = mix(glowDark, haloG, cA);
        vec3 c = cDark;
        vec3 glow = glowDark;
        float darkAmt = 1.0;
        float pool = 1.0;
        vec4 lm = vec4(0.0, 1.0, 0.0, 1.0);
        if (uHasLight > 0.5) {
          lm = texture2D(uLightMap, vec2(fract(uv.x), uv.y));
          lm.rb = mix(lm.rb, vec2(0.0, 0.42), cA);
          pool = mix(lm.a, poolC, cA);
          pool = max(pool, lit);
        }
        if (uHasLight > 0.5 && uDark < 0.999) {
          vec3 cLight = textureGrad(uTexLight, uv, dx, dy).rgb;
          vec3 glowLight = texture2D(uTexLight, uv, uBiasLight).rgb;
          if (pm > 0.0) {
            cLight = mix(cLight, textureGrad(uPatchLight, puv, pdx, pdy).rgb, pm);
            glowLight = mix(glowLight, textureGrad(uPatchLight, puv, pdx * 45.2548, pdy * 45.2548).rgb, pm);
          }
          cLight = mix(mix(cLight * mix(1.0, shadeOpen, 0.6), rodCol * 1.7, rodA), fabL, cA);
          glowLight = mix(glowLight, vec3(0.0), cA);
          // Phase 1: zebra roller blinds glide down behind foreground chairs & ring lights
          float blindsP = smoothstep(0.0, 0.62, uDark);
          float blindCover = 1.0 - smoothstep(blindsP - 0.018, blindsP + 0.018, lm.g);
          float bar = exp(-pow((lm.g - blindsP) / 0.011, 2.0))
            * smoothstep(0.02, 0.08, blindsP) * (1.0 - smoothstep(0.93, 0.99, blindsP));
          // Phase 2 & 3: ambient dims then chandelier -> crystal pendants -> 4 ring lights ignite
          float t0 = 0.14 + 0.54 * lm.b;
          float t1 = min(1.0, t0 + 0.34);
          float litMix = smoothstep(t0, t1, uDark);
          float mixAmt = mix(litMix, blindCover, lm.r);
          c = mix(cLight, cDark, mixAmt);
          c *= 1.0 - 0.62 * bar * lm.r;
          glow = mix(glowLight * 0.25, glowDark, mixAmt);
          darkAmt = smoothstep(0.14, 0.84, uDark);
        }
        // Evening mood: rooms fall into soft shadow outside the ring, pendant and blind light pools
        c *= mix(1.0, mix(0.46, 1.0, pool), darkAmt * uMood);
        c *= mix(1.04, 1.0, darkAmt);
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec3 satTint = mix(vec3(1.0, 1.0, 1.0), vec3(1.04, 0.99, 0.92), darkAmt);
        c = pow(mix(vec3(lum), c, mix(1.03, 0.85, darkAmt)), vec3(mix(1.06, 1.12, darkAmt))) * satTint;
        c += glow * smoothstep(0.55, 1.0, dot(glow, vec3(0.2126, 0.7152, 0.0722))) * mix(0.05, 0.35, darkAmt) * vec3(1.0, 0.78, 0.48);
        float spot = smoothstep(cos(uSpotSize), cos(uSpotSize * 0.35), dot(d, uSpot));
        float flicker = 1.0 + 0.008 * darkAmt * sin(uTime * 7.0) * sin(uTime * 2.3);
        float amb = mix(mix(1.0, uAmbient, 0.18), uAmbient, darkAmt);
        c *= mix(amb, mix(1.02, 1.08, darkAmt) * flicker, spot);
        c += vec3(0.004, 0.007, 0.016) * darkAmt * smoothstep(0.45, 0.8, d.y);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthWrite: false,
  });
  scene.add(new THREE.Mesh(geometry, material));
  const count = mobile() ? 140 : 280;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < positions.length; i++) positions[i] = (Math.random() - .5) * 12;
  const particles = new THREE.BufferGeometry();
  particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dust = new THREE.Points(particles, new THREE.PointsMaterial({
    size: .014, color: 0xc9a35b, transparent: true, opacity: .3,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(dust);
  resize();
  new ResizeObserver(resize).observe(canvas);
}

function resize() {
  if (!renderer) return;
  const rect = canvas.getBoundingClientRect();
  viewWidth = rect.width || innerWidth;
  viewHeight = rect.height || innerHeight;
  renderer.setSize(viewWidth, viewHeight, false);
  camera.aspect = viewWidth / viewHeight;
  camera.updateProjectionMatrix();
}

function disposeTexture(texture) {
  texture?.dispose();
  texture?.image?.close?.();
}
async function loadTexture(url, progress = false, clampEdges = false, linearData = false) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), progress ? 12000 : 20000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Panorama response ${response.status}`);
    const total = Number(response.headers.get('content-length'));
    let blob;
    if (response.body && progress) {
      const reader = response.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        if (total > 0) $('#loaderBar').style.transform = `scaleX(${Math.min(1, received / total)})`;
      }
      blob = new Blob(chunks, { type: response.headers.get('content-type') || 'image/jpeg' });
    } else blob = await response.blob();
    let image;
    if (typeof createImageBitmap === 'function') image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    else {
      const url = URL.createObjectURL(blob);
      try { image = new Image(); image.src = url; await image.decode(); }
      finally { URL.revokeObjectURL(url); }
    }
    const texture = new THREE.Texture(image);
    texture.colorSpace = linearData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.wrapS = clampEdges ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    renderer.initTexture(texture);
    return texture;
  } finally { clearTimeout(timeout); }
}

async function loadMobilePatch() {
  if (saveData || !mobile() || !renderer || contextLost || texturePatch || patchLoading || !PANORAMA.mobilePatch) return;
  patchLoading = true;
  try {
    const patch = await loadTexture(PANORAMA.mobilePatch, false, true);
    if (!renderer || !textureA || contextLost) { disposeTexture(patch); return; }
    texturePatch = patch;
    material.uniforms.uPatch.value = texturePatch;
    patchMix = reduced || capture || !body.classList.contains('is-ready') ? 1 : 0;
  } catch (error) {
    console.warn('Mobile chandelier patch unavailable; using the base panorama.', error);
  } finally { patchLoading = false; }
}

async function loadLightMobilePatch() {
  if (!mobile() || !renderer || contextLost || texturePatchLight || !PANORAMA.mobilePatchLight) return;
  try {
    const patch = await loadTexture(PANORAMA.mobilePatchLight, false, true);
    if (!renderer || !textureA || contextLost) { disposeTexture(patch); return; }
    texturePatchLight = patch;
    material.uniforms.uPatchLight.value = texturePatchLight;
  } catch (error) {
    console.warn('Light mobile chandelier patch unavailable.', error);
  }
}

async function loadLightAssets(forced = false) {
  if (lightReady) return true;
  if ((!forced && saveData) || !renderer || contextLost || !PANORAMA.lightMap) return false;
  if (lightAssetsLoading) return lightAssetsLoading;
  const high = (!mobile() || new URLSearchParams(location.search).get('q') === 'high')
    && renderer.capabilities.maxTextureSize >= 8192;
  lightAssetsLoading = (async () => {
    try {
      const [lightTex, mapTex] = await Promise.all([
        loadTexture(high ? PANORAMA.lightHigh : PANORAMA.lightMedium),
        loadTexture(PANORAMA.lightMap, false, false, true),
      ]);
      if (!renderer || !textureA || contextLost) {
        disposeTexture(lightTex);
        disposeTexture(mapTex);
        return false;
      }
      textureLight = lightTex;
      textureLightMap = mapTex;
      material.uniforms.uTexLight.value = textureLight;
      material.uniforms.uLightMap.value = textureLightMap;
      material.uniforms.uBiasLight.value = Math.log2(textureLight.image.width / 2048) + 4.5;
      if (mobile()) await loadLightMobilePatch();
      else material.uniforms.uPatchLight.value = textureLight;
      material.uniforms.uHasLight.value = 1;
      lightReady = true;
      return true;
    } catch (error) {
      console.warn('Daylight studio assets unavailable; keeping dark studio view.', error);
      return false;
    } finally { lightAssetsLoading = null; }
  })();
  return lightAssetsLoading;
}

async function upgradeTexture() {
  if (saveData || !renderer || contextLost) return;
  const high = (!mobile() || new URLSearchParams(location.search).get('q') === 'high')
    && renderer.capabilities.maxTextureSize >= 8192;
  try {
    textureB = await loadTexture(high ? PANORAMA.high : PANORAMA.medium);
    material.uniforms.uTexB.value = textureB;
    material.uniforms.uBiasB.value = Math.log2(textureB.image.width / 2048) + 4.5;
    textureMix = 0;
    quality = high ? '6k' : '4k';
    void loadLightAssets(false);
  } catch (error) { console.warn('High-resolution panorama unavailable; keeping the preview.', error); }
}

function fallback(error) {
  console.warn('Interactive studio unavailable; showing a static studio view.', error);
  body.classList.add('no-webgl');
  announce('Static studio view. Artist details and booking are still available.');
}
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  fallback('WebGL context lost');
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  if (!textureA) return;
  textureA.needsUpdate = true;
  if (textureB) textureB.needsUpdate = true;
  if (texturePatch) texturePatch.needsUpdate = true;
  if (textureLight) textureLight.needsUpdate = true;
  if (textureLightMap) textureLightMap.needsUpdate = true;
  if (texturePatchLight) texturePatchLight.needsUpdate = true;
  body.classList.remove('no-webgl');
  announce('');
  resize();
});

function updateMode() {
  const marker = scrollY + innerHeight * .55;
  let current = chapters[0]?.el;
  for (const item of chapters) {
    const top = item.el.getBoundingClientRect().top + scrollY;
    if (top <= marker) current = item.el;
  }
  const nextMode = current?.dataset.shot || 'hero';
  const nextStation = nextMode === 'station' ? Number(current.dataset.index) : -1;
  if (nextMode === mode && nextStation === activeStation) return;
  if (mode === 'private' && nextMode !== 'private' && curtain.peek > 0) setPeek(false);
  mode = nextMode;
  activeStation = nextStation;
  body.dataset.mode = mode;
  $$('[data-rail]').forEach((el, i) => {
    el.classList.toggle('is-active', i === activeStation);
    if (i === activeStation) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  for (const [el, on] of [[$('[data-rail-private]'), mode === 'private'], [$('[data-rail-store]'), mode === 'store']]) {
    if (!el) continue;
    el.classList.toggle('is-active', on);
    if (on) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  }
  if (stationHud) {
    const showHud = (mode === 'station' && activeStation >= 0 || mode === 'store' || mode === 'private') && !body.classList.contains('past-journey');
    stationHud.classList.toggle('is-on', showHud);
    stationHud.setAttribute('aria-hidden', String(!showHud));
    if (showHud) {
      const total = ARTISTS.length + 2;
      if (mode === 'store') {
        stationHudLabel.textContent = `0${total} / 0${total} · Supplies`;
      } else if (mode === 'private') {
        stationHudLabel.textContent = `0${total - 1} / 0${total} · Private suite`;
      } else {
        const a = ARTISTS[activeStation];
        stationHudLabel.textContent = `${a.station} / 0${total} · ${a.name}`;
      }
    }
  }
}
function projectHotspot(el, hot, show) {
  if (!el) return;
  direction(hot.lon, hot.lat, look.current);
  look.projected.copy(look.current).multiplyScalar(5).project(camera);
  const x = (look.projected.x * .5 + .5) * viewWidth;
  const y = (-look.projected.y * .5 + .5) * viewHeight;
  const visible = show && !capture && !contextLost && !dialog.open && !lightbox?.open && !storeDialog?.open && !privateDialog?.open
    && !body.classList.contains('past-journey') && filmOpacity < .1
    && look.current.dot(look.forward) > .1 && x > 26 && x < viewWidth - 26 && y > 90 && y < innerHeight - 30;
  el.classList.toggle('is-on', visible);
  el.classList.toggle('is-edge', x > viewWidth - 180);
  el.tabIndex = visible ? 0 : -1;
  el.setAttribute('aria-hidden', String(!visible));
  if (visible) el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}
function updateHotspots() {
  camera.getWorldDirection(look.forward);
  ARTISTS.forEach((artist, i) => {
    projectHotspot(hotEls[i], artist.hot, mode === 'explore' || (mode === 'station' && i === activeStation));
  });
  projectHotspot(storeHotEl, STORE.hot, mode === 'explore' || mode === 'store');
  projectHotspot(privateHotEl, PRIVATE.hot, mode === 'private' && curtain.value > .72);
}
function updateFilm(dt) {
  if (!filmReady || !filmTrigger) return;
  const p = filmTrigger.progress;
  filmOpacity = capture ? 0 : Math.min(remap(p, 0, .08), 1 - remap(p, .92, 1));
  film.style.opacity = String(filmOpacity);
  $('.film-copy').style.opacity = String(Math.min(remap(p, .1, .2), 1 - remap(p, .35, .45)));
  const target = remap(p, .08, .92) * (film.duration - .04);
  if (!film.seeking && Math.abs(film.currentTime - target) > .025) {
    film.currentTime += (target - film.currentTime) * damping(12, dt);
  }
}
function tick(time, deltaTime) {
  if (document.hidden) return;
  const dt = Math.min(deltaTime / 1000 || 1 / 60, .1);
  updateMode();
  const scrollMax = document.documentElement.scrollHeight - innerHeight;
  $('#scrollProgress').style.transform = `scaleX(${scrollMax > 0 ? clamp(scrollY / scrollMax, 0, 1) : 0})`;
  updateFilm(dt);
  if (!renderer || !textureA || contextLost) return;
  const target = capture || targetShot();
  const k = capture || reduced || filmOpacity >= .99 ? 1 : damping(7, dt);
  for (const key of Object.keys(cam)) cam[key] += (target[key] - cam[key]) * k;
  if (!dragging && mode !== 'explore') {
    drag.targetLon *= 1 - damping(5, dt);
    drag.targetLat *= 1 - damping(5, dt);
  }
  drag.lon += (drag.targetLon - drag.lon) * (reduced ? 1 : damping(10, dt));
  drag.lat += (drag.targetLat - drag.lat) * (reduced ? 1 : damping(10, dt));
  const sway = !capture && !reduced && mode === 'hero' ? 1 - filmOpacity : 0;
  const fov = cam.fov + (capture ? 0 : intro.fov);
  const lon = cam.lon + (capture ? 0 : drag.lon) + sway * (Math.sin(time / 4) * 1.5 + (mobile() ? 0 : pointer.x * 1.5));
  const lat = clamp(cam.lat + (capture ? 0 : drag.lat) - sway * pointer.y,
    Math.max(-45, -78 + fov / 2), Math.min(47, 87 - fov / 2));
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(direction(lon, lat, look.current));
  camera.updateMatrixWorld();
  const u = material.uniforms;
  u.uTime.value = capture || reduced ? 0 : time;
  u.uAmbient.value = cam.ambient;
  u.uSpotSize.value = cam.spotSize;
  u.uDark.value = themeAnim.dark;
  syncVeil(themeAnim.dark);
  const curtainGoal = capture ? capture.curtain ?? 0 : curtainTarget();
  const curtainPrev = curtain.value;
  curtain.value += (curtainGoal - curtain.value) * (capture || reduced ? 1 : damping(4.5, dt));
  if (Math.abs(curtainGoal - curtain.value) < 1e-4) curtain.value = curtainGoal;
  // The hem trails the leading edge while the curtain moves, then settles.
  const swing = capture || reduced ? 0 : clamp((curtain.value - curtainPrev) / dt * .09, -.12, .12);
  curtain.lag += (swing - curtain.lag) * damping(6, dt);
  u.uCurtain.value = curtain.value;
  u.uCurtainLag.value = curtain.lag;
  if (lightReady && u.uMood.value < 1) u.uMood.value = capture || reduced ? 1 : Math.min(1, u.uMood.value + dt / 1.8);
  if (texturePatch && patchMix < 1) patchMix = capture || reduced ? 1 : Math.min(1, patchMix + dt * 3);
  u.uPatchMix.value = mobile() && texturePatch ? patchMix : 0;
  direction(cam.spotLon, cam.spotLat, u.uSpot.value);
  if (textureMix < 1) {
    textureMix = Math.min(1, textureMix + dt);
    u.uMix.value = textureMix;
    if (textureMix === 1) {
      const previous = textureA;
      textureA = textureB;
      textureB = null;
      u.uTexA.value = textureA;
      u.uTexB.value = textureA;
      u.uBiasA.value = u.uBiasB.value;
      u.uMix.value = 0;
      disposeTexture(previous);
    }
  }
  dust.visible = !capture && !reduced && themeAnim.dark > 0.05;
  dust.rotation.y = time * .006;
  dust.material.opacity = (mode === 'station' ? .3 : .45) * themeAnim.dark;
  updateHotspots();
  const journeyVisible = $('#journey').getBoundingClientRect().bottom > 0;
  const cta = $('#book').getBoundingClientRect();
  if (capture || ((journeyVisible || (cta.top < innerHeight && cta.bottom > 0)) && filmOpacity < .99)) {
    renderer.render(scene, camera);
  }
}

async function boot() {
  body.classList.add('is-loading');
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const initialHash = location.hash;
  const filmTask = setupFilm();
  try {
    initScene();
    textureA = await loadTexture(PANORAMA.preview, true);
    material.uniforms.uTexA.value = textureA;
    material.uniforms.uTexB.value = textureA;
    material.uniforms.uTexLight.value = textureA;
    material.uniforms.uLightMap.value = textureA;
    material.uniforms.uPatch.value = textureA;
    material.uniforms.uPatchLight.value = textureA;
    quality = '2k';
    if (mobile()) void loadMobilePatch();
    if (theme === 'light') void loadLightAssets(true);
  } catch (error) { fallback(error); }
  const filmDecision = await Promise.race([
    filmTask,
    new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
  ]);
  if (filmDecision === null) {
    filmTask.then((available) => { if (available) registerFilmChapter(); });
  }
  setupScroll();
  if (filmReady) registerFilmChapter();
  body.dataset.mode = mode;
  gsap.ticker.add(tick);
  $('#loaderBar').style.transform = 'scaleX(1)';
  body.classList.remove('is-loading');
  body.classList.add('is-ready');
  if (!reduced && !initialHash) {
    gsap.to(intro, { fov: 0, duration: 2.2, ease: 'expo.out' });
    gsap.from('.hero__title span', { y: 55, opacity: 0, stagger: .1, duration: 1.1, ease: 'expo.out' });
    gsap.from('.hero .kicker, .hero__sub, .hero__cta', { y: 20, opacity: 0, stagger: .08, duration: .8, delay: .2 });
  } else intro.fov = 0;
  if (initialHash) navigate(initialHash, true);
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  if (textureA) void upgradeTexture();
  void setupAudio();
  if (import.meta.env.DEV) {
    window.__studio = {
      shot(name) {
        const found = typeof name === 'string'
          ? (shots[name]?.() || shots.station(ARTISTS.findIndex((a) => a.id === name)))
          : { ...shots.explore(), ...name };
        capture = { ...found, curtain: name === 'private' ? 1 : (found.curtain ?? 0) };
        body.classList.add('is-capture');
        return capture;
      },
      release() { capture = null; body.classList.remove('is-capture'); },
      get quality() { return quality; },
      setTheme(next, immediate = true) { return setTheme(next, immediate); },
      setDarkProgress(v) { gsap.killTweensOf(themeAnim); themeAnim.dark = clamp(Number(v), 0, 1); },
      get state() { return { mode, activeStation, cam: { ...cam }, drag: { ...drag }, filmReady, filmOpacity, contextLost, patchLoaded: Boolean(texturePatch), theme, lightReady, darkProgress: themeAnim.dark, curtain: curtain.value }; },
      loseContext() { renderer?.forceContextLoss(); },
      restoreContext() { renderer?.forceContextRestore(); },
    };
  }
}
boot().catch((error) => {
  fallback(error);
  body.classList.remove('is-loading', 'is-enhanced');
  body.classList.add('is-ready');
});
addEventListener('pagehide', (e) => {
  sound?.pause();
  if (!e.persisted && filmObjectURL) URL.revokeObjectURL(filmObjectURL);
});
