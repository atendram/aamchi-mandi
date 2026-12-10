import { storefrontSettings } from './storefront-settings.js';
import { campaignDraftKey, festivalNameLimit, festivalThemes, readCampaignDraft } from './campaign-model.js';
import { bannerImage, campaignImages, maxDraftImageLength, normalizeDecor } from './campaign-content.js';
import { createCopyEditor } from './campaign-copy-editor.js';

const form = document.querySelector('#campaign-form');
const frame = document.querySelector('#campaign-storefront');
const page = document.querySelector('#builder-page');
const screen = document.querySelector('#builder-width');
const products = document.querySelector('#campaign-products');
const status = document.querySelector('#builder-status');
const { theme, festivalName, percent, scope, image, imageFile, imageAlt, bannerDecor, rangoliDecor, pagesDecor, motion } = form.elements;
const initial = readCampaignDraft() || storefrontSettings.campaigns[0];
const title = createCopyEditor(form.querySelector('[data-copy-editor="title"]'), {
  text: initial.title, runs: initial.titleRuns, style: initial.titleStyle, defaultFont: 'serif', limit: 60
});
const description = createCopyEditor(form.querySelector('[data-copy-editor="description"]'), {
  text: initial.description, runs: initial.descriptionRuns, style: initial.descriptionStyle, defaultFont: 'sans', limit: 150
});
const customFestival = document.querySelector('#custom-festival');
const artControls = document.querySelector('#custom-art');
const imagePreview = document.querySelector('.builder-image-preview');
const submit = form.querySelector('button[type="submit"]');
let customImage = initial.customImage;
let processingImage = false;

for (const [value, label] of Object.entries(festivalThemes)) theme.add(new Option(label, value));
for (const [value, art] of Object.entries(campaignImages)) image.add(new Option(art.label, value));
image.add(new Option('Upload an image…', 'custom'));

for (const item of window.MANDI.products) {
  const label = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.name = 'products';
  checkbox.value = item.id;
  checkbox.checked = initial.offer.productIds.includes(item.id);
  label.append(checkbox, ' ' + item.name);
  products.querySelector('div').append(label);
}

theme.value = initial.theme;
festivalName.value = initial.festivalName || '';
festivalName.maxLength = festivalNameLimit;
percent.value = initial.offer.percent;
scope.value = initial.offer.productIds.length ? 'selected' : 'all';
image.value = initial.image || 'auto';
imageAlt.value = customImage?.alt || '';
const decor = normalizeDecor(initial.decor);
bannerDecor.checked = decor.banner;
rangoliDecor.checked = decor.rangoli;
pagesDecor.value = decor.pages;
motion.value = decor.motion;

function updateScope() {
  products.hidden = scope.value !== 'selected' || Number(percent.value) === 0;
  scope.disabled = Number(percent.value) === 0;
}

function refreshFestival() {
  const isCustom = theme.value === 'custom';
  customFestival.hidden = !isCustom;
  festivalName.required = isCustom;
}

function refreshImage() {
  const custom = image.value === 'custom';
  artControls.hidden = !custom;
  imageAlt.required = custom;
  const art = bannerImage(theme.value, image.value, customImage);
  imagePreview.hidden = custom && !customImage;
  imagePreview.querySelector('img').src = art.src;
  imagePreview.querySelector('figcaption').textContent = custom ? 'Uploaded artwork' : art.label;
}

function showPage() {
  frame.src = './' + page.value + '.html';
}

function updatePreview({ focus = false, announce = true } = {}) {
  if (processingImage || !(focus ? form.reportValidity() : form.checkValidity())) return;
  if (theme.value === 'custom' && !festivalName.value.trim()) {
    if (announce) status.textContent = 'Enter the festival name.';
    if (focus) festivalName.focus();
    return;
  }
  const ids = products.hidden ? [] : new FormData(form).getAll('products');
  if (!products.hidden && !ids.length) {
    if (announce) status.textContent = 'Choose at least one product for the offer.';
    return;
  }
  if (image.value === 'custom' && (!customImage || !imageAlt.value.trim())) {
    if (announce) status.textContent = 'Choose an image and enter a short image description.';
    if (focus) (customImage ? imageAlt : imageFile).focus();
    return;
  }
  const headline = title.read();
  const body = description.read();
  if (!headline.text || !body.text) {
    if (announce) status.textContent = 'Enter a headline and description.';
    if (focus) (headline.text ? description : title).focus();
    return;
  }

  const draft = {
    theme: theme.value,
    festivalName: festivalName.value.trim(),
    title: headline.text,
    titleRuns: headline.runs,
    titleStyle: headline.style,
    description: body.text,
    descriptionRuns: body.runs,
    descriptionStyle: body.style,
    image: image.value,
    customImage: customImage && { ...customImage, alt: imageAlt.value.trim() || customImage.alt },
    decor: { banner: bannerDecor.checked, rangoli: rangoliDecor.checked, pages: pagesDecor.value, motion: motion.value },
    offer: { percent: Number(percent.value), productIds: ids }
  };
  try {
    sessionStorage.setItem(campaignDraftKey, JSON.stringify(draft));
    showPage();
    if (announce) status.textContent = 'Draft preview updated.';
  } catch {
    status.textContent = 'Unable to save this draft in this tab. Try a smaller image or enable session storage.';
  }
}

imageFile.addEventListener('change', async () => {
  const file = imageFile.files[0];
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    status.textContent = 'Choose a JPG, PNG or WebP image up to 8 MB.';
    imageFile.value = '';
    return;
  }
  processingImage = true;
  imageFile.disabled = true;
  submit.disabled = true;
  status.textContent = 'Preparing image…';
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let src = canvas.toDataURL('image/webp', .84);
    if (src.length > maxDraftImageLength) src = canvas.toDataURL('image/webp', .62);
    if (!src.startsWith('data:image/webp;base64,') || src.length > maxDraftImageLength) throw new Error('Image encoding');
    customImage = { src, width: canvas.width, height: canvas.height, alt: imageAlt.value.trim() };
    refreshImage();
    status.textContent = 'Image ready. Add a description and update the preview.';
  } catch {
    status.textContent = 'Could not prepare this image. Try a smaller JPG, PNG or WebP.';
  } finally {
    bitmap?.close();
    processingImage = false;
    imageFile.disabled = false;
    submit.disabled = false;
    imageFile.value = '';
  }
});

form.addEventListener('submit', event => {
  event.preventDefault();
  updateScope();
  updatePreview({ focus: true });
});
theme.addEventListener('change', () => {
  refreshFestival();
  refreshImage();
  updatePreview({ announce: false });
});
image.addEventListener('change', () => {
  refreshImage();
  updatePreview({ announce: false });
});
for (const control of [festivalName, bannerDecor, rangoliDecor, pagesDecor, motion]) {
  control.addEventListener('change', () => updatePreview({ announce: false }));
}
scope.addEventListener('change', updateScope);
percent.addEventListener('input', updateScope);
page.addEventListener('change', showPage);
screen.addEventListener('change', () => frame.classList.toggle('builder-phone', screen.value === 'phone'));
updateScope();
refreshFestival();
refreshImage();
if (readCampaignDraft()) showPage();
else {
  updatePreview({ announce: false });
  if (!frame.getAttribute('src')) showPage();
}
