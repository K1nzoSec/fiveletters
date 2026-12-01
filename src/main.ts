import './fonts.css';
import './styles.css';
import {
  MAX_GUESSES,
  WORD_LENGTH,
  hardModeError,
  keyStates,
  scoreGuess,
  shuffledOrder,
  type Mark,
} from './game';
import { ANSWERS } from './words/answers';
import { ALLOWED } from './words/allowed';

// ---------- Words ----------
const meaningOf = new Map<string, string>(ANSWERS);
const allowed = new Set(ALLOWED.split(' '));
for (const [word] of ANSWERS) allowed.add(word);

// ---------- Saved data (per computer) ----------
interface Stats {
  played: number;
  wins: number;
  streak: number;
  best: number;
  dist: number[];
}
interface Settings {
  hard: boolean;
  meaning: boolean;
  contrast: boolean;
  dark: boolean;
}
interface Bag {
  size: number;
  order: number[];
  pos: number;
}

const KEYS = { stats: 'fl-stats', settings: 'fl-settings', bag: 'fl-bag', seenHelp: 'fl-seen-help' };

function load<T extends object>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: the game still works, it just won't remember */
  }
}

const emptyStats = (): Stats => ({ played: 0, wins: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0] });
let stats = load<Stats>(KEYS.stats, emptyStats());
const settings = load<Settings>(KEYS.settings, { hard: false, meaning: true, contrast: false, dark: false });

/** Next answer from a shuffled bag, so words don't repeat until all have been used. */
function nextAnswer(): string {
  let bag = load<Bag>(KEYS.bag, { size: 0, order: [], pos: 0 });
  if (bag.size !== ANSWERS.length || bag.pos >= bag.order.length) {
    bag = { size: ANSWERS.length, order: shuffledOrder(ANSWERS.length), pos: 0 };
  }
  const word = ANSWERS[bag.order[bag.pos]][0];
  bag.pos++;
  save(KEYS.bag, bag);
  return word;
}

// ---------- Game state ----------
type Status = 'playing' | 'won' | 'lost';
let answer = '';
let guesses: string[] = [];
let marks: Mark[][] = [];
let current = '';
let status: Status = 'playing';
let busy = false;

// ---------- Elements ----------
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const boardEl = $('#board');
const keyboardEl = $('#keyboard');
const toastsEl = $('#toasts');
const againPill = $<HTMLButtonElement>('#btn-again-pill');
const dlgHelp = $<HTMLDialogElement>('#dlg-help');
const dlgStats = $<HTMLDialogElement>('#dlg-stats');
const dlgSettings = $<HTMLDialogElement>('#dlg-settings');
const dlgEnd = $<HTMLDialogElement>('#dlg-end');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FLIP_MS = reduceMotion ? 0 : 500;
const STAGGER_MS = reduceMotion ? 0 : 260;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Board ----------
const rows: HTMLElement[] = [];
const tiles: HTMLElement[][] = [];

function buildBoard(): void {
  for (let r = 0; r < MAX_GUESSES; r++) {
    const row = document.createElement('div');
    row.className = 'row';
    row.setAttribute('role', 'row');
    const rowTiles: HTMLElement[] = [];
    for (let c = 0; c < WORD_LENGTH; c++) {
      const tile = document.createElement('div');
      tile.className = 'tile';
      tile.setAttribute('role', 'gridcell');
      row.appendChild(tile);
      rowTiles.push(tile);
    }
    boardEl.appendChild(row);
    rows.push(row);
    tiles.push(rowTiles);
  }
}

function clearBoard(): void {
  for (const rowTiles of tiles) {
    for (const t of rowTiles) {
      t.textContent = '';
      delete t.dataset.state;
      t.className = 'tile';
      t.style.animationDelay = '';
    }
  }
}

function restartAnimation(el: HTMLElement, cls: string): void {
  el.classList.remove(cls);
  void el.offsetWidth; // reflow so the animation plays again
  el.classList.add(cls);
}

