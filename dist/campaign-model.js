import { campaignImages, normalizeCopy, normalizeDecor, normalizeDraftImage, normalizeRuns } from './campaign-content.js';
import { storefrontSettings } from './storefront-settings.js';

export const festivalThemes = {
  none: 'No decoration',
  christmas: 'Christmas',
  diwali: 'Diwali',
  holi: 'Holi',
  ganesh: 'Ganesh Chaturthi',
  gudi: 'Gudi Padwa',
  newyear: 'New Year',
  custom: 'Other festival'
};

export const festivalNameLimit = 48;
export const campaignDraftKey = 'am-fresh-campaign-draft';
export const inCampaignPreview = () => window.frameElement?.id === 'campaign-storefront';

export function readCampaignDraft() {
  try {
    const key = window.frameElement?.dataset.draftKey === 'admin' ? campaignDraftKey + '-admin' : campaignDraftKey;
    return normalizeDraft(JSON.parse(sessionStorage.getItem(key)));
  } catch {
    return null;
  }
}

function normalizeDraft(draft) {
  if (!draft || !Object.hasOwn(festivalThemes, draft.theme) ||
      typeof draft.title !== 'string' || !draft.title.trim() ||
      typeof draft.description !== 'string' || !draft.description.trim() ||
      !Number.isInteger(draft.offer?.percent) || draft.offer.percent < 0 || draft.offer.percent > 90 ||
      !Array.isArray(draft.offer.productIds)) return null;

  const festivalName = typeof draft.festivalName === 'string'
    ? draft.festivalName.trim().slice(0, festivalNameLimit) : '';
  if (draft.theme === 'custom' && !festivalName) return null;

  const titleRuns = normalizeRuns(draft.titleRuns, 60);
  const descriptionRuns = normalizeRuns(draft.descriptionRuns, 150);
  const customImage = normalizeDraftImage(draft.customImage);
  const image = (Object.hasOwn(campaignImages, draft.image) || draft.image === 'custom' && customImage)
    ? draft.image : 'auto';
  return {
    id: 'campaign-draft',
    theme: draft.theme,
    label: draft.theme === 'custom' ? festivalName : draft.theme === 'none' ? 'Seasonal offer' : festivalThemes[draft.theme],
    festivalName,
    title: draft.title.trim().slice(0, 60),
    description: draft.description.trim().slice(0, 150),
    titleRuns,
    descriptionRuns,
    titleStyle: normalizeCopy(draft.titleStyle, 'serif'),
    descriptionStyle: normalizeCopy(draft.descriptionStyle, 'sans'),
    image,
    customImage,
    decor: normalizeDecor(draft.decor),
    offer: {
      percent: draft.offer.percent,
      productIds: draft.offer.productIds.filter(id => typeof id === 'string')
    },
    isDemo: true
  };
}

export function currentCampaigns({ preview = false, now = Date.now() } = {}) {
  if (preview) {
    const draft = readCampaignDraft();
    if (draft) return [draft];
  }
  return storefrontSettings.campaigns.filter(campaign => campaign.enabled &&
    Date.parse(campaign.startsAt) <= now && now < Date.parse(campaign.endsAt));
}

export function offerPercent(campaigns, productId) {
  // First eligible campaign wins. Offers do not stack.
  const offer = campaigns.find(campaign => campaign.offer?.percent > 0 &&
    (!campaign.offer.productIds.length || campaign.offer.productIds.includes(productId)))?.offer;
  return offer?.percent ?? 0;
}

export function packPrice(product, weight, campaigns = []) {
  const regular = Math.round(product.price * weight * 100);
  const percent = offerPercent(campaigns, product.id);
  return { regular, amount: regular - Math.round(regular * percent / 100), percent };
}
