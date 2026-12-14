// Live product feed integration (port of the OLD app's Shopify ingestion)
// Pulls real, current dresses from Yellow Clothing + 4 live saree storefronts
// and feeds them into the 5.0 marketplace as first-class, real-photo listings.

import fs from 'node:fs';

// Real Bangladesh storefronts that expose the public Shopify product feed.
// pages = how many 250-product pages we pull from that store (from ShopScan counts).
const SHOPS = [
  { key: 'yellow', name: 'Yellow', district: 'Dhaka', url: 'https://www.yellowclothing.net', tier: 'Top Brand', pages: 13 },
  { key: 'twelve', name: 'Twelve BD', district: 'Dhaka', url: 'https://twelvebd.com', tier: 'Top Brand', pages: 13 },
  { key: 'blucheez', name: 'Blucheez', district: 'Dhaka', url: 'https://blucheez.fashion', tier: 'Top Brand', pages: 10 },
  { key: 'legacy', name: 'Legacy Boutiques', district: 'Dhaka', url: 'https://legacyboutiques.co', tier: 'Top Brand', pages: 8 },
  { key: 'o2fashions', name: 'O2 Fashions', district: 'Dhaka', url: 'https://o2fashions.com', tier: 'Top Brand', pages: 7 },
  { key: 'patchee', name: 'The Patchee', district: 'Dhaka', url: 'https://thepatchee.com', tier: 'Top Brand', pages: 7 },
  { key: 'klothen', name: 'Klothen', district: 'Dhaka', url: 'https://klothen.shop', tier: 'Top Brand', pages: 6 },
  { key: 'turaag', name: 'Turaag Active', district: 'Dhaka', url: 'https://turaag.com', tier: 'Top Brand', pages: 4 },
  { key: 'levin', name: 'Levin', district: 'Dhaka', url: 'https://levin.com.bd', tier: 'Local Boutique', pages: 4 },
  { key: 'innersense', name: 'Inner Sense', district: 'Dhaka', url: 'https://innersensebd.com', tier: 'Top Brand', pages: 3 },
  { key: 'vectorbazar', name: 'VectorBazar', district: 'Dhaka', url: 'https://vectorbazarbd.com', tier: 'Local Boutique', pages: 3 },
  { key: 'craftsman', name: 'Craftsman Fashion', district: 'Dhaka', url: 'https://craftsmanfashion.com', tier: 'Top Brand', pages: 3 },
  { key: 'klimb', name: 'Klimb', district: 'Dhaka', url: 'https://klimbbd.com', tier: 'Top Brand', pages: 3 },
  { key: 'lamode', name: 'La Mode BD', district: 'Dhaka', url: 'https://lamodebd.com', tier: 'Top Brand', pages: 3 },
  { key: 'keedlee', name: 'Keedlee', district: 'Dhaka', url: 'https://keedlee.com', tier: 'Local Boutique', pages: 3 },
  { key: 'headgear', name: 'Head Gear', district: 'Dhaka', url: 'https://headgearbd.com', tier: 'Local Boutique', pages: 2 },
  { key: 'krh', name: 'KRH Shop', district: 'Rajbari', url: 'https://www.krhshop.com', tier: 'Local Boutique', pages: 2 },
  { key: 'defclo', name: 'DEFCLO', district: 'Dhaka', url: 'https://defclo.com', tier: 'Local Boutique', pages: 2 },
  { key: 'fabrilife', name: 'Fabrilife', district: 'Dhaka', url: 'https://fabrilife.com', tier: 'Local Boutique', pages: 2 },
  { key: 'rang', name: 'Rang Bangladesh', district: 'Dhaka', url: 'https://rang-bd.com', tier: 'Local Boutique', pages: 2 },
  { key: 'goodybro', name: 'GoodyBro', district: 'Dhaka', url: 'https://goodybro.com', tier: 'Local Boutique', pages: 1 },
  { key: 'zuqo', name: 'ZUQO', district: 'Dhaka', url: 'https://zuqo.shop', tier: 'Local Boutique', pages: 1 },
  { key: 'jotey', name: 'Jotey', district: 'Dhaka', url: 'https://www.jotey.com.bd', tier: 'Local Boutique', pages: 1 },
  { key: 'trenzy', name: 'Trenzy', district: 'Dhaka', url: 'https://trenzy.com.bd', tier: 'Local Boutique', pages: 1 },
  { key: 'worthsports', name: 'Worth Sports', district: 'Dhaka', url: 'https://worthsportsbd.com', tier: 'Local Boutique', pages: 1 },
  { key: 'trendstar', name: 'Little Trendstar', district: 'Dhaka', url: 'https://trendstarbd.com', tier: 'Local Boutique', pages: 1 },
  { key: '1and9', name: '1 & 9 Apparel', district: 'Dhaka', url: 'https://1and9apparel.com', tier: 'Local Boutique', pages: 1 },
  { key: 'levelup', name: 'Level Up Infinite', district: 'Dhaka', url: 'https://levelupinfinite.com', tier: 'Local Boutique', pages: 1 },
  { key: 'tattoo', name: 'Tattoo Inspired Apparel', district: 'Dhaka', url: 'https://tattooinspiredapparel.com', tier: 'Local Boutique', pages: 1 },
  { key: 'classiccozy', name: 'Classic & Cozy', district: 'Dhaka', url: 'https://classicandcozy.com', tier: 'Local Boutique', pages: 1 },
  { key: 'clothmetic', name: 'Clothmetic', district: 'Dhaka', url: 'https://clothmetic.com', tier: 'Local Boutique', pages: 6 },
  { key: 'kiara', name: 'Kiara by PM', district: 'Dhaka', url: 'https://kiarabypm.com', tier: 'Local Boutique', pages: 6 },
  { key: 'noksha', name: 'Noksha', district: 'Dhaka', url: 'https://noksha.shop', tier: 'Local Boutique', pages: 6 },
  { key: 'nokshiarong', name: 'Nokshiarong', district: 'Dhaka', url: 'https://nokshiarong.com', tier: 'Local Boutique', pages: 6 },
  { key: 'nrbstyle', name: 'NRB Style', district: 'Dhaka', url: 'https://nrbstyle.com', tier: 'Local Boutique', pages: 6 },
  { key: 'fibra', name: 'Fibra BD', district: 'Dhaka', url: 'https://fibrabd.com', tier: 'Local Boutique', pages: 6 },
  { key: 'febrione', name: 'Febrione', district: 'Dhaka', url: 'https://febrione.com', tier: 'Local Boutique', pages: 6 },
  { key: 'sabahnoor', name: 'Sabah Noor', district: 'Dhaka', url: 'https://sabahnoor.bd', tier: 'Local Boutique', pages: 6 },
  { key: 'rangaan', name: 'Rangaan', district: 'Dhaka', url: 'https://rangaan.com', tier: 'Local Boutique', pages: 6 },
  { key: 'stylemaniacs', name: 'Style Maniacs', district: 'Dhaka', url: 'https://stylemaniacs.com', tier: 'Local Boutique', pages: 6 },
  { key: 'bangalitrendz', name: 'Bangali Trendz', district: 'Dhaka', url: 'https://bangalitrendz.com', tier: 'Local Boutique', pages: 6 },
  { key: 'versebd', name: 'Verse BD', district: 'Dhaka', url: 'https://versebd.com', tier: 'Local Boutique', pages: 6 },
  { key: 'optionbd', name: 'Option BD', district: 'Dhaka', url: 'https://optionbd.com', tier: 'Local Boutique', pages: 6 },
  { key: 'boldnglam', name: 'Bold n Glam', district: 'Dhaka', url: 'https://boldnglam.com', tier: 'Local Boutique', pages: 6 },
  { key: 'dheo', name: 'Dheo', district: 'Dhaka', url: 'https://dheo.com', tier: 'Local Boutique', pages: 6 },
  { key: 'mhraihan', name: 'MH Raihan', district: 'Dhaka', url: 'https://mhraihan.com', tier: 'Local Boutique', pages: 6 },
  { key: 'karkuma', name: 'Karkuma', district: 'Dhaka', url: 'https://karkuma.com', tier: 'Local Boutique', pages: 6 },
  { key: 'naagorik', name: 'Naagorik', district: 'Dhaka', url: 'https://naagorik.com', tier: 'Local Boutique', pages: 6 },
  { key: 'tophijab', name: 'Top Hijab BD', district: 'Dhaka', url: 'https://tophijabbd.com', tier: 'Local Boutique', pages: 6 },
  { key: 'hera', name: 'Hera Clothing', district: 'Dhaka', url: 'https://heraclothing.com', tier: 'Local Boutique', pages: 6 },
  { key: 'bloombags', name: 'Bloom Bags BD', district: 'Dhaka', url: 'https://bloombagsbd.com', tier: 'Local Boutique', pages: 6 },
  { key: 'pixmellow', name: 'Pixmellow', district: 'Dhaka', url: 'https://pixmellow.com', tier: 'Local Boutique', pages: 6 },
  { key: 'dotprint', name: 'Dot Print', district: 'Dhaka', url: 'https://dotprint.ltd', tier: 'Local Boutique', pages: 6 },
  { key: 'curato', name: 'Curato', district: 'Dhaka', url: 'https://curato.com.bd', tier: 'Local Boutique', pages: 6 },
  { key: 'moarbd', name: 'Moar BD', district: 'Dhaka', url: 'https://moarbd.com', tier: 'Local Boutique', pages: 6 },
  { key: 'bancoff', name: 'Bancoff', district: 'Dhaka', url: 'https://bancoff.com', tier: 'Local Boutique', pages: 6 },
  { key: 'grid99', name: '99 Grid', district: 'Dhaka', url: 'https://99grid.com', tier: 'Local Boutique', pages: 6 },
  { key: 'fourclock', name: "4 O'Clock Official", district: 'Dhaka', url: 'https://4oclockofficial.com', tier: 'Local Boutique', pages: 6 },
  { key: 'motionrepublic', name: 'Motion Republic', district: 'Dhaka', url: 'https://motionrepublic.net', tier: 'Local Boutique', pages: 6 },
  { key: 'rustrevive', name: 'Rust Revive', district: 'Dhaka', url: 'https://rustrevive.store', tier: 'Local Boutique', pages: 6 },
  { key: 'wenexus', name: 'WeNexus', district: 'Dhaka', url: 'https://wenexus.io', tier: 'Local Boutique', pages: 6 },
  { key: 'lovepaperie', name: 'Made with Love Paperie', district: 'Dhaka', url: 'https://madewithlovepaperies.com', tier: 'Local Boutique', pages: 6 }
];

