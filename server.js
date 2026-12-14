import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { ensureLiveFeed, paintSyntheticImages, getLiveListings, getLiveState, ingestFeed, commitIngest } from './livefeed.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '12mb' }));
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
    const timer = setTimeout(() => ctrl.abort(), 1800);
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

// ---------------- 25,200+ CROSS-BD PARTNER & BOUTIQUE CATALOG ----------------
const CATALOG_SPECS = [
  { cat: 'Saree', gender: 'Women', title: 'Dhakai Jamdani Muslin Saree', img: '/items/saree_blue.jpg', fabric: '84-Count Muslin Cotton', making: 'Artisan Jamdani Pit-Loom (14 days)', reason: 'GI-tagged hand-loomed Jamdani motif work.', breath: 96, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 4850 },
  { cat: 'Saree', gender: 'Women', title: 'Pastel Rose-Gold Jamdani Saree', img: '/items/saree.jpg', fabric: 'Muslin Blend Cotton', making: 'Handloom Zari Border Weave', reason: 'Lightweight festive drape for humid evenings.', breath: 94, weather: 'Mild', occ: 'Eid / Festive', basePrice: 2850 },
  { cat: 'Saree', gender: 'Women', title: 'Rajshahi Silk Heritage Saree', img: '/items/saree_emerald.jpg', fabric: 'Pure Rajshahi Silk', making: 'Handloom Jacquard Zari (42 hrs)', reason: 'Authentic Rajshahi mulberry silk + zari pallu.', breath: 89, weather: 'Mild', occ: 'Eid / Festive', basePrice: 5450 },
  { cat: 'Salwar Kameez', gender: 'Women', title: 'Zari-Embroidered Festive 3-Piece', img: '/items/kameez_magenta.jpg', fabric: 'Silk-Cotton Organza Blend', making: 'Hand-Guided Zari + Sequence Work', reason: 'Complete stitched 3-piece with woven zari dupatta.', breath: 91, weather: 'Mild', occ: 'Eid / Festive', basePrice: 3650 },
  { cat: 'Kurti', gender: 'Women', title: 'Handloom Taant Breeze Kurti', img: '/items/kurti.jpg', fabric: 'Pure Taant Cotton', making: 'Resham Thread Neck Embroidery', reason: 'High-airflow Taant weave for 33°C+ heat.', breath: 96, weather: 'Heatwave', occ: 'Varsity / Office', basePrice: 1450 },
  { cat: 'Kurti', gender: 'Women', title: 'Block-Print Mulmul Kurti', img: '/items/kurti_teal.jpg', fabric: 'Quick-Dry Mulmul Cotton', making: 'Traditional Wooden Block Print', reason: 'Fast-drying mulmul ideal for monsoon commutes.', breath: 97, weather: 'Monsoon', occ: 'Varsity / Office', basePrice: 1250 },
  { cat: 'Kurti', gender: 'Women', title: 'Embroidered Swiss Lawn Kurti', img: '/items/kurti_maroon.jpg', fabric: 'Combed Swiss Lawn', making: 'Multi-Head Floral Embroidery', reason: 'Soft Swiss lawn stays cool in high humidity.', breath: 95, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 2350 },
  { cat: 'Shirt', gender: 'Women', title: 'Pearl-Button Poplin Office Shirt', img: '/items/women_shirt.jpg', fabric: '80s 2-Ply Mercerized Poplin', making: 'French Seams + Pearl Buttons', reason: 'Wrinkle-resistant finish for all-day office wear.', breath: 94, weather: 'Mild', occ: 'Varsity / Office', basePrice: 1690 },
  { cat: 'Shirt', gender: 'Women', title: 'Relaxed Flax Linen Shirt', img: '/items/shirt.jpg', fabric: '100% Flax Linen', making: 'Garment-Washed Mandarin Cut', reason: 'Natural flax fibers cool skin in summer heat.', breath: 97, weather: 'Heatwave', occ: 'Varsity / Office', basePrice: 1550 },
  { cat: 'Cardigan', gender: 'Women', title: 'Merino-Blend Knit Cardigan', img: '/items/women_cardigan.jpg', fabric: 'Soft Cotton-Merino Knit', making: 'Fine-Gauge Ribbed Knit', reason: 'Featherlight warmth for mild winter & AC offices.', breath: 86, weather: 'Cool', occ: 'Varsity / Office', basePrice: 1890 },
  { cat: 'T-Shirt', gender: 'Women', title: 'Combed 180GSM Relaxed Tee', img: '/items/tee_terracotta.jpg', fabric: '180GSM Ring-Spun Cotton', making: 'Enzyme-Washed Drop Shoulder', reason: 'Breathable everyday cotton for campus & errands.', breath: 93, weather: 'Heatwave', occ: 'Date / Hangout', basePrice: 750 },
  { cat: 'Bags & Totes', gender: 'Women', title: 'Handcrafted Jute & Leather Tote', img: '/items/jute_tote.jpg', fabric: 'Braided Golden Jute + Veg-Tan Trim', making: 'Artisan Basket-Weave + Brass Rivets', reason: 'Eco-friendly BD jute craft with rain-resistant base.', breath: 95, weather: 'Mild', occ: 'Varsity / Office', basePrice: 1650 },
  { cat: 'Footwear', gender: 'Women', title: 'Hydro-Grip Monsoon Loafers', img: '/items/loafers.jpg', fabric: 'Matte Waterproof EVA', making: 'Seamless Molded Anti-Slip Sole', reason: 'Zero water absorption during sudden BD rain.', breath: 82, weather: 'Monsoon', occ: 'Rainy Commute', basePrice: 950 },
  { cat: 'Jacket', gender: 'Women', title: 'Cozy Fleece Winter Zip Hoodie', img: '/items/hoodie_charcoal.jpg', fabric: '320GSM Brushed Cotton Fleece', making: 'Double-Lined Hood + Ribbed Cuffs', reason: 'Snug winter warmth for northern & Dhaka evenings.', breath: 80, weather: 'Cool', occ: 'Date / Hangout', basePrice: 1790 },
  { cat: 'Panjabi', gender: 'Men', title: 'Signature Endi Cotton Panjabi', img: '/items/panjabi.jpg', fabric: 'Pure Endi Cotton', making: 'Hand-Guided Collar Zari Stitch', reason: 'Crisp hand-spun Endi texture with festive sheen.', breath: 92, weather: 'Mild', occ: 'Eid / Festive', basePrice: 2150 },
  { cat: 'Panjabi', gender: 'Men', title: 'Geometric Stitch Endi Panjabi', img: '/items/panjabi_ivory.jpg', fabric: 'Textured Endi Cotton', making: 'Tailored Slim-Fit + Collar Stitch', reason: 'Breathable spun yarn reflects harsh afternoon sun.', breath: 94, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 2790 },
  { cat: 'Panjabi', gender: 'Men', title: 'Artisan Taant Festive Panjabi', img: '/items/panjabi.jpg', fabric: '100% Handloom Taant Cotton', making: 'Contrast Placket & Wooden Buttons', reason: 'Ultra-light ceremonial weave for humid Eid afternoons.', breath: 96, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 1950 },
  { cat: 'Blazer', gender: 'Men', title: 'Tailored Navy Linen Blazer', img: '/items/blazer_navy.jpg', fabric: 'Italian-Cut Linen-Cotton', making: 'Half-Canvas Breathable Lining', reason: 'Sharp executive silhouette without winter bulk.', breath: 88, weather: 'Cool', occ: 'Varsity / Office', basePrice: 4490 },
  { cat: 'Shirt', gender: 'Men', title: 'Oxford Linen Casual Shirt', img: '/items/shirt.jpg', fabric: '100% Organic Linen-Cotton', making: 'Double-Needle Side Seams', reason: '98% airflow weave built for Dhaka humidity.', breath: 98, weather: 'Heatwave', occ: 'Varsity / Office', basePrice: 1490 },
  { cat: 'Shirt', gender: 'Men', title: 'Executive Crisp Poplin Shirt', img: '/items/women_shirt.jpg', fabric: '60s Combed Poplin Cotton', making: 'Taped Wrinkle-Free Seams', reason: 'Stays crisp from morning commute to evening.', breath: 93, weather: 'Mild', occ: 'Varsity / Office', basePrice: 1650 },
  { cat: 'Polo', gender: 'Men', title: 'Mercerized Knit Pique Polo', img: '/items/polo_olive.jpg', fabric: 'Combed Bamboo-Cotton Pique', making: 'Anti-Curl Ribbed Collar', reason: 'Retains rich color after 40+ washes.', breath: 95, weather: 'Heatwave', occ: 'Varsity / Office', basePrice: 1390 },
  { cat: 'T-Shirt', gender: 'Men', title: '180GSM Streetwear Crew Tee', img: '/items/tee_terracotta.jpg', fabric: '100% Combed Jersey Cotton', making: 'Pre-Shrunk Ribbed Crewneck', reason: 'Soft breathable jersey for daily campus wear.', breath: 93, weather: 'Heatwave', occ: 'Date / Hangout', basePrice: 690 },
  { cat: 'Jacket', gender: 'Men', title: 'Monsoon-Shield Overshirt', img: '/items/jacket.jpg', fabric: 'Quick-Dry Ripstop Nylon', making: 'Sealed Utility Zippers', reason: 'Blocks monsoon wind & drizzle without overheating.', breath: 84, weather: 'Monsoon', occ: 'Rainy Commute', basePrice: 1890 },
  { cat: 'Jacket', gender: 'Men', title: 'Water-Repellent Twill Jacket', img: '/items/jacket_olive.jpg', fabric: 'DWR-Coated Cotton Twill', making: 'Double-Stitched Utility Pockets', reason: 'Water-repellent finish sheds light rain & chill.', breath: 86, weather: 'Cool', occ: 'Rainy Commute', basePrice: 2490 },
  { cat: 'Jacket', gender: 'Men', title: 'Winter Fleece Zip Hoodie', img: '/items/hoodie_charcoal.jpg', fabric: '340GSM Brushed Cotton Fleece', making: 'Heavy-Gauge Metal Zip + Hood', reason: 'High thermal retention for 14-20°C BD winter nights.', breath: 79, weather: 'Cool', occ: 'Date / Hangout', basePrice: 1890 },
  { cat: 'Footwear', gender: 'Men', title: 'Waterproof EVA Urban Loafers', img: '/items/loafers.jpg', fabric: 'Hydro-Grip Matte Polymer', making: 'Drainage-Channel Outsole', reason: 'Slip-resistant sole for flooded Dhaka streets.', breath: 80, weather: 'Monsoon', occ: 'Rainy Commute', basePrice: 990 },
  { cat: 'Bags & Totes', gender: 'Men', title: 'Heritage Jute Commute Tote', img: '/items/jute_tote.jpg', fabric: 'Heavy-Duty Jute & Leather', making: 'Reinforced Laptop Sleeve Lining', reason: 'Fits 15" laptop while showcasing BD jute craft.', breath: 94, weather: 'Mild', occ: 'Varsity / Office', basePrice: 1750 },
  { cat: 'Kurti', gender: 'Kids', title: 'Festive Block-Print Kurta Set', img: '/items/kids_festive.jpg', fabric: '100% Organic Mulmul Cotton', making: 'Skin-Safe Natural Dye Print', reason: 'Ultra-soft breathable mulmul for active kids.', breath: 98, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 1190 },
  { cat: 'T-Shirt', gender: 'Kids', title: 'Junior Combed Cotton Crew Tee', img: '/items/tee_terracotta.jpg', fabric: 'Soft Ring-Spun Cotton', making: 'Tagless Comfort Neckline', reason: 'Gentle on sensitive skin in warm weather.', breath: 96, weather: 'Heatwave', occ: 'Date / Hangout', basePrice: 590 },
  { cat: 'Jacket', gender: 'Kids', title: 'Junior Cozy Fleece Hoodie', img: '/items/hoodie_charcoal.jpg', fabric: 'Soft Cotton-Rich Fleece', making: 'Safe Zip Guard + Kangaroo Pocket', reason: 'Warm & gentle winter layer for school mornings.', breath: 83, weather: 'Cool', occ: 'Varsity / Office', basePrice: 1290 },
  { cat: 'Chinos', gender: 'Men', title: 'Stretch Twill Slim Chinos', img: '/items/chinos_sand.jpg', fabric: '98% Combed Cotton + 2% Elastane', making: 'Enzyme-Washed Tailored Fit', reason: 'Breathable everyday trouser for campus & office.', breath: 91, weather: 'Mild', occ: 'Varsity / Office', basePrice: 1650 },
  { cat: 'Footwear', gender: 'Women', title: 'Handcrafted Tan Leather Sandals', img: '/items/sandals_leather.jpg', fabric: 'Vegetable-Tanned Full-Grain Leather', making: 'Cushioned Artisan Footbed Stitch', reason: 'Open-weave breathable leather ideal for BD heat.', breath: 94, weather: 'Heatwave', occ: 'Varsity / Office', basePrice: 1390 },
  { cat: 'Midi Dress', gender: 'Women', title: 'Olive Linen Breathable Midi Dress', img: '/items/linen_dress_olive.jpg', fabric: '100% Organic Flax Linen', making: 'Mother-of-Pearl Placket & Pleats', reason: 'Airy A-line silhouette keeps cool in 34°C sun.', breath: 97, weather: 'Heatwave', occ: 'Date / Hangout', basePrice: 2490 },
  { cat: 'Shawl', gender: 'Women', title: 'Burgundy Jamdani-Border Silk Shawl', img: '/items/shawl_burgundy.jpg', fabric: 'Pure Mulberry Silk + Zari', making: 'Handwoven Jamdani Border Pallu', reason: 'Featherlight festive drape for winter evenings.', breath: 88, weather: 'Cool', occ: 'Eid / Festive', basePrice: 2290 },
  { cat: 'Waistcoat', gender: 'Men', title: 'Charcoal Textured Nehru Waistcoat', img: '/items/waistcoat_navy.jpg', fabric: 'Slub Cotton-Silk Blend', making: 'Tailored Mandarin Collar + Pocket Square', reason: 'Sharp layering over Panjabi or crisp office shirt.', breath: 89, weather: 'Cool', occ: 'Eid / Festive', basePrice: 2690 },
  { cat: 'Footwear', gender: 'Men', title: 'Minimalist Canvas Everyday Sneakers', img: '/items/sneakers_canvas.jpg', fabric: 'Breathable 12oz Duck Canvas', making: 'Vulcanized Gum-Rubber Sole', reason: 'All-day campus comfort with natural airflow.', breath: 91, weather: 'Mild', occ: 'Varsity / Office', basePrice: 1850 },
  { cat: 'Kurti', gender: 'Women', title: 'Artisan Ivory Taant Kurti', img: '/items/kurti_ivory_model.jpg', noHue: true, fabric: 'Pure Taant Cotton', making: 'Hand-Embroidered Resham Placket', reason: 'Classic Bangladeshi summer kurti worn in studio.', breath: 96, weather: 'Heatwave', occ: 'Varsity / Office', basePrice: 1550 },
  { cat: 'Kurti', gender: 'Women', title: 'Teal Block-Print Mulmul Look', img: '/items/kurti_teal_model.jpg', noHue: true, fabric: 'Quick-Dry Mulmul Cotton', making: 'Traditional Wooden Block Print', reason: 'Breezy monsoon-safe cotton drape.', breath: 97, weather: 'Monsoon', occ: 'Varsity / Office', basePrice: 1350 },
  { cat: 'Kurti', gender: 'Women', title: 'Maroon Floral Swiss Lawn Look', img: '/items/kurti_maroon_model.jpg', noHue: true, fabric: 'Combed Swiss Lawn', making: 'Multi-Head Floral Neck Embroidery', reason: 'Festive breathable Swiss lawn cut.', breath: 95, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 2390 },
  { cat: 'Panjabi', gender: 'Men', title: 'Emerald Festive Endi Panjabi', img: '/items/panjabi_emerald_model.jpg', noHue: true, fabric: 'Pure Endi Cotton', making: 'Hand-Guided Collar Zari Stitch', reason: 'Rich emerald Endi weave for Eid & evenings.', breath: 93, weather: 'Mild', occ: 'Eid / Festive', basePrice: 2290 },
  { cat: 'Panjabi', gender: 'Men', title: 'Ivory Heritage Endi Panjabi', img: '/items/panjabi_ivory_model.jpg', noHue: true, fabric: 'Textured Endi Cotton', making: 'Tailored Slim-Fit + Collar Stitch', reason: 'Reflects afternoon heat with crisp Endi drape.', breath: 95, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 2690 },
  { cat: 'Jacket', gender: 'Men', title: 'Monsoon-Shield Cropped Overshirt', img: '/items/jacket_navy_model.jpg', noHue: true, fabric: 'Quick-Dry Ripstop Nylon', making: 'Sealed Utility Zippers', reason: 'Blocks Dhaka monsoon drizzle & wind.', breath: 85, weather: 'Monsoon', occ: 'Rainy Commute', basePrice: 1990 },
  { cat: 'Saree', gender: 'Women', title: 'Mustard Tangail Jamdani Saree', img: '/items/saree_mustard_full.jpg', noHue: true, fabric: '80-Count Handloom Cotton', making: 'Traditional Tangail Jamdani Weave', reason: 'Festive mustard & magenta border with breathable drape.', breath: 96, weather: 'Heatwave', occ: 'Eid / Festive', basePrice: 3950 },
  { cat: 'Salwar Kameez', gender: 'Women', title: 'Royal Blue Embroidered 3-Piece Set', img: '/items/kameez_royal_full.jpg', noHue: true, fabric: 'Pure Muslin-Cotton + Chiffon', making: 'Zari Panel & Matching Dupatta', reason: 'Complete tailored 3-piece set with airy chiffon veil.', breath: 94, weather: 'Mild', occ: 'Eid / Festive', basePrice: 4150 },
  { cat: 'Panjabi', gender: 'Men', title: 'Midnight Navy Endi Panjabi Set', img: '/items/panjabi_navy_full.jpg', noHue: true, fabric: 'Fine Endi Cotton', making: 'Tonal Collar Embroidery + White Pajama', reason: 'Crisp full-length tailored Panjabi for evening & Eid.', breath: 93, weather: 'Mild', occ: 'Eid / Festive', basePrice: 2890 },
  { cat: 'Shirt', gender: 'Men', title: 'Sage Linen Shirt & Chino Look', img: '/items/shirt_olive_full.jpg', noHue: true, fabric: '100% Organic Flax Linen', making: 'Relaxed Rolled-Sleeve Tailoring', reason: '98% summer airflow paired with sand chinos.', breath: 97, weather: 'Heatwave', occ: 'Varsity / Office', basePrice: 1790 },
];

