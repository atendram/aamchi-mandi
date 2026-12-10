// Published sample settings. The campaign designer uses a separate draft.
export const storefrontSettings = {
  support: {
    whatsappNumber: '', // Verified business number, international digits only.
    hoursLabel: ''
  },
  campaigns: [
    {
      id: 'christmas-2026',
      revision: 6,
      enabled: true,
      theme: 'christmas',
      startsAt: '2026-12-10T00:00:00+05:30',
      endsAt: '2026-12-28T00:00:00+05:30',
      label: 'Christmas at the mandi',
      title: 'A festive tokri for less.',
      description: 'Save 20% on every pack of fruit and vegetables.',
      offer: { percent: 20, productIds: [] }, // Empty list applies to all products.
      image: 'auto',
      decor: { banner: true, rangoli: true, pages: 'sections', motion: 'hover' },
      isDemo: true,
      autoPopup: false
    }
  ]
};
