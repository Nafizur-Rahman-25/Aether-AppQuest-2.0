# Aether 2.0 — Weather-Adaptive BD Style & Marketplace

**Team:** Retro Reboot (CUET) | **Track:** Inter-University | **AppLink ID:** `APP_019281`  
**Live Deployment:** https://aether-ojwh.onrender.com  
**Health Endpoint:** https://aether-ojwh.onrender.com/health  

## Overview
Aether 2.0 is a climate-smart Bangladeshi fashion marketplace, digital wardrobe, and Banglalink AppLink carrier-billed stylist built for all 8 divisions of Bangladesh.

### Key Innovations
1. **Zero-Scraping Partner & F-Commerce Marketplace:** Local boutiques and F-Commerce pages publish inventory directly (`POST /api/marketplace/listings`), while major national brands appear in a compliant Style Directory with direct official store links.
2. **Pro Subscription (`৳1/day` via Banglalink AppLink):** Unlocks weather-triggered 20–31% flash deal SMS alerts, morning commute fabric briefs, and 2-way offline SMS styling (`aether [city]` to `21213`).
3. **My Digital Wardrobe (`Smart Closet`):** Matches outfits from clothes the user already owns based on live Open-Meteo temperature, humidity, and rain probability.
4. **Bilingual AI Stylist (EN / বাংলা):** Parallel Groq Llama 3.3 + Gemini 2.5 Flash race with deterministic climate fallback.

## Banglalink AppLink Endpoints (`APP_019281`)
- `POST /api/otp/request` -> `/otp/request`
- `POST /api/otp/verify` -> `/otp/verify` (activates `৳1/day` Pro)
- `POST /api/subscription/unsubscribe` -> `/subscription/send` (`action: "0"`)
- `POST /api/sms/send` -> `/sms/send` (Flash Deal & Commute MT SMS)
- `POST /api/sms/receive` -> MO SMS Webhook (`21213`, keyword `aether`)

## Open-Source & Third-Party Disclosures
- **Backend/Frontend:** Node.js, Express, CORS, dotenv, Vanilla HTML/CSS/JS
- **Weather Data:** Open-Meteo Forecast API
- **AI Models:** Groq (`llama-3.3-70b-versatile`) & Google Gemini (`gemini-2.5-flash`)
- **Telco APIs:** Banglalink AppLink (`APP_019281`)