// ---------- Keyboard ----------
const BACKSPACE_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>';
const keyEls = new Map<string, HTMLButtonElement>();

function buildKeyboard(): void {
  const layout = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'];
  layout.forEach((line, i) => {
    const row = document.createElement('div');
    row.className = 'key-row' + (i === 1 ? ' mid' : '');
    for (const ch of line) {
      const key = document.createElement('button');
      key.type = 'button';
      key.className = 'key';
      key.tabIndex = -1;
      if (ch === '+') {
        key.classList.add('wide');
        key.textContent = 'Enter';
        key.dataset.key = 'Enter';
      } else if (ch === '-') {
        key.classList.add('wide');
        key.innerHTML = BACKSPACE_ICON;
        key.dataset.key = 'Backspace';
        key.setAttribute('aria-label', 'Delete');
      } else {
        key.textContent = ch;
        key.dataset.key = ch;
        keyEls.set(ch, key);
      }
      row.appendChild(key);
    }
    keyboardEl.appendChild(row);
  });

  // Keep focus off the keys so Enter never "clicks" a key by accident.
  keyboardEl.addEventListener('pointerdown', (e) => e.preventDefault());
  keyboardEl.addEventListener('click', (e) => {
    const key = (e.target as HTMLElement).closest<HTMLButtonElement>('.key');
    if (key?.dataset.key) handleKey(key.dataset.key);
  });
}

function paintKeyboard(): void {
  const states = keyStates(guesses, marks);
  for (const [letter, el] of keyEls) {
    const s = states.get(letter);
    if (s) el.dataset.state = s;
    else delete el.dataset.state;
  }
}

// ---------- Toasts ----------
// Only one message at a time: a new one replaces the old, so repeated
// Enter presses never stack messages on top of the board.
let toastTimer = 0;
function toast(message: string, ms = 1500): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  toastsEl.replaceChildren(el);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

// ---------- Input ----------
function handleKey(key: string): void {
  if (status !== 'playing') {
    if (key === 'Enter') newGame();
    return;
  }
  if (busy) return;
  if (key === 'Enter') submit();
  else if (key === 'Backspace') removeLetter();
  else if (/^[a-z]$/i.test(key)) addLetter(key.toLowerCase());
}

function addLetter(letter: string): void {
  if (current.length >= WORD_LENGTH) return;
  const tile = tiles[guesses.length][current.length];
  current += letter;
  tile.textContent = letter;
  tile.dataset.state = 'filled';
  restartAnimation(tile, 'pop');
}

function removeLetter(): void {
  if (!current.length) return;
  current = current.slice(0, -1);
  const tile = tiles[guesses.length][current.length];
  tile.textContent = '';
  delete tile.dataset.state;
}

function reject(message: string): void {
  toast(message);
  restartAnimation(rows[guesses.length], 'shake');
}

async function submit(): Promise<void> {
  if (current.length < WORD_LENGTH) return reject('Not enough letters');
  if (!allowed.has(current)) return reject('Not in word list');
  if (settings.hard) {
    const err = hardModeError(current, guesses, marks);
    if (err) return reject(err);
  }

  busy = true;
  const word = current;
  const result = scoreGuess(word, answer);
  const r = guesses.length;
  guesses.push(word);
  marks.push(result);
  current = '';
  updateHardModeLock();

  await reveal(r, result);
  paintKeyboard();

  if (word === answer) {
    status = 'won';
    recordResult(true);
    await celebrate(r);
    finishGame();
  } else if (guesses.length === MAX_GUESSES) {
    status = 'lost';
    recordResult(false);
    await wait(300);
    finishGame();
  }
  busy = false;
}

