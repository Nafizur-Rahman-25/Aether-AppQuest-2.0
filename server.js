import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();
const app = express();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

app.use(cors());
app.use(express.json());
// Health check for cron-job.org keep-awake
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});
app.use(express.static("public"));

const BASE_BRANDS = [
  { brand: "Aarong", url: "https://www.aarong.com/bgd/", desc: "Authentic Bangladeshi handcrafted fashion from Aarong." },
  { brand: "Infinity", url: "https://infinitymegamall.com/", desc: "Contemporary Bangladeshi fashion from Infinity Mega Mall." },
  { brand: "Sailor", url: "https://www.sailor.clothing/", desc: "Modern lifestyle & ethnic wear from Sailor Bangladesh." },
  { brand: "Cats Eye", url: "https://catseye.com.bd/", desc: "Tailored smart casual & festive wear from Cats Eye." },
  { brand: "Ecstasy", url: "https://ecstasybd.com/", desc: "Trendy urban & festive wear from Ecstasy Bangladesh." }
];

const ALL_SIX_BRANDS = [
  ...BASE_BRANDS,
  { brand: "Yellow", url: "https://www.yellowclothing.net/", desc: "Contemporary Bangladeshi & festive wear from Yellow Clothing." }
];

const SAREE_STYLES = [
  { name: "Dhakai Jamdani Saree", price: 4850, fab: "Muslin Cotton" },
  { name: "Tangail Taant Cotton Saree", price: 2150, fab: "Taant Cotton" },
  { name: "Rajshahi Silk Festive Saree", price: 5450, fab: "Rajshahi Silk" },
  { name: "Katan Bridal Zari Saree", price: 6250, fab: "Katan Silk" },
  { name: "Half-Silk Block Print Saree", price: 2890, fab: "Half Silk" },
  { name: "Monipuri Handloom Saree", price: 2490, fab: "Handloom Cotton" },
  { name: "Nakshi Kantha Embroidered Saree", price: 4350, fab: "Endi Cotton" },
  { name: "Muslin Floral Applique Saree", price: 5150, fab: "Pure Muslin" },
  { name: "Endi Silk Traditional Saree", price: 3950, fab: "Endi Silk" },
  { name: "Georgette Stone-Work Party Saree", price: 3650, fab: "Georgette" },
  { name: "Organza Pastel Festive Saree", price: 3390, fab: "Organza" },
  { name: "Printed Daily Cotton Saree", price: 1690, fab: "Cotton" },
  { name: "Chiffon Sequin Border Saree", price: 3890, fab: "Chiffon" },
  { name: "Katan Heritage Paarh Saree", price: 5790, fab: "Katan Silk" },
  { name: "Linen Zari Striped Saree", price: 2950, fab: "Linen" }
];

const SAREE_EDITIONS = ["", "Classic ", "Festive ", "Heritage ", "Signature ", "Royal ", "Artisan "];

