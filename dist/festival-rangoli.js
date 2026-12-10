const centre = 180;
const petals = 10;
const segment = 2 * Math.PI / petals;

function radial(motif, offset = 0) {
  return Array.from({ length: petals }, (_, index) => `
    <g transform="rotate(${offset + index * 360 / petals} ${centre} ${centre})">${motif}</g>`).join('');
}

function scallops(tip, valley, offset = 0) {
  const point = (angle, radius) => [
    (centre + Math.sin(angle) * radius).toFixed(2),
    (centre - Math.cos(angle) * radius).toFixed(2)
  ].join(' ');
  const controlRadius = 2 * tip - valley * Math.cos(segment / 2);
  const curves = Array.from({ length: petals }, (_, index) => {
    const start = offset + index * segment;
    return `Q${point(start + segment / 2, controlRadius)} ${point(start + segment, valley)}`;
  });
  return `M${point(offset, valley)}${curves.join('')}Z`;
}

function mandala(prefix) {
  const goldBand = scallops(107, 83, -segment / 2);
  const hatch = Array.from({ length: 31 }, (_, index) => {
    const x = 26 + index * 9;
    return `M${x} 62l-78 240`;
  }).join('');
  const crown = radial(`
    <path d="M180 113C150 104 131 79 135 48Q154 52 180 19Q206 52 225 48C229 79 210 104 180 113Z"
      fill="var(--rangoli-mid)" stroke-width="1.98"/>
    <path d="M180 106C154 98 141 79 143 56Q161 57 180 30Q199 57 217 56C219 79 206 98 180 106Z"
      fill="url(#${prefix}-teal)" stroke-width="1.44"/>
    <path d="M180 98Q156 88 151 63Q166 62 180 41Q194 62 209 63Q204 88 180 98Z"
      fill="none" stroke="var(--rangoli-mid)" stroke-opacity=".6" stroke-width="0.72"/>
    <path d="M180 20q-5-7 0-13q5 6 0 13Zm-38 31q-10 1-10-6q7-3 10 6Zm76 0q10 1 10-6q-7-3-10 6Z"
      fill="var(--rangoli-mid)" stroke-width="1.08"/>`);
  const cyanLeaves = radial(`
    <path d="M180 123C156 112 138 90 139 66C153 67 169 49 180 36C191 49 207 67 221 66C222 90 204 112 180 123Z"
      fill="url(#${prefix}-cyan)" stroke-width="2.16"/>
    <path d="M180 118Q179 94 180 61" fill="none" stroke="var(--rangoli-mid)" stroke-opacity=".52" stroke-width="0.69"/>
    <path d="M158 72Q168 68 178 55" fill="none" stroke="white" stroke-opacity=".58" stroke-width="1.14"/>
    <circle cx="191" cy="80" r="3.6" fill="var(--rangoli-mid)" stroke="none"/>`, 18);
  const goldPetals = radial(`
    <path d="M180 146C159 145 149 130 151 117Q162 117 180 94Q198 117 209 117C211 130 201 145 180 146Z"
      fill="var(--rangoli-mid)" stroke-width="1.32"/>
    <path d="M180 140C166 140 158 128 159 121Q171 120 180 104Q189 120 201 121C202 128 194 140 180 140Z"
      fill="url(#${prefix}-gold)" stroke-width="0.99"/>
    <path d="M180 138V110m0 24-9-10m9 10 9-10" fill="none" stroke-width="0.75"/>`);
  const centrePetals = radial(`
    <path d="M180 172q-12-7-13-15l13-12 13 12q-1 8-13 15Z" fill="var(--rangoli-mid)" stroke-width="0.99"/>
    <path d="M180 166v-16" stroke-width="0.75"/>`, 18);

  return `<svg viewBox="0 0 360 360" stroke="var(--rangoli-ink)" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${prefix}-teal" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="var(--rangoli-mid)"/><stop offset="1" stop-color="var(--rangoli-shade)"/>
      </linearGradient>
      <linearGradient id="${prefix}-cyan" x1="0" y1="0" x2=".75" y2="1">
        <stop stop-color="var(--rangoli-paper)"/><stop offset=".62" stop-color="var(--rangoli-mid)"/>
        <stop offset="1" stop-color="var(--rangoli-mid)"/>
      </linearGradient>
      <linearGradient id="${prefix}-plum" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="var(--rangoli-paper)"/><stop offset="1" stop-color="var(--rangoli-shade)"/>
      </linearGradient>
      <linearGradient id="${prefix}-gold" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="var(--rangoli-paper)"/><stop offset="1" stop-color="var(--rangoli-mid)"/>
      </linearGradient>
      <clipPath id="${prefix}-gold-band"><path d="${goldBand}"/></clipPath>
    </defs>
    <g class="rangoli-turn rangoli-outer">
      ${crown}${cyanLeaves}
      <path d="${scallops(131, 104)}" fill="var(--rangoli-mid)" stroke-width="2.40"/>
      <path d="${scallops(125, 100)}" fill="url(#${prefix}-plum)" stroke-width="1.44"/>
      <path d="${scallops(115, 86, -segment / 2)}" fill="var(--rangoli-mid)" stroke-width="1.68"/>
      <path d="${goldBand}" fill="url(#${prefix}-gold)" stroke-width="1.50"/>
      <path d="${hatch}" clip-path="url(#${prefix}-gold-band)" stroke-width="0.87" opacity=".66"/>
    </g>
    <g class="rangoli-turn rangoli-inner">
      <path d="${scallops(83, 67, -segment / 2)}" fill="var(--rangoli-mid)" stroke-width="1.80"/>
      ${goldPetals}
      <path d="${scallops(58, 48)}" fill="var(--rangoli-mid)" stroke-width="1.80"/>
      <path d="${scallops(52, 41, -segment / 2)}" fill="url(#${prefix}-plum)" stroke-width="1.29"/>
      <path d="${scallops(43, 33)}" fill="var(--rangoli-mid)" stroke-width="1.14"/>
      ${centrePetals}
      <circle cx="180" cy="180" r="19" fill="url(#${prefix}-gold)" stroke-width="1.32"/>
      <circle cx="180" cy="180" r="14.5" fill="none" stroke="var(--rangoli-ink)" stroke-width="0.60"
        stroke-dasharray="1 3" opacity=".65"/>
      <circle cx="180" cy="180" r="5.5" fill="var(--rangoli-mid)" stroke-width="0.75"/>
    </g>
  </svg>`;
}

export function backgroundRangoli(motion, slideIndex) {
  return `<div class="festival-rangoli" data-decoration-motion="${motion}" aria-hidden="true">
    <span class="rangoli-motif rangoli-top-right">${mandala(`mandala-${slideIndex}-right`)}</span>
    <span class="rangoli-motif rangoli-bottom-left">${mandala(`mandala-${slideIndex}-left`)}</span>
  </div>`;
}