async function reveal(r: number, result: Mark[]): Promise<void> {
  tiles[r].forEach((tile, i) => {
    setTimeout(() => {
      restartAnimation(tile, 'flip');
      // swap color at the halfway point, when the tile is edge-on
      setTimeout(() => (tile.dataset.state = result[i]), FLIP_MS / 2);
    }, i * STAGGER_MS);
  });
  await wait((WORD_LENGTH - 1) * STAGGER_MS + FLIP_MS);
}

async function celebrate(r: number): Promise<void> {
  if (reduceMotion) return;
  tiles[r].forEach((tile, i) => {
    tile.style.animationDelay = `${i * 90}ms`;
    restartAnimation(tile, 'win');
  });
  await wait(4 * 90 + 600 + 250);
}

// ---------- Results ----------
const PRAISE = ['Wow, first try!', 'Amazing!', 'Great job!', 'Nice work!', 'Well done!', 'Just in time!'];

function recordResult(won: boolean): void {
  stats.played++;
  if (won) {
    stats.wins++;
    stats.streak++;
    stats.best = Math.max(stats.best, stats.streak);
    stats.dist[guesses.length - 1]++;
  } else {
    stats.streak = 0;
  }
  save(KEYS.stats, stats);
}

function finishGame(): void {
  $('#end-title').textContent = status === 'won' ? PRAISE[guesses.length - 1] : 'Nice try!';
  $('#end-sub').textContent =
    status === 'won'
      ? `You got it in ${guesses.length} ${guesses.length === 1 ? 'guess' : 'guesses'}.`
      : 'Better luck with the next word.';
  $('#end-word').textContent = answer;
  $('#end-meaning').textContent = settings.meaning ? (meaningOf.get(answer) ?? '') : '';
  renderStats(status === 'won' ? guesses.length - 1 : -1);
  againPill.hidden = false;
  dlgEnd.showModal();
}

function renderStats(highlight = -1): void {
  const winPct = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  const items: [number, string][] = [
    [stats.played, 'Played'],
    [winPct, 'Win %'],
    [stats.streak, 'Streak'],
    [stats.best, 'Best streak'],
  ];
  const max = Math.max(1, ...stats.dist);

  document.querySelectorAll<HTMLElement>('[data-stats]').forEach((el) => {
    el.innerHTML = items
      .map(([n, label]) => `<div class="stat"><span class="stat-num">${n}</span><span class="stat-label">${label}</span></div>`)
      .join('');
  });
  document.querySelectorAll<HTMLElement>('[data-dist]').forEach((el) => {
    el.innerHTML = stats.dist
      .map((n, i) => {
        const width = Math.max(8, Math.round((n / max) * 100));
        const now = i === highlight ? ' now' : '';
        return `<div class="dist-row"><span>${i + 1}</span><span class="dist-bar${now}" style="width:${width}%">${n}</span></div>`;
      })
      .join('');
  });
}

// ---------- New game ----------
function newGame(): void {
  if (dlgEnd.open) dlgEnd.close();
  answer = nextAnswer();
  guesses = [];
  marks = [];
  current = '';
  status = 'playing';
  busy = false;
  clearBoard();
  paintKeyboard();
  againPill.hidden = true;
  updateHardModeLock();
}

// ---------- Settings ----------
const setHard = $<HTMLInputElement>('#set-hard');
const setMeaning = $<HTMLInputElement>('#set-meaning');
const setContrast = $<HTMLInputElement>('#set-contrast');
const setDark = $<HTMLInputElement>('#set-dark');
const hardDesc = $('#hard-desc');
const fullscreenBtn = $<HTMLButtonElement>('#btn-fullscreen');

function applySettings(): void {
  document.documentElement.dataset.theme = settings.dark ? 'dark' : 'light';
  document.documentElement.dataset.contrast = settings.contrast ? 'on' : 'off';
  setHard.checked = settings.hard;
  setMeaning.checked = settings.meaning;
  setContrast.checked = settings.contrast;
  setDark.checked = settings.dark;
  save(KEYS.settings, settings);
}