const SHOPS = [
  { name: 'Aarong', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.18, disc: 12, rating: '4.9★', delivery: '2-3 Days Express', returns: '14-Day Exchange', craftBadge: 'GI-Certified Artisan QC', shopNote: 'Includes natural-dye certification & flagship gift box.', url: 'https://www.aarong.com/bgd/' },
  { name: 'Yellow', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.08, disc: 18, rating: '4.8★', delivery: 'Same-Day Dhaka', returns: '7-Day Return', craftBadge: 'Pre-Washed Slim Cut', shopNote: 'Enzyme-washed colorfast finish with modern tailoring.', url: 'https://www.yellowclothing.net/' },
  { name: 'Sailor', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Chattogram', mult: 1.05, disc: 16, rating: '4.7★', delivery: '1-2 Days Nationwide', returns: '7-Day Exchange', craftBadge: 'Epyllion Mill Finish', shopNote: 'Factory-direct knit & weave quality with seasonal fit.', url: 'https://www.sailor.clothing/' },
  { name: 'Cats Eye', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.12, disc: 15, rating: '4.8★', delivery: 'Next-Day Dhaka', returns: '10-Day Exchange', craftBadge: 'Bespoke Stitch Grade', shopNote: 'Precision collar & cuff construction for formal wear.', url: 'https://catseye.com.bd/' },
  { name: 'Ecstasy', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.10, disc: 17, rating: '4.7★', delivery: '1-2 Days Express', returns: '7-Day Exchange', craftBadge: 'Urban Studio Cut', shopNote: 'Limited-run contemporary silhouette & washed finish.', url: 'https://ecstasybd.com/' },
  { name: 'Infinity', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.06, disc: 14, rating: '4.6★', delivery: '2-3 Days Nationwide', returns: '7-Day Return', craftBadge: 'Family Lifestyle QC', shopNote: 'Balanced everyday durability & multi-wash retention.', url: 'https://infinitymegamall.com/' },
  { name: 'Le Reve', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.09, disc: 15, rating: '4.8★', delivery: '1-2 Days Dhaka', returns: '10-Day Exchange', craftBadge: 'Fusion Modest Tailoring', shopNote: 'Breathable export-grade yarn with reinforced seams.', url: 'https://www.lerevecraze.com/' },
  { name: 'Kay Kraft', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.04, disc: 14, rating: '4.8★', delivery: '2-3 Days Nationwide', returns: '7-Day Exchange', craftBadge: 'Heritage Block & Loom', shopNote: 'Traditional wooden block & handloom craft studio.', url: 'https://www.kaykraft.com/' },
  { name: "Anjan's", tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.07, disc: 13, rating: '4.8★', delivery: '2-3 Days Express', returns: '7-Day Exchange', craftBadge: 'Deshi Handloom Craft', shopNote: 'Authentic deshi cotton & regional embroidery.', url: 'https://www.anjans.com/' },
  { name: 'Richman', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.11, disc: 16, rating: '4.7★', delivery: '1-2 Days Dhaka', returns: '7-Day Exchange', craftBadge: 'Executive Tailoring', shopNote: 'Crisp office-ready construction & double-stitched seams.', url: 'https://www.richmanbd.com/' },
  { name: 'Gentle Park', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.07, disc: 15, rating: '4.7★', delivery: '1-2 Days Express', returns: '7-Day Exchange', craftBadge: 'Smart Casual Fit', shopNote: 'Youth-focused tailored cuts & breathable cottons.', url: 'https://www.gentlepark.com/' },
  { name: 'Texmart', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.03, disc: 18, rating: '4.6★', delivery: '2-3 Days Nationwide', returns: '7-Day Return', craftBadge: 'Export Quality Stitch', shopNote: 'Export-surplus grade fabrics at accessible BD pricing.', url: 'https://www.texmartbd.com/' },
  { name: 'Apex', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.10, disc: 14, rating: '4.8★', delivery: '1-2 Days Express', returns: '14-Day Exchange', craftBadge: 'Full-Grain Craft', shopNote: 'Authorized Bangladeshi leather & monsoon-grip sole tech.', url: 'https://www.apex4u.com/' },
  { name: 'Bata BD', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.05, disc: 15, rating: '4.7★', delivery: '2-3 Days Nationwide', returns: '14-Day Exchange', craftBadge: 'All-Weather Comfort', shopNote: 'Cushioned insole & anti-slip urban outsole.', url: 'https://www.batabd.com/' },
  { name: 'Twelve BD', tier: 'Top Brand', type: 'Top Brand Partner', district: 'Dhaka', mult: 1.08, disc: 24, rating: '4.8★', delivery: '1-2 Days Dhaka', returns: '7-Day Exchange', craftBadge: 'Teamwear & Ethnic 3-Piece', shopNote: 'Signature contemporary Bangladeshi cuts with 24% festive drops.', url: 'https://twelvebd.com/' },
  { name: 'Dhakai Loom Collective', tier: 'Local Boutique', type: 'Artisan Guild', district: 'Dhaka', mult: 0.85, disc: 26, rating: '4.7★', delivery: '2-4 Days COD', returns: 'Open-Box Check', craftBadge: 'Direct Weaver Pricing', shopNote: '0% showroom markup—sourced straight from Narayanganj weavers.', url: 'https://aether-ojwh.onrender.com/#seller-hub' },
  { name: 'Sylhet Tea-Estate Linen', tier: 'Local Boutique', type: 'Partner Boutique', district: 'Sylhet', mult: 0.90, disc: 22, rating: '4.6★', delivery: '3-4 Days COD', returns: 'Open-Box Check', craftBadge: 'Monsoon-Tested Weave', shopNote: 'High-humidity breathable batch tested in Sylhet.', url: 'https://aether-ojwh.onrender.com/#seller-hub' },
  { name: 'Chattogram Coastal Fit', tier: 'Local Boutique', type: 'F-Commerce Verified', district: 'Chattogram', mult: 0.82, disc: 28, rating: '4.7★', delivery: '2-3 Days COD', returns: '7-Day Replacement', craftBadge: 'Value Boutique Batch', shopNote: 'Direct studio batch—28% lower than mall retail.', url: 'https://aether-ojwh.onrender.com/#seller-hub' },
  { name: 'Tangail Heritage Weaves', tier: 'Local Boutique', type: 'Artisan Guild', district: 'Tangail', mult: 0.84, disc: 25, rating: '4.8★', delivery: '2-4 Days COD', returns: 'Open-Box Check', craftBadge: 'Pit-Loom Heritage', shopNote: 'Hand-loomed in Tangail with zero middleman fees.', url: 'https://aether-ojwh.onrender.com/#seller-hub' }
];

const EDITIONS = ['Classic', 'Festive', 'Heritage', 'Signature', 'Summer', 'Monsoon', 'Urban', 'Artisan', 'Executive', 'Campus', 'Limited', 'Studio'];
const COLORWAYS = [
  { name: 'Original', hue: 'none' },
  { name: 'Emerald', hue: 'hue-rotate(95deg) saturate(1.15)' },
  { name: 'Royal Cobalt', hue: 'hue-rotate(195deg) saturate(1.1)' },
  { name: 'Crimson', hue: 'hue-rotate(320deg) saturate(1.2)' },
  { name: 'Amber Gold', hue: 'hue-rotate(35deg) saturate(1.15)' },
  { name: 'Plum Violet', hue: 'hue-rotate(255deg) saturate(1.1)' }
];

const MARKETPLACE_LISTINGS = [];
let seq = 10001;
// 12 editions × 6 colorways × 14 shops × 32 specs = 32,256 unique items (30K+ Cross-BD Hub)!
// Interleaved via prime modular stride so every scroll row shows diverse categories, brands, and hues.
for (let eIdx = 0; eIdx < EDITIONS.length; eIdx++) {
  for (let cIdx = 0; cIdx < COLORWAYS.length; cIdx++) {
    for (let sIdx = 0; sIdx < CATALOG_SPECS.length; sIdx++) {
      for (let shIdx = 0; shIdx < SHOPS.length; shIdx++) {
        let specIndex = (sIdx * 7 + shIdx * 5 + eIdx * 3) % CATALOG_SPECS.length;
        const shCandidate = SHOPS[(shIdx + eIdx) % SHOPS.length];
        // Local boutiques without model shoots showcase cloth-only/flat-lay visuals; Top Brands feature model + editorial visuals
        if (shCandidate.tier === 'Local Boutique' && CATALOG_SPECS[specIndex].noHue) {
          specIndex = (specIndex + 3) % CATALOG_SPECS.length;
        }
        const spec = CATALOG_SPECS[specIndex];
        const sh = SHOPS[(shIdx + eIdx) % SHOPS.length];
        const ed = EDITIONS[(eIdx + shIdx) % EDITIONS.length];
        const cw = COLORWAYS[(cIdx + sIdx + shIdx) % COLORWAYS.length];
        const priceVar = 1 + ((eIdx % 5) * 0.035);
        const price = Math.round((spec.basePrice * sh.mult * priceVar) / 10) * 10;
        const orig = Math.round((price / (1 - sh.disc / 100)) / 10) * 10;
        
        MARKETPLACE_LISTINGS.push({
          id: `AET-${seq++}`,
          specKey: `${spec.cat}-${specIndex}`,
          tier: sh.tier,
          imageUrl: spec.img,
          hueCss: spec.noHue ? 'none' : cw.hue,
          colorName: spec.noHue ? 'Original' : cw.name,
          sellerName: sh.name,
          sellerType: sh.type,
          district: sh.district,
          title: `${sh.name} ${ed} ${(spec.noHue || cw.name === 'Original') ? '' : cw.name + ' '}${spec.title}`,
          category: spec.cat,
          gender: spec.gender,
          fabric: spec.fabric,
          makingType: spec.making,
          priceReason: spec.reason,
          breathability: spec.breath,
          price,
          originalPrice: orig,
          discountPct: sh.disc,
          weatherTag: spec.weather,
          occasion: spec.occ,
          stock: 4 + (seq % 28),
          rating: sh.rating,
          delivery: sh.delivery,
          returns: sh.returns,
          craftBadge: sh.craftBadge,
          shopNote: sh.shopNote,
          flashDealCode: `AETHER-${sh.name.replace(/[^A-Za-z]/g, '').slice(0, 6).toUpperCase()}${sh.disc}`,
          isProExclusiveDeal: sh.tier === 'Top Brand',
          orderUrl: sh.url
        });
      }
    }
  }
}

// Official Brand Style Directory (Project Prototype Reference + Official Store Links)
const OFFICIAL_BRAND_DIRECTORY = [
  { brand: 'Aarong', specialty: 'Handloom Taant, Jamdani, Endi Cotton & Artisan Ethnic Wear', bestForWeather: 'Heatwave & Eid / Festive', priceRange: '৳1,200 – ৳8,500', officialUrl: 'https://www.aarong.com/bgd/' },
  { brand: 'Yellow', specialty: 'Contemporary Urban Menswear, Womenswear & Smart Casuals', bestForWeather: 'Mild & Office / Campus', priceRange: '৳990 – ৳4,990', officialUrl: 'https://www.yellowclothing.net/' },
  { brand: 'Sailor', specialty: 'Seasonal Streetwear, Monsoon Outerwear & Family Festive Sets', bestForWeather: 'Monsoon & Cool', priceRange: '৳1,100 – ৳5,500', officialUrl: 'https://www.sailor.clothing/' },
  { brand: 'Cats Eye', specialty: 'Tailored Executive Shirts, Blazers & Ceremonial Panjabis', bestForWeather: 'Office & Formal Events', priceRange: '৳1,450 – ৳6,200', officialUrl: 'https://catseye.com.bd/' },
  { brand: 'Ecstasy', specialty: 'Youth Streetwear, Denim & Party-Ready Western Cuts', bestForWeather: 'Cool & Hangouts', priceRange: '৳1,200 – ৳5,800', officialUrl: 'https://ecstasybd.com/' },
  { brand: 'Infinity', specialty: 'Family Lifestyle Hub, Ethnic Kurtis & Executive Menswear', bestForWeather: 'All-Season & Festive', priceRange: '৳1,050 – ৳5,200', officialUrl: 'https://infinitymegamall.com/' },
  { brand: 'Le Reve', specialty: 'Modern Fusion Wear, Modest Tunics & Seasonal Outerwear', bestForWeather: 'Mild & Monsoon', priceRange: '৳1,190 – ৳4,800', officialUrl: 'https://www.lerevecraze.com/' },
  { brand: 'Kay Kraft', specialty: 'Heritage Block-Print, Handloom Sarees & Craft Panjabis', bestForWeather: 'Heatwave & Festive', priceRange: '৳1,100 – ৳6,000', officialUrl: 'https://www.kaykraft.com/' },
  { brand: "Anjan's", specialty: 'Deshi Handloom Cotton, Silk Sarees & Traditional Panjabis', bestForWeather: 'Heatwave & Eid', priceRange: '৳1,250 – ৳7,000', officialUrl: 'https://www.anjans.com/' },
  { brand: 'Richman', specialty: 'Formal Blazers, Poplin Shirts & Crisp Menswear Staples', bestForWeather: 'Office & Cool', priceRange: '৳1,390 – ৳6,500', officialUrl: 'https://www.richmanbd.com/' },
  { brand: 'Twelve BD', specialty: 'Women 3-Piece Sets, Menswear & Festive Ethnic Collections', bestForWeather: 'Eid & Everyday', priceRange: '৳1,290 – ৳5,990', officialUrl: 'https://twelvebd.com/' }
];

// ---------------- LIVE METRICS & SUBSCRIBERS ----------------
const metrics = {
  proSubscribers: 142,
  dailySubscriptionTk: 142,
  smsAlertsSent: 38,
  moSmsReceived: 19,
  partnerListings: MARKETPLACE_LISTINGS.length,
  b2bCampaignRevenueTk: 4500,
  ordersCount: 24,
  gmvTk: 38400,
  commissionProfitTk: 1920
};

// Live Shopify feed sync: real photos + real-time listings on top of the 5.0 catalog
let paintedForLiveStamp = null;
async function syncLiveCatalog() {
  await ensureLiveFeed();
  const st = getLiveState();
  if (st.updatedAt && paintedForLiveStamp !== st.updatedAt) {
    paintSyntheticImages(MARKETPLACE_LISTINGS);
    paintedForLiveStamp = st.updatedAt;
    metrics.partnerListings = MARKETPLACE_LISTINGS.length + getLiveListings().length;
    console.log(`Live feed: ${st.count} real products (${st.photoCount} photos) from ${st.sources.length} sources in ${st.fetchMs}ms`);
  }
}
syncLiveCatalog().catch(err => console.warn('Live feed sync failed:', err.message));

function fullCatalog() {
  const live = getLiveListings();
  if (!live.length) return MARKETPLACE_LISTINGS;
  // Live, real-photo products lead (2 of every 3 cards), with the 5.0
  // generated local-brand catalogue woven in so both always appear.
  const out = [];
  let li = 0;
  let si = 0;
  while (li < live.length || si < MARKETPLACE_LISTINGS.length) {
    if (li < live.length) out.push(live[li++]);
    if (li < live.length) out.push(live[li++]);
    if (si < MARKETPLACE_LISTINGS.length) out.push(MARKETPLACE_LISTINGS[si++]);
  }
  return out;
}

const STYLE_WORDS = [
  'jamdani', 'kataan', 'katan', 'karchupi', 'muslin', 'taant', 'tangail', 'baluchari',
  'kanjivaram', 'banarasi', 'silk', 'georgette', 'chiffon', 'organza', 'crepe', 'linen',
  'cotton', 'denim', 'lace', 'sequin', 'embroidered', 'embroidery', 'printed', 'floral',
  'solid', 'striped', 'checked', 'party', 'bridal', 'wedding', 'festive', 'casual',
  'panjabi', 'kurti', 'saree', 'three piece', 'salwar', 'lehenga', 'gown', 'shirt',
  't-shirt', 'polo', 'dress', 'skirt', 'hijab', 'abaya', 'co-ord', 'jumpsuit'
];

// A "style" is the category plus the strongest style words in the product title.
// Live Shopify products have no shared SKUs across shops, so this is how we find
// genuinely comparable pieces (e.g. all Jamdani sarees) instead of treating every
// multi-colour saree as the same item.
function styleKeyOf(item) {
  if (!item.live) return item.specKey || `${item.category}|${item.gender}|${item.colorName}`;
  if (item.__styleKey) return item.__styleKey;
  const hay = `${item.title || ''} ${item.fabric || ''}`.toLowerCase();
  const hits = STYLE_WORDS.filter(w => hay.includes(w));
  // The vocabulary is ordered most-specific first, so keep the first two hits.
  const words = hits.length ? hits.slice(0, 2) : [String(item.category || 'dress').toLowerCase()];
  // Compare within the same quality band too, so a ৳120,000 bridal jamdani is
  // never presented as "same style, from ৳1,650" next to a daily-wear saree.
  const band = item.price < 5000 ? 'a' : item.price < 15000 ? 'b' : item.price < 30000 ? 'c' : 'd';
  item.__styleKey = `live|${item.category}|${item.gender}|${words.join('+')}|${band}`;
  return item.__styleKey;
}

const orders = [];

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

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'aether', usersCapacity: 10000, ts: new Date().toISOString() }));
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

