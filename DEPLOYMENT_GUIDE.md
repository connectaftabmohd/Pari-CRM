# PARI COLLECTION — Setup, Deployment & Testing Guide

**Business:** Pari Collection — Women's Clothing & Fashion Boutique  
**Location:** Khairabad, Sitapur, Uttar Pradesh, India  
**Cost:** ₹0 / Free Tier (GitHub + Netlify + Google Sheets + Google Apps Script)

---

## 1. Google Sheets Database Setup (Free)

1. Open Google Sheets and create a new spreadsheet named **`Pari Collection CRM Database`**.
2. Go to **Extensions → Apps Script**.
3. Open `apps-script/Code.gs` from this repository and paste its full content into `Code.gs` inside Apps Script.
4. Click **Save**, select `setupDatabase` from the function dropdown, and click **Run**.
   - This automatically creates all **7 sheets**: `Customers`, `Purchases`, `Coupons`, `Campaigns`, `MessageLogs`, `Settings`, `AuditLogs` with formatted headers and default campaigns.
5. Open **Project Settings (Gear Icon) → Script Properties → Add Script Property**:
   - Property: `GAS_SHARED_SECRET`
   - Value: Create a strong 32+ character random passphrase (never share or place in frontend JS).
6. Click **Deploy → New Deployment → Web App**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Copy the generated **`Web app URL`**.

---

## 2. Environment Variables (AI Studio / Netlify)

Configure these private server-side environment variables in **AI Studio Secrets** or **Netlify Site Settings → Environment Variables**:

- `ADMIN_PASSWORD`: Strong admin password for `/admin` CRM login.
- `GAS_WEB_APP_URL`: Your deployed `https://script.google.com/macros/s/.../exec` URL.
- `GAS_SHARED_SECRET`: Must match the `GAS_SHARED_SECRET` Script Property in Google Apps Script.
- `SESSION_SECRET`: Random 32-character secret for signing Admin Bearer tokens.
- `WHATSAPP_SHOP_NUMBER`: Boutique WhatsApp Business number (10 digits or `91...`).

---

## 3. GitHub + Netlify Deployment

1. Push the repository to your GitHub account.
2. In Netlify, click **Add new site → Import an existing project** and select the repo.
3. Netlify reads `netlify.toml` automatically:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
4. Add the Environment Variables listed in Step 2 in Netlify.
5. Deploy! Your permanent QR registration URL is `https://YOUR-SITE.netlify.app/register`.

---

## 4. Shop Counter QR Code Setup

1. Sign in to `/admin` → **QR Counter Poster**.
2. Set your live site URL (e.g. `https://paricollection.netlify.app`).
3. Download the high-resolution PNG or click **Print Shop Counter Poster** to place at the billing counter.

---

## 5. End-to-End Testing Checklist

1. **QR Registration (`/register`)**: Register with a valid 10-digit Indian mobile (`98...`). Confirm sequential ID `PARI-000001` and redirection to `/success`.
2. **Duplicate Prevention**: Re-submit the exact same mobile number (with or without `+91` / `0`). Confirm the system returns the existing `PARI-000001` without creating a duplicate customer or second coupon.
3. **Scratch Card (`/scratch/:code`)**: Scratch the silver coating with mouse or touch. Refresh the page and confirm the same reward remains locked.
4. **Purchase Entry & Redemption (`/admin`)**: Record a bill in **Record Sale** using `PARI-000001`, check coupon minimum spend validation, and verify repeat customer / lifetime spend updates.
5. **WhatsApp Marketing**: Filter opted-in members, preview personalized messages, and verify **Click-to-Chat** opens `wa.me/91...` and writes to `MessageLogs`. Opted-out customers are strictly blocked.
6. **Security**: Verify `/api/admin/overview` returns `401 Unauthorized` without a valid Admin Bearer token, and `/register` never exposes full customer phone numbers.
