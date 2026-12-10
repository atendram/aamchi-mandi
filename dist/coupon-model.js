const demoCoupon = { code: 'MANDI10', percent: 10, minimumPaise: 19_900, maxDiscountPaise: 10_000 };

export const couponPreview = Object.freeze(demoCoupon);
export const normalizeCoupon = value => typeof value === 'string' ? value.trim().toUpperCase() : '';

export function couponQuote(value, merchandisePaise) {
  const code = normalizeCoupon(value);
  if (!code) return { code, discountPaise: 0, status: 'empty' };
  if (code !== demoCoupon.code) return { code, discountPaise: 0, status: 'unknown' };
  if (merchandisePaise < demoCoupon.minimumPaise) {
    return {
      code, discountPaise: 0, status: 'minimum',
      remainingPaise: demoCoupon.minimumPaise - merchandisePaise
    };
  }
  return {
    code, status: 'applied',
    discountPaise: Math.min(demoCoupon.maxDiscountPaise, Math.round(merchandisePaise * demoCoupon.percent / 100))
  };
}