// Seed the live feed from an already-fetched Shopify payload (used when the
// host IP is Cloudflare rate-limited; the deployed server fetches directly).
app.post('/api/live/ingest', (req, res) => {
  const { source, products } = req.body || {};
  if (!source || !Array.isArray(products)) {
    return res.status(400).json({ error: 'source and products[] are required' });
  }
  const added = ingestFeed(source, products);
  res.json({ added, live: getLiveState() });
});

// Bulk seed: many store batches in one request, one cache write.
app.post('/api/live/ingest-bulk', (req, res) => {
  const batches = req.body?.batches || [];
  let added = 0;
  for (const b of batches) {
    if (b?.source && Array.isArray(b.products)) added += ingestFeed(b.source, b.products, { save: false });
  }
  commitIngest();
  res.json({ added, live: getLiveState() });
});

app.get('/api/live/status', (req, res) => {
  res.json(getLiveState());
});

app.get('/api/marketplace', async (req, res) => {  const city = (req.query.city || 'dhaka').toLowerCase();
  const gender = req.query.gender || 'All';
  const category = req.query.category || 'All';
  const tier = req.query.tier || 'All';
  const brand = req.query.brand || 'All';
  const sort = req.query.sort || 'match';
  const idsParam = (req.query.ids || '').trim();
  const maxBudget = Number(req.query.maxBudget) || 500000;
  const minPrice = Number(req.query.minPrice) || 0;
  const liveOnly = req.query.liveOnly === '1';
  const search = (req.query.q || '').toLowerCase().trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(12, Number(req.query.limit) || 24));
  const seed = Number(req.query.seed) || 0;

  const weather = await fetchDivisionWeather(city);
  const idSet = idsParam ? new Set(idsParam.split(',').map(s => s.trim()).filter(Boolean)) : null;
  // Never block a page load on a network refresh: if we already have cached
  // live items, refresh in the background and serve the cache immediately.
  if (getLiveListings().length) {
    syncLiveCatalog().catch(() => {});
  } else {
    await syncLiveCatalog();
  }
  const catalog = fullCatalog();

  const filtered = [];
  for (const item of catalog) {
    if (idSet && !idSet.has(item.id)) continue;
    if (gender !== 'All' && item.gender !== gender) continue;
    if (category !== 'All' && item.category !== category) continue;
    if (tier !== 'All' && (item.tier || 'Local Boutique') !== tier) continue;
    if (brand !== 'All' && item.sellerName !== brand) continue;
    if (liveOnly && !item.live) continue;
    if (item.price > maxBudget || item.price < minPrice) continue;
    if (search) {
      const hay = `${item.title} ${item.sellerName} ${item.fabric} ${item.category} ${item.district} ${item.colorName}`.toLowerCase();
      if (!hay.includes(search)) continue;
    }
    let score = 74;
    if (item.weatherTag === weather.tag) score += 23;
    else if (item.weatherTag === 'Mild') score += 12;
    if (weather.tag === 'Heatwave' && item.breathability >= 92) score += 2;
    filtered.push({ ...item, weatherMatchScore: Math.min(99, score) });
  }

  if (sort === 'price_asc') filtered.sort((a, b) => a.price - b.price);
  else if (sort === 'price_desc') filtered.sort((a, b) => b.price - a.price);
  else if (sort === 'discount_desc') filtered.sort((a, b) => b.discountPct - a.discountPct);

  // Strict diversity: unique cloth styles first, no duplicate images/titles in a
  // row, and a per-session seed so scrolling/refreshing feels fresh.
  let displayPool = filtered;
  if (!idSet) {
    const seenSpecs = new Set();
    const seenImgs = new Set();
    const seenTitleShop = new Set();
    const primary = [];
    const rest = [];
    for (const it of filtered) {
      const tkey = `${it.sellerName}|${String(it.title || '').toLowerCase().trim()}`;
      const isDup = seenImgs.has(it.imageUrl) || seenTitleShop.has(tkey);
      if (!seenSpecs.has(it.specKey) && !isDup) {
        seenSpecs.add(it.specKey);
        seenImgs.add(it.imageUrl);
        seenTitleShop.add(tkey);
        primary.push(it);
      } else {
        rest.push(it);
      }
    }
    // Keep diversity even in overflow by pushing obvious repeats to the very end.
    const soft = [];
    const hard = [];
    const seenSoft = new Set(seenImgs);
    for (const it of rest) {
      const tkey = `${it.sellerName}|${String(it.title || '').toLowerCase().trim()}`;
      if (!seenSoft.has(it.imageUrl) && !seenSpecs.has(it.specKey)) {
        seenSoft.add(it.imageUrl);
        seenSpecs.add(it.specKey);
        soft.push(it);
      } else hard.push(it);
    }
    displayPool = [...primary, ...soft, ...hard];

    // Rotate by a stable seed so each visit feels different without reshuffling
    // on every page request of the same session.
    if (seed && displayPool.length > limit) {
      // Keep the very first premium/top picks a bit, rotate the long tail.
      const headN = Math.min(18, displayPool.length);
      const head = displayPool.slice(0, headN);
      const tail = displayPool.slice(headN);
      const offset = Math.abs(Math.floor(seed)) % tail.length;
      displayPool = [...head, ...tail.slice(offset), ...tail.slice(0, offset)];
    }
  }

  const start = (page - 1) * limit;
  const paged = displayPool.slice(start, start + limit);

  // Price-intelligence index: how many different shops carry the same
  // style, and the cheapest live price for it. This powers the
  // "same item across shops" transparency on every card.
  const styleIndex = new Map();
  for (const item of catalog) {
    const key = styleKeyOf(item);
    let entry = styleIndex.get(key);
    if (!entry) {
      entry = { sellers: new Set(), bestPrice: item.price, bestShop: item.sellerName };
      styleIndex.set(key, entry);
    }
    entry.sellers.add(item.sellerName);
    if (item.price < entry.bestPrice) {
      entry.bestPrice = item.price;
      entry.bestShop = item.sellerName;
    }
  }

  const listings = paged.map(item => {
    const key = styleKeyOf(item);
    const entry = styleIndex.get(key);
    return {
      ...item,
      shopCount: entry ? entry.sellers.size : 1,
      bestPrice: entry ? entry.bestPrice : item.price,
      bestShop: entry ? entry.bestShop : item.sellerName,
      styleKey: key
    };
  });

  res.json({
    weather,
    totalCatalog: catalog.length,
    filteredCount: filtered.length,
    page,
    limit,
    hasMore: start + limit < displayPool.length,
    listings,
    brandDirectory: OFFICIAL_BRAND_DIRECTORY,
    brands: [...new Set(catalog.map(i => i.sellerName))].sort((a, b) => a.localeCompare(b)),
    live: getLiveState(),
    metrics
  });
});

