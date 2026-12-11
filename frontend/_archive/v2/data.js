// Demo data for the LastDukan prototype.
// Village and town names and positions are real (OpenStreetMap, around SIT Tumakuru).
// The shops, their stock and landmarks are DEMO data: replace them with real shops
// that agree to take part.

export const SIT = { lat: 13.3285, lng: 77.1266, kn: 'ಸಿದ್ಧಗಂಗಾ ತಾಂತ್ರಿಕ ಸಂಸ್ಥೆ', en: 'SIT Tumakuru' };

// The customer lives in Kallahalli. Next village on the highway: Kyatasandra. District town: Tumakuru.
export const HOME = { lat: 13.29578, lng: 77.14246, kn: 'ಕಲ್ಲಹಳ್ಳಿ', en: 'Kallahalli' };

export const RINGS = [
  { id: 1, kn: 'ನಿಮ್ಮ ಊರು', en: 'Your village', placeKn: 'ಕಲ್ಲಹಳ್ಳಿ', placeEn: 'Kallahalli', radiusKm: 1.0, center: { lat: 13.29578, lng: 77.14246 } },
  { id: 2, kn: 'ಪಕ್ಕದ ಊರು', en: 'Next village', placeKn: 'ಕ್ಯಾತಸಂದ್ರ', placeEn: 'Kyatasandra', radiusKm: 2.9, center: { lat: 13.31369, lng: 77.14623 } },
  { id: 3, kn: 'ತುಮಕೂರು ಪೇಟೆ', en: 'Tumakuru town', placeKn: 'ತುಮಕೂರು', placeEn: 'Tumakuru', radiusKm: 7.6, center: { lat: 13.34008, lng: 77.10062 } },
];

// category: kirana | medical | hardware | agri
export const SHOPS = [
  { id: 'ramu', ring: 1, category: 'kirana', kn: 'ರಾಮು ಕಿರಾಣಿ ಅಂಗಡಿ', en: 'Ramu Kirana Store', owner: 'ರಾಮು', landmarkKn: 'ಬಸ್ ನಿಲ್ದಾಣದ ಹತ್ತಿರ', landmarkEn: 'Near the bus stop', lat: 13.29622, lng: 77.14301, phone: '90000 00001', showPrice: true },
  { id: 'lakshmi', ring: 1, category: 'kirana', kn: 'ಲಕ್ಷ್ಮಿ ಸ್ಟೋರ್ಸ್', en: 'Lakshmi Stores', owner: 'ಲಕ್ಷ್ಮಮ್ಮ', landmarkKn: 'ಆಂಜನೇಯ ದೇವಸ್ಥಾನದ ಎದುರು', landmarkEn: 'Opposite the Anjaneya temple', lat: 13.29512, lng: 77.14188, phone: '90000 00002', showPrice: false },
  { id: 'ganesh', ring: 2, category: 'hardware', kn: 'ಶ್ರೀ ಗಣೇಶ ಹಾರ್ಡ್‌ವೇರ್', en: 'Sri Ganesh Hardware', owner: 'ಮಂಜುನಾಥ್', landmarkKn: 'ಹೆದ್ದಾರಿ ಸರ್ಕಲ್ ಹತ್ತಿರ', landmarkEn: 'Near the highway circle', lat: 13.31452, lng: 77.14531, phone: '90000 00003', showPrice: true },
  { id: 'annapoorna', ring: 2, category: 'medical', kn: 'ಅನ್ನಪೂರ್ಣ ಮೆಡಿಕಲ್ಸ್', en: 'Annapoorna Medicals', owner: 'ಸುರೇಶ್', landmarkKn: 'ಕ್ಯಾತಸಂದ್ರ ಬಸ್ ನಿಲ್ದಾಣ', landmarkEn: 'Kyatasandra bus stop', lat: 13.31318, lng: 77.14702, phone: '90000 00004', showPrice: false },
  { id: 'basava', ring: 2, category: 'agri', kn: 'ಬಸವ ಆಗ್ರೋ ಸೆಂಟರ್', en: 'Basava Agro Centre', owner: 'ಬಸವರಾಜು', landmarkKn: 'ಹಾಲಿನ ಡೈರಿ ಎದುರು', landmarkEn: 'Opposite the milk dairy', lat: 13.31220, lng: 77.14810, phone: '90000 00005', showPrice: false },
  { id: 'mandipet', ring: 3, category: 'hardware', kn: 'ಮಂಡಿಪೇಟೆ ಹಾರ್ಡ್‌ವೇರ್', en: 'Mandipet Hardware', owner: 'ಇಮ್ರಾನ್', landmarkKn: 'ಮಂಡಿಪೇಟೆ ಮುಖ್ಯ ರಸ್ತೆ', landmarkEn: 'Mandipet main road', lat: 13.34180, lng: 77.10040, phone: '90000 00006', showPrice: false },
  { id: 'janata', ring: 3, category: 'medical', kn: 'ಜನತಾ ಮೆಡಿಕಲ್ಸ್', en: 'Janata Medicals', owner: 'ರೇಖಾ', landmarkKn: 'ಬಸ್ ನಿಲ್ದಾಣದ ಎದುರು', landmarkEn: 'Opposite the bus stand', lat: 13.33990, lng: 77.10220, phone: '90000 00007', showPrice: false },
  { id: 'raitha', ring: 3, category: 'agri', kn: 'ರೈತ ಮಿತ್ರ ಗೊಬ್ಬರ ಅಂಗಡಿ', en: 'Raitha Mitra Fertilisers', owner: 'ಗಂಗಾಧರ್', landmarkKn: 'ಎಪಿಎಂಸಿ ಯಾರ್ಡ್ ಹತ್ತಿರ', landmarkEn: 'Near the APMC yard', lat: 13.33850, lng: 77.10400, phone: '90000 00008', showPrice: false },
];

