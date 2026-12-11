// Hand-painted style illustrations: products and shopfronts.
// Flat shapes, ink outlines, palette colours. No emoji anywhere.

const INK = '#1F2A5C';
const S = { stroke: INK, strokeWidth: 2.4, strokeLinejoin: 'round', strokeLinecap: 'round' };

const ART = {
  sack: (
    <>
      <path d="M20 18c-6 8-9 20-7 32 1 5 5 8 10 8h18c5 0 9-3 10-8 2-12-1-24-7-32z" fill="#EADBB8" {...S} />
      <path d="M22 18c3-4 17-4 20 0" fill="none" {...S} />
      <path d="M24 12l4 6M40 12l-4 6" {...S} fill="none" />
      <rect x="22" y="32" width="20" height="13" rx="2" fill="#FFFBF2" {...S} />
      <path d="M26 38.5h12" {...S} />
    </>
  ),
  biscuit: (
    <>
      <rect x="12" y="16" width="40" height="34" rx="4" fill="#F2C230" {...S} />
      <rect x="12" y="22" width="40" height="8" fill="#C2272D" stroke="none" />
      <circle cx="24" cy="40" r="5" fill="#C98A3A" {...S} />
      <circle cx="38" cy="40" r="5" fill="#C98A3A" {...S} />
    </>
  ),
  tea: (
    <>
      <path d="M20 12h24l3 42H17z" fill="#2F7D4F" {...S} />
      <path d="M32 26c-6 4-6 12 0 16 6-4 6-12 0-16z" fill="#D5EBDC" {...S} />
      <path d="M32 30v10" {...S} />
    </>
  ),
  dal: (
    <>
      <path d="M10 32h44c0 12-10 20-22 20S10 44 10 32z" fill="#C98A3A" {...S} />
      <path d="M14 32c2-6 10-9 18-9s16 3 18 9" fill="#F2C230" {...S} />
      {[18, 24, 30, 36, 42, 27, 33, 21, 39].map((x, i) => (
        <circle key={i} cx={x + 2} cy={i < 5 ? 29 : 25} r="1.6" fill={INK} />
      ))}
    </>
  ),
  milk: (
    <>
      <path d="M18 14h28l4 8v30a4 4 0 01-4 4H18a4 4 0 01-4-4V22z" fill="#DDEBFA" {...S} />
      <path d="M14 22h36" {...S} />
      <path d="M32 30c-5 7-6 10-6 12a6 6 0 0012 0c0-2-1-5-6-12z" fill="#FFFFFF" {...S} />
    </>
  ),
  coil: (
    <>
      <path d="M32 32m-20 0a20 20 0 1 0 40 0a20 20 0 1 0-40 0" fill="#D5EBDC" {...S} />
      <path d="M32 32c0-3 4-3 4 0s-3 7-8 7-9-4-9-9 6-12 13-12 13 6 13 13-7 15-16 15" fill="none" stroke="#2F7D4F" strokeWidth="3.2" strokeLinecap="round" />
    </>
  ),
  elbow: (
    <>
      <path d="M14 18h22a14 14 0 0114 14v18H36V34a2 2 0 00-2-2H14z" fill="#ECEBE3" {...S} />
      <rect x="10" y="16" width="8" height="18" rx="2" fill="#D6D4C8" {...S} />
      <rect x="34" y="46" width="18" height="8" rx="2" fill="#D6D4C8" {...S} />
    </>
  ),
  pipe: (
    <>
      <path d="M12 44L44 12l8 8-32 32z" fill="#ECEBE3" {...S} />
      <ellipse cx="48" cy="16" rx="3" ry="5.7" transform="rotate(45 48 16)" fill="#FFFBF2" {...S} />
      <path d="M22 40l20-20" stroke="#8A90B0" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  wire: (
    <>
      <ellipse cx="32" cy="34" rx="20" ry="16" fill="none" stroke="#C2272D" strokeWidth="5" />
      <ellipse cx="32" cy="34" rx="13" ry="10" fill="none" stroke="#C2272D" strokeWidth="5" />
      <ellipse cx="32" cy="34" rx="20" ry="16" fill="none" {...S} strokeWidth="1.4" />
      <path d="M50 26l8-8" stroke="#C2272D" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  tape: (
    <>
      <ellipse cx="32" cy="40" rx="20" ry="8" fill="#2B2B2B" {...S} />
      <path d="M12 30v10M52 30v10" {...S} />
      <ellipse cx="32" cy="30" rx="20" ry="8" fill="#3A3A3A" {...S} />
      <ellipse cx="32" cy="30" rx="9" ry="3.6" fill="#F6EFE1" {...S} />
    </>
  ),
  tablet: (
    <>
      <rect x="10" y="18" width="44" height="28" rx="5" fill="#E7E9F3" {...S} />
      {[20, 32, 44].map((x) => (
        <g key={x}>
          <circle cx={x} cy="27" r="4.2" fill="#FFFFFF" {...S} strokeWidth="1.8" />
          <circle cx={x} cy="38" r="4.2" fill="#FFFFFF" {...S} strokeWidth="1.8" />
        </g>
      ))}
    </>
  ),
  fertiliser: (
    <>
      <path d="M16 12h32l2 40a4 4 0 01-4 4H18a4 4 0 01-4-4z" fill="#FFFFFF" {...S} />
      <rect x="15" y="30" width="34" height="9" fill="#2F7D4F" stroke="none" />
      <path d="M32 16c-5 3-5 9 0 11 5-2 5-8 0-11z" fill="#2F7D4F" {...S} strokeWidth="1.8" />
      <path d="M16 30h33M16 39h33" {...S} strokeWidth="1.6" />
    </>
  ),
};

export function ItemArt({ art, size = 48, className = '' }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">
      {ART[art] || ART.sack}
    </svg>
  );
}

const SHOP_COLORS = {
  kirana: { a: '#C2272D', b: '#F2C230', sign: '#F2C230' },
  medical: { a: '#2F7D4F', b: '#FFFFFF', sign: '#D5EBDC' },
  hardware: { a: '#1F2A5C', b: '#E9A912', sign: '#FBE7A8' },
  agri: { a: '#2F7D4F', b: '#F2C230', sign: '#FBE7A8' },
};

// Returned as a string so the same art can be used inside map markers.
export function shopfrontSVG(category = 'kirana', size = 44) {
  const c = SHOP_COLORS[category] || SHOP_COLORS.kirana;
  const stripes = [0, 1, 2, 3, 4, 5]
    .map((i) => `<path d="M${8 + i * 8} 22 l8 0 l-1 8 a3.5 3.5 0 0 1 -7 0z" fill="${i % 2 ? c.b : c.a}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`)
    .join('');
  const mark =
    category === 'medical'
      ? `<path d="M30 9h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#C2272D"/>`
      : category === 'hardware'
      ? `<circle cx="32" cy="15" r="4.5" fill="none" stroke="${INK}" stroke-width="2.2"/><path d="M35 18l6 6" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`
      : category === 'agri'
      ? `<path d="M32 9c-5 3-5 9 0 11 5-2 5-8 0-11z" fill="#2F7D4F"/>`
      : `<circle cx="27" cy="15" r="2.6" fill="${INK}"/><circle cx="32" cy="15" r="2.6" fill="#C2272D"/><circle cx="37" cy="15" r="2.6" fill="${INK}"/>`;
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="10" y="26" width="44" height="30" rx="2" fill="#FFFBF2" stroke="${INK}" stroke-width="2.2"/>
  <rect x="6" y="6" width="52" height="16" rx="3" fill="${c.sign}" stroke="${INK}" stroke-width="2.2"/>
  ${mark}
  ${stripes}
  <rect x="26" y="38" width="12" height="18" fill="${INK}"/>
  <rect x="14" y="38" width="8" height="8" fill="#FBE7A8" stroke="${INK}" stroke-width="1.6"/>
  <rect x="42" y="38" width="8" height="8" fill="#FBE7A8" stroke="${INK}" stroke-width="1.6"/>
</svg>`;
}

export function ShopFront({ category, size = 44, className = '' }) {
  return <span className={className} style={{ display: 'inline-flex', lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: shopfrontSVG(category, size) }} />;
}
