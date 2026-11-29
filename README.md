<div align="center">
  <img src="public/logo.png" alt="Aether Logo" width="110" />
  <h1>AETHER — Bangladesh's Smart Cross-Brand Fashion Hub</h1>
  <p>
    <strong>2,830+ Curated Outfits across 6 Iconic Bangladeshi Brands • Interactive Body-Fit Intelligence • Bilingual AI Stylist • Banglalink AppLink OTP, Subscription &amp; SMS Alerts</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Banglalink-AppQuest%202.0-orange?style=for-the-badge" alt="AppQuest 2.0" />
    <img src="https://img.shields.io/badge/AppLink%20ID-APP__019245-6d28d9?style=for-the-badge" alt="AppLink ID" />
    <img src="https://img.shields.io/badge/Track-Inter--University%20(CUET)-0ea5e9?style=for-the-badge" alt="Inter-University Track" />
    <img src="https://img.shields.io/badge/Node.js-Express-16a34a?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js Express" />
  </p>

  <p>
    <a href="#key-features">Features</a> •
    <a href="#banglalink-applink-integration">AppLink APIs</a> •
    <a href="#quick-start">Quick Start</a> •
    <a href="#project-structure">Structure</a> •
    <a href="#team-retro-reboot">Team</a>
  </p>
</div>

---

## Overview

**Aether** (`APP_019245`) solves fragmented online fashion shopping in Bangladesh by unifying **2,830+ outfits** from **Aarong, Yellow, Infinity, Sailor, Cats Eye, and Ecstasy**—including **630+ traditional & festive Sarees**—into a single intelligent discovery, sizing, and price-comparison hub powered by **Banglalink AppLink** and **Bilingual AI**.

> **Theme & Category:** Theme 3 (*Next-Gen Commerce &amp; Industrial Automation*) — Category `08 FinTech & Next-Gen Commerce` (UN SDGs 1, 8, 10)

---

## Key Features

- **Unified 6-Brand Catalog (2,830+ Items):** Live Shopify product ingestion from Yellow Clothing plus 4 live Bangladeshi Saree feeds (`blucheez.fashion`, `jotey.com.bd`, `trenzy.com.bd`, `muscarimart.com`) paired with balanced catalogs across Aarong, Infinity, Sailor, Cats Eye, and Ecstasy.
- **630+ Saree / Sari Collection (105 per Brand):** Dedicated coverage across Dhakai Jamdani, Tangail Taant Cotton, Rajshahi Silk, Katan Zari, Muslin, and Monipuri Sarees with non-repeating colour- and category-matched visuals.
- **Strict Gender & Category Separation:** Regex-validated `Women`, `Men`, and `Kids` (`Boys` / `Girls`) tabs plus smart word-boundary search (`shirt` excludes `t-shirt` and `polo`; `sari`/`saree` synonyms).
- **Interactive Body & Fit Profile:** Calculates exact Bangladeshi size (`S` to `XXL`) from Height (`cm`), Weight (`kg`), Body Type, and Chest/Bust, enabling 1-click **Find My Fit** filtering.
- **Smart Outfit Comparison & Budget Combo:** Compares up to 3 outfits side-by-side with **Best Value savings**, **Craft**, **Fabric Feel**, **Occasion**, **Care Guide**, **Your Fit Match**, and **Why This Price?** insights, plus auto-builds multi-item outfit combos within a target `Tk` budget.
- **Sub-Second Bilingual AI Fashion Buddy:** Understands **Bangla, Banglish, and English** via a parallel `Promise.any()` race between Groq (`meta-llama/llama-4-scout-17b-16e-instruct`) and Gemini (`gemini-3.5-flash-lite`) with catalog-backed fallback and clickable outfit cards.

---

## Banglalink AppLink Integration

Aether integrates **Banglalink AppLink** (`APP_019245`) as its core authentication, subscription, and notification layer, enabling any Banglalink subscriber to unlock Pro features using their mobile balance.

<details>
<summary><strong>Click to expand AppLink API Endpoints &amp; User Flows</strong></summary>