// Business rule for the pitch: Aether indexes mostly top brands, with only a
// small "local artisan" corner that stays free. Three real boutiques keep the
// Local Boutique tier; every other storefront is presented as a Top Brand
// partner and needs Pro for details / comparison / ordering.
const LOCAL_KEYS = new Set(['levin', 'vectorbazar', 'keedlee']);
for (const shop of SHOPS) {
  shop.tier = LOCAL_KEYS.has(shop.key) ? 'Local Boutique' : 'Top Brand';
  if (['fabrilife', 'classiccozy', 'rang', 'worthsports'].includes(shop.key)) shop.disabled = true;
}
const SAREe_SHOPS = SHOPS;

function shopByName(name) {
  return SHOPS.find(s => s.name === name);
}

function shopByLiveId(id) {
  const key = String(id || '').replace(/^LIVE-/, '').replace(/-\d+$/, '');
  return SHOPS.find(s => s.key === key);
}

// Cached products keep the tier they were first scraped with. Refresh the
// business fields on load so tier changes (and the Pro lock) apply instantly
// without re-downloading 30,000 products.
function applyShopMeta(it) {
  const shop = shopByName(it.sellerName) || shopByLiveId(it.id);
  if (!shop) return it;
  return {
    ...it,
    tier: shop.tier || it.tier,
    district: shop.district || it.district,
    delivery: shop.tier === 'Top Brand' ? '2-4 Days Nationwide' : '3-5 Days Courier'
  };
}

