// SIT Tumkur and the places around it (real coordinates). The real shops are on SIT Back Gate road.
export const PLACES = [
  { id: 'sit-back-gate', name: 'SIT Back Gate', name_kn: 'ಎಸ್‌ಐಟಿ ಹಿಂದಿನ ಗೇಟ್', lat: 13.3289, lng: 77.1207, note: 'Near you', note_kn: 'ಹತ್ತಿರ' },
  { id: 'kallahalli', name: 'Kallahalli', name_kn: 'ಕಲ್ಲಹಳ್ಳಿ', lat: 13.29578, lng: 77.14246, note: 'Village', note_kn: 'ಹಳ್ಳಿ' },
  { id: 'kyatasandra', name: 'Kyatasandra', name_kn: 'ಕ್ಯಾತಸಂದ್ರ', lat: 13.31369, lng: 77.14623, note: 'Next village', note_kn: 'ಪಕ್ಕದ ಊರು' },
  { id: 'sit', name: 'SIT campus', name_kn: 'ಎಸ್‌ಐಟಿ ಕ್ಯಾಂಪಸ್', lat: 13.3285, lng: 77.1266, note: 'College', note_kn: 'ಕಾಲೇಜು' },
  { id: 'tumakuru', name: 'Tumakuru bus stand', name_kn: 'ತುಮಕೂರು ಬಸ್ ನಿಲ್ದಾಣ', lat: 13.3409, lng: 77.1018, note: 'Town', note_kn: 'ಪಟ್ಟಣ' },
];
export const HOME = PLACES[0];
export const AREA_CENTER = { lat: 13.3289, lng: 77.1207 };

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

// Quick picks: things the real shops near SIT Back Gate actually keep (ids are the shops' catalogue items, with real photos)
export const QUICK = [
  { q: 'Parle-G Biscuits', en: 'Parle-G', kn: 'ಪಾರ್ಲೆ-ಜಿ', id: '8d66900c-9c3c-42fd-94fa-ea83709a7cec' },
  { q: 'Classmate Long Notebook', en: 'Notebook', kn: 'ನೋಟ್‌ಬುಕ್', id: '2652381a-4c2c-42fc-8ed2-c07b6b577ecf' },
  { q: 'Wipro LED Bulb', en: 'LED bulb', kn: 'LED ಬಲ್ಬ್', id: '5137b81a-4fc3-4f84-a35f-69f08e09dbe1' },
  { q: 'Dr. Morepen Digital Thermometer', en: 'Thermometer', kn: 'ಥರ್ಮಾಮೀಟರ್', id: '4ae69857-72b3-4905-85c7-a2d2644bd4d0' },
  { q: 'Egg Puff', en: 'Egg puff', kn: 'ಮೊಟ್ಟೆ ಪಫ್', id: '858f5fe6-e527-49bb-aba8-aa0a73f0f5df' },
  { q: 'Tata Salt', en: 'Salt', kn: 'ಉಪ್ಪು', id: 'ad9c8c05-778c-48d7-9d29-b7bfa8bc297b' },
];
