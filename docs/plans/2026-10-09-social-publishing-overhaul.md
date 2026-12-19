# Social Media Publishing Hub Overhaul (Instagram, Facebook & X)
**Date:** 2026-10-09  
**Target Facility:** Hood Media Studio (`D:\studio`)  
**Objective:** Transform the Social Media Publishing Suite for Instagram, Facebook, and X (Twitter) into a production-grade, multi-platform publishing powerhouse with platform-tailored caption engines, smart clipboard copy (image + text), Web Share API integration, interactive live feed previews, gaming hashtag injectors, and Meta Business Suite deep-links.

---

## 1. Problem Statement & User Needs
- **User Request:** "حسن جزء النشر للانستا وفيس واكس" (Improve the publishing part for Instagram, Facebook, and X).
- **Current Limitations in `D:\studio`:**
  1. The caption was a single generic string for all platforms, not optimized for X's 280-character limit, Instagram's emoji/hashtag-heavy format, or Facebook's community-driven narrative.
  2. Clicking a platform only copied the caption text and downloaded the image file, requiring the user to manually locate the file and drag it into the browser.
  3. No live visual preview of how the post will look on X, Instagram, or Facebook feeds before publishing.
  4. Missing Meta Business Suite composer link (essential for Instagram & Facebook creators/pages).
  5. Missing quick hashtag injector tailored for gaming topics.
  6. Missing native Web Share API with attached files for 1-tap mobile/desktop OS sharing.

---

## 2. Technical Architecture & Component Breakdown

### 2.1 Module: `src/lib/social-publish.js`
- **Platform-Specific Caption Formatter (`formatPlatformCaption`)**:
  - `'twitter' | 'x'`: Punchy headline, core detail point, concise gaming tags, strict character count analysis, trimmed to <= 280 chars.
  - `'instagram'`: Hook emoji, structured bullet points, call to action, and dedicated clean block of 10-15 gaming hashtags.
  - `'facebook'`: Comprehensive narrative, bullet points, discussion prompt for comments, clean tags.
  - `'general'`: Balanced multi-purpose caption.
- **Hashtag Matrix (`GAMING_HASHTAG_PACKS`)**:
  - General gaming, PlayStation, Xbox, Nintendo, PC/Steam, Trending/Leakers.
- **Enhanced Intent & Deep-Link Registry (`buildSocialShareUrls`)**:
  - `x`: `https://x.com/intent/post?text=...` (with fallback to `twitter.com/intent/tweet`).
  - `facebook`: `https://www.facebook.com/sharer/sharer.php?quote=...` + Meta Business Suite Composer `https://business.facebook.com/latest/composer`.
  - `instagram`: Instagram Web `https://www.instagram.com/` + Meta Business Suite Composer `https://business.facebook.com/latest/composer`.
- **Advanced Clipboard & File Packaging (`prepareQuickPublish`)**:
  - Copies text caption to clipboard.
  - Copies image PNG blob to clipboard via `ClipboardItem` (when supported) so user can simply press `Ctrl+V` in Twitter/Facebook/Instagram composers without touching file selectors!
  - Downloads image as fallback file.
  - Supports `canShareFiles` and `sharePostViaWebShare` using native `navigator.share({ title, text, files: [file] })`.

### 2.2 Module: `index.html` (Social Publishing Dialog `#dlgPublish`)
- **Platform Selector Tabs**:
  - `𝕏 منصة X (تويتر)` • `📷 إنستغرام (Instagram)` • `👤 فيسبوك (Facebook)` • `⚡ النشر السريع للكل`.
- **Platform-Tailored Caption Studio**:
  - Dynamic character counter adapted to target platform (280 for X, 2200 for IG, 63206 for FB).
  - Hashtag pill badges for quick insertion/removal.
  - Format buttons: "توليد كابشن مخصص لـ 𝕏", "توليد كابشن إنستغرام", "توليد كابشن فيسبوك".
- **Interactive Live Feed Preview (معاينة حية للمنشور)**:
  - Segmented toggle: `[تحرير المنشور]` | `[معاينة حية على المنصة 👁️]`.
  - Realistic social feed card mockup:
    - Header with channel avatar, handle (`@hood_insiderz`), timestamp.
    - Formatted caption text with highlighted hashtags.
    - High-resolution preview of the generated post image.
    - Authentic action chrome (Like, Comment, Retweet/Share, Bookmark).
- **1-Click Action Hub**:
  - Primary button: `🚀 نشر سريع (نسخ الكابشن + نسخ الصورة للحافظة + فتح المنصة)`.
  - Meta Business Suite button: `🏢 فتح ناشر Meta Business Suite (فيس + انستا معاً)`.
  - Direct Device Share button: `📱 مشاركة عبر تطبيقات الجهاز (Web Share API)`.

### 2.3 Module: `src/style.css`
- 4-tier dark elevation token styling for preview card mockups (X dark card, Instagram modern card, Facebook feed card).
- Crisp badge chips, active states, and responsive layout.

### 2.4 Module: `src/main.js`
- Event listeners connecting platform tabs, hashtag pills, live preview rendering, clipboard image copying, and publishing dispatchers.

---

## 3. Phased Implementation Roadmap
- **Phase 1**: Core logic & Unit tests in `src/lib/social-publish.js` and `test/social-publish.test.js`.
- **Phase 2**: UI Structure in `index.html` (dialog tabs, preview mockup, hashtag pills).
- **Phase 3**: CSS Styling in `src/style.css` (dark elevation tokens, mockups).
- **Phase 4**: Event Wiring in `src/main.js` (platform tab switching, live preview, clipboard image copy, Meta Suite).
- **Phase 5**: Verification Gates (`npm test`, `npm run lint`, `npm run build`).
- **Phase 6**: Mandatory Iron Audit Gate (`inspector_general`).