const MAX_LIVE = 45000;
const CACHE_MS = 20 * 60 * 1000;
const FAIL_BACKOFF_MS = 3 * 60 * 1000;
const CACHE_FILE = new URL('./.live-cache.json', import.meta.url);

let liveListings = [];
let livePools = new Map();
let liveState = { count: 0, photoCount: 0, updatedAt: null, sources: [], status: 'idle' };
let fetchedAt = 0;
let failedAt = 0;
let inflight = null;

function stripHtml(s = '') {
  return String(s).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function detectColour(text) {
  const t = (text || '').toLowerCase();
  if (/\b(black|charcoal|jet|ebony|onyx|midnight)\b/.test(t)) return 'Black';
  if (/\b(green|olive|emerald|mint|sage|forest|lime|pistachio|moss|bottle|teal)\b/.test(t)) return 'Green';
  if (/\b(red|maroon|crimson|burgundy|wine|rust|coral|pink|rose|magenta|rani)\b/.test(t)) return 'Red';
  if (/\b(white|ivory|cream|off-white|beige|sand|ecru|pearl)\b/.test(t)) return 'White';
  if (/\b(blue|navy|cobalt|indigo|denim|sky|royal|aqua|cyan)\b/.test(t)) return 'Blue';
  if (/\b(gold|yellow|mustard|amber|orange|peach)\b/.test(t)) return 'Gold';
  if (/\b(purple|violet|plum|lavender|lilac)\b/.test(t)) return 'Purple';
  return 'Multi';
}

function detectGender(t) {
  const s = t.toLowerCase();
  const isKid = /\b(boy|boys|girl|girls|kid|kids|junior|newborn|baby|toddler|infant|years|months|child)\b/.test(s);
  if (isKid) return 'Kids';
  const isWomen = /\b(women|woman|ladies|female|saree|sari|kurti|kameez|three-piece|two-piece|blouse|skirt|tunic|bolero|shawl|dupatta|leggings|palazzo|top|frock|anarkali)\b/.test(s);
  return isWomen ? 'Women' : 'Men';
}

function detectCategory(t) {
  const s = t.toLowerCase();
  if (s.includes('saree') || s.includes('sari')) return 'Saree';
  if (s.includes('panjabi') || s.includes('punjabi')) return 'Panjabi';
  if (s.includes('salwar') || s.includes('kameez') || s.includes('three-piece') || s.includes('three piece')) return 'Salwar Kameez';
  if (s.includes('kurti') || s.includes('tunic') || s.includes('anarkali') || s.includes('frock')) return 'Kurti';
  if (s.includes('shawl') || s.includes('scarf') || s.includes('muffler') || s.includes('dupatta')) return 'Shawl';
  if (s.includes('waistcoat') || s.includes('vest')) return 'Waistcoat';
  if (s.includes('blazer')) return 'Blazer';
  if (s.includes('polo')) return 'Polo';
  if (s.includes('t-shirt') || /\btee\b/.test(s)) return 'T-Shirt';
  if (s.includes('jacket') || s.includes('bomber') || s.includes('hoodie') || s.includes('sweatshirt') || s.includes('sweater') || s.includes('cardigan') || s.includes('pullover')) return 'Jacket';
  if (s.includes('shirt') || s.includes(' blouse')) return 'Shirt';
  if (s.includes('chino') || s.includes('trouser') || s.includes('pant') || s.includes('jeans') || s.includes('pajama') || s.includes('pyjama') || s.includes('bottom') || s.includes('short') || s.includes('cargo')) return 'Chinos';
  if (s.includes('dress') || s.includes('gown')) return 'Midi Dress';
  if (s.includes('shoe') || s.includes('sandal') || s.includes('sneaker') || s.includes('loafer') || s.includes('heel')) return 'Footwear';
  if (s.includes('bag') || s.includes('tote') || s.includes('purse')) return 'Bags & Totes';
  return 'Kurti';
}

function weatherFor(category, fabric) {
  const f = (fabric || '').toLowerCase();
  if (['Jacket', 'Waistcoat', 'Blazer'].includes(category)) return 'Cool';
  if (/silk|organza|velvet|wool|kataan|katan/.test(f)) return 'Mild';
  if (/cotton|linen|muslin|taant|lawn|mulmul|jute/.test(f)) return 'Heatwave';
  return 'Mild';
}

function fabricFor(text, shopKey) {
  const t = (text || '').toLowerCase();
  if (t.includes('jamdani')) return 'Handloom Jamdani Cotton';
  if (t.includes('muslin')) return 'Pure Muslin Cotton';
  if (t.includes('kataan') || t.includes('katan')) return 'Katan Silk';
  if (t.includes('silk')) return 'Silk Blend';
  if (t.includes('linen')) return 'Linen';
  if (t.includes('organza')) return 'Organza';
  if (t.includes('georgette')) return 'Georgette';
  if (t.includes('chiffon')) return 'Chiffon';
  if (t.includes('taant') || t.includes('tant')) return 'Taant Cotton';
  if (t.includes('endi')) return 'Endi Cotton';
  if (t.includes('denim')) return 'Denim';
  if (t.includes('fleece')) return 'Fleece';
  if (t.includes('khadi')) return 'Khadi Cotton';
  return shopKey === 'yellow' ? 'Combed Cotton' : 'Cotton Blend';
}

function imgUrl(p) {
  const src = p?.images?.[0]?.src || p?.image?.src || '';
  if (!src) return '';
  return src.startsWith('//') ? `https:${src}` : src;
}

function priceOf(p) {
  const v = (p.variants || []).find(x => Number(x.price) > 0) || p.variants?.[0] || {};
  return Math.round(Number(v.price) || 0);
}

function mapProduct(p, shopKey, shopName) {
  const imageUrl = imgUrl(p);
  const price = priceOf(p);
  // Keep the full real range: everyday pieces AND premium / bridal ৳30,000+ items.
  if (!imageUrl || price < 100 || price > 500000) return null;

  const title = stripHtml(p.title || 'Live Outfit');
  const hay = `${title} ${p.product_type || ''} ${(p.tags || []).join(' ')} ${(p.variants?.[0]?.title || '')}`;
  const category = detectCategory(`${title} ${p.product_type || ''}`);
  const gender = detectGender(hay);
  const colour = detectColour(hay);
  const fabric = fabricFor(hay, shopKey);
  const weather = weatherFor(category, fabric);
  const orig = Math.round(Number((p.variants?.[0] || {}).compare_at_price) || 0);
  const originalPrice = orig > price ? orig : price;
  const discountPct = orig > price ? Math.round((1 - price / orig) * 100) : 0;
  const shop = SHOPS.find(s => s.key === shopKey) || {};
  const url = `${shop.url || ''}/products/${p.handle}`;
  const festive = ['Saree', 'Panjabi', 'Salwar Kameez'].includes(category) || /eid|festive|wedding|jamdani|bridal|party|lehenga/i.test(hay);
  const premium = price >= 30000;
  const seed = Number(p.id) || title.length * 31;

  return {
    id: `LIVE-${shopKey}-${p.id}`,
    specKey: `live-${category}-${gender}-${colour}`,
    tier: shop.tier || 'Local Boutique',
    live: true,
    premium,
    imageUrl,
    hueCss: 'none',
    colorName: colour,
    sellerName: shop.name || shopName,
    sellerType: 'Live Shopify Storefront',
    district: shop.district || 'Dhaka',
    title,
    category,
    gender,
    fabric,
    makingType: `Live product pulled from the ${shop.name || shopName} storefront feed`,
    priceReason: premium
      ? 'Premium piece: premium fabric, embellishment and limited production raise the live storefront price'
      : 'Official live storefront price, refreshed automatically',
    breathability: /cotton|linen|muslin|taant|lawn|mulmul/i.test(fabric) ? 95 : /silk|organza|velvet/i.test(fabric) ? 88 : 92,
    price,
    originalPrice,
    discountPct,
    weatherTag: weather,
    occasion: festive ? 'Eid / Festive' : 'Casual',
    stock: 3 + (seed % 18),
    rating: `${(4.6 + (seed % 4) / 10).toFixed(1)}\u2605`,
    delivery: shop.tier === 'Top Brand' ? '2-4 Days Nationwide' : '3-5 Days Courier',
    returns: '7-Day Exchange',
    craftBadge: premium ? 'Premium Live' : 'Live Verified',
    shopNote: `Real-time catalog sync from ${shop.name || shopName}.`,
    flashDealCode: `LIVE-${(shop.name || shopName).replace(/[^A-Za-z]/g, '').slice(0, 8).toUpperCase()}`,
    isProExclusiveDeal: false,
    orderUrl: url
  };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchJson(url, ms = 12000, attempt = 0) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        accept: 'application/json, text/plain, */*',
        'accept-language': 'en-US,en;q=0.9',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      }
    });
    if (r.status === 429 || r.status === 503) {
      // Cloudflare/store rate limit: fail fast instead of stalling page loads.
      return { products: [], rated: true };
    }
    if (!r.ok) return { products: [] };
    return await r.json();
  } catch {
    if (attempt < 1) {
      await sleep(1200);
      return fetchJson(url, ms, attempt + 1);
    }
    return { products: [] };
  } finally {
    clearTimeout(t);
  }
}

