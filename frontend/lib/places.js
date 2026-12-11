// Demo area: SIT Tumkur and the villages around it (real coordinates).
export const PLACES = [
  { id: 'kallahalli', name: 'Kallahalli', name_kn: 'ಕಲ್ಲಹಳ್ಳಿ', lat: 13.29578, lng: 77.14246, note: 'Village', note_kn: 'ಹಳ್ಳಿ' },
  { id: 'kyatasandra', name: 'Kyatasandra', name_kn: 'ಕ್ಯಾತಸಂದ್ರ', lat: 13.31369, lng: 77.14623, note: 'Next village', note_kn: 'ಪಕ್ಕದ ಊರು' },
  { id: 'sit', name: 'SIT campus', name_kn: 'ಎಸ್‌ಐಟಿ ಕ್ಯಾಂಪಸ್', lat: 13.3285, lng: 77.1266, note: 'College', note_kn: 'ಕಾಲೇಜು' },
  { id: 'tumakuru', name: 'Tumakuru bus stand', name_kn: 'ತುಮಕೂರು ಬಸ್ ನಿಲ್ದಾಣ', lat: 13.3409, lng: 77.1018, note: 'Town', note_kn: 'ಪಟ್ಟಣ' },
];
export const HOME = PLACES[0];
export const AREA_CENTER = { lat: 13.3205, lng: 77.1245 };

export function nearestPlace(lat, lng) {
  let best = PLACES[0], bd = Infinity;
  for (const p of PLACES) {
    const d = (p.lat - lat) ** 2 + (p.lng - lng) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

export const CATEGORY = {
  kirana: { en: 'Kirana', kn: 'ಕಿರಾಣಿ', icon: 'ShoppingBasket', art: 'art:rice-sona-masoori' },
  general: { en: 'General store', kn: 'ಜನರಲ್ ಸ್ಟೋರ್', icon: 'Store', art: 'art:parle-g' },
  medical: { en: 'Medical', kn: 'ಮೆಡಿಕಲ್', icon: 'Cross', art: 'art:paracetamol-650' },
  hardware: { en: 'Hardware', kn: 'ಹಾರ್ಡ್‌ವೇರ್', icon: 'Wrench', art: 'art:pvc-elbow' },
  electrical: { en: 'Electrical', kn: 'ಎಲೆಕ್ಟ್ರಿಕಲ್', icon: 'Zap', art: 'art:led-bulb-9w' },
  agri: { en: 'Agri', kn: 'ಕೃಷಿ', icon: 'Sprout', art: 'art:urea' },
  utensils: { en: 'Vessels', kn: 'ಪಾತ್ರೆ ಅಂಗಡಿ', icon: 'CookingPot', art: 'art:bucket' },
  bakery: { en: 'Bakery', kn: 'ಬೇಕರಿ', icon: 'Croissant', art: 'art:parle-g' },
  stationery: { en: 'Stationery', kn: 'ಸ್ಟೇಷನರಿ', icon: 'PencilRuler', art: 'art:notebook' },
};

// Item groups for the customer's picture shelf, in the order a villager thinks of them.
export const ITEM_CATS = [
  { id: 'grocery', en: 'Groceries', kn: 'ದಿನಸಿ', art: 'art:rice-sona-masoori' },
  { id: 'dairy', en: 'Milk, curd', kn: 'ಹಾಲು, ಮೊಸರು', art: 'art:milk' },
  { id: 'snacks', en: 'Snacks', kn: 'ತಿಂಡಿ', art: 'art:parle-g' },
  { id: 'household', en: 'For the home', kn: 'ಮನೆಗೆ', art: 'art:bucket' },
  { id: 'utensils', en: 'Vessels, puja', kn: 'ಪಾತ್ರೆ, ಪೂಜೆ', art: 'art:bucket' },
  { id: 'personal', en: 'Soap, oil', kn: 'ಸೋಪು, ಎಣ್ಣೆ', art: 'art:bath-soap' },
  { id: 'medical', en: 'Medicines', kn: 'ಔಷಧಿ', art: 'art:paracetamol-650' },
  { id: 'agri', en: 'Farming', kn: 'ಕೃಷಿ', art: 'art:urea' },
  { id: 'hardware', en: 'Hardware', kn: 'ಹಾರ್ಡ್‌ವೇರ್', art: 'art:pvc-elbow' },
  { id: 'electrical', en: 'Electrical', kn: 'ಎಲೆಕ್ಟ್ರಿಕಲ್', art: 'art:led-bulb-9w' },
  { id: 'stationery', en: 'School things', kn: 'ಶಾಲೆ ಸಾಮಾನು', art: 'art:notebook' },
];

// Which kinds of shop normally sell an item category (used for "skip these shops" and asks).
export const ITEM_SHOPS = {
  grocery: ['kirana', 'general'], dairy: ['kirana', 'general'], snacks: ['kirana', 'general', 'bakery'], household: ['kirana', 'general', 'utensils'], utensils: ['utensils', 'general'],
  personal: ['kirana', 'general', 'medical'], medical: ['medical'], hardware: ['hardware'], electrical: ['hardware', 'electrical'],
  agri: ['agri'], stationery: ['stationery', 'general'],
};
export const sellsCategory = (shopCat, itemCat) => (ITEM_SHOPS[itemCat] || []).includes(shopCat);

export const QUICK = [
  { q: 'Sugar', en: 'Sugar', kn: 'ಸಕ್ಕರೆ', icon: 'art:sugar' },
  { q: 'Paracetamol 650 mg', en: 'Fever tablet', kn: 'ಜ್ವರದ ಮಾತ್ರೆ', icon: 'art:paracetamol-650' },
  { q: 'PVC Elbow 1/2 inch', en: 'Pipe elbow', kn: 'ಪೈಪ್ ಎಲ್ಬೋ', icon: 'art:pvc-elbow' },
  { q: 'LED Bulb 9 W', en: 'LED bulb', kn: 'ಎಲ್‌ಇಡಿ ಬಲ್ಬ್', icon: 'art:led-bulb-9w' },
  { q: 'Mosquito Coil', en: 'Mosquito coil', kn: 'ಸೊಳ್ಳೆ ಬತ್ತಿ', icon: 'art:mosquito-coil' },
  { q: 'Urea 45 kg', en: 'Urea', kn: 'ಯೂರಿಯಾ', icon: 'art:urea' },
  { q: 'ORS Sachet', en: 'ORS', kn: 'ಒಆರ್‌ಎಸ್', icon: 'art:ors' },
  { q: 'Milk', en: 'Milk', kn: 'ಹಾಲು', icon: 'art:milk' },
];
