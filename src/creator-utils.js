import { norm, validEmail } from './lib.js';

/**
 * Multi-tenant creator platforms where the URL path identifies the individual creator.
 * Never collapse these to url.origin (which would just hit linktr.ee or beacons.ai homepage).
 */
export const MULTI_TENANT_CREATOR_HOSTS = new Set([
  'linktr.ee',
  'beacons.ai',
  'stan.store',
  'bio.site',
  'carrd.co',
  'taplink.cc',
  'hoo.be',
  'campsite.bio',
  'solo.to',
  'bento.me',
  'allmylinks.com',
  'milkshake.app',
  'lnk.bio',
  'linkin.bio',
  'koji.to',
  'direct.me',
  'about.me',
  'kit.co',
  'patreon.com',
  'ko-fi.com',
  'buymeacoffee.com',
  'substack.com',
  'medium.com',
  'podbean.com',
  'buzzsprout.com',
  'transistor.fm',
  'captivate.fm',
  'spreaker.com',
  'podcasters.spotify.com',
  'anchor.fm',
  'rss.com',
  'simplecast.com',
  'libsyn.com',
  'fireside.fm',
  'acast.com',
  'megaphone.fm',
  'pod.link'
]);

/**
 * Login-walled or bot-protected social platforms where SearXNG indexed snippets
 * often expose public business inquiry emails even when headless browsing is blocked.
 */
export const SOCIAL_CREATOR_HOSTS = new Set([
  'youtube.com',
  'youtu.be',
  'tiktok.com',
  'instagram.com',
  'twitch.tv',
  'kick.com',
  'x.com',
  'twitter.com',
  'threads.net',
  'podcasts.apple.com',
  'open.spotify.com',
  'rumble.com',
  'vimeo.com'
]);

/**
 * Infrastructure, search engine, news aggregator, and pure e-commerce domains to ignore.
 */
export const BLOCKED_HOST_RX =
  /(^|\.)(google\.|bing\.|duckduckgo\.|yahoo\.com$|baidu\.|yandex\.|cloudflare\.|example\.|localhost|w3\.org$|schema\.org$|wikipedia\.org$|wikimedia\.org$|amazon\.|ebay\.|etsy\.|walmart\.|aliexpress\.|shopify\.com$|myshopify\.com$|wordpress\.org$|wixpress\.com$|sentry\.io$|gravatar\.com$|fontawesome\.|jsdelivr\.|cdnjs\.|googleapis\.com$|gstatic\.com$|facebook\.com$|linkedin\.com$|pinterest\.com$|reddit\.com$|quora\.com$|github\.com$|stackoverflow\.com$|nytimes\.com$|forbes\.com$|bbc\.co\.uk$|cnn\.com$|theguardian\.com$|techcrunch\.com$|businessinsider\.com$|wikipedia\.org$)/i;

const JUNK_LOCAL_PART_RX =
  /^(no-?reply|donotreply|do-not-reply|noreply|mailer-daemon|postmaster|webmaster|hostmaster|abuse|spam|security|privacy|gdpr|dpo|legal|dmca|copyright|compliance|billing|invoice|invoices|accounting|finance|payroll|hr|careers|jobs|recruiting|support|help|helpdesk|service|customerservice|customer-service|orders|returns|shipping|fulfillment|sales|admin|administrator|root|sysadmin|devops|it|tech|feedback|newsletter|unsubscribe|subscribe|notifications|alerts|bounce|daemon|test|example|user|name|email|yourname|youremail|someone|placeholder|filler)$/i;

const JUNK_EMAIL_DOMAIN_RX =
  /(^|\.)(example\.(com|org|net)|test\.com|domain\.com|email\.com|yoursite\.com|yourdomain\.com|website\.com|sentry\.io|wixpress\.com|wix\.com|squarespace\.com|shopify\.com|myshopify\.com|linktr\.ee|beacons\.ai|stan\.store|carrd\.co|bio\.site|substack\.com|patreon\.com|youtube\.com|google\.com|tiktok\.com|instagram\.com|twitch\.tv|spotify\.com|apple\.com|cloudflare\.com|amazonaws\.com|googleusercontent\.com|github\.com|wordpress\.com|wordpress\.org|mailchimp\.com|sendgrid\.net|hubspot\.com|intercom\.io|zendesk\.com|freshdesk\.com|gravatar\.com)$/i;

const ASSET_EXTENSION_RX = /\.(png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf|eot|mp4|mp3|pdf|zip)$/i;