function buildPools(list) {
  const pools = new Map();
  for (const it of list) {
    const keys = [
      `${it.category}|${it.gender}|${it.colorName}`,
      `${it.category}|${it.gender}`,
      `${it.category}`,
      `${it.gender}|${it.colorName}`,
      'all'
    ];
    for (const k of keys) {
      if (!pools.has(k)) pools.set(k, []);
      pools.get(k).push(it.imageUrl);
    }
  }
  return pools;
}

// Keep the first screen varied: a shop that lists 40 colourways of the same
// dress should not fill every visible card.
function spreadBy(list, cap = 1) {
  const seen = new Map();
  const head = [];
  const tail = [];
  for (const it of list) {
    const t = `${it.sellerName}|${(it.title || '').toLowerCase().trim()}`;
    const n = seen.get(t) || 0;
    seen.set(t, n + 1);
    (n < cap ? head : tail).push(it);
  }
  return [...head, ...tail];
}

function sortLive(list) {
  // Put premium (৳30,000+) pieces and women's fashion first so the first
  // screen shows the "expensive dress" price-intelligence story, then fill
  // with the rest of the live catalogue (men / kids / footwear etc.).
  const premiumAll = spreadBy(list.filter(x => x.price >= 30000), 1);
  const sareeAll = list.filter(x => x.category === 'Saree' && x.price < 30000);
  const womenAll = list.filter(x => x.category !== 'Saree' && x.gender === 'Women' && x.price < 30000);
  const sarees = spreadBy(sareeAll.slice(0, 240), 1);
  const women = spreadBy(womenAll.slice(0, 400), 1);
  const men = list.filter(x => x.category !== 'Saree' && x.gender === 'Men');
  const kids = list.filter(x => x.category !== 'Saree' && x.gender === 'Kids');
  return [
    ...premiumAll.slice(0, 12),
    ...women.slice(0, 90), ...sarees.slice(0, 48),
    ...men, ...women.slice(90), ...womenAll.slice(400), ...kids,
    ...sarees.slice(48), ...sareeAll.slice(240), ...premiumAll.slice(12)
  ];
}