app.post('/api/bundle/build', async (req, res) => {
  const { city = 'dhaka', gender = 'Women', budget = 5000 } = req.body || {};
  const weather = await fetchDivisionWeather(city);
  const maxB = Math.max(1200, Number(budget) || 5000);

  const pool = MARKETPLACE_LISTINGS.filter(x => gender === 'All' || x.gender === gender);
  const top = pool.find(x => !['Footwear', 'Bags & Totes', 'Jacket', 'Cardigan'].includes(x.category) && x.weatherTag === weather.tag && x.price <= maxB * 0.65)
    || pool.find(x => !['Footwear', 'Bags & Totes'].includes(x.category) && x.price <= maxB * 0.7)
    || pool[0];
  const footwear = pool.find(x => x.category === 'Footwear' && x.id !== top?.id) || MARKETPLACE_LISTINGS.find(x => x.category === 'Footwear');
  const bagOrLayer = pool.find(x => (x.category === 'Bags & Totes' || x.category === 'Jacket' || x.category === 'Cardigan') && x.id !== top?.id && (top.price + footwear.price + x.price) <= maxB);

  const items = [top, footwear, bagOrLayer].filter(Boolean);
  const subtotal = items.reduce((s, x) => s + x.price, 0);
  const bundleDiscount = Math.round(subtotal * 0.05);
  res.json({
    weather,
    items,
    subtotal,
    bundleDiscount,
    bundleTotal: subtotal - bundleDiscount
  });
});