// art: key for ItemArt illustrations
export const ITEMS = [
  { id: 'sugar', kn: 'ಸಕ್ಕರೆ', en: 'Sugar', unit: 'kg', art: 'sack', category: 'kirana', price: 44, words: ['ಸಕ್ಕರೆ', 'sakkare', 'sakre', 'sugar', 'cheeni', 'chini', 'शक्कर', 'चीनी'] },
  { id: 'parleg', kn: 'ಪಾರ್ಲೆ-ಜಿ', en: 'Parle-G', unit: 'pkt', art: 'biscuit', category: 'kirana', price: 10, words: ['ಪಾರ್ಲೆ', 'parle', 'parle g', 'parleg', 'biscuit', 'ಬಿಸ್ಕತ್', 'ಬಿಸ್ಕೆಟ್'] },
  { id: 'tea', kn: 'ಟೀ ಪುಡಿ', en: 'Tea powder', unit: 'g', art: 'tea', category: 'kirana', price: 0.5, words: ['ಟೀ ಪುಡಿ', 'ಟೀ', 'tea pudi', 'tea powder', 'tea', 'chai', 'chaha'] },
  { id: 'dal', kn: 'ತೊಗರಿ ಬೇಳೆ', en: 'Toor dal', unit: 'kg', art: 'dal', category: 'kirana', price: 150, words: ['ತೊಗರಿ ಬೇಳೆ', 'ಬೇಳೆ', 'togari bele', 'togari', 'bele', 'toor dal', 'dal', 'daal'] },
  { id: 'milk', kn: 'ಹಾಲು', en: 'Milk', unit: 'pkt', art: 'milk', category: 'kirana', price: 26, words: ['ಹಾಲು', 'haalu', 'halu', 'milk', 'nandini'] },
  { id: 'coil', kn: 'ಸೊಳ್ಳೆ ಬತ್ತಿ', en: 'Mosquito coil', unit: 'box', art: 'coil', category: 'kirana', price: 35, words: ['ಸೊಳ್ಳೆ ಬತ್ತಿ', 'ಸೊಳ್ಳೆ', 'solle batti', 'solle', 'mosquito coil', 'mosquito', 'coil', 'good knight'] },
  { id: 'elbow', kn: '1 ಇಂಚು ಪೈಪ್ ಎಲ್ಬೋ', en: '1 inch PVC elbow', unit: 'pc', art: 'elbow', category: 'hardware', price: 18, words: ['ಎಲ್ಬೋ', 'ಎಲ್ಬೊ', 'elbow', 'pvc elbow', 'pipe elbow', 'bend', 'ಬೆಂಡ್'] },
  { id: 'pipe', kn: '1 ಇಂಚು ಪಿವಿಸಿ ಪೈಪ್', en: '1 inch PVC pipe', unit: 'ft', art: 'pipe', category: 'hardware', price: 22, words: ['ಪೈಪ್', 'pipe', 'pvc pipe', 'pvc'] },
  { id: 'wire', kn: 'ವೈರ್ 1.5 ಎಂಎಂ', en: 'Wire 1.5 sq mm', unit: 'm', art: 'wire', category: 'hardware', price: 14, words: ['ವೈರ್', 'wire', 'current wire', 'cable', 'ಕೇಬಲ್'] },
  { id: 'tape', kn: 'ಇನ್ಸುಲೇಶನ್ ಟೇಪ್', en: 'Insulation tape', unit: 'pc', art: 'tape', category: 'hardware', price: 20, words: ['ಟೇಪ್', 'ಇನ್ಸುಲೇಶನ್', 'tape', 'insulation tape', 'insulation', 'black tape'] },
  { id: 'paracetamol', kn: 'ಜ್ವರದ ಮಾತ್ರೆ', en: 'Paracetamol 650', unit: 'strip', art: 'tablet', category: 'medical', price: 30, words: ['ಜ್ವರ', 'ಮಾತ್ರೆ', 'ಪ್ಯಾರಸಿಟಮಾಲ್', 'jwara', 'fever', 'paracetamol', 'dolo', 'crocin', 'tablet'] },
  { id: 'urea', kn: 'ಯೂರಿಯಾ ಗೊಬ್ಬರ', en: 'Urea (45 kg)', unit: 'bag', art: 'fertiliser', category: 'agri', price: 266, words: ['ಯೂರಿಯಾ', 'ಯೂರಿಯ', 'urea', 'yuriya', 'ಗೊಬ್ಬರ', 'gobbara', 'fertilizer', 'fertiliser'] },
];