const EMAIL_RX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi;
const MAILTO_RX = /mailto:([^"'?#\s<>]+)/gi;

/**
 * Strips leading www. and returns lowercase hostname.
 */
export function cleanHost(hostname) {
  return String(hostname || '').toLowerCase().replace(/^www\./, '');
}

/**
 * Returns true if hostname belongs to a multi-tenant creator platform.
 */
export function isMultiTenantCreatorHost(hostname) {
  const host = cleanHost(hostname);
  if (MULTI_TENANT_CREATOR_HOSTS.has(host)) return true;
  for (const base of MULTI_TENANT_CREATOR_HOSTS) {
    if (host.endsWith('.' + base)) return true;
  }
  return false;
}

/**
 * Returns true if hostname belongs to a major social/creator platform.
 */
export function isSocialCreatorHost(hostname) {
  const host = cleanHost(hostname);
  if (SOCIAL_CREATOR_HOSTS.has(host)) return true;
  for (const base of SOCIAL_CREATOR_HOSTS) {
    if (host.endsWith('.' + base)) return true;
  }
  return false;
}

/**
 * Normalizes a candidate URL discovered from SearXNG.
 * - Preserves profile paths on multi-tenant creator platforms (e.g., linktr.ee/alexcreates)
 * - Keeps meaningful path on standalone sites while stripping tracking query params & fragments
 * - Returns null for blocked or non-HTTP(S) URLs
 */
export function normalizeCandidateUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = cleanHost(u.hostname);
    if (!host || BLOCKED_HOST_RX.test(host)) return null;

    // Strip query parameters and fragments
    const cleanPath = u.pathname.replace(/\/+$/, '');

    // Multi-tenant creator hubs need a non-empty path (unless hosted on a creator subdomain like alex.substack.com)
    if (MULTI_TENANT_CREATOR_HOSTS.has(host)) {
      if (!cleanPath || cleanPath === '') return null;
      // Ignore generic platform marketing/help pages
      if (/^\/(s|blog|help|pricing|about|terms|privacy|login|register|signup|discover|marketplace|features|enterprise)(\/|$)/i.test(cleanPath)) {
        return null;
      }
      return `${u.origin}${cleanPath}`;
    }

    // Subdomains of multi-tenant hubs (e.g., mypodcast.substack.com, alex.carrd.co, show.buzzsprout.com)
    if (isMultiTenantCreatorHost(host)) {
      return `${u.origin}${cleanPath || ''}`;
    }

    // Social platforms are handled via snippet extraction rather than full Playwright crawl
    if (isSocialCreatorHost(host)) {
      return `${u.origin}${cleanPath || ''}`;
    }

    // Standalone personal / creator / podcast website: preserve specific landing path if shallow
    if (cleanPath && cleanPath.split('/').length <= 3 && !/\.(xml|rss|json|pdf|jpg|png)$/i.test(cleanPath)) {
      return `${u.origin}${cleanPath}`;
    }
    return u.origin;
  } catch {
    return null;
  }
}

/**
 * Validates whether an email is a legitimate individual creator / influencer / podcaster
 * inquiry email (accepting both personal providers like Gmail/iCloud/Outlook and custom
 * creator domains, while filtering out noreply, support, e-commerce store ops, and junk).
 */
export function isCreatorEmail(rawEmail) {
  const email = norm(rawEmail).replace(/^mailto:/, '').replace(/[.,;:!?)\]>]+$/, '');
  if (!validEmail(email)) return false;
  if (email.length > 120) return false;
  if (ASSET_EXTENSION_RX.test(email)) return false;

  const [local, domain] = email.split('@');
  if (!local || !domain) return false;
  if (local.length < 2 || local.length > 64) return false;
  if (JUNK_LOCAL_PART_RX.test(local)) return false;
  if (/^(noreply|no-reply|donotreply|support|help|billing|orders|shipping|returns|legal|privacy|abuse|admin|sales|webmaster|postmaster)[+._-]/i.test(local)) {
    return false;
  }
  if (/^[0-9a-f]{16,}$/i.test(local)) return false; // hash/tracking addresses
  if (JUNK_EMAIL_DOMAIN_RX.test(domain)) return false;
  if (BLOCKED_HOST_RX.test(domain)) return false;

  return true;
}

/**
 * Extracts and deduplicates valid creator inquiry emails from both visible text and HTML mailto: links.
 */
export function extractCreatorEmails(text = '', html = '') {
  const found = new Set();

  // 1. Extract from mailto: links in HTML
  if (html) {
    let match;
    MAILTO_RX.lastIndex = 0;
    while ((match = MAILTO_RX.exec(html)) !== null) {
      let decoded = match[1];
      try {
        decoded = decodeURIComponent(decoded);
      } catch {}
      for (const candidate of decoded.split(/[,;]/)) {
        const cleaned = norm(candidate);
        if (isCreatorEmail(cleaned)) found.add(cleaned);
      }
    }
  }

  // 2. Extract from visible text
  if (text) {
    const matches = text.match(EMAIL_RX) || [];
    for (const raw of matches) {
      const cleaned = norm(raw);
      if (isCreatorEmail(cleaned)) found.add(cleaned);
    }
  }

  return [...found];
}