app.get('/api/marketplace/compare-shops', (req, res) => {
  const specKey = req.query.styleKey || req.query.specKey;
  const catalog = fullCatalog();
  const matches = [];
  const seenShops = new Set();
  const allShops = new Set();
  // 1) Same style across shops (e.g. all Jamdani sarees from different stores).
  for (const item of catalog) {
    if (styleKeyOf(item) !== specKey) continue;
    allShops.add(item.sellerName);
    if (!seenShops.has(item.sellerName) && matches.length < 6) {
      seenShops.add(item.sellerName);
      matches.push({ ...item, weatherMatchScore: item.weatherMatchScore || 92 });
    }
  }
  // 2) Fallback: same category + gender + similar price band across shops, so a
  // live-feed dress can still be compared with equivalent boutique listings.
  if (matches.length < 2) {
    const base = catalog.find(i => styleKeyOf(i) === specKey) || catalog.find(i => matches.some(m => m.id === i.id));
    if (base) {
      const pool = catalog
        .filter(i => i.id !== base.id && i.category === base.category && i.gender === base.gender)
        .filter(i => Math.abs(i.price - base.price) <= Math.max(600, base.price * 0.6))
        .sort((a, b) => Math.abs(a.price - base.price) - Math.abs(b.price - base.price));
      for (const item of pool) {
        if (matches.length >= 4) break;
        if (item.sellerName === base.sellerName || seenShops.has(item.sellerName)) continue;
        seenShops.add(item.sellerName);
        matches.push({ ...item, weatherMatchScore: item.weatherMatchScore || 90 });
      }
    }
  }
  res.json({ matches, total: Math.max(allShops.size, matches.length) });
});