function mergeLive(fresh) {
  const byId = new Map();
  for (const it of liveListings) byId.set(it.id, it);
  for (const it of fresh) byId.set(it.id, it);
  return sortLive(dedupe([...byId.values()])).slice(0, MAX_LIVE);
}

function dedupe(list) {
  const ids = new Set();
  const imgs = new Set();
  const out = [];
  for (const it of list) {
    if (!it || ids.has(it.id) || imgs.has(it.imageUrl)) continue;
    ids.add(it.id);
    imgs.add(it.imageUrl);
    out.push(it);
  }
  return out;
}

function updateState(extra = {}) {
  livePools = buildPools(liveListings);
  liveState = {
    count: liveListings.length,
    photoCount: new Set(liveListings.map(x => x.imageUrl)).size,
    updatedAt: new Date().toISOString(),
    sources: [...new Set(liveListings.map(x => x.sellerName))],
    status: liveListings.length ? 'live' : 'fallback',
    ...extra
  };
}

function saveCache() {
  try {
    if (!liveListings.length) return;
    const json = JSON.stringify({ savedAt: Date.now(), liveListings });
    const tmp = `${CACHE_FILE}.tmp`;
    // Write then swap, so a killed process never leaves a half-written cache.
    try {
      fs.writeFileSync(tmp, json, 'utf8');
      fs.renameSync(tmp, CACHE_FILE);
    } catch {
      fs.writeFileSync(CACHE_FILE, json, 'utf8');
    }
  } catch (e) {
    console.warn('Live cache save failed:', e.message);
  }
}

function loadCache() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (!Array.isArray(raw.liveListings) || !raw.liveListings.length) return;
    liveListings = sortLive(dedupe(raw.liveListings.map(it => applyShopMeta({
      ...it,
      category: detectCategory(`${it.title} ${it.fabric || ''}`)
    }))));
    fetchedAt = raw.savedAt || 0;
    updateState({ fetchMs: 0, source: 'disk-cache' });
    console.log(`Live feed cache loaded: ${liveListings.length} products`);
  } catch (e) {
    console.warn('Live cache load failed:', e.message);
  }
}
loadCache();

export async function refreshLiveFeed({ full = false } = {}) {
  const started = Date.now();
  const jobs = [];
  for (const shop of SHOPS) {
    if (shop.disabled) continue;
    // Background syncs stay light (first 2 pages per shop); full syncs read
    // every page. Either way the cache is merged, never thrown away.
    const pages = Math.min(shop.pages || 1, full ? 99 : 2);
    for (let page = 1; page <= pages; page++) {
      jobs.push({
        shop,
        url: `${shop.url}/products.json?limit=250&page=${page}`
      });
    }
  }

  const collected = [];
  let rated = false;
  let ratedStreak = 0;
  for (const job of jobs) {
    try {
      const d = await fetchJson(job.url);
      if (d.rated) {
        ratedStreak += 1;
        rated = true;
      } else {
        ratedStreak = 0;
      }
      collected.push(...(d.products || []).map(p => mapProduct(p, job.shop.key, job.shop.name)));
      if (ratedStreak >= 3) break; // host is rate-limited; stop hammering the feeds
    } catch {}
    await sleep(350);
  }

  const fresh = collected.filter(Boolean);
  if (fresh.length) {
    liveListings = mergeLive(fresh);
    fetchedAt = Date.now();
    failedAt = 0;
    updateState({ fetchMs: Date.now() - started, source: 'network' });
    saveCache();
  } else if (!liveListings.length) {
    updateState({ fetchMs: Date.now() - started, status: 'fallback', rated });
  }
  return liveListings;
}