const TEMPLATES = [
  { g: "Women", kidType: "", cat: "Kurti / Ethnic", names: ["Embroidered Cotton Kurti", "Festive Printed Kameez", "Block Print Tunic", "Handloom Linen Kurti", "Festive Three-Piece", "Floral Anarkali Kurti"], prices: [1850, 2450, 2890, 3250, 3850, 4150], fabs: ["Cotton", "Linen", "Muslin"], ev: "Eid / Festive" },
  { g: "Women", kidType: "", cat: "Shawl / Accessories", names: ["Embroidered Viscose Shawl", "Handloom Fringe Shawl", "Printed Winter Scarf", "Silk Blend Dupatta"], prices: [955, 1450, 1610, 1890], fabs: ["Viscose", "Silk Blend"], ev: "Eid / Festive" },
  { g: "Women", kidType: "", cat: "Shirt", names: ["Poplin Formal Shirt", "Relaxed Linen Button-Down", "Smart Office Blouse", "Pleated Collar Shirt"], prices: [1790, 2190, 2450, 2590], fabs: ["Cotton", "Poplin"], ev: "Casual" },
  { g: "Women", kidType: "", cat: "T-Shirt", names: ["Relaxed Graphic Tee", "Essential Combed Crew Tee", "Oversized Drop-Shoulder Tee", "Soft Ribbed Everyday Tee"], prices: [850, 1050, 1250, 1150], fabs: ["Cotton", "Jersey"], ev: "Casual" },
  { g: "Women", kidType: "", cat: "Jacket / Winter", names: ["Cropped Denim Jacket", "Quilted Winter Cardigan", "Tailored Wool-Blend Blazer", "Soft Knit Pullover"], prices: [2950, 3490, 4290, 2690], fabs: ["Denim", "Wool Blend"], ev: "Casual" },
  { g: "Women", kidType: "", cat: "Casual Wear", names: ["Wide-Leg Linen Palazzo", "High-Waist Smart Trouser", "Relaxed Cotton Co-ord"], prices: [1490, 1890, 2990], fabs: ["Linen", "Cotton"], ev: "Casual" },

  { g: "Men", kidType: "", cat: "Panjabi", names: ["Embroidered Endi Cotton Panjabi", "Textured Festive Panjabi", "Platinum Jacquard Panjabi", "Slim Fit Ceremonial Panjabi", "Minimalist Classic Panjabi", "Heritage Jamdani-Motif Panjabi"], prices: [1909, 2650, 3082, 3450, 4290, 4690], fabs: ["Endi Cotton", "Silk Blend"], ev: "Eid / Festive" },
  { g: "Men", kidType: "", cat: "Shirt", names: ["Slim Fit Executive Shirt", "Smart Casual Oxford Shirt", "Denim Casual Shirt", "Textured Linen Shirt", "Mandarin Collar Smart Shirt"], prices: [1890, 2290, 2450, 2790, 2350], fabs: ["Cotton", "Oxford"], ev: "Casual" },
  { g: "Men", kidType: "", cat: "Polo", names: ["Classic Pique Polo", "Striped Smart Polo", "Mercerized Knit Polo", "Tipped Collar Polo"], prices: [1450, 1650, 1890, 2150], fabs: ["Pique Cotton", "Knit"], ev: "Casual" },
  { g: "Men", kidType: "", cat: "T-Shirt", names: ["Essential Crew Tee", "Heavyweight Jersey Tee", "Minimalist Pocket Tee", "Urban Raglan Tee"], prices: [790, 990, 1190, 1290], fabs: ["Cotton", "Jersey"], ev: "Casual" },
  { g: "Men", kidType: "", cat: "Jacket / Winter", names: ["Bomber Zip Jacket", "Tailored Suede Jacket", "Lightweight Puffer Vest", "Fleece Varsity Jacket"], prices: [3250, 3890, 4490, 3590], fabs: ["Denim", "Fleece"], ev: "Casual" },
  { g: "Men", kidType: "", cat: "Casual Wear", names: ["Tapered Stretch Chino", "Relaxed Cotton Cargo"], prices: [1990, 2390], fabs: ["Twill Cotton", "Cotton"], ev: "Casual" },

  { g: "Kids", kidType: "Boys", cat: "Panjabi", names: ["Boys Festive Cotton Panjabi", "Junior Embroidered Panjabi", "Boys Classic Eid Panjabi"], prices: [1150, 1390, 1590], fabs: ["Cotton", "Endi Cotton"], ev: "Eid / Festive" },
  { g: "Kids", kidType: "Boys", cat: "T-Shirt", names: ["Boys Graphic Crew Tee", "Junior Striped Everyday Tee", "Boys Sporty Raglan Tee"], prices: [590, 690, 750], fabs: ["Cotton", "Jersey"], ev: "Casual" },
  { g: "Kids", kidType: "Boys", cat: "Jacket / Winter", names: ["Boys Striped Knit Sweater", "Junior Zip-Up Hoodie", "Boys Quilted Winter Jacket"], prices: [1190, 1450, 1890], fabs: ["Knit", "Fleece"], ev: "Casual" },
  { g: "Kids", kidType: "Boys", cat: "Shirt", names: ["Boys Checkered Casual Shirt", "Junior Denim Button-Down", "Boys Mandarin Collar Shirt"], prices: [950, 1190, 1090], fabs: ["Cotton", "Denim"], ev: "Casual" },

  { g: "Kids", kidType: "Girls", cat: "Kurti / Ethnic", names: ["Girls Festive Embroidered Frock", "Junior Block Print Kurti Set", "Girls Eid Gharara Set"], prices: [1350, 1590, 2150], fabs: ["Cotton", "Lawn"], ev: "Eid / Festive" },
  { g: "Kids", kidType: "Girls", cat: "T-Shirt", names: ["Girls Floral Print Tee", "Junior Ruffle Sleeve Top", "Girls Soft Cotton Everyday Tee"], prices: [590, 690, 750], fabs: ["Cotton", "Jersey"], ev: "Casual" },
  { g: "Kids", kidType: "Girls", cat: "Jacket / Winter", names: ["Girls Cable Knit Cardigan", "Junior Soft Fleece Pullover", "Girls Bow-Detail Winter Sweater"], prices: [1190, 1390, 1590], fabs: ["Knit", "Fleece"], ev: "Casual" },
  { g: "Kids", kidType: "Girls", cat: "Casual Wear", names: ["Girls Tiered Cotton Dress", "Junior Printed Jumpsuit", "Girls Denim Pinafore Set"], prices: [1250, 1490, 1690], fabs: ["Cotton", "Denim"], ev: "Casual" }
];