/** Hard mode can only change before the first guess of a game. */
function updateHardModeLock(): void {
  const locked = status === 'playing' && guesses.length > 0;
  setHard.disabled = locked;
  hardDesc.textContent = locked ? 'You can change this when a new game starts.' : 'You must use the hints you find.';
  hardDesc.classList.toggle('warn', locked);
}

setHard.addEventListener('change', () => {
  settings.hard = setHard.checked;
  applySettings();
});
setMeaning.addEventListener('change', () => {
  settings.meaning = setMeaning.checked;
  applySettings();
});
setContrast.addEventListener('change', () => {
  settings.contrast = setContrast.checked;
  applySettings();
});
setDark.addEventListener('change', () => {
  settings.dark = setDark.checked;
  applySettings();
});

function toggleFullscreen(): void {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
}
fullscreenBtn.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  fullscreenBtn.textContent = document.fullscreenElement ? 'Turn off' : 'Turn on';
});

// ---------- Dialogs ----------
function openDialog(dlg: HTMLDialogElement): void {
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
  dlg.showModal();
}

for (const dlg of [dlgHelp, dlgStats, dlgSettings, dlgEnd]) {
  dlg.addEventListener('click', (e) => {
    // click on the dim area outside the card closes it
    if (e.target === dlg) dlg.close();
    if ((e.target as HTMLElement).closest('[data-close]')) dlg.close();
  });
  // give focus back to the page so typing works right away
  dlg.addEventListener('close', () => (document.activeElement as HTMLElement | null)?.blur());
}

$('#btn-help').addEventListener('click', () => openDialog(dlgHelp));
$('#btn-settings').addEventListener('click', () => openDialog(dlgSettings));
$('#btn-stats').addEventListener('click', () => {
  renderStats();
  resetArmed = false;
  resetBtn.textContent = 'Reset stats';
  resetBtn.classList.remove('danger');
  openDialog(dlgStats);
});
$('#btn-again').addEventListener('click', newGame);
againPill.addEventListener('click', newGame);
dlgHelp.addEventListener('close', () => save(KEYS.seenHelp, { seen: true }));

// Reset needs two clicks so it isn't pressed by mistake.
const resetBtn = $<HTMLButtonElement>('#btn-reset');
let resetArmed = false;
resetBtn.addEventListener('click', () => {
  if (!resetArmed) {
    resetArmed = true;
    resetBtn.textContent = 'Click again to reset';
    resetBtn.classList.add('danger');
    return;
  }
  stats = emptyStats();
  save(KEYS.stats, stats);
  renderStats();
  resetArmed = false;
  resetBtn.textContent = 'Stats cleared';
  resetBtn.classList.remove('danger');
});

// Example tiles in "How to play"
document.querySelectorAll<HTMLElement>('.mini-row').forEach((row) => {
  const word = row.dataset.word ?? '';
  const code = row.dataset.marks ?? '';
  const map: Record<string, string> = { c: 'correct', p: 'present', a: 'absent' };
  [...word].forEach((ch, i) => {
    const t = document.createElement('div');
    t.className = 'tile';
    t.textContent = ch;
    t.dataset.state = map[code[i]] ?? 'filled';
    row.appendChild(t);
  });
});

// ---------- Physical keyboard ----------
document.addEventListener('keydown', (e) => {
  if (e.key === 'F11') {
    e.preventDefault();
    toggleFullscreen();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return; // dialogs handle their own keys
  if (e.key === 'Enter' || e.key === 'Backspace' || /^[a-zA-Z]$/.test(e.key)) {
    e.preventDefault();
    handleKey(e.key);
  }
});

// ---------- Start ----------
buildBoard();
buildKeyboard();
applySettings();
newGame();
if (!load(KEYS.seenHelp, { seen: false }).seen) dlgHelp.showModal();

// Test helper, only in development builds.
if (import.meta.env.DEV) {
  (window as unknown as { __fl: object }).__fl = { answer: () => answer };
}
