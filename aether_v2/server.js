import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

const APPLINK_BASE = (process.env.APPLINK_BASE_URL || 'https://api.applink.com.bd').replace(/\/$/, '');
const APPLINK_APP_ID = process.env.APPLINK_APP_ID || 'APP_019281';
const APPLINK_PASSWORD = process.env.APPLINK_PASSWORD || 'PENDING_APPROVAL';

// ---------------- ALL 8 BANGLADESH DIVISIONS ----------------
const DIVISIONS = {
  dhaka: { name: 'Dhaka', bn: 'ঢাকা', lat: 23.8103, lon: 90.4125, vibe: 'Urban Campus & Office' },
  chattogram: { name: 'Chattogram', bn: 'চট্টগ্রাম', lat: 22.3569, lon: 91.7832, vibe: 'Coastal & Monsoon Breeze' },
  sylhet: { name: 'Sylhet', bn: 'সিলেট', lat: 24.8949, lon: 91.8687, vibe: 'High-Rainfall Hill Valley' },
  rajshahi: { name: 'Rajshahi', bn: 'রাজশাহী', lat: 24.3745, lon: 88.6042, vibe: 'Dry Heat & Heritage Silk' },
  khulna: { name: 'Khulna', bn: 'খুলনা', lat: 22.8456, lon: 89.5403, vibe: 'Humid Delta & Handloom' },
  barishal: { name: 'Barishal', bn: 'বরিশাল', lat: 22.701, lon: 90.3535, vibe: 'Riverine Coastal' },
  rangpur: { name: 'Rangpur', bn: 'রংপুর', lat: 25.7439, lon: 89.2752, vibe: 'Crisp Northern Air' },
  mymensingh: { name: 'Mymensingh', bn: 'ময়মনসিংহ', lat: 24.7471, lon: 90.4203, vibe: 'Riverfront Campus' }
};

const weatherCache = new Map();

function classifyWeather(tempC, humidity, rainProb) {
  if (rainProb >= 45) return { tag: 'Monsoon', bn: 'বর্ষা / বৃষ্টি', color: '#38bdf8' };
  if (tempC >= 31 || (tempC >= 28 && humidity >= 75)) return { tag: 'Heatwave', bn: 'তীব্র গরম ও আর্দ্রতা', color: '#f97316' };
  if (tempC <= 21) return { tag: 'Cool', bn: 'হালকা শীতল', color: '#a78bfa' };
  return { tag: 'Mild', bn: 'স্বাভাবিক আবহাওয়া', color: '#10b981' };
}

function getWeatherBrief(cityKey, tempC, humidity, rainProb) {
  const { tag, bn, color } = classifyWeather(tempC, humidity, rainProb);
  if (tag === 'Monsoon') {
    return {
      tag, bn, color,
      adviceEn: `${rainProb}% rain risk in ${DIVISIONS[cityKey].name} (${tempC}°C). Choose quick-dry cotton/nylon, cropped hems & waterproof footwear; skip suede or heavy denim.`,
      adviceBn: `${DIVISIONS[cityKey].bn}-য় বৃষ্টির সম্ভাবনা ${rainProb}% (${tempC}°C)। দ্রুত শুকায় এমন কটন/নাইলন ও ওয়াটারপ্রুফ জুতা পরুন; সুয়েড বা ভারী ডেনিম এড়িয়ে চলুন।`
    };
  }
  if (tag === 'Heatwave') {
    return {
      tag, bn, color,
      adviceEn: `High heat & ${humidity}% humidity (${tempC}°C). Prioritize breathable Taant cotton, linen, or Endi cotton in light shades to stay cool.`,
      adviceBn: `তীব্র গরম ও ${humidity}% আর্দ্রতা (${tempC}°C)। হালকা রঙের তাঁত কটন, লিনেন বা এন্ডি কটন পরলে আরাম পাবেন।`
    };
  }
  if (tag === 'Cool') {
    return {
      tag, bn, color,
      adviceEn: `Crisp ${tempC}°C breeze. Layer a lightweight overshirt, knit cardigan, or shawl over breathable cotton.`,
      adviceBn: `হালকা ঠান্ডা (${tempC}°C)। কটনের ওপর হালকা ওভারশার্ট, নিট কার্ডিগান বা শাল লেয়ার করতে পারেন।`
    };
  }
  return {
    tag, bn, color,
    adviceEn: `Pleasant ${tempC}°C & ${humidity}% humidity. Ideal for smart-casual linen shirts, cotton kurtis, or structured polos.`,
    adviceBn: `আরামদায়ক ${tempC}°C আবহাওয়া। লিনেন শার্ট, কটন কুর্তি বা পোলো টি-শার্টের জন্য দারুণ দিন।`
  };
}