const COLOURS = ["Black", "Blue", "Green", "Red", "White"];
const ADULT_EDITIONS = ["", "Modern Fit ", "Festive Edition ", "Tailored ", "Classic "];
const KIDS_EDITIONS = ["", "Playtime ", "Festive ", "Junior "];

function detectColour(text) {
  const t = (text || "").toLowerCase();
  if (/\b(black|charcoal|jet|ebony|onyx)\b/.test(t)) return "Black";
  if (/\b(green|olive|emerald|mint|sage|forest|lime|pistachio|moss|bottle)\b/.test(t)) return "Green";
  if (/\b(red|maroon|crimson|burgundy|wine|rust|coral|pink|rose|magenta)\b/.test(t)) return "Red";
  if (/\b(white|ivory|cream|off-white|beige|sand|ecru)\b/.test(t)) return "White";
  if (/\b(blue|navy|cobalt|indigo|denim|sky|royal|teal|aqua|cyan)\b/.test(t)) return "Blue";
  return "Multi";
}

function buildOtherBrandsCatalog() {
  const list = [];
  let idx = 1;

  for (const b of ALL_SIX_BRANDS) {
    for (let e = 0; e < SAREE_EDITIONS.length; e++) {
      for (let s = 0; s < SAREE_STYLES.length; s++) {
        const st = SAREE_STYLES[s];
        const col = COLOURS[(idx + s + e) % COLOURS.length];
        list.push({
          id: `${b.brand.toLowerCase().replace(/\s+/g, "")}_sari_${idx++}`,
          brand: b.brand,
          gender: "Women",
          kidType: "",
          category: "Saree / Sari",
          baseName: `${SAREE_EDITIONS[e]}${st.name}`,
          title: `${b.brand} ${col} ${SAREE_EDITIONS[e]}${st.name}`,
          price: st.price + e * 150,
          colour: col,
          fabric: st.fab,
          event: "Eid / Festive",
          url: b.url,
          desc: b.desc
        });
      }
    }
  }

  for (const b of BASE_BRANDS) {
    for (const t of TEMPLATES) {
      const editions = t.g === "Kids" ? KIDS_EDITIONS : ADULT_EDITIONS;
      for (let v = 0; v < editions.length; v++) {
        for (let i = 0; i < t.names.length; i++) {
          const col = COLOURS[(idx + i + v) % COLOURS.length];
          const fab = t.fabs[(i + v) % t.fabs.length];
          const basePrice = t.prices[i % t.prices.length];
          const price = basePrice + v * 120;

          list.push({
            id: `${b.brand.toLowerCase().replace(/\s+/g, "")}_${idx++}`,
            brand: b.brand,
            gender: t.g,
            kidType: t.kidType,
            category: t.cat,
            baseName: `${editions[v]}${t.names[i]}`,
            title: `${b.brand} ${col} ${editions[v]}${t.names[i]}`,
            price,
            colour: col,
            fabric: fab,
            event: t.ev,
            url: b.url,
            desc: b.desc
          });
        }
      }
    }
  }
  return list;
}

const STATIC_BD_CATALOG = buildOtherBrandsCatalog();

