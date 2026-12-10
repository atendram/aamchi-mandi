export const campaignFonts = { serif: 'Fraunces', sans: 'DM Sans' };
export const campaignColors = {
  default: 'Brand default',
  forest: 'Forest green',
  leaf: 'Leaf green',
  cranberry: 'Cranberry',
  terracotta: 'Terracotta',
  plum: 'Plum'
};

export const campaignImages = {
  christmas: {
    label: 'Christmas tokri',
    src: './assets/christmas-tokri.webp',
    alt: 'A Christmas tokri tied with a red ribbon beside a glowing candle',
    width: 1000, height: 667
  },
  diwali: {
    label: 'Diwali tokri and diyas',
    src: './assets/diwali-tokri.webp',
    alt: 'A fresh produce tokri with glowing diyas and marigold flowers',
    width: 1000, height: 667
  },
  stall: {
    label: 'Neighbourhood mandi',
    src: './assets/mandi-stall.webp',
    alt: 'Painted neighbourhood produce shop with a woven tokri',
    width: 1536, height: 1024
  },
  harvest: {
    label: 'Mango harvest',
    src: './assets/harvest-illustration.webp',
    alt: 'A mango tree and a tokri of fresh vegetables',
    width: 1536, height: 1024
  }
};

export function bannerImage(theme, selection = 'auto', custom) {
  if (selection === 'custom' && custom) return custom;
  if (Object.hasOwn(campaignImages, selection)) return campaignImages[selection];
  return campaignImages[Object.hasOwn(campaignImages, theme) ? theme : 'stall'];
}

export const defaultDecor = { banner: true, rangoli: true, pages: 'sections', motion: 'hover' };

export function normalizeDecor(decor) {
  return {
    banner: decor?.banner !== false,
    rangoli: decor?.rangoli !== false,
    pages: ['off', 'footer', 'sections'].includes(decor?.pages) ? decor.pages : defaultDecor.pages,
    motion: ['static', 'hover', 'glow', 'sway'].includes(decor?.motion) ? decor.motion : defaultDecor.motion
  };
}

export function normalizeCopy(style, fallbackFont) {
  return {
    font: Object.hasOwn(campaignFonts, style?.font) ? style.font : fallbackFont,
    color: Object.hasOwn(campaignColors, style?.color) ? style.color : 'default'
  };
}

// Keep formatting as text runs. User-supplied HTML never reaches the storefront.
export function normalizeRuns(runs, limit) {
  if (!Array.isArray(runs)) return [];
  const result = [];
  let remaining = limit;
  for (const run of runs) {
    if (typeof run?.text !== 'string' || !run.text) continue;
    const text = run.text.replace(/[\r\n]+/g, ' ').slice(0, remaining);
    result.push({ text, bold: run.bold === true, italic: run.italic === true });
    remaining -= text.length;
    if (remaining === 0) break;
  }
  return result;
}

export function copyMarkup(runs, plain, escape) {
  if (!runs?.length) return escape(plain);
  return runs.map(({ text, bold, italic }) => {
    const value = italic ? `<em>${escape(text)}</em>` : escape(text);
    return bold ? `<strong>${value}</strong>` : value;
  }).join('');
}

export const maxDraftImageLength = 650_000;

export function normalizeDraftImage(image) {
  if (!image || typeof image.src !== 'string' || image.src.length > maxDraftImageLength ||
      !/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(image.src) ||
      typeof image.alt !== 'string' || !image.alt.trim() ||
      !Number.isInteger(image.width) || image.width <= 0 || image.width > 1000 ||
      !Number.isInteger(image.height) || image.height <= 0 || image.height > 1000) return null;
  return { src: image.src, alt: image.alt.trim().slice(0, 150), width: image.width, height: image.height };
}
