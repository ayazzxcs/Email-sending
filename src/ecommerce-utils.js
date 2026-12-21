import { norm, validEmail, roleEmail } from './lib.js';

const STORE_BLOCKED_HOST_RX =
  /google\.|bing\.|facebook\.|instagram\.|youtube\.|shopify\.com$|cloudflare\.|example\./i;
const EMAIL_RX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi;
const MAILTO_RX = /mailto:([^"'?#\s<>]+)/gi;

/**
 * Resolves whether a prospect belongs to the creator audience or the e-commerce store audience.
 * Legacy prospects without an explicit `audience` field default to `'ecommerce'`.
 */
export function resolveProspectAudience(prospect) {
  return prospect?.audience === 'creator' ? 'creator' : 'ecommerce';
}

/**
 * Returns true if the HTML matches a Shopify storefront (original e-commerce target).
 */
export function isShopifyHtml(html = '') {
  return /cdn\.shopify\.com|Shopify\.theme|myshopify\.com|shopify-section/i.test(String(html || ''));
}

/**
 * Extracts valid role-based business emails (info@, hello@, contact@, support@, sales@, etc.)
 * from Shopify store text and mailto: links while blocking infrastructure/example domains.
 */
export function extractStoreEmails(text = '', html = '') {
  const found = new Set();

  if (html) {
    let match;
    MAILTO_RX.lastIndex = 0;
    while ((match = MAILTO_RX.exec(html)) !== null) {
      let decoded = match[1];
      try {
        decoded = decodeURIComponent(decoded);
      } catch {}
      for (const candidate of decoded.split(/[,;]/)) {
        const email = norm(candidate);
        if (validEmail(email) && roleEmail(email) && !STORE_BLOCKED_HOST_RX.test(email)) {
          found.add(email);
        }
      }
    }
  }

  if (text) {
    for (const raw of text.match(EMAIL_RX) || []) {
      const email = norm(raw);
      if (validEmail(email) && roleEmail(email) && !STORE_BLOCKED_HOST_RX.test(email)) {
        found.add(email);
      }
    }
  }

  return [...found];
}

/**
 * Extracts a clean, professional brand name from scraped Shopify store titles and URLs.
 */
export function cleanStoreName(raw, url) {
  let domain = '';
  let domClean = '';
  try {
    if (url) {
      const u = new URL(url.startsWith('http') ? url : 'https://' + url);
      domain = u.hostname.replace(/^www\./i, '').split('.')[0];
      domClean = domain.toLowerCase().replace(/[^a-z0-9]/g, '');
    }
  } catch {}

  const domainCapitalized = domain ? domain.charAt(0).toUpperCase() + domain.slice(1) : '';

  if (!raw || typeof raw !== 'string') return domainCapitalized || '';

  const s = raw.trim().replace(/[®™©]/g, '');
  const parts = s.split(/[\s]+[|·•–—:][\s]+|[\s]*[|·•–—:][\s]*/).map(p => p.trim()).filter(Boolean);

  let best = '';
  if (parts.length > 1) {
    if (domClean) {
      const match = parts.find(p => {
        const pc = p.toLowerCase().replace(/[^a-z0-9]/g, '');
        return pc.includes(domClean) || domClean.includes(pc.slice(0, 6)) || pc.includes(domClean.slice(0, 6));
      });
      if (match) best = match;
    }

    if (!best) {
      const cleanParts = parts.filter(
        p => !/(certified\s+)?shopify(\s+plus)?(\s+partner|\s+agency|\s+experts)?|ecommerce|e-commerce|official\s+site|home\s+page/i.test(p)
      );
      if (cleanParts.length > 0) {
        best = cleanParts.sort((a, b) => a.length - b.length)[0];
      } else {
        best = parts[0];
      }
    }
  } else {
    best = s;
  }

  best = best.replace(/\.(com|net|org|co|io|store|shop)$/i, '').trim();
  best = best
    .replace(/\b(USA\s+Official\s+Store|Official\s+Store|Online\s+Store|Official\s+Website|Official\s+Site|Online\s+Shop|Official\s+Shop)\b/gi, '')
    .trim();

  if ((best.length > 28 || best.length < 2) && domainCapitalized) {
    best = domainCapitalized;
  }

  return best || domainCapitalized || '';
}

export function buildEcommerceSubject(brandName) {
  return brandName
    ? `Product demand research & short-form video tools for ${brandName}`
    : 'Free product demand research & pay-per-video shorts studio (Quvirl)';
}

export function buildEcommerceTextEmail(brandName) {
  const greeting = brandName ? `Hi ${brandName} team,` : 'Hi there,';
  const brandRef = brandName || 'your store';

  return `${greeting}

I came across ${brandRef} and wanted to share two tools we built at Quvirl for e-commerce brands:

1. Product Demand Radar ($0 — Free Forever)
   Track 1,500+ curated products with Google Trends velocity, Amazon sales and BSR validation, live CJdropshipping and AliExpress supplier pricing (50–75% target margins), and 1-click Shopify export.
   https://quvirl.com/product-research

2. AI Video Lab ($4.50 per video — no monthly subscription)
   Upload product videos or long recordings directly (MP4, MOV, MKV, or WebM — up to 3 hours and 1 GB) to generate 3–8 short clips in 9:16, 1:1, or 16:9 with active-speaker reframing, synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert), and unlimited watermark-free 1080p 60fps MP4 exports per unlocked video.
   https://quvirl.com/videolab

If either could be useful for your team, you can take a look at https://quvirl.com.

P.S. If you share tools with your audience or clients, our affiliate program (AI Video Lab only) pays 20% net commission on qualifying sales for 1 month after a customer's first purchase (30-day tracking, automated payouts via Kelviq): https://quvirl.com/affiliates

Best regards,
The Quvirl Team
https://quvirl.com

---
You received this email because ${brandRef} is active in e-commerce and lists a public contact email.
Reply "unsubscribe" if you would prefer not to hear from us again.`;
}

export function buildEcommerceHtmlEmail(brandName, subject) {
  const greeting = brandName ? `Hi ${brandName} team,` : 'Hi there,';
  const brandRef = brandName || 'your store';

  const escapeHtml = str =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const safeSubject = escapeHtml(subject);
  const safeGreeting = escapeHtml(greeting);
  const safeBrandRef = escapeHtml(brandRef);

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
  Free Product Demand Radar (1,500+ products) and pay-per-video AI Video Lab ($4.50/video, no monthly subscription).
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
                  <a href="https://quvirl.com" target="_blank" style="text-decoration: none; display: inline-block;">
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
                  Product Radar &amp; Video Lab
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
            <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 24px; color: #374151;">
              I came across ${safeBrandRef} and wanted to share two tools we built at <strong style="color: #111827; font-weight: 600;">Quvirl</strong> for e-commerce brands:
            </p>

            <!-- Product 1 -->
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; margin-bottom: 14px;">
              <tr>
                <td style="padding: 18px 20px;">
                  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 6px;">
                    <tr>
                      <td align="left" style="font-size: 15px; font-weight: 600; color: #111827;">
                        Product Demand Radar
                      </td>
                      <td align="right" style="font-size: 12px; font-weight: 600; color: #15803d; white-space: nowrap; padding-left: 8px;">
                        $0 Free Forever
                      </td>
                    </tr>
                  </table>
                  <p style="margin: 0 0 10px 0; font-size: 14px; line-height: 21px; color: #374151;">
                    Track 1,500+ curated products backed by Google Trends velocity, Amazon sales &amp; BSR signals, live CJdropshipping &amp; AliExpress supplier margins (50–75% target), and 1-click Shopify export.
                  </p>
                  <a href="https://quvirl.com/product-research" target="_blank" style="font-size: 13px; font-weight: 600; color: #2563eb; text-decoration: none;">
                    Explore Product Radar &rarr;
                  </a>
                </td>
              </tr>
            </table>

            <!-- Product 2 -->
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; margin-bottom: 24px;">
              <tr>
                <td style="padding: 18px 20px;">
                  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 6px;">
                    <tr>
                      <td align="left" style="font-size: 15px; font-weight: 600; color: #111827;">
                        AI Video Lab
                      </td>
                      <td align="right" style="font-size: 12px; font-weight: 600; color: #374151; white-space: nowrap; padding-left: 8px;">
                        $4.50 / Video
                      </td>
                    </tr>
                  </table>
                  <p style="margin: 0 0 10px 0; font-size: 14px; line-height: 21px; color: #374151;">
                    Upload product videos or long recordings directly (up to 3 hours &amp; 1 GB) to generate 3–8 short clips in 9:16, 1:1, or 16:9 with active-speaker reframing, synced captions (Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert), and unlimited watermark-free 1080p 60fps exports. No monthly subscription.
                  </p>
                  <a href="https://quvirl.com/videolab" target="_blank" style="font-size: 13px; font-weight: 600; color: #2563eb; text-decoration: none;">
                    Explore AI Video Lab &rarr;
                  </a>
                </td>
              </tr>
            </table>

            <!-- Single Restrained CTA -->
            <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
              <tr>
                <td align="center" style="border-radius: 7px; background-color: #111827;">
                  <a href="https://quvirl.com" target="_blank" style="display: inline-block; padding: 11px 22px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 7px;">
                    Visit Quvirl
                  </a>
                </td>
              </tr>
            </table>

            <p style="margin: 0 0 22px 0; padding-top: 16px; border-top: 1px solid #f1f5f9; font-size: 13px; line-height: 20px; color: #4b5563;">
              <strong style="color: #111827; font-weight: 600;">Affiliate program (AI Video Lab only):</strong> If you share tools with your audience or clients, you can earn 20% net commission on qualifying AI Video Lab sales for 1 month after a customer&rsquo;s first purchase (30-day tracking, automated payouts via Kelviq). <a href="https://quvirl.com/affiliates" target="_blank" style="color: #2563eb; text-decoration: none; font-weight: 500;">Program details &rarr;</a>
            </p>

            <p style="margin: 0; font-size: 14px; line-height: 22px; color: #374151;">
              Best regards,<br />
              <strong style="color: #111827; font-weight: 600;">The Quvirl Team</strong><br />
              <a href="https://quvirl.com" target="_blank" style="color: #2563eb; text-decoration: none;">quvirl.com</a>
            </p>
          </td>
        </tr>

        <!-- Quiet Footer -->
        <tr>
          <td class="footer-pad" style="padding: 18px 32px; background-color: #f9fafb; border-top: 1px solid #f1f5f9;">
            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 18px; color: #6b7280;">
              You received this message because ${safeBrandRef} is active in e-commerce and lists a public contact email. Reply <strong style="color: #374151; font-weight: 600;">unsubscribe</strong> if you would prefer not to hear from us again.
            </p>
            <p style="margin: 0; font-size: 12px; line-height: 18px; color: #9ca3af;">
              <a href="https://quvirl.com/product-research" style="color: #6b7280; text-decoration: none;">Product Radar</a>
              &nbsp;&middot;&nbsp;
              <a href="https://quvirl.com/videolab" style="color: #6b7280; text-decoration: none;">AI Video Lab</a>
              &nbsp;&middot;&nbsp;
              <a href="https://quvirl.com/affiliates" style="color: #6b7280; text-decoration: none;">Affiliates</a>
              &nbsp;&middot;&nbsp;
              <a href="https://quvirl.com" style="color: #6b7280; text-decoration: none;">quvirl.com</a>
              &nbsp;&middot;&nbsp;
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