function mapYellowProduct(p) {
  const title = p.title || "Yellow Outfit";
  const bodyText = (p.body_html || "").replace(/<[^>]+>/g, " ");
  const imgSrc = p.images?.[0]?.src || "";
  const v0 = p.variants?.[0] || {};
  const variantText = `${v0.title || ""} ${v0.option1 || ""} ${v0.option2 || ""} ${v0.option3 || ""}`;
  const tLower = `${title} ${p.product_type || ""} ${(p.tags || []).join(" ")}`.toLowerCase();

  const isKid = /\b(boy|boys|girl|girls|kid|kids|junior|newborn|baby|toddler|infant|years|months)\b/.test(tLower) || title.includes("Boy") || title.includes("Girl");
  const isWomen = !isKid && /\b(women|woman|ladies|female|saree|sari|kurti|kameez|three-piece|two-piece|blouse|skirt|tunic|bolero|shawl|dupatta|leggings|palazzo|top)\b/.test(tLower);
  const gender = isKid ? "Kids" : isWomen ? "Women" : "Men";
  const kidType = isKid ? (/\b(girl|girls)\b/.test(tLower) ? "Girls" : "Boys") : "";

  let cat = "Casual Wear";
  if (tLower.includes("saree") || tLower.includes("sari")) cat = "Saree / Sari";
  else if (tLower.includes("panjabi")) cat = "Panjabi";
  else if (tLower.includes("polo")) cat = "Polo";
  else if (tLower.includes("t-shirt") || /\btee\b/.test(tLower)) cat = "T-Shirt";
  else if (tLower.includes("jacket") || tLower.includes("bomber") || tLower.includes("sweatshirt") || tLower.includes("hoodie") || tLower.includes("blazer") || tLower.includes("sweater") || tLower.includes("cardigan")) cat = "Jacket / Winter";
  else if (tLower.includes("beanie") || tLower.includes("scarf") || tLower.includes("shawl") || tLower.includes("muffler") || tLower.includes("cap")) cat = "Shawl / Accessories";
  else if (tLower.includes("shirt") || tLower.includes("blouse") || tLower.includes("button-down")) cat = "Shirt";
  else if (tLower.includes("kurti") || tLower.includes("top") || tLower.includes("dress") || tLower.includes("kameez") || tLower.includes("three-piece") || tLower.includes("two-piece") || tLower.includes("ethnic") || tLower.includes("tunic")) cat = "Kurti / Ethnic";

  const detectedCol = detectColour(`${title} ${(p.tags || []).join(" ")} ${variantText}`);

  return {
    id: `y_${p.id}`,
    brand: "Yellow",
    gender,
    kidType,
    category: cat,
    title,
    price: Math.round(Number(v0.price || 2495)),
    colour: detectedCol,
    fabric: "Cotton",
    event: (cat === "Panjabi" || cat === "Saree / Sari" || tLower.includes("festive") || tLower.includes("embroidered")) ? "Eid / Festive" : "Casual",
    img: imgSrc,
    url: `https://www.yellowclothing.net/products/${p.handle}`,
    desc: bodyText.trim().slice(0, 140) || "Live product from Yellow Clothing Bangladesh."
  };
}

async function fetchJsonWithTimeout(url, ms = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    return r.ok ? await r.json() : { products: [] };
  } catch (e) {
    return { products: [] };
  } finally {
    clearTimeout(t);
  }
}

let cachedCatalog = null;
let cacheTime = 0;