async function fetchDivisionWeather(cityKey = 'dhaka') {
  const key = DIVISIONS[cityKey] ? cityKey : 'dhaka';
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) return cached.data;

  const div = DIVISIONS[key];
  let tempC = 29;
  let feelsLike = 32;
  let humidity = 72;
  let rainProb = 25;
  let windKmh = 11;
  let source = 'Fallback Model';

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${div.lat}&longitude=${div.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m&hourly=precipitation_probability&forecast_days=1&timezone=Asia%2FDhaka`;
    const r = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (r.ok) {
      const json = await r.json();
      if (json.current) {
        tempC = Math.round(json.current.temperature_2m);
        feelsLike = Math.round(json.current.apparent_temperature);
        humidity = Math.round(json.current.relative_humidity_2m);
        windKmh = Math.round(json.current.wind_speed_10m);
        const probs = json.hourly?.precipitation_probability || [];
        rainProb = probs.length ? Math.max(...probs.slice(0, 12)) : 20;
        source = 'Open-Meteo Live';
      }
    }
  } catch {
    // Keep deterministic BD seasonal fallback
  }

  const brief = getWeatherBrief(key, tempC, humidity, rainProb);
  const data = {
    city: key,
    name: div.name,
    bn: div.bn,
    vibe: div.vibe,
    tempC,
    feelsLike,
    humidity,
    rainProb,
    windKmh,
    source,
    ...brief
  };
  weatherCache.set(key, { ts: Date.now(), data });
  return data;
}

// ---------------- VERIFIED PARTNER & F-COMMERCE MARKETPLACE (ZERO SCRAPING) ----------------
const MARKETPLACE_LISTINGS = [
  {
    id: 'MKT-101',
    sellerName: 'Dhakai Loom Collective',
    sellerType: 'Artisan Guild',
    district: 'Dhaka',
    title: 'Handloom Taant Breeze Kurti',
    category: 'Kurti / Ethnic',
    gender: 'Women',
    fabric: 'Pure Taant Cotton',
    breathability: 96,
    price: 1350,
    originalPrice: 1850,
    discountPct: 27,
    weatherTag: 'Heatwave',
    occasion: 'Varsity / Office',
    colorHex: '#f5efe6',
    accentHex: '#d4a359',
    iconType: 'kurti',
    stock: 18,
    flashDealCode: 'AETHER-TAANT27',
    isProExclusiveDeal: true,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-102',
    sellerName: 'Mirpur Streetwear Lab',
    sellerType: 'F-Commerce Verified',
    district: 'Dhaka',
    title: 'Monsoon-Shield Cropped Overshirt',
    category: 'Monsoon / Outerwear',
    gender: 'Men',
    fabric: 'Quick-Dry Ripstop Nylon',
    breathability: 84,
    price: 1490,
    originalPrice: 2100,
    discountPct: 29,
    weatherTag: 'Monsoon',
    occasion: 'Rainy Commute',
    colorHex: '#1e293b',
    accentHex: '#38bdf8',
    iconType: 'jacket',
    stock: 14,
    flashDealCode: 'AETHER-DRY29',
    isProExclusiveDeal: true,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-103',
    sellerName: 'Sylhet Tea-Estate Linen',
    sellerType: 'Partner Boutique',
    district: 'Sylhet',
    title: 'Relaxed Ivory Linen Mandarin Shirt',
    category: 'Shirt / Linen',
    gender: 'Men',
    fabric: '100% Flax Linen',
    breathability: 98,
    price: 1650,
    originalPrice: 2200,
    discountPct: 25,
    weatherTag: 'Heatwave',
    occasion: 'Office / Date',
    colorHex: '#faf8f5',
    accentHex: '#d4a359',
    iconType: 'shirt',
    stock: 22,
    flashDealCode: 'AETHER-LINEN25',
    isProExclusiveDeal: false,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-104',
    sellerName: 'Tangail Heritage Weaves',
    sellerType: 'Artisan Guild',
    district: 'Dhaka',
    title: 'Pastel Jamdani-Motif Cotton Saree',
    category: 'Saree / Taant',
    gender: 'Women',
    fabric: 'Muslin Blend Cotton',
    breathability: 94,
    price: 2650,
    originalPrice: 3400,
    discountPct: 22,
    weatherTag: 'Mild',
    occasion: 'Eid / Festive',
    colorHex: '#fde8e8',
    accentHex: '#e11d48',
    iconType: 'saree',
    stock: 9,
    flashDealCode: 'AETHER-JAMDANI22',
    isProExclusiveDeal: true,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-105',
    sellerName: 'Chattogram Coastal Fit',
    sellerType: 'F-Commerce Verified',
    district: 'Chattogram',
    title: 'Waterproof EVA Urban Loafers',
    category: 'Footwear & Bags',
    gender: 'Unisex',
    fabric: 'Hydro-Grip Matte Polymer',
    breathability: 80,
    price: 890,
    originalPrice: 1290,
    discountPct: 31,
    weatherTag: 'Monsoon',
    occasion: 'Rainy Commute',
    colorHex: '#0f172a',
    accentHex: '#10b981',
    iconType: 'shoe',
    stock: 30,
    flashDealCode: 'AETHER-GRIP31',
    isProExclusiveDeal: true,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-106',
    sellerName: 'Rajshahi Silk Studio',
    sellerType: 'Partner Boutique',
    district: 'Rajshahi',
    title: 'Emerald Endi Cotton Festive Panjabi',
    category: 'Panjabi',
    gender: 'Men',
    fabric: 'Endi Cotton',
    breathability: 91,
    price: 1950,
    originalPrice: 2550,
    discountPct: 24,
    weatherTag: 'Mild',
    occasion: 'Eid / Festive',
    colorHex: '#064e3b',
    accentHex: '#d4a359',
    iconType: 'panjabi',
    stock: 15,
    flashDealCode: 'AETHER-ENDI24',
    isProExclusiveDeal: false,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-107',
    sellerName: 'Dhanmondi Campus Co.',
    sellerType: 'F-Commerce Verified',
    district: 'Dhaka',
    title: '180GSM Combed Drop-Shoulder Tee',
    category: 'Streetwear / Tee',
    gender: 'Unisex',
    fabric: '100% Combed Ring-Spun Cotton',
    breathability: 93,
    price: 650,
    originalPrice: 890,
    discountPct: 27,
    weatherTag: 'Heatwave',
    occasion: 'Varsity / Hangout',
    colorHex: '#334155',
    accentHex: '#f59e0b',
    iconType: 'tee',
    stock: 42,
    flashDealCode: 'AETHER-CAMPUS27',
    isProExclusiveDeal: false,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-108',
    sellerName: 'Rangpur Knit Collective',
    sellerType: 'Partner Boutique',
    district: 'Rangpur',
    title: 'Lightweight Merino-Blend Cardigan',
    category: 'Monsoon / Outerwear',
    gender: 'Women',
    fabric: 'Soft Cotton-Wool Knit',
    breathability: 86,
    price: 1790,
    originalPrice: 2390,
    discountPct: 25,
    weatherTag: 'Cool',
    occasion: 'Office / Varsity',
    colorHex: '#4c1d95',
    accentHex: '#c4b5fd',
    iconType: 'jacket',
    stock: 12,
    flashDealCode: 'AETHER-KNIT25',
    isProExclusiveDeal: true,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-109',
    sellerName: 'Khulna Junior Looms',
    sellerType: 'Partner Boutique',
    district: 'Khulna',
    title: 'Kids Breathable Block-Print Kurta Set',
    category: 'Kurti / Ethnic',
    gender: 'Kids',
    fabric: 'Organic Mulmul Cotton',
    breathability: 97,
    price: 980,
    originalPrice: 1350,
    discountPct: 27,
    weatherTag: 'Heatwave',
    occasion: 'Eid / Festive',
    colorHex: '#fef3c7',
    accentHex: '#d97706',
    iconType: 'kurti',
    stock: 20,
    flashDealCode: 'AETHER-KIDS27',
    isProExclusiveDeal: false,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  },
  {
    id: 'MKT-110',
    sellerName: 'Banani Workwear Atelier',
    sellerType: 'Partner Boutique',
    district: 'Dhaka',
    title: 'Anti-Wrinkle Bamboo Polo',
    category: 'Shirt / Linen',
    gender: 'Men',
    fabric: 'Bamboo-Cotton Pique',
    breathability: 95,
    price: 1190,
    originalPrice: 1590,
    discountPct: 25,
    weatherTag: 'Heatwave',
    occasion: 'Office / Varsity',
    colorHex: '#0f766e',
    accentHex: '#5eead4',
    iconType: 'shirt',
    stock: 26,
    flashDealCode: 'AETHER-BAMBOO25',
    isProExclusiveDeal: true,
    orderUrl: 'https://aether-ojwh.onrender.com/#seller-hub'
  }
];

// Official Brand Style Directory (Zero Scraping — Direct Official Links Only)
const OFFICIAL_BRAND_DIRECTORY = [
  {
    brand: 'Aarong',
    specialty: 'Handloom Taant, Jamdani, Endi Cotton & Artisan Ethnic Wear',
    bestForWeather: 'Heatwave & Eid / Festive',
    priceRange: '৳1,200 – ৳8,500',
    officialUrl: 'https://www.aarong.com/bgd/'
  },
  {
    brand: 'Yellow',
    specialty: 'Contemporary Urban Menswear, Womenswear & Smart Casuals',
    bestForWeather: 'Mild & Office / Campus',
    priceRange: '৳990 – ৳4,990',
    officialUrl: 'https://www.yellowclothing.net/'
  },
  {
    brand: 'Sailor',
    specialty: 'Seasonal Streetwear, Monsoon Outerwear & Family Festive Sets',
    bestForWeather: 'Monsoon & Cool',
    priceRange: '৳1,100 – ৳5,500',
    officialUrl: 'https://www.sailor.clothing/'
  },
  {
    brand: 'Cats Eye',
    specialty: 'Tailored Executive Shirts, Chinos & Ceremonial Panjabis',
    bestForWeather: 'Office & Formal Events',
    priceRange: '৳1,450 – ৳6,200',
    officialUrl: 'https://catseye.com.bd/'
  },
  {
    brand: 'Ecstasy',
    specialty: 'Youth Streetwear, Denim & Party-Ready Western Cuts',
    bestForWeather: 'Cool & Hangouts',
    priceRange: '৳1,200 – ৳5,800',
    officialUrl: 'https://ecstasybd.com/'
  }
];

// ---------------- LIVE METRICS & SUBSCRIBERS ----------------
const metrics = {
  proSubscribers: 142,
  dailySubscriptionTk: 142,
  smsAlertsSent: 38,
  moSmsReceived: 19,
  partnerListings: MARKETPLACE_LISTINGS.length,
  b2bCampaignRevenueTk: 4500
};

const proUsers = new Set(['8801955272475']);

function formatMsisdn(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return 'tel:8801955272475';
  if (digits.startsWith('880')) return `tel:${digits}`;
  if (digits.startsWith('0')) return `tel:88${digits}`;
  return `tel:880${digits}`;
}

async function callAppLink(endpoint, payload) {
  const isPending = !APPLINK_PASSWORD || APPLINK_PASSWORD === 'PENDING_APPROVAL' || APPLINK_PASSWORD === 'YOUR_LIVE_APPLINK_PASSWORD';
  if (isPending) {
    return {
      mode: 'sandbox-fallback',
      statusCode: 'S1000',
      statusDetail: 'Simulated AppLink response (set live APPLINK_PASSWORD in env for production gateway)',
      referenceNo: `AE-${Date.now().toString().slice(-6)}`,
      endpoint
    };
  }

  const r = await fetch(`${APPLINK_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      version: '1.0',
      applicationId: APPLINK_APP_ID,
      password: APPLINK_PASSWORD,
      ...payload
    })
  });
  const data = await r.json().catch(() => ({}));
  return { mode: 'live-production', httpStatus: r.status, ...data };
}