/**
 * Classifies whether a page/snippet represents an individual content creator, influencer,
 * podcaster, YouTuber, streamer, or short-form clipper (and rejects pure e-commerce stores).
 */
export function classifyCreatorProfile({ url = '', title = '', text = '', html = '' } = {}) {
  const combined = `${title}\n${text}`.slice(0, 25000);
  const lower = combined.toLowerCase();
  const htmlLower = String(html || '').slice(0, 60000).toLowerCase();

  let host = '';
  try {
    host = cleanHost(new URL(url).hostname);
  } catch {}

  // Reject pure e-commerce / Shopify storefronts unless strong creator/podcast signals dominate
  const isShopifyStore =
    /cdn\.shopify\.com|shopify\.theme|myshopify\.com|shopify-section/i.test(htmlLower) &&
    !/podcast|youtube\.com\/(@|channel|c\/)|tiktok\.com\/@|twitch\.tv\/|media kit|brand deals|sponsorship/i.test(combined);

  const isPureEcommerce =
    /\b(add to cart|free shipping on orders|shop all collections|checkout|woocommerce|drop ?shipping|wholesale inquiries)\b/i.test(lower) &&
    !/\b(podcast|youtuber|youtube channel|twitch|streamer|content creator|influencer|ugc creator|tiktok creator|media kit|video editor|clipper)\b/i.test(lower);

  if (isShopifyStore || isPureEcommerce) {
    return { isCreator: false, creatorType: 'none', score: 0, reasons: ['ecommerce_store_rejected'] };
  }

  const reasons = [];
  let score = 0;

  const typeScores = {
    podcaster: 0,
    youtuber: 0,
    streamer: 0,
    influencer: 0,
    clipper: 0,
    creator: 0
  };

  // Host-based signals
  if (isMultiTenantCreatorHost(host)) {
    score += 3;
    typeScores.creator += 2;
    reasons.push(`creator_hub:${host}`);
    if (/podbean|buzzsprout|transistor|captivate|spreaker|anchor|libsyn|simplecast|fireside|acast|megaphone|pod\.link|rss\.com/.test(host)) {
      typeScores.podcaster += 5;
      score += 3;
      reasons.push('podcast_host');
    }
  }

  if (isSocialCreatorHost(host)) {
    score += 3;
    reasons.push(`social_host:${host}`);
    if (/youtube\.com|youtu\.be/.test(host)) typeScores.youtuber += 5;
    if (/twitch\.tv|kick\.com/.test(host)) typeScores.streamer += 5;
    if (/tiktok\.com|instagram\.com|threads\.net/.test(host)) typeScores.influencer += 5;
    if (/podcasts\.apple\.com|open\.spotify\.com/.test(host)) typeScores.podcaster += 5;
  }

  // Content signals
  const signalRules = [
    { rx: /\b(podcast|podcaster|podcast host|new episodes?|listen on spotify|apple podcasts|guest inquiries|episode \d+|rss feed)\b/i, pts: 3, type: 'podcaster', tag: 'podcast_signal' },
    { rx: /\b(youtuber|youtube channel|subscribe on youtube|youtube\.com\/@|youtube\.com\/channel|youtube\.com\/c\/|vlogger|vlog|long-form videos?)\b/i, pts: 3, type: 'youtuber', tag: 'youtube_signal' },
    { rx: /\b(twitch|kick streamer|live ?streamer|streaming schedule|twitch\.tv\/|kick\.com\/|vtuber|vods?)\b/i, pts: 3, type: 'streamer', tag: 'streamer_signal' },
    { rx: /\b(influencer|tiktok creator|tiktok\.com\/@|instagram\.com\/|ugc creator|brand deals?|brand partnerships?|brand collaborations?|pr inquiries|media kit|rate card)\b/i, pts: 3, type: 'influencer', tag: 'influencer_signal' },
    { rx: /\b(clipper|short-form editor|shorts editor|reels editor|tiktok editor|video editor|clipping agency|viral clips?|retention editing)\b/i, pts: 3, type: 'clipper', tag: 'clipper_signal' },
    { rx: /\b(content creator|digital creator|video creator|filmmaker|storyteller|speaker|creator|subscribers|followers|work with me|business inquiries|for collabs?|sponsorship inquiries|booking inquiries)\b/i, pts: 2, type: 'creator', tag: 'creator_general' }
  ];

  for (const rule of signalRules) {
    if (rule.rx.test(combined) || (htmlLower && rule.rx.test(htmlLower))) {
      score += rule.pts;
      typeScores[rule.type] += rule.pts;
      reasons.push(rule.tag);
    }
  }

  // Pick dominant creator type
  let creatorType = 'creator';
  let bestTypeScore = 0;
  for (const [type, val] of Object.entries(typeScores)) {
    if (type !== 'creator' && val > bestTypeScore) {
      bestTypeScore = val;
      creatorType = type;
    }
  }

  // Require at least 3 points (e.g., creator platform + signal, or strong explicit creator/podcast/YouTube match)
  const isCreator = score >= 3;
  return { isCreator, creatorType: isCreator ? creatorType : 'none', score, reasons };
}