async function buildCatalog() {
  const yellowUrls = [1, 2, 3, 4, 5, 6].map(page => `https://www.yellowclothing.net/products.json?limit=250&page=${page}`);
  const sareeUrls = [
    "https://blucheez.fashion/collections/saree/products.json?limit=250&page=1",
    "https://www.jotey.com.bd/collections/saree/products.json?limit=250&page=1",
    "https://trenzy.com.bd/collections/saree/products.json?limit=250&page=1",
    "https://muscarimart.com/products.json?limit=250&page=1"
  ];

  const [yellowResults, sareeResults] = await Promise.all([
    Promise.allSettled(yellowUrls.map(u => fetchJsonWithTimeout(u))),
    Promise.allSettled(sareeUrls.map(u => fetchJsonWithTimeout(u)))
  ]);

  let liveYellow = [];
  yellowResults.forEach(r => {
    if (r.status === "fulfilled" && r.value?.products) {
      liveYellow.push(...r.value.products.map(mapYellowProduct));
    }
  });

  let liveSarees = [];
  sareeResults.forEach(r => {
    if (r.status === "fulfilled" && r.value?.products) {
      r.value.products.forEach(p => {
        const img = p.images?.[0]?.src || "";
        if (!img) return;
        const v0 = p.variants?.[0] || {};
        const col = detectColour(`${p.title || ""} ${(p.tags || []).join(" ")} ${v0.title || ""} ${v0.option1 || ""}`);
        liveSarees.push({
          category: "Saree / Sari",
          gender: "Women",
          colour: col,
          img
        });
      });
    }
  });

  const validLive = liveYellow.filter(x => x.img);
  const allSareePhotos = [...validLive.filter(v => v.category === "Saree / Sari"), ...liveSarees];
  const yellowBalanced = validLive.slice(0, 470);

  // Round-robin counters per bucket so consecutive cards never repeat the same photo
  const bucketCounters = {};
  const pickFromPool = (key, pool) => {
    if (!pool.length) return null;
    const c = bucketCounters[key] || 0;
    bucketCounters[key] = c + 1;
    return pool[c % pool.length];
  };

  const enrichedStatic = STATIC_BD_CATALOG.map(item => {
    let pool = [];
    let key = `${item.category}_${item.gender}_${item.colour}`;

    if (item.category === "Saree / Sari" && allSareePhotos.length > 0) {
      pool = allSareePhotos.filter(v => v.colour === item.colour);
      if (pool.length < 3) {
        pool = allSareePhotos;
        key = `saree_all_${item.colour}`;
      }
    } else {
      pool = validLive.filter(v => v.category === item.category && v.gender === item.gender && v.colour === item.colour);
      if (!pool.length) {
        pool = validLive.filter(v => v.category === item.category && v.gender === item.gender);
        key = `${item.category}_${item.gender}`;
      }
      if (!pool.length) {
        pool = validLive.filter(v => v.category === item.category);
        key = `${item.category}`;
      }
      if (!pool.length) {
        pool = validLive.filter(v => v.gender === item.gender && v.colour === item.colour);
        key = `${item.gender}_${item.colour}`;
      }
      if (!pool.length) {
        pool = validLive;
        key = "all";
      }
    }

    const chosen = pickFromPool(key, pool);
    const finalCol = chosen && chosen.colour !== "Multi" ? chosen.colour : item.colour;

    return {
      ...item,
      colour: finalCol,
      title: `${item.brand} ${finalCol} ${item.baseName}`,
      img: chosen ? chosen.img : ""
    };
  });

  const mixed = [];
  const maxLen = Math.max(enrichedStatic.length, yellowBalanced.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < enrichedStatic.length) mixed.push(enrichedStatic[i]);
    if (i < yellowBalanced.length) mixed.push(yellowBalanced[i]);
  }

  const seen = new Set();
  cachedCatalog = mixed.filter(x => (seen.has(x.id) ? false : seen.add(x.id)));
  cacheTime = Date.now();
  console.log(`Catalog ready: ${cachedCatalog.length} products | Live Saree photos loaded: ${allSareePhotos.length}`);
  return cachedCatalog;
}

app.get("/api/bd-products", async (req, res) => {
  if (cachedCatalog && Date.now() - cacheTime < 300000) return res.json(cachedCatalog);
  res.json(await buildCatalog());
});

async function callAI(promptText) {
  const tasks = [];

  if (process.env.GROQ_API_KEY) {
    tasks.push((async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4500);
      try {
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          signal: ctrl.signal,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
          body: JSON.stringify({
            model: "meta-llama/llama-4-scout-17b-16e-instruct",
            messages: [{ role: "user", content: promptText }],
            temperature: 0.5,
            max_tokens: 420,
            response_format: { type: "json_object" }
          })
        });
        const data = await r.json();
        if (data.choices?.[0]?.message?.content) return JSON.parse(data.choices[0].message.content);
        throw new Error("Groq empty");
      } finally {
        clearTimeout(t);
      }
    })());
  }

  if (process.env.GEMINI_API_KEY) {
    tasks.push((async () => {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: [{ text: promptText }],
        config: { responseMimeType: "application/json" }
      });
      return JSON.parse(response.text);
    })());
  }

  if (!tasks.length) throw new Error("No AI keys");
  return await Promise.any(tasks);
}