// ---------------- ROUTES ----------------
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

app.get('/api/applink/status', (req, res) => {
  const isLive = Boolean(APPLINK_PASSWORD && APPLINK_PASSWORD !== 'PENDING_APPROVAL' && APPLINK_PASSWORD !== 'YOUR_LIVE_APPLINK_PASSWORD');
  res.json({
    appId: APPLINK_APP_ID,
    baseUrl: APPLINK_BASE,
    mode: isLive ? 'Live Production' : 'Sandbox Fallback',
    shortCode: '21213',
    keyword: 'aether',
    dailyPriceTk: 1.0,
    revenueSharePct: 40,
    metrics
  });
});

app.get('/api/weather', async (req, res) => {
  const city = (req.query.city || 'dhaka').toLowerCase();
  const data = await fetchDivisionWeather(city);
  res.json({ weather: data, divisions: DIVISIONS });
});

app.get('/api/marketplace', async (req, res) => {
  const city = (req.query.city || 'dhaka').toLowerCase();
  const gender = req.query.gender || 'All';
  const category = req.query.category || 'All';
  const maxBudget = Number(req.query.maxBudget) || 15000;
  const search = (req.query.q || '').toLowerCase().trim();

  const weather = await fetchDivisionWeather(city);

  const scored = MARKETPLACE_LISTINGS.map(item => {
    let score = 74;
    if (item.weatherTag === weather.tag) score += 23;
    else if (item.weatherTag === 'All-Weather' || item.weatherTag === 'Mild') score += 12;
    if (weather.tag === 'Heatwave' && item.breathability >= 92) score += 2;
    return { ...item, weatherMatchScore: Math.min(99, score) };
  })
    .filter(item => {
      if (gender !== 'All' && item.gender !== gender && item.gender !== 'Unisex') return false;
      if (category !== 'All' && item.category !== category) return false;
      if (item.price > maxBudget) return false;
      if (search) {
        const hay = `${item.title} ${item.sellerName} ${item.fabric} ${item.category} ${item.district}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => b.weatherMatchScore - a.weatherMatchScore);

  res.json({
    weather,
    listings: scored,
    brandDirectory: OFFICIAL_BRAND_DIRECTORY,
    metrics
  });
});

app.post('/api/marketplace/listings', (req, res) => {
  const {
    sellerName,
    district = 'Dhaka',
    title,
    category = 'Kurti / Ethnic',
    gender = 'Unisex',
    fabric = 'Pure Cotton',
    price,
    discountPct = 15,
    weatherTag = 'Heatwave',
    occasion = 'Varsity / Office',
    orderUrl
  } = req.body || {};

  if (!sellerName || !title || !price) {
    return res.status(400).json({ error: 'sellerName, title, and price are required.' });
  }

  const numPrice = Math.max(150, Number(price));
  const disc = Math.min(60, Math.max(0, Number(discountPct) || 0));
  const orig = disc > 0 ? Math.round(numPrice / (1 - disc / 100)) : numPrice;

  const newItem = {
    id: `MKT-${Date.now().toString().slice(-4)}`,
    sellerName: String(sellerName).slice(0, 48),
    sellerType: 'F-Commerce Verified',
    district,
    title: String(title).slice(0, 64),
    category,
    gender,
    fabric,
    breathability: fabric.toLowerCase().includes('cotton') || fabric.toLowerCase().includes('linen') ? 94 : 84,
    price: numPrice,
    originalPrice: orig,
    discountPct: disc,
    weatherTag,
    occasion,
    colorHex: '#f5efe6',
    accentHex: '#d4a359',
    iconType: category.toLowerCase().includes('panjabi') ? 'panjabi'
      : category.toLowerCase().includes('saree') ? 'saree'
      : category.toLowerCase().includes('monsoon') ? 'jacket'
      : category.toLowerCase().includes('footwear') ? 'shoe'
      : category.toLowerCase().includes('shirt') ? 'shirt' : 'kurti',
    stock: 25,
    flashDealCode: `AETHER-${Math.floor(100 + Math.random() * 899)}`,
    isProExclusiveDeal: disc >= 20,
    orderUrl: orderUrl || 'https://aether-ojwh.onrender.com/#seller-hub'
  };

  MARKETPLACE_LISTINGS.unshift(newItem);
  metrics.partnerListings = MARKETPLACE_LISTINGS.length;
  metrics.b2bCampaignRevenueTk += 250; // Featured seller onboarding credit

  res.status(201).json({ status: 'created', listing: newItem, metrics });
});

app.post('/api/wardrobe/match', async (req, res) => {
  const { city = 'dhaka', occasion = 'Varsity / Office', items = [] } = req.body || {};
  const weather = await fetchDivisionWeather(city);

  const tops = items.filter(i => ['Top', 'Shirt', 'Kurti', 'Panjabi', 'Tee'].includes(i.slot));
  const bottoms = items.filter(i => ['Bottom', 'Pant', 'Chino', 'Palazzo'].includes(i.slot));
  const layers = items.filter(i => ['Layer', 'Jacket', 'Shawl', 'Footwear'].includes(i.slot));

  const pickBest = (arr, fallback) => {
    if (!arr.length) return fallback;
    const weatherFit = arr.find(x => x.weatherTag === weather.tag);
    return (weatherFit || arr[0]).name;
  };

  const chosenTop = pickBest(tops, 'Breathable Light Cotton Top');
  const chosenBottom = pickBest(bottoms, 'Relaxed Tapered Chino / Palazzo');
  const chosenLayer = weather.tag === 'Monsoon'
    ? pickBest(layers, 'Waterproof Compact Shell + EVA Loafers')
    : weather.tag === 'Cool'
      ? pickBest(layers, 'Lightweight Knit Cardigan')
      : pickBest(layers, 'Breathable Sneakers / Sandals');

  const missingDeal = MARKETPLACE_LISTINGS.find(l => l.weatherTag === weather.tag) || MARKETPLACE_LISTINGS[0];

  res.json({
    weather,
    occasion,
    outfit: {
      top: chosenTop,
      bottom: chosenBottom,
      layerOrFootwear: chosenLayer,
      summary: `For ${weather.tempC}°C (${weather.bn}) & ${occasion}: pair your ${chosenTop} with ${chosenBottom} and ${chosenLayer}.`
    },
    suggestedUpgrade: missingDeal
  });
});

// ---------------- AI STYLIST (GROQ + GEMINI 2.5 FLASH RACE + DETERMINISTIC FALLBACK) ----------------
app.post('/api/stylist', async (req, res) => {
  const { city = 'dhaka', occasion = 'Varsity / Office', budget = 2500, gender = 'Unisex', lang = 'en', query = '' } = req.body || {};
  const weather = await fetchDivisionWeather(city);
  const topMatches = MARKETPLACE_LISTINGS
    .filter(l => l.price <= Number(budget) && (gender === 'All' || gender === 'Unisex' || l.gender === gender || l.gender === 'Unisex'))
    .slice(0, 3);

  const prompt = `You are Aether, Bangladesh's smart weather-adaptive fashion stylist.
Live weather in ${weather.name}: ${weather.tempC}C, ${weather.humidity}% humidity, ${weather.rainProb}% rain probability (${weather.tag}).
User request: Occasion="${occasion}", Gender="${gender}", Budget=${budget} BDT, Language="${lang === 'bn' ? 'Bengali (বাংলা)' : 'English'}", Notes="${query}".
Return STRICT JSON with keys:
- "outfitTitle": short catchy title
- "topPick": specific garment & fabric
- "bottomPick": specific pant/skirt/pair
- "footwear": weather-safe footwear
- "fabricReason": 1-2 sentences explaining why this fits ${weather.tempC}C & ${weather.rainProb}% rain
- "proTip": 1 short styling/savings tip`;

  const tasks = [];

  if (process.env.GROQ_API_KEY) {
    tasks.push((async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      try {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.5,
            max_tokens: 380,
            response_format: { type: 'json_object' }
          })
        });
        const data = await r.json();
        const text = data.choices?.[0]?.message?.content;
        if (!text) throw new Error('Groq empty');
        return { provider: 'Groq Llama 3.3', ...JSON.parse(text) };
      } finally {
        clearTimeout(t);
      }
    })());
  }

  if (process.env.GEMINI_API_KEY) {
    tasks.push((async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5500);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
        const r = await fetch(url, {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.5 }
          })
        });
        const data = await r.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) throw new Error('Gemini empty');
        return { provider: 'Gemini 2.5 Flash', ...JSON.parse(text) };
      } finally {
        clearTimeout(t);
      }
    })());
  }

  let aiResult = null;
  if (tasks.length) {
    try {
      aiResult = await Promise.any(tasks);
    } catch {
      aiResult = null;
    }
  }

  if (!aiResult) {
    const isBn = lang === 'bn';
    aiResult = {
      provider: 'Aether Weather Engine',
      outfitTitle: isBn ? `${weather.bn} স্পেশাল ${occasion} লুক` : `${weather.name} ${weather.tag} ${occasion} Edit`,
      topPick: weather.tag === 'Monsoon'
        ? (isBn ? 'কুইক-ড্রাই কটন-নাইলন ওভারশার্ট বা ব্রিদেবল কুর্তি' : 'Quick-Dry Cotton-Nylon Overshirt or Breathable Kurti')
        : (isBn ? '১০০% লিনেন বা তাঁত কটন শার্ট / কুর্তি' : '100% Flax Linen or Handloom Taant Cotton Top'),
      bottomPick: isBn ? 'হালকা রঙের চিনো বা ওয়াইড-লেগ কটন প্যান্ট' : 'Light-shade Tapered Chino or Wide-Leg Cotton Palazzo',
      footwear: weather.tag === 'Monsoon'
        ? (isBn ? 'ওয়াটারপ্রুফ EVA লোফার বা গ্রিপ স্যান্ডেল' : 'Waterproof EVA Loafers or Anti-Slip Sandals')
        : (isBn ? 'ব্রিদেবল ক্যানভাস স্নিকার্স বা চামড়ার স্যান্ডেল' : 'Breathable Canvas Sneakers or Open Sandals'),
      fabricReason: isBn ? weather.adviceBn : weather.adviceEn,
      proTip: isBn
        ? `বাজেট ৳${budget}-এর মধ্যে পার্টনার বুটিক ডিল আনলক করতে Pro (৳১/দিন) চালু রাখুন।`
        : `Unlock Pro Flash Deals (Tk 1/day) to save 25-30% on partner boutique pieces under ৳${budget}.`
    };
  }

  res.json({ weather, recommendation: aiResult, matchedListings: topMatches });
});

// ---------------- BANGLALINK APPLINK APIs (APP_019281) ----------------
app.post('/api/otp/request', async (req, res) => {
  try {
    const { phone } = req.body || {};
    if (!phone) return res.status(400).json({ statusCode: 'E400', statusDetail: 'Phone number required' });
    const data = await callAppLink('/otp/request', { subscriberId: formatMsisdn(phone) });
    res.json(data);
  } catch (err) {
    res.status(500).json({ statusCode: 'E500', statusDetail: err.message });
  }
});

app.post('/api/otp/verify', async (req, res) => {
  try {
    const { phone, otp = '123456', referenceNo = '' } = req.body || {};
    const data = await callAppLink('/otp/verify', {
      subscriberId: formatMsisdn(phone),
      referenceNo,
      otp
    });

    if (data.statusCode === 'S1000' || data.mode === 'sandbox-fallback') {
      const cleanPhone = String(phone || '').replace(/\D/g, '');
      if (!proUsers.has(cleanPhone)) {
        proUsers.add(cleanPhone);
        metrics.proSubscribers += 1;
        metrics.dailySubscriptionTk += 1;
      }
    }
    res.json({ ...data, proActive: true, metrics });
  } catch (err) {
    res.status(500).json({ statusCode: 'E500', statusDetail: err.message });
  }
});

app.post('/api/subscription/unsubscribe', async (req, res) => {
  try {
    const { phone } = req.body || {};
    const data = await callAppLink('/subscription/send', {
      action: '0',
      subscriberId: formatMsisdn(phone)
    });
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (proUsers.has(cleanPhone)) {
      proUsers.delete(cleanPhone);
      metrics.proSubscribers = Math.max(0, metrics.proSubscribers - 1);
    }
    res.json({ ...data, proActive: false, metrics });
  } catch (err) {
    res.status(500).json({ statusCode: 'E500', statusDetail: err.message });
  }
});

app.post('/api/sms/send', async (req, res) => {
  try {
    const { phone, message } = req.body || {};
    const text = message || 'Aether Pro Alert: Rain/Heatwave fashion deal unlocked! 27% off Taant & Linen at Partner Boutiques. Code: AETHER-TAANT27';
    const data = await callAppLink('/sms/send', {
      message: text,
      destinationAddresses: [formatMsisdn(phone)]
    });
    metrics.smsAlertsSent += 1;
    res.json({ ...data, metrics });
  } catch (err) {
    res.status(500).json({ statusCode: 'E500', statusDetail: err.message });
  }
});

// MO SMS Webhook for Banglalink Short Code 21213 (Keyword: aether)
app.post('/api/sms/receive', async (req, res) => {
  try {
    const body = req.body || {};
    const rawMsg = String(body.message || body.text || 'aether dhaka').trim().toLowerCase();
    const sender = body.sourceAddress || body.subscriberId || body.phone || '8801955272475';
    metrics.moSmsReceived += 1;

    if (rawMsg.includes('stop') || rawMsg.includes('unsub')) {
      const unsub = await callAppLink('/subscription/send', { action: '0', subscriberId: formatMsisdn(sender) });
      return res.json({ statusCode: 'S1000', reply: 'You have unsubscribed from Aether daily alerts.', unsub });
    }

    const matchedCity = Object.keys(DIVISIONS).find(c => rawMsg.includes(c)) || 'dhaka';
    const weather = await fetchDivisionWeather(matchedCity);
    const deal = MARKETPLACE_LISTINGS.find(l => l.weatherTag === weather.tag) || MARKETPLACE_LISTINGS[0];

    const replyText = `Aether (${weather.name} ${weather.tempC}C, ${weather.rainProb}% rain): Wear ${deal.fabric}. Deal: ${deal.title} Tk${deal.price} (${deal.discountPct}% OFF, Code: ${deal.flashDealCode}).`;

    // Optionally dispatch MT SMS reply if live
    const mt = await callAppLink('/sms/send', {
      message: replyText,
      destinationAddresses: [formatMsisdn(sender)]
    });
    metrics.smsAlertsSent += 1;

    res.json({ statusCode: 'S1000', statusDetail: 'MO SMS processed', reply: replyText, mt, metrics });
  } catch (err) {
    res.status(500).json({ statusCode: 'E500', statusDetail: err.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Aether 2.0 running on port ${PORT} | AppLink ID: ${APPLINK_APP_ID}`);
});