// qty in item units; min = minutes since the shop's last update (photo bill or voice).
export const STOCK = {
  ramu: { sugar: { qty: 12, min: 8 }, parleg: { qty: 40, min: 8 }, tea: { qty: 2000, min: 8 }, dal: { qty: 9, min: 8 }, milk: { qty: 14, min: 8 }, coil: { qty: 0, min: 8 } },
  lakshmi: { sugar: { qty: 6, min: 95 }, parleg: { qty: 20, min: 95 }, dal: { qty: 0, min: 95 }, milk: { qty: 0, min: 95 }, coil: { qty: 0, min: 95 } },
  ganesh: { elbow: { qty: 34, min: 12 }, pipe: { qty: 180, min: 12 }, wire: { qty: 240, min: 12 }, tape: { qty: 25, min: 12 } },
  annapoorna: { paracetamol: { qty: 18, min: 30 } },
  basava: { urea: { qty: 0, min: 20 } },
  mandipet: { elbow: { qty: 400, min: 1500 }, pipe: { qty: 2000, min: 1500 }, wire: { qty: 900, min: 1500 }, tape: { qty: 120, min: 1500 } },
  janata: { paracetamol: { qty: 200, min: 45 } },
  raitha: { urea: { qty: 60, min: 25 } },
};

// The shop used in the shopkeeper demo.
export const MY_SHOP_ID = 'ramu';

// Requests that customers already sent to Ramu's area (the loop at work).
export const SEED_REQUESTS = [
  { itemId: 'coil', count: 3 },
];

export const QUICK_ITEMS = ['sugar', 'elbow', 'urea', 'paracetamol', 'coil', 'tape'];

// A handwritten chit, as the shopkeeper wrote it. Each line has its position on the
// paper (percent of the chit box) so the scan can highlight it exactly there.
export const SAMPLE_CHIT = {
  customer: 'Ravi',
  lines: [
    { text: 'Sakkare 2 kg', itemId: 'sugar', qty: 2, y: 22 },
    { text: 'Parle G — 4', itemId: 'parleg', qty: 4, y: 36 },
    { text: 'Tea pudi 250', itemId: 'tea', qty: 250, y: 50 },
    { text: 'Togari bele 1kg', itemId: 'dal', qty: 1, y: 64 },
    { text: 'Haalu 2', itemId: 'milk', qty: 2, y: 78 },
  ],
};

export const itemById = (id) => ITEMS.find((i) => i.id === id);
export const shopById = (id) => SHOPS.find((s) => s.id === id);
export const ringById = (id) => RINGS.find((r) => r.id === id);

export function km(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// How a villager would get there: walk if close, otherwise bus.
export function travel(distanceKm) {
  if (distanceKm <= 1.2) {
    const m = Math.max(2, Math.round(distanceKm * 13));
    return { mode: 'walk', minutes: m, kn: `ನಡೆದು ${m} ನಿಮಿಷ`, en: `${m} min walk` };
  }
  const m = Math.round(distanceKm * 2.6 + 8);
  return { mode: 'bus', minutes: m, kn: `ಬಸ್ಸಲ್ಲಿ ${m} ನಿಮಿಷ`, en: `${m} min by bus` };
}

export function freshness(min) {
  if (min < 60) return { level: 'high', kn: `${min} ನಿಮಿಷದ ಹಿಂದಿನ ಮಾಹಿತಿ`, en: `updated ${min} min ago` };
  if (min < 24 * 60) {
    const h = Math.round(min / 60);
    return { level: 'medium', kn: `${h} ಗಂಟೆ ಹಿಂದಿನ ಮಾಹಿತಿ`, en: `updated ${h} h ago` };
  }
  const d = Math.round(min / 1440);
  return { level: 'low', kn: `${d} ದಿನದ ಹಿಂದಿನ ಮಾಹಿತಿ – ಹೋಗುವ ಮೊದಲು ಕರೆ ಮಾಡಿ`, en: `updated ${d} day ago – call before going` };
}

export function formatQty(item, qty) {
  if (item.unit === 'g') return qty >= 1000 ? `${qty / 1000} kg` : `${qty} g`;
  return `${qty} ${item.unit}`;
}