const CONTENT_ITEM_URL_RX =
  /(youtube\.com\/(watch|shorts\/|live\/|playlist)|youtu\.be\/|tiktok\.com\/[^/]+\/video\/|instagram\.com\/(p|reel|reels|tv)\/|twitch\.tv\/videos\/|open\.spotify\.com\/episode\/|podcasts\.apple\.com\/.*\/podcast\/.*\?i=|buzzsprout\.com\/[^/]+\/\d+|podbean\.com\/e\/)/i;

const INVALID_NAME_CHARS_RX = /["“”‘’?!#$%^*+=[\](){}<>…\\\/]/;

const HEADLINE_START_RX =
  /^(who|what|why|how|when|where|which|did|do|does|can|could|should|would|will|is|are|was|were|watch|listen|subscribe|contact|about|welcome|homepage|home\s+page|become\s+a|get\s+in\s+touch|work\s+with|partner\s+with|reach\s+out|sponsor(?:ship)?s?|advertise|apply|join|register|sign\s+up|book(?:ing)?|hire|meet|email|follow|buy|shop|order|top\s+\d+|best\s+\d+|\d+\s+(ways|tips|things|reasons|facts|minutes|hours|days|secrets)|ep\.?\s*#?\d+|episode\s*#?\d+|part\s*\d+|vol\.?\s*\d+|i\s+(tried|made|built|spent|tested|found|bought|asked|went|quit)|we\s+(tried|made|built|tested)|my\s+(honest|full|first|new|biggest)|the\s+(truth|secret|real|best|worst|ultimate|complete))\b/i;

const NON_NAME_PHRASE_RX =
  /\b(official\s+video|music\s+video|full\s+episode|podcast\s+episode|highlights|reaction|trailer|review|tutorial|unboxing|explained|ep\.?\s*#?\d+|s\d+e\d+|page\s+not\s+found|404|403|500|just\s+a\s+moment|access\s+denied|sign\s+in|log\s+in|home\s*page|welcome|contact|about\s+us|sponsors?|sponsorship|advertise|opportunities|levels|customer\s+support|store\s+finder|growth\s+agency|ecommerce|e-commerce|shopify|business|media\s+kit|rate\s+card|press\s+kit|faq|privacy|terms|disclaimer|sitemap|newsletter|playlists?|videos|linktree|beacons|stan\s+store|carrd|bio\.site|youtube|tiktok|instagram|twitch|spotify|apple\s+podcasts|buzzsprout|substack|patreon|bsky\.social)\b/i;

const GENERIC_SINGLE_WORD_RX =
  /^(us|uk|gb|ca|au|de|fr|es|it|in|jp|br|mx|nl|se|no|dk|pl|ie|nz|we|our|me|my|i|you|your|they|them|home|main|index|page|site|blog|news|info|mail|email|admin|team|staff|all|more|new|top|live|show|shows|podcast|podcasts|channel|creator|video|videos|clips|here|there|support|help|sales|press|media|hello|hi|hey|work|booking|bookings|collab|collabs|contact|about|welcome|sponsors?|business)$/i;

const EMAIL_ROLE_PART_RX =
  /^(info|hello|contact|collab|collabs|booking|bookings|business|inquiries|inquiry|press|media|mgmt|management|team|sponsor|sponsors|sponsorships?|podcast|pr|hi|hey|admin|sales|support|help|mail|email|work|ops|store|shop|official|clips|channel|studio|studios|hq|real|the|me|my|news)$/i;

const COUNTRY_SEGMENT_RX = /^(us|uk|gb|ca|au|de|fr|es|it|in|jp|br|mx|nl|se|no|dk|pl|ie|nz)$/i;

const HANDLE_DOMAIN_EXT_RX =
  /\.(com|net|org|co|io|tv|fm|me|ai|gg|be|social|app|store|shop|online|xyz|dev|tech|club|space|live|info|biz|edu|gov)$/i;

function isConfidentCreatorName(candidate) {
  const s = String(candidate || '').trim();
  if (s.length < 2 || s.length > 32) return false;
  if (INVALID_NAME_CHARS_RX.test(s)) return false;
  if (/^https?:\/\//i.test(s) || HANDLE_DOMAIN_EXT_RX.test(s) || /\.[a-z]{2,}\./i.test(s)) return false;
  if (/^\d+$/.test(s)) return false;
  if (/'s\s+videos$/i.test(s)) return false;

  const words = s.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 4) return false;
  if (words.length === 1 && GENERIC_SINGLE_WORD_RX.test(words[0])) return false;
  // Reject any long concatenated word with no internal capitalization (e.g. "Foodoriginspodcast", "Thecoopwithkit")
  if (words.some(w => w.length >= 13 && !/[a-z][A-Z]/.test(w))) return false;
  // Reject YouTube/social random video IDs (e.g. "0Mnnlf61fBs", "DbnUsGeW6Nk", "9ZLxYNt R00")
  if (words.length === 1 && /[0-9]/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s) && s.length >= 8) return false;
  if (words.length === 2 && s.replace(/\s+/g, '').length === 11 && /[0-9]/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s)) return false;
  if (HEADLINE_START_RX.test(s)) return false;
  if (NON_NAME_PHRASE_RX.test(s)) return false;

  // Reject all-caps shouts longer than a short acronym
  if (s.length > 6 && s === s.toUpperCase() && /[A-Z]/.test(s)) return false;

  return true;
}

/**
 * Extracts a clean, high-confidence creator / podcast / channel name from scraped
 * profile titles or profile URLs. Returns '' whenever uncertain so greetings stay
 * natural ("Hi there,") rather than inserting scraped video headlines.
 */
export function cleanCreatorName(rawTitle, url = '', email = '') {
  let handleFromUrl = '';
  let domainRoot = '';
  let isContentItemUrl = false;

  try {
    if (url) {
      const fullUrl = url.startsWith('http') ? url : `https://${url}`;
      const u = new URL(fullUrl);
      const host = cleanHost(u.hostname);
      const segments = u.pathname.split('/').filter(Boolean);
      isContentItemUrl = CONTENT_ITEM_URL_RX.test(fullUrl);

      if (MULTI_TENANT_CREATOR_HOSTS.has(host) || SOCIAL_CREATOR_HOSTS.has(host)) {
        // Never treat a video/short/episode/reel ID as a creator handle
        if (!isContentItemUrl) {
          // Skip leading country codes (e.g. podcasts.apple.com/us/podcast/...) and generic path prefixes
          const meaningful = segments.filter(
            seg => !COUNTRY_SEGMENT_RX.test(seg) && !/^(channel|c|user|show|shows|podcast|podcasts|in|p|reel|reels|watch|shorts|live|videos|episode|playlist|playlists|about|contact)$/i.test(seg)
          );
          const firstSeg = meaningful[0] || '';
          if (firstSeg && !/^id\d+$/i.test(firstSeg)) {
            handleFromUrl = firstSeg.replace(/^@/, '');
          }
        }
      } else {
        domainRoot = host.split('.')[0];
      }
    }
  } catch {}

  const formatSlug = slug => {
    if (!slug) return '';
    const spaced = slug.replace(/[-_.]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!spaced) return '';
    return spaced
      .split(' ')
      .map(w => (w.length > 0 ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
      .join(' ');
  };

  // Never trust a video/episode page title (e.g., YouTube watch title) as a person's name
  if (!isContentItemUrl && rawTitle && typeof rawTitle === 'string') {
    let s = rawTitle.trim().replace(/[®™©]/g, '');

    // Strip common platform suffixes
    s = s
      .replace(/\s*[|\-–—·•:]\s*(linktree|beacons|beacons\.ai|stan store|stan|carrd|bio\.site|substack|patreon|youtube|tiktok|instagram|twitch|kick|spotify|apple podcasts|podbean|buzzsprout|official website|official site|media kit|work with me|contact me|contact|about me|about|home|links?)\b.*$/i, '')
      .replace(/^(contact|about|work with me|media kit|home)\s*[|\-–—·•:]\s*/i, '')
      .replace(/\s*\(@[^)]+\)\s*/g, ' ')
      .trim();

    const parts = s.split(/\s+[|·•–—:]\s+|\s+-\s+/).map(p => p.trim()).filter(Boolean);
    let best = parts[0] || s;
    if (parts.length > 1) {
      const nonFluff = parts.filter(
        p => !/^(home|about|contact|links|blog|podcast episodes|media kit|influencer|content creator|youtuber|official)$/i.test(p)
      );
      if (nonFluff.length > 0) {
        best = nonFluff[0];
      }
    }

    best = best
      .replace(/\.(com|net|org|co|io|tv|fm|me|ai)$/i, '')
      .replace(/^@/, '')
      .trim();

    if (isConfidentCreatorName(best)) {
      return best;
    }
  }

  if (handleFromUrl && !/^[a-z0-9_-]{20,}$/i.test(handleFromUrl)) {
    const formatted = formatSlug(handleFromUrl);
    if (isConfidentCreatorName(formatted)) return formatted;
  }

  if (domainRoot && !/^(www|linktr|beacons|stan|carrd|substack|patreon|youtube|tiktok|instagram|twitch|spotify|apple|podbean|buzzsprout|youtu)$/i.test(domainRoot)) {
    if (domainRoot.includes('-')) {
      const formatted = formatSlug(domainRoot);
      if (isConfidentCreatorName(formatted)) return formatted;
    }
  }

  // Only derive a name from email when it is strictly First.Last / First_Last (never "Name Business" or middle-initial MD/DO handles)
  if (email && email.includes('@')) {
    const local = email.split('@')[0];
    if (/[._-]/.test(local)) {
      const rawParts = local.split(/[._-]+/).filter(Boolean);
      if (
        rawParts.length === 2 &&
        rawParts.every(p => /^[a-z]{2,12}$/i.test(p) && !EMAIL_ROLE_PART_RX.test(p))
      ) {
        const candidate = rawParts.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
        if (isConfidentCreatorName(candidate)) return candidate;
      }
    }
  }

  return '';
}

function getAudienceCopy(creatorType = 'creator') {
  switch (creatorType) {
    case 'podcaster':
      return {
        contextLine: 'I came across your podcast and wanted to share a tool we built for turning long-form episodes into short vertical clips without a monthly subscription.',
        uploadItem: 'Upload your podcast video file directly (MP4, MOV, MKV, or WebM — up to 3 hours and 1 GB).',
        framingItem: 'Automatic moment detection, active-speaker reframing (9:16, 1:1, or 16:9), and synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert).',
        reason: 'you produce podcast and video content and list a public contact email'
      };
    case 'youtuber':
      return {
        contextLine: 'I came across your channel and wanted to share a tool we built for turning long-form YouTube videos into short vertical clips without a monthly subscription.',
        uploadItem: 'Upload your video file directly (MP4, MOV, MKV, or WebM — up to 3 hours and 1 GB).',
        framingItem: 'Automatic highlight detection, active-speaker reframing (9:16, 1:1, or 16:9), and word-synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert).',
        reason: 'you publish video content and list a public business inquiry email'
      };
    case 'streamer':
      return {
        contextLine: 'I came across your stream content and wanted to share a tool we built for turning long VODs into short clips for TikTok, Reels, and Shorts without a monthly subscription.',
        uploadItem: 'Upload your stream or VOD file directly (MP4, MOV, MKV, or WebM — up to 3 hours and 1 GB).',
        framingItem: 'Automatic highlight detection, clean facecam and gameplay reframing (9:16, 1:1, or 16:9), and synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert).',
        reason: 'you publish stream content and list a public contact email'
      };
    case 'clipper':
      return {
        contextLine: 'I came across your short-form editing work and wanted to share a pay-per-video workflow we built at Quvirl for cutting long recordings into 3–8 finished clips.',
        uploadItem: 'Upload source recordings directly (MP4, MOV, MKV, or WebM — up to 3 hours and 1 GB).',
        framingItem: 'Automated hook detection, active-speaker reframing (9:16, 1:1, or 16:9), interactive timestamp trimming, and synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert).',
        reason: 'you work in short-form video editing and list a public contact email'
      };
    case 'influencer':
      return {
        contextLine: 'I came across your work and wanted to share a tool we built for repurposing long videos into short clips for TikTok, Reels, and Shorts without paying for another monthly subscription.',
        uploadItem: 'Upload your raw video file directly (MP4, MOV, MKV, or WebM — up to 3 hours and 1 GB).',
        framingItem: 'Automatic moment detection, active-speaker reframing (9:16, 1:1, or 16:9), and word-synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert).',
        reason: 'you publish digital creator content and list a public inquiry email'
      };
    default:
      return {
        contextLine: 'I came across your content and wanted to share a tool we built for turning long-form videos into short clips for TikTok, Reels, and Shorts without a monthly subscription.',
        uploadItem: 'Upload your video file directly (MP4, MOV, MKV, or WebM — up to 3 hours and 1 GB).',
        framingItem: 'Automatic highlight detection, active-speaker reframing (9:16, 1:1, or 16:9), and word-synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert).',
        reason: 'you publish video or creator content and list a public inquiry email'
      };
  }
}

/**
 * Generates a calm, human, non-promotional subject line (no dollar signs or spammy buzzwords).
 */
export function buildVideoLabSubject(creatorName, creatorType = 'creator') {
  const cleanName = isConfidentCreatorName(creatorName) ? String(creatorName).trim() : '';
  if (creatorType === 'podcaster') {
    if (!cleanName) return 'Turning long podcast episodes into short clips (pay per video)';
    return /\bpodcast\b/i.test(cleanName)
      ? `Short-form clips from ${cleanName} (pay per video)`
      : `Short-form clips from ${cleanName} episodes (pay per video)`;
  }
  if (creatorType === 'streamer') {
    return cleanName
      ? `Cutting ${cleanName} VODs into short clips (pay per video)`
      : 'Turning long stream VODs into short clips without a monthly plan';
  }
  if (creatorType === 'clipper') {
    return cleanName
      ? `Quvirl AI Video Lab — pay-per-video clipping workflow for ${cleanName}`
      : 'Pay-per-video short-form clipping workflow (Quvirl)';
  }
  return cleanName
    ? `Short-form clips from long videos — note for ${cleanName}`
    : 'Turning long videos into short clips without a monthly subscription';
}

/**
 * Generates a clean, concise, human-written plain-text email for Quvirl AI Video Lab.
 */
export function buildVideoLabTextEmail(creatorName, creatorType = 'creator') {
  const cleanName = isConfidentCreatorName(creatorName) ? String(creatorName).trim() : '';
  const greeting = cleanName ? `Hi ${cleanName},` : 'Hi there,';
  const copy = getAudienceCopy(creatorType);

  return `${greeting}

${copy.contextLine}

Quvirl AI Video Lab uses simple pay-per-video pricing ($4.50 per video project, paid only when you use it):

- Direct upload: ${copy.uploadItem}
- Reframing & captions: ${copy.framingItem}
- Clean exports: Interactive editor to adjust timing and styling, with unlimited 1080p 60fps MP4 exports and no watermarks per unlocked video.

If that could save time in your workflow, you can take a look here:
https://quvirl.com/videolab

P.S. If you share creator tools with your audience, our affiliate program pays 20% net commission on qualifying AI Video Lab sales for 1 month after a customer's first purchase (30-day tracking, automated payouts via Kelviq): https://quvirl.com/affiliates

Best regards,
The Quvirl Team
https://quvirl.com

---
You received this email because ${copy.reason}.
Reply "unsubscribe" if you would prefer not to hear from us again.`;
}

/**
 * Generates a clean, understated editorial HTML email (Stripe/Linear style) for Quvirl AI Video Lab.
 * Avoids heavy black neon cards, contradictory banner images, and spam-trigger formatting.
 */
export function buildVideoLabHtmlEmail(creatorName, subject, creatorType = 'creator') {
  const cleanName = isConfidentCreatorName(creatorName) ? String(creatorName).trim() : '';
  const greeting = cleanName ? `Hi ${cleanName},` : 'Hi there,';
  const copy = getAudienceCopy(creatorType);

  const escapeHtml = str =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const safeSubject = escapeHtml(subject);
  const safeGreeting = escapeHtml(greeting);

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${safeSubject}</title>
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; background-color: #f6f7f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1f2937; }
    @media only screen and (max-width: 600px) {
      .email-shell { padding: 16px 10px !important; }
      .email-card { border-radius: 10px !important; }
      .card-pad { padding: 24px 20px !important; }
      .header-pad { padding: 18px 20px !important; }
      .footer-pad { padding: 18px 20px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f6f7f9; color: #1f2937;">
<div style="display: none; max-height: 0; overflow: hidden; opacity: 0; color: transparent;">
  Turn long videos into short clips in 9:16, 1:1, or 16:9 with synced captions — $4.50 per video, no monthly subscription.
</div>
<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" class="email-shell" style="background-color: #f6f7f9; padding: 32px 16px;">
  <tr>
    <td align="center">
      <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" class="email-card" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">

        <!-- Minimal Brand Header -->
        <tr>
          <td class="header-pad" style="padding: 20px 32px; border-bottom: 1px solid #f1f5f9;">
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr>
                <td align="left" valign="middle">
                  <a href="https://quvirl.com/videolab" target="_blank" style="text-decoration: none; display: inline-block;">
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td valign="middle">
                          <img src="https://quvirl.com/logo.png" alt="Quvirl" width="24" height="24" style="display: block; width: 24px; height: 24px; border-radius: 6px; border: 0;" />
                        </td>
                        <td valign="middle" style="padding-left: 9px; font-size: 16px; font-weight: 700; color: #111827; letter-spacing: -0.2px;">
                          Quvirl
                        </td>
                      </tr>
                    </table>
                  </a>
                </td>
                <td align="right" valign="middle" style="font-size: 12px; font-weight: 500; color: #6b7280;">
                  AI Video Lab
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Body Copy -->
        <tr>
          <td class="card-pad" style="padding: 28px 32px 30px 32px;">
            <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 24px; color: #111827; font-weight: 500;">
              ${safeGreeting}
            </p>
            <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 24px; color: #374151;">
              ${escapeHtml(copy.contextLine)}
            </p>
            <p style="margin: 0 0 18px 0; font-size: 15px; line-height: 24px; color: #374151;">
              <strong style="color: #111827; font-weight: 600;">Quvirl AI Video Lab</strong> uses simple pay-per-video pricing — <strong style="color: #111827; font-weight: 600;">$4.50 per video project</strong>, paid only when you use it:
            </p>

            <!-- Clean Feature Summary Box -->
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; margin-bottom: 24px;">
              <tr>
                <td style="padding: 18px 20px;">
                  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                    <tr>
                      <td style="padding: 0 0 12px 0; font-size: 14px; line-height: 21px; color: #374151;">
                        <strong style="color: #111827; font-weight: 600;">Direct upload:</strong> ${escapeHtml(copy.uploadItem)}
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 0 0 12px 0; font-size: 14px; line-height: 21px; color: #374151; border-top: 1px solid #edf2f7; padding-top: 12px;">
                        <strong style="color: #111827; font-weight: 600;">Reframing &amp; captions:</strong> ${escapeHtml(copy.framingItem)}
                      </td>
                    </tr>
                    <tr>
                      <td style="padding: 12px 0 0 0; font-size: 14px; line-height: 21px; color: #374151; border-top: 1px solid #edf2f7;">
                        <strong style="color: #111827; font-weight: 600;">Clean exports:</strong> Curates 3–8 short clips with an interactive editor to adjust timing and styling, plus unlimited 1080p 60fps MP4 exports without watermarks per unlocked video.
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Single Restrained CTA -->
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
              <tr>
                <td align="center" style="border-radius: 7px; background-color: #111827;">
                  <a href="https://quvirl.com/videolab" target="_blank" style="display: inline-block; padding: 11px 22px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 7px;">
                    Explore AI Video Lab
                  </a>
                </td>
              </tr>
            </table>

            <p style="margin: 0 0 22px 0; padding-top: 16px; border-top: 1px solid #f1f5f9; font-size: 13px; line-height: 20px; color: #4b5563;">
              <strong style="color: #111827; font-weight: 600;">Affiliate program:</strong> If you share tools with your audience, you can earn 20% net commission on qualifying AI Video Lab sales for 1 month after a customer&rsquo;s first purchase (30-day tracking, automated payouts via Kelviq). <a href="https://quvirl.com/affiliates" target="_blank" style="color: #2563eb; text-decoration: none; font-weight: 500;">Program details &rarr;</a>
            </p>

            <p style="margin: 0; font-size: 14px; line-height: 22px; color: #374151;">
              Best regards,<br />
              <strong style="color: #111827; font-weight: 600;">The Quvirl Team</strong><br />
              <a href="https://quvirl.com/videolab" target="_blank" style="color: #2563eb; text-decoration: none;">quvirl.com/videolab</a>
            </p>
          </td>
        </tr>

        <!-- Quiet Footer -->
        <tr>
          <td class="footer-pad" style="padding: 18px 32px; background-color: #f9fafb; border-top: 1px solid #f1f5f9;">
            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 18px; color: #6b7280;">
              You received this message because ${escapeHtml(copy.reason)}. Reply <strong style="color: #374151; font-weight: 600;">unsubscribe</strong> if you would prefer not to hear from us again.
            </p>
            <p style="margin: 0 0 6px 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              <a href="https://quvirl.com/videolab" style="color: #6b7280; text-decoration: none;">AI Video Lab</a>
              &nbsp;&middot;&nbsp;
              <a href="https://quvirl.com/affiliates" style="color: #6b7280; text-decoration: none;">Affiliates</a>
              &nbsp;&middot;&nbsp;
              <a href="https://quvirl.com/podcasts/" style="color: #6b7280; text-decoration: none;">Podcasts</a>
              &nbsp;&middot;&nbsp;
              <a href="https://quvirl.com/twitch/" style="color: #6b7280; text-decoration: none;">Twitch &amp; Kick</a>
              &nbsp;&middot;&nbsp;
              <a href="https://quvirl.com/faceless/" style="color: #6b7280; text-decoration: none;">Faceless Shorts</a>
            </p>
            <p style="margin: 0; font-size: 11px; line-height: 16px; color: #9ca3af;">
              © ${new Date().getFullYear()} Quvirl
            </p>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}