| Feature | Local Backend Route | AppLink Endpoint | Role &amp; Charging |
| :--- | :--- | :--- | :--- |
| **OTP Request** | `POST /api/otp/request` | `POST /otp/request` | Sends 5-minute 6-digit OTP to `tel:88019...` and returns `referenceNo` |
| **OTP Verify &amp; Subscribe** | `POST /api/otp/verify` | `POST /otp/verify` | Verifies PIN and activates daily Aether Pro (`Tk 1.00/day`) |
| **1-Tap Unsubscribe** | `POST /api/subscription/unsubscribe` | `POST /subscription/send` | Cancels Pro subscription (`action: "0"`) cleanly |
| **Price-Drop SMS Alert** | `POST /api/sms/send` | `POST /sms/send` | Sends Mobile-Terminated (MT) deal alerts (`Tk 2.00/SMS`) |

> **Sandbox &amp; Production Readiness:** `server.js` implements full JSON-RPC payloads against `https://api.applink.com.bd` with a clean `S1000` demo fallback while live `APPLINK_PASSWORD` provisioning is pending.

</details>

---

## Quick Start

<details>
<summary><strong>Click to expand Local Setup &amp; Environment Configuration</strong></summary>

### 1. Clone the Repository
```bash
git clone [https://github.com/Nafizur-Rahman-25/Aether-AppQuest-2.0.git](https://github.com/Nafizur-Rahman-25/Aether-AppQuest-2.0.git)
cd Aether-AppQuest-2.0
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env` file in the project root (never commit `.env` to Git):
```env
PORT=3000
APPLINK_APP_ID=APP_019245
APPLINK_PASSWORD=PENDING_APPROVAL
GROQ_API_KEY=your_groq_api_key
GEMINI_API_KEY=your_gemini_api_key
```

### 4. Start the Server
```bash
node server.js
```
Open `http://localhost:3000` in your browser.

</details>

---

## Project Structure

<details>
<summary><strong>Click to expand Repository File Tree</strong></summary>

```text
Aether-AppQuest-2.0/
├── public/
│   ├── index.html          # Responsive UI, custom neon filters, Fit Profile, Smart Compare & AI chat
│   ├── logo.png            # Aether brand logo
│   ├── image.jpg           # Brand visual asset
│   ├── myfitprofile.jpg    # My Fit Profile visual asset
│   └── chatbot.mp4         # Animated floating AI Fashion Buddy avatar
├── server.js               # Express server, Shopify/Saree live ingestion, AI race & AppLink APIs
├── package.json            # Project metadata & dependencies
├── package-lock.json       # Locked dependency tree
└── .gitignore              # Excludes node_modules/, .env, and .DS_Store
```

</details>

---

## Open-Source, Third-Party &amp; AI Disclosures

<details>
<summary><strong>Click to expand Tools &amp; Libraries Used (AppQuest 2.0 Compliance)</strong></summary>

- **Runtime &amp; Backend:** Node.js, Express.js, `dotenv`
- **Frontend Styling:** Tailwind CSS (CDN), Vanilla JavaScript, Google Fonts
- **AI &amp; LLM Services:** Groq API (`meta-llama/llama-4-scout-17b-16e-instruct`), Google Gemini API (`gemini-3.5-flash-lite`)
- **Telecom API:** Banglalink AppLink (`OTP`, `Subscription`, `SMS MT`)
- **Live Product Feeds:** Public Shopify JSON feeds (`yellowclothing.net`, `blucheez.fashion`, `jotey.com.bd`, `trenzy.com.bd`, `muscarimart.com`)

</details>

---

## Team Retro Reboot

**University:** Chittagong University of Engineering and Technology (**CUET**)

| Role | Name | Email | GitHub |
| :--- | :--- | :--- | :--- |
| **Team Leader** | Md. Nafizur Rahman Nafiz | `nafizurrahman1367@gmail.com` | [@Nafizur-Rahman-25](https://github.com/Nafizur-Rahman-25) |
| **Team Member** | Mostain Billah Tasnim | `tasnimnamedboy@gmail.com` | — |