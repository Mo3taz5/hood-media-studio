/**
 * Hood Media Studio - Social Media Publishing Hub
 * Supports 1-Click Quick Sharing (Twitter/X, Instagram, Facebook, Meta Business Suite, WhatsApp, Telegram)
 * and Automated Webhook Dispatch (Discord, n8n, Make.com, Zapier)
 */

export const STORAGE_KEY_SOCIAL = 'hood_social_config';

/**
 * Curated gaming hashtags organized by platform & ecosystem.
 */
export const GAMING_HASHTAG_PACKS = {
  general: ['#ألعاب', '#Gaming', '#HoodMedia', '#اخبار_الالعاب', '#العاب_فيديو'],
  playstation: ['#PS5', '#PlayStation', '#بلايستيشن', '#سوني', '#PlayStation5'],
  xbox: ['#Xbox', '#XboxSeriesX', '#GamePass', '#اكسبوكس', '#XboxSeriesS'],
  pc: ['#PCGaming', '#Steam', '#بي_سي', '#ستيم', '#RTX'],
  trending: ['#GTA6', '#GamingNews', '#تسريبات', '#تحديث_جديد', '#العاب']
};

/**
 * Character limit boundaries per social platform.
 */
export const PLATFORM_LIMITS = {
  twitter: 280,
  x: 280,
  instagram: 2200,
  facebook: 63206,
  threads: 500,
  general: 1000
};

/**
 * Retrieve saved social publisher configuration from localStorage.
 */
export function getPublisherConfig() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_SOCIAL) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        webhookUrl: parsed.webhookUrl || '',
        webhookType: parsed.webhookType || 'discord',
        autoDownloadImage: parsed.autoDownloadImage ?? true,
        autoCopyCaption: parsed.autoCopyCaption ?? true,
        customPrefix: parsed.customPrefix || ''
      };
    }
  } catch {
    /* fallback to defaults */
  }
  return {
    webhookUrl: '',
    webhookType: 'discord',
    autoDownloadImage: true,
    autoCopyCaption: true,
    customPrefix: ''
  };
}

/**
 * Save social publisher configuration into localStorage.
 */
export function savePublisherConfig(cfg) {
  if (typeof localStorage === 'undefined') return;
  const current = getPublisherConfig();
  const merged = { ...current, ...cfg };
  localStorage.setItem(STORAGE_KEY_SOCIAL, JSON.stringify(merged));
}

/**
 * Format caption text optimized for specific social media platform algorithms & constraints.
 */
export function formatPlatformCaption({
  headline = '',
  details = '',
  tag = '',
  game = '',
  platform = 'general',
  customHashtags = []
} = {}) {
  const cleanHeadline = String(headline || '').replace(/\*/g, '').trim();
  const cleanTag = String(tag || '').replace(/\*/g, '').trim();
  const cleanGame = String(game || '').replace(/\*/g, '').trim();
  const normPlatform = String(platform || 'general').toLowerCase().trim();

  // Normalize details lines (stripping bullet markers and whitespace)
  const rawDetails = Array.isArray(details)
    ? details
    : String(details || '').split('\n');
  const cleanLines = rawDetails
    .map(line => String(line || '').replace(/^[\s•▪️\-\*]+/, '').trim())
    .filter(line => line.length > 0);

  // Platform: Twitter / X (Strict <= 280 chars)
  if (normPlatform === 'twitter' || normPlatform === 'x') {
    const hook = cleanTag ? `🚨 [${cleanTag}] ${cleanHeadline}` : `🚨 ${cleanHeadline}`;
    const prominentBullet = cleanLines.length > 0 ? `▪️ ${cleanLines[0]}` : '';
    const gameTagHashtag = cleanGame ? `#${cleanGame.replace(/[^\p{L}\p{N}_]/gu, '')}` : '';

    const candidateTags = [
      ...customHashtags,
      ...(gameTagHashtag ? [gameTagHashtag] : []),
      '#Gaming',
      '#اخبار_الالعاب'
    ].filter(Boolean);
    const uniqueTags = [...new Set(candidateTags)].slice(0, 3);
    const tagsStr = uniqueTags.join(' ');
    const gameLine = cleanGame ? `🎮 ${cleanGame}` : '';

    // Permutation candidates in descending richness - all keeping hashtags
    const candidates = [
      [hook, prominentBullet, gameLine, tagsStr].filter(Boolean).join('\n\n'),
      [hook, prominentBullet, tagsStr].filter(Boolean).join('\n\n'),
      [hook, gameLine, tagsStr].filter(Boolean).join('\n\n'),
      [hook, tagsStr].filter(Boolean).join('\n\n')
    ];

    for (const candidate of candidates) {
      if (candidate.length <= 280) {
        return candidate;
      }
    }

    // Gracefully truncate hook with ellipsis while preserving hashtags
    const suffix = tagsStr ? `\n\n${tagsStr}` : '';
    const budget = Math.max(10, 280 - suffix.length);
    const truncatedHook = hook.length > budget
      ? hook.slice(0, budget - 1).trim() + '…'
      : hook;
    return `${truncatedHook}${suffix}`;
  }

  // Platform: Instagram (Rich hook, bullets, CTA, 10-15 hashtags)
  if (normPlatform === 'instagram') {
    const hook = cleanTag ? `🚨 [${cleanTag}] ${cleanHeadline} 🎮` : `🚨 ${cleanHeadline} 🎮`;
    const bulletBlock = cleanLines.length > 0
      ? cleanLines.map(l => `▪️ ${l}`).join('\n')
      : '';
    const gameLine = cleanGame ? `🎮 اللعبة: ${cleanGame}` : '';
    const cta = '💬 شاركونا رأيكم بالتعليقات! هل أنتم متحمسون؟ 👇';

    const gameHashtag = cleanGame ? `#${cleanGame.replace(/[^\p{L}\p{N}_]/gu, '')}` : '';
    const pool = [
      ...customHashtags,
      ...(gameHashtag ? [gameHashtag] : []),
      ...GAMING_HASHTAG_PACKS.general,
      ...GAMING_HASHTAG_PACKS.trending,
      ...GAMING_HASHTAG_PACKS.playstation,
      ...GAMING_HASHTAG_PACKS.xbox,
      ...GAMING_HASHTAG_PACKS.pc
    ].filter(Boolean);
    const uniqueTags = [...new Set(pool)].slice(0, 15);
    const hashtagsBlock = uniqueTags.join(' ');

    return [hook, bulletBlock, gameLine, cta, hashtagsBlock]
      .filter(Boolean)
      .join('\n\n');
  }

  // Platform: Facebook (Narrative, full bullets, discussion prompt, hashtags)
  if (normPlatform === 'facebook') {
    const hook = cleanTag ? `🚨 [${cleanTag}] ${cleanHeadline}` : `🚨 ${cleanHeadline}`;
    const bulletBlock = cleanLines.length > 0
      ? cleanLines.map(l => `▪️ ${l}`).join('\n')
      : '';
    const gameLine = cleanGame ? `🎮 اللعبة: ${cleanGame}` : '';
    const prompt = '📢 شاركونا رأيكم في التعليقات، وما هي توقعاتكم للعبة؟';

    const gameHashtag = cleanGame ? `#${cleanGame.replace(/[^\p{L}\p{N}_]/gu, '')}` : '';
    const pool = [
      ...customHashtags,
      ...(gameHashtag ? [gameHashtag] : []),
      ...GAMING_HASHTAG_PACKS.general,
      ...GAMING_HASHTAG_PACKS.trending.slice(0, 3)
    ].filter(Boolean);
    const uniqueTags = [...new Set(pool)].slice(0, 7);
    const hashtagsBlock = uniqueTags.join(' ');

    return [hook, bulletBlock, gameLine, prompt, hashtagsBlock]
      .filter(Boolean)
      .join('\n\n');
  }

  // Platform: General (Balanced format)
  const hook = cleanTag ? `🚨 [${cleanTag}] ${cleanHeadline}` : `🚨 ${cleanHeadline}`;
  const bulletBlock = cleanLines.length > 0
    ? cleanLines.map(l => `▪️ ${l}`).join('\n')
    : '';
  const gameLine = cleanGame ? `🎮 اللعبة: ${cleanGame}` : '';
  const cta = '💬 شاركونا رأيكم في التعليقات!';
  const pool = [
    ...customHashtags,
    ...GAMING_HASHTAG_PACKS.general
  ].filter(Boolean);
  const genTags = [...new Set(pool)].slice(0, 5).join(' ');

  return [hook, bulletBlock, gameLine, cta, genTags]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Pure helper for copying PNG blob to clipboard via ClipboardItem.
 * Returns boolean true on success, false on failure or when unsupported.
 */
export async function copyImageBlobToClipboard(blob) {
  if (!blob || typeof navigator === 'undefined' || !navigator.clipboard || !navigator.clipboard.write) {
    return false;
  }
  if (typeof ClipboardItem === 'undefined') {
    return false;
  }
  try {
    const item = new ClipboardItem({ 'image/png': blob });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Check if the browser Web Share API supports sharing files.
 */
export function canUseWebShareWithFiles(file) {
  return typeof navigator !== 'undefined' &&
    Boolean(navigator.share) &&
    Boolean(navigator.canShare) &&
    Boolean(navigator.canShare({ files: [file] }));
}

/**
 * Share post via native Web Share API with attached image file.
 */
export async function sharePostViaWebShare({
  title = '',
  text = '',
  imageBlob = null,
  fileName = 'hood-post.png'
} = {}) {
  if (typeof navigator === 'undefined' || !navigator.share) {
    return false;
  }
  try {
    const shareData = {};
    if (title) shareData.title = title;
    if (text) shareData.text = text;

    if (imageBlob && typeof File !== 'undefined') {
      try {
        const file = new File([imageBlob], fileName, { type: imageBlob.type || 'image/png' });
        if (canUseWebShareWithFiles(file)) {
          shareData.files = [file];
        }
      } catch {
        /* proceed without file */
      }
    }

    await navigator.share(shareData);
    return true;
  } catch {
    return false;
  }
}

/**
 * Build intent share URLs for quick publishing across platforms.
 */
export function buildSocialShareUrls({ caption = '', url = '' } = {}) {
  const encText = encodeURIComponent(caption.trim());
  const encUrl = encodeURIComponent(url.trim());

  return {
    twitter: `https://twitter.com/intent/tweet?text=${encText}${url ? `&url=${encUrl}` : ''}`,
    x: `https://x.com/intent/post?text=${encText}${url ? `&url=${encUrl}` : ''}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?quote=${encText}${url ? `&u=${encUrl}` : ''}`,
    facebookComposer: 'https://www.facebook.com/',
    metaBusinessSuite: 'https://business.facebook.com/latest/composer',
    instagram: 'https://www.instagram.com/',
    instagramWeb: 'https://www.instagram.com/',
    whatsapp: `https://api.whatsapp.com/send?text=${encText}${url ? `%20${encUrl}` : ''}`,
    telegram: `https://t.me/share/url?text=${encText}${url ? `&url=${encUrl}` : ''}`,
    threads: `https://www.threads.net/intent/post?text=${encText}`,
    bluesky: `https://bsky.app/intent/compose?text=${encText}`
  };
}

/**
 * Format a rich embed payload for Discord webhooks.
 */
export function formatDiscordWebhookPayload({
  title = '',
  caption = '',
  game = '',
  tags = '',
  accentColor = '#7c6fff',
  timestamp = null
} = {}) {
  // Parse hex color into decimal for Discord
  const cleanHex = (accentColor || '#7c6fff').replace('#', '').trim();
  const colorDec = parseInt(cleanHex || '7c6fff', 16) || 0x7c6fff;

  const fields = [];
  if (game) fields.push({ name: '🎮 اللعبة', value: game, inline: true });
  if (tags) fields.push({ name: '🏷️ التصنيف', value: tags, inline: true });

  return {
    content: title ? `📢 **${title}**` : '📢 **تحديث ألعاب جديد من Hood Media Studio**',
    embeds: [
      {
        title: title || 'Hood Gaming News',
        description: caption || 'تحديث ألعاب جديد.',
        color: colorDec,
        fields,
        footer: {
          text: 'Hood Media Studio • Social Publishing Hub'
        },
        timestamp: (timestamp ? new Date(timestamp) : new Date()).toISOString()
      }
    ]
  };
}

/**
 * Format a generic JSON payload for n8n, Make.com, or custom webhooks.
 */
export function formatGenericWebhookPayload({
  title = '',
  caption = '',
  game = '',
  tags = '',
  language = 'ar',
  accentColor = '#7c6fff',
  imageBase64 = null
} = {}) {
  return {
    source: 'hood-media-studio',
    version: '1.0',
    title: title || 'Gaming News Update',
    caption: caption || '',
    game: game || '',
    tags: tags || '',
    language,
    accentColor,
    image: imageBase64 || null,
    timestamp: new Date().toISOString()
  };
}

/**
 * Dispatch a post to an external Webhook (Discord, n8n, Make.com, Zapier).
 */
export async function sendSocialWebhook(webhookUrl, data = {}, options = {}) {
  if (!webhookUrl || !webhookUrl.trim()) {
    throw new Error('يرجى تحديد رابط Webhook صالح أولاً.');
  }

  const type = options.type || 'discord';
  const payload = type === 'discord'
    ? formatDiscordWebhookPayload(data)
    : formatGenericWebhookPayload(data);

  const fetcher = options.fetcher || (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetcher) {
    throw new Error('بيئة التشغيل الحالية لا تدعم إرسال طلبات الشبكة (fetch).');
  }

  const res = await fetcher(webhookUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    let errBody = '';
    try { errBody = await res.text(); } catch { /* ignore */ }
    throw new Error(`فشل إرسال Webhook (رمز الاستجابة ${res.status}): ${errBody || res.statusText}`);
  }

  return {
    success: true,
    status: res.status
  };
}

/**
 * Execute 1-Click Quick Publish flow:
 * 1. Copies caption to clipboard
 * 2. Attempts to copy image blob to clipboard (for direct Ctrl+V in social composers)
 * 3. Triggers download of generated image as fallback
 * 4. Returns destination share URL to open, Meta Suite URL, and status flags
 */
export async function prepareQuickPublish({
  caption = '',
  imageBlob = null,
  platform = 'twitter',
  fileName = 'hood-post.png'
} = {}) {
  let copiedText = false;
  if (caption && typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(caption.trim());
      copiedText = true;
    } catch {
      copiedText = false;
    }
  }

  let copiedImage = false;
  if (imageBlob) {
    copiedImage = await copyImageBlobToClipboard(imageBlob);
  }

  let downloaded = false;
  if (imageBlob && typeof document !== 'undefined') {
    try {
      const url = URL.createObjectURL(imageBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      downloaded = true;
    } catch {
      downloaded = false;
    }
  }

  const urls = buildSocialShareUrls({ caption });
  const targetUrl = urls[platform] || urls.twitter;

  return {
    platform,
    targetUrl,
    metaSuiteUrl: 'https://business.facebook.com/latest/composer',
    copiedText,
    copiedImage,
    downloaded,
    copied: copiedText
  };
}