app.post('/api/marketplace/listings', (req, res) => {
  const {
    sellerName,
    district = 'Dhaka',
    title,
    category = 'Kurti',
    gender = 'Women',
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
    imageUrl: category.toLowerCase().includes('panjabi') ? '/items/panjabi.jpg' : category.toLowerCase().includes('saree') ? '/items/saree.jpg' : category.toLowerCase().includes('monsoon') ? '/items/jacket.jpg' : category.toLowerCase().includes('footwear') ? '/items/loafers.jpg' : category.toLowerCase().includes('shirt') ? '/items/shirt.jpg' : '/items/kurti.jpg',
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


app.post('/api/orders', (req, res) => {
  const { items = [], customerPhone = '', district = 'Dhaka', promoCode = '', paymentMethod = 'Cash on Delivery' } = req.body || {};
  if (!Array.isArray(items) || !items.length) {
    return res.status(400).json({ error: 'Cart is empty.' });
  }
  const subtotal = items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0);
  const discount = promoCode.toUpperCase().startsWith('AETHER-') ? Math.round(subtotal * 0.1) : 0;
  const total = Math.max(0, subtotal - discount);
  const commission = Math.round(total * 0.05);

  const order = {
    orderId: `AE-${Date.now().toString().slice(-6)}`,
    district,
    paymentMethod,
    subtotal,
    discount,
    total,
    commission,
    itemsCount: items.reduce((s, it) => s + (Number(it.qty) || 1), 0),
    createdAt: new Date().toISOString()
  };
  orders.unshift(order);
  metrics.ordersCount += 1;
  metrics.gmvTk += total;
  metrics.commissionProfitTk += commission;

  res.status(201).json({ status: 'confirmed', order, metrics });
});

// ---------------- AI STYLIST (GROQ + GEMINI 2.5 FLASH RACE + DETERMINISTIC FALLBACK) ----------------
app.post('/api/stylist', async (req, res) => {
  const { city = 'dhaka', occasion = 'Varsity / Office', budget = 2500, gender = 'Women', lang = 'en', query = '' } = req.body || {};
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

// Demo / judging helper: instantly activate the Pro experience without a real
// AppLink OTP. Nothing is charged; this only flips the in-memory demo flag so
// the Pro counters and the top-brand unlock can be shown live on stage.
app.post('/api/pro/test', (req, res) => {
  const active = req.body?.active !== false;
  const cleanPhone = String(req.body?.phone || '8801955272475').replace(/\D/g, '');
  if (active && !proUsers.has(cleanPhone)) {
    proUsers.add(cleanPhone);
    metrics.proSubscribers += 1;
    metrics.dailySubscriptionTk += 1;
  }
  if (!active && proUsers.has(cleanPhone)) {
    proUsers.delete(cleanPhone);
    metrics.proSubscribers = Math.max(0, metrics.proSubscribers - 1);
  }
  res.json({ mode: 'test', proActive: active, metrics });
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

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Aether 5.0 (Cross-BD Live Hub) running on port ${PORT} | AppLink ID: ${APPLINK_APP_ID}`);
  fetchDivisionWeather('dhaka').catch(() => {});
// Launch capacity: handle up to 10,000 concurrent connections.
server.maxConnections = 10000;
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 30000;
});