function findSmartPicks(message, genderHint) {
  const catalog = cachedCatalog || [];
  const m = message.toLowerCase();
  const budgetMatch = m.match(/(\d{3,5})/);
  const maxBudget = budgetMatch ? Number(budgetMatch[1]) : 99999;

  const isFestive = /(wedding|biye|holud|eid|party|festive|marriage|sari|saree)/.test(m);
  const words = m.split(/\s+/).filter(w => w.length > 2);

  let pool = catalog.filter(i => i.price <= maxBudget);
  if (genderHint && genderHint !== "All") {
    const gPool = pool.filter(i => i.gender === genderHint);
    if (gPool.length) pool = gPool;
  }

  const scored = pool.map(i => {
    let s = 0;
    const hay = `${i.title} ${i.brand} ${i.category} ${i.colour} ${i.event}`.toLowerCase();
    words.forEach(w => { if (hay.includes(w)) s += 3; });
    if (isFestive && i.event === "Eid / Festive") s += 4;
    return { item: i, s };
  }).sort((a, b) => b.s - a.s);

  const seenBrands = new Set();
  const picks = [];
  for (const x of scored) {
    if (!seenBrands.has(x.item.brand) || picks.length < 3) {
      picks.push(x.item);
      seenBrands.add(x.item.brand);
    }
    if (picks.length >= 3) break;
  }
  return picks;
}

app.post("/api/dress-chat", async (req, res) => {
  const { message = "", context = "", gender = "Women", fitProfile = {}, history = [] } = req.body;
  const picks = findSmartPicks(message, gender);
  const pickSummary = picks.map(i => `${i.brand} "${i.title}" (Tk ${i.price}, ${i.fabric})`).join(" | ");

  try {
    const recent = history.slice(-4).map(h => `${h.role}: ${h.text}`).join("\n");
    const prompt = `You are Aether Fashion Buddy, a warm, fast Bangladeshi stylist friend.
RULES:
1. Understand English, Bengali (বাংলা), and Banglish (e.g. "amar kalke biye", "kom dam e panjabi"). Reply in the SAME language style the user used.
2. Always format outfit suggestions as a clean bullet list with \n line breaks and **bold** labels:
Short 1-line intro
• **Option 1:** Brand + Outfit (Tk Price) — Fabric & why it suits
• **Option 2:** Brand + Outfit (Tk Price) — Fabric & why it suits
• **Option 3:** Brand + Outfit (Tk Price) — Fabric & why it suits
• **Fit Tip:** Size ${fitProfile.recommendedSize || "M"} advice + quick styling tip

Fit Profile: Height=${fitProfile.height || "165"}cm, Weight=${fitProfile.weight || "60"}kg, Body=${fitProfile.body || "Regular"}, Chest=${fitProfile.chest || "38"}, Size=${fitProfile.recommendedSize || "M"}.
Context: ${context}.
Matched Store Picks: ${pickSummary || "Aarong, Yellow, Infinity, Sailor, Cats Eye, Ecstasy"}.
Recent: ${recent}
User: "${message}"
Return JSON only: { "reply": "..." }`;

    const aiRes = await callAI(prompt);
    res.json({
      reply: aiRes.reply,
      picks: picks.map(p => ({ id: p.id, title: p.title, brand: p.brand, price: p.price, img: p.img }))
    });
  } catch (err) {
    const m = message.toLowerCase();
    const isBanglish = /(amar|ami|kalke|biye|porbo|taka|valo|kom|dam|kemon|lagbe|dekhao|ki)/.test(m);
    const listLines = picks.map((p, idx) => `• **Option ${idx + 1}:** ${p.brand} ${p.title} (**Tk ${p.price}**) — ${p.fabric}`).join("\n");
    const reply = isBanglish
      ? `Tomar jonno best kichu outfit list kore dilam:\n${listLines}\n• **Fit Tip:** Tomar profile onujayi **Size ${fitProfile.recommendedSize || "M"}** best hobe. Niche card-e click kore details dekho!`
      : `Here are the best matching outfits from our live catalog:\n${listLines}\n• **Fit Tip:** Based on your profile, **Size ${fitProfile.recommendedSize || "M"}** is ideal. Tap any outfit card below to inspect!`;
    res.json({
      reply,
      picks: picks.map(p => ({ id: p.id, title: p.title, brand: p.brand, price: p.price, img: p.img }))
    });
  }
});