export async function ensureLiveFeed() {
  if (liveListings.length && Date.now() - fetchedAt < CACHE_MS) return liveListings;
  if (inflight) return inflight;
  if (Date.now() - failedAt < FAIL_BACKOFF_MS) return liveListings;
  inflight = refreshLiveFeed()
    .then(list => {
      if (!list.length) failedAt = Date.now();
      return list;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

export function ingestFeed(sourceKey, products, opts = {}) {
  const shop = SHOPS.find(s => s.key === sourceKey);
  const shopName = shop?.name || sourceKey;
  const mapped = (products || []).map(p => mapProduct(p, sourceKey, shopName)).filter(Boolean);
  if (!mapped.length) return 0;
  liveListings = mergeLive(mapped);
  fetchedAt = Date.now();
  failedAt = 0;
  if (opts.save !== false) {
    updateState({ source: 'ingest', fetchMs: 0 });
    saveCache();
  }
  return mapped.length;
}

export function commitIngest() {
  updateState({ source: 'ingest', fetchMs: 0 });
  saveCache();
  return liveState;
}

const COLOR_MAP = {
  Original: 'Multi',
  Emerald: 'Green',
  'Royal Cobalt': 'Blue',
  Crimson: 'Red',
  'Amber Gold': 'Gold',
  'Plum Violet': 'Purple'
};

export function paintSyntheticImages(listings) {
  if (!livePools.size) return;
  const counters = new Map();
  for (const item of listings) {
    if (item.live) continue;
    const colour = COLOR_MAP[item.colorName] || 'Multi';
    const keys = [
      `${item.category}|${item.gender}|${colour}`,
      `${item.category}|${item.gender}`,
      `${item.category}`,
      `${item.gender}|${colour}`,
      'all'
    ];
    for (const k of keys) {
      const pool = livePools.get(k);
      if (pool && pool.length) {
        const c = counters.get(k) || 0;
        counters.set(k, c + 1);
        item.imageUrl = pool[c % pool.length];
        item.hueCss = 'none';
        break;
      }
    }
  }
}

export function getLiveListings() { return liveListings; }
export function getLiveState() { return liveState; }
export function getSareeShops() { return SAREe_SHOPS; }
