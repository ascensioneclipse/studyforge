// Look and feel, kept in this browser. Applied before the first paint so there is no flash.
export const ACCENTS = {
  blue:   { name: 'Ink blue', light: ['#2F55C9', '#E6ECFB'], dark: ['#7D9BFF', '#22305F'] },
  violet: { name: 'Violet',   light: ['#6B3FC9', '#EEE7FB'], dark: ['#B394FF', '#30245A'] },
  green:  { name: 'Leaf',     light: ['#1E7A47', '#E1F3E8'], dark: ['#5BD08E', '#173A2B'] },
  teal:   { name: 'Teal',     light: ['#0F7C86', '#DFF3F4'], dark: ['#4FD1DB', '#123A40'] },
  orange: { name: 'Marigold', light: ['#C25A0C', '#FCEBDD'], dark: ['#FFA45C', '#41290F'] },
  pink:   { name: 'Rose',     light: ['#C22D6E', '#FBE5EF'], dark: ['#FF84B7', '#441B30'] },
};
export const SIZES = { small: 14, normal: 16, large: 18, huge: 20 };
export const FONTS = {
  hyper: { name: 'Atkinson (easy to read)', css: "'Atkinson Hyperlegible', system-ui, sans-serif" },
  system: { name: 'System', css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  serif: { name: 'Book serif', css: 'Georgia, "Iowan Old Style", "Noto Serif", serif' },
  mono: { name: 'Typewriter', css: 'ui-monospace, "Cascadia Mono", Consolas, monospace' },
};
export const DEFAULT_THEME = { mode: 'system', accent: 'blue', size: 'normal', font: 'hyper', motion: 'full', paper: 'plain', quote: true, focus: true };

export function loadTheme() {
  try { return { ...DEFAULT_THEME, ...JSON.parse(localStorage.getItem('sf_theme') || '{}') }; } catch { return { ...DEFAULT_THEME }; }
}
const media = window.matchMedia?.('(prefers-color-scheme: dark)');
export function applyTheme(t = loadTheme()) {
  const root = document.documentElement;
  const dark = t.mode === 'dark' || (t.mode === 'system' && media?.matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.motion = t.motion;
  root.dataset.paper = t.paper;
  const a = ACCENTS[t.accent] || ACCENTS.blue;
  const [pen, soft] = dark ? a.dark : a.light;
  root.style.setProperty('--pen', pen);
  root.style.setProperty('--pen-soft', soft);
  root.style.setProperty('--body', (FONTS[t.font] || FONTS.hyper).css);
  root.style.fontSize = `${SIZES[t.size] || 16}px`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#10172B' : '#F4F6F9');
}
export function saveTheme(t) {
  localStorage.setItem('sf_theme', JSON.stringify(t));
  applyTheme(t);
  window.dispatchEvent(new Event('sf-theme'));
}
media?.addEventListener?.('change', () => applyTheme());
applyTheme();