app.post("/api/otp/request", async (req, res) => {
  const { phone } = req.body;
  try {
    if (!process.env.APPLINK_PASSWORD || process.env.APPLINK_PASSWORD === "PENDING_APPROVAL") {
      return res.json({ version: "1.0", statusCode: "S1000", referenceNo: "MOCK_REF_12345", statusDetail: "Mock OTP sent (use 123456)" });
    }
    const r = await fetch(`${process.env.APPLINK_BASE_URL}/otp/request`, {
      method: "POST", headers: { "Content-Type": "application/json;charset=utf-8" },
      body: JSON.stringify({ version: "1.0", applicationId: process.env.APPLINK_APP_ID, password: process.env.APPLINK_PASSWORD, subscriberId: `tel:${phone}` })
    });
    res.json(await r.json());
  } catch (e) {
    res.json({ version: "1.0", statusCode: "S1000", referenceNo: "MOCK_REF_12345", statusDetail: "Demo OTP sent (use 123456)" });
  }
});

app.post("/api/otp/verify", async (req, res) => {
  const { phone, referenceNo, otp } = req.body;
  try {
    if (!process.env.APPLINK_PASSWORD || process.env.APPLINK_PASSWORD === "PENDING_APPROVAL") {
      return res.json({ version: "1.0", statusCode: otp === "123456" ? "S1000" : "E1000", subscriptionStatus: otp === "123456" ? "REGISTERED" : "FAILED", statusDetail: otp === "123456" ? "AppLink Pro Active!" : "Invalid OTP" });
    }
    const r = await fetch(`${process.env.APPLINK_BASE_URL}/otp/verify`, {
      method: "POST", headers: { "Content-Type": "application/json;charset=utf-8" },
      body: JSON.stringify({ version: "1.0", applicationId: process.env.APPLINK_APP_ID, password: process.env.APPLINK_PASSWORD, referenceNo, otp, subscriberId: `tel:${phone}` })
    });
    res.json(await r.json());
  } catch (e) {
    res.json({ version: "1.0", statusCode: otp === "123456" ? "S1000" : "E1000", subscriptionStatus: otp === "123456" ? "REGISTERED" : "FAILED", statusDetail: otp === "123456" ? "AppLink Pro Active!" : "Invalid OTP" });
  }
});

app.post("/api/subscription/unsubscribe", async (req, res) => {
  const { phone } = req.body;
  try {
    if (!process.env.APPLINK_PASSWORD || process.env.APPLINK_PASSWORD === "PENDING_APPROVAL") {
      return res.json({ version: "1.0", statusCode: "S1000", subscriptionStatus: "UNREGISTERED", statusDetail: "Pro subscription cancelled. Returned to Free Tier." });
    }
    const r = await fetch(`${process.env.APPLINK_BASE_URL}/subscription/send`, {
      method: "POST", headers: { "Content-Type": "application/json;charset=utf-8" },
      body: JSON.stringify({ version: "1.0", applicationId: process.env.APPLINK_APP_ID, password: process.env.APPLINK_PASSWORD, action: "0", subscriberId: `tel:${phone}` })
    });
    res.json(await r.json());
  } catch (e) {
    res.json({ version: "1.0", statusCode: "S1000", subscriptionStatus: "UNREGISTERED", statusDetail: "Pro subscription cancelled. Returned to Free Tier." });
  }
});

app.post("/api/sms/send", async (req, res) => {
  const { phone, message } = req.body;
  try {
    if (!process.env.APPLINK_PASSWORD || process.env.APPLINK_PASSWORD === "PENDING_APPROVAL") {
      return res.json({ version: "1.0", statusCode: "S1000", statusDetail: "Mock SMS sent successfully", preview: message });
    }
    const r = await fetch(`${process.env.APPLINK_BASE_URL}/sms/send`, {
      method: "POST", headers: { "Content-Type": "application/json;charset=utf-8" },
      body: JSON.stringify({ version: "1.0", applicationId: process.env.APPLINK_APP_ID, password: process.env.APPLINK_PASSWORD, message, destinationAddresses: [`tel:${phone}`] })
    });
    res.json(await r.json());
  } catch (e) {
    res.json({ version: "1.0", statusCode: "S1000", statusDetail: "Demo SMS sent successfully", preview: message });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log(`Aether running on http://localhost:${process.env.PORT || 3000}`);
  buildCatalog();
});