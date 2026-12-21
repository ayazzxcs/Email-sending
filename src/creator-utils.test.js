import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCandidateUrl,
  isCreatorEmail,
  extractCreatorEmails,
  classifyCreatorProfile,
  cleanCreatorName,
  buildVideoLabSubject,
  buildVideoLabTextEmail,
  buildVideoLabHtmlEmail
} from './creator-utils.js';
import {
  resolveProspectAudience,
  isShopifyHtml,
  extractStoreEmails,
  cleanStoreName,
  buildEcommerceSubject,
  buildEcommerceTextEmail,
  buildEcommerceHtmlEmail
} from './ecommerce-utils.js';

test('normalizeCandidateUrl preserves profile paths on multi-tenant creator platforms', () => {
  assert.equal(normalizeCandidateUrl('https://linktr.ee/alexcreates?utm_source=ig'), 'https://linktr.ee/alexcreates');
  assert.equal(normalizeCandidateUrl('https://beacons.ai/sarahpodcast/'), 'https://beacons.ai/sarahpodcast');
  assert.equal(normalizeCandidateUrl('https://alex.substack.com/about'), 'https://alex.substack.com/about');
  assert.equal(normalizeCandidateUrl('https://linktr.ee/pricing'), null);
  assert.equal(normalizeCandidateUrl('https://linktr.ee/'), null);
  assert.equal(normalizeCandidateUrl('https://www.shopify.com/blog/contact'), null);
  assert.equal(normalizeCandidateUrl('https://www.amazon.com/dp/B001'), null);
});

test('isCreatorEmail accepts individual creator emails and filters system/store/junk emails', () => {
  assert.equal(isCreatorEmail('alex.rivera@gmail.com'), true);
  assert.equal(isCreatorEmail('booking@dailytechpodcast.com'), true);
  assert.equal(isCreatorEmail('collabs@sarahcreates.tv'), true);
  assert.equal(isCreatorEmail('hello@mikestreaming.io'), true);
  assert.equal(isCreatorEmail('press@creatorstudio.co'), true);

  assert.equal(isCreatorEmail('noreply@youtube.com'), false);
  assert.equal(isCreatorEmail('support@mystore.com'), false);
  assert.equal(isCreatorEmail('orders@petshop.com'), false);
  assert.equal(isCreatorEmail('privacy@creator.com'), false);
  assert.equal(isCreatorEmail('admin@agency.com'), false);
  assert.equal(isCreatorEmail('hero@2x.png'), false);
  assert.equal(isCreatorEmail('contact@linktr.ee'), false);
  assert.equal(isCreatorEmail('user@example.com'), false);
});

test('extractCreatorEmails extracts from both text and mailto links without duplicates', () => {
  const html = `
    <a href="mailto:AlexCreates@gmail.com?subject=Brand%20Collab">Email Me</a>
    <a href="mailto:support@linktr.ee">Help</a>
  `;
  const text = 'For podcast sponsorships email booking@showhost.fm or alexcreates@gmail.com.';
  const emails = extractCreatorEmails(text, html);
  assert.deepEqual(emails.sort(), ['alexcreates@gmail.com', 'booking@showhost.fm']);
});

test('classifyCreatorProfile detects podcasters, YouTubers, streamers, influencers, clippers and separates Shopify stores', () => {
  const podcastRes = classifyCreatorProfile({
    url: 'https://dailyfounders.buzzsprout.com',
    title: 'Daily Founders Podcast',
    text: 'New episodes every Tuesday. Listen on Spotify and Apple Podcasts. Guest inquiries: host@dailyfounders.fm'
  });
  assert.equal(podcastRes.isCreator, true);
  assert.equal(podcastRes.creatorType, 'podcaster');

  const ytRes = classifyCreatorProfile({
    url: 'https://linktr.ee/marcustech',
    title: 'Marcus Tech | Linktree',
    text: 'YouTuber reviewing tech gear. Subscribe on YouTube. Business inquiries: marcustech@gmail.com'
  });
  assert.equal(ytRes.isCreator, true);
  assert.equal(ytRes.creatorType, 'youtuber');

  const streamerRes = classifyCreatorProfile({
    url: 'https://beacons.ai/kaigaming',
    title: 'Kai Gaming | Beacons',
    text: 'Twitch partner and Kick streamer. Streaming schedule Mon-Fri. Business: kaigaming@gmail.com'
  });
  assert.equal(streamerRes.isCreator, true);
  assert.equal(streamerRes.creatorType, 'streamer');

  const clipperRes = classifyCreatorProfile({
    url: 'https://viralcutstudio.carrd.co',
    title: 'Viral Cut Studio',
    text: 'Short-form editor and clipper helping creators scale Reels and TikToks. Contact: clips@viralcut.co'
  });
  assert.equal(clipperRes.isCreator, true);
  assert.equal(clipperRes.creatorType, 'clipper');

  const shopifyHtml = '<script src="https://cdn.shopify.com/s/files/theme.js"></script>';
  const shopifyStoreRes = classifyCreatorProfile({
    url: 'https://wishbonespet.com',
    title: 'Wishbones Pet Boutique & Barkery',
    text: 'Shop all collections. Free shipping on orders over $50. Add to cart.',
    html: shopifyHtml
  });
  assert.equal(shopifyStoreRes.isCreator, false);
  assert.equal(isShopifyHtml(shopifyHtml), true);
});

test('cleanCreatorName extracts confident creator names and rejects video/episode headlines', () => {
  assert.equal(cleanCreatorName('Alex Rivera | Linktree', 'https://linktr.ee/alexrivera'), 'Alex Rivera');
  assert.equal(cleanCreatorName('Tech Talk Podcast - Buzzsprout', 'https://techtalk.buzzsprout.com'), 'Tech Talk Podcast');
  assert.equal(cleanCreatorName('Sarah Jenkins (@sarahj) | Beacons', 'https://beacons.ai/sarahj'), 'Sarah Jenkins');
  assert.equal(cleanCreatorName('Linktree', 'https://linktr.ee/maya-creates'), 'Maya Creates');
  assert.equal(cleanCreatorName('', 'https://youtube.com/@DevonVlogs'), 'DevonVlogs');

  // Real-world regression: YouTube watch video titles must NEVER be treated as a creator name
  assert.equal(
    cleanCreatorName('“Who Said You Could Use the Phone?”', 'https://www.youtube.com/watch?v=abc123', 'scarymysteries1@gmail.com'),
    ''
  );
  assert.equal(
    cleanCreatorName('How I Built a $10K Channel in 30 Days!', 'https://www.youtube.com/watch?v=xyz', 'creator99@gmail.com'),
    ''
  );
  // Two-word separated personal email can safely resolve
  assert.equal(
    cleanCreatorName('“Random Video Title?”', 'https://www.youtube.com/watch?v=xyz', 'alex.rivera@gmail.com'),
    'Alex Rivera'
  );

  // Real-world Mailjet regressions: contact/sponsor/welcome pages, Apple Podcasts /us/ country code,
  // concatenated slugs, and .business emails must NOT leak into subjects or greetings
  assert.equal(cleanCreatorName('Contact Steelers Realm', 'https://steelersrealm.com/contact', 'steelersrealm@gmail.com'), '');
  assert.equal(cleanCreatorName('Contact us', 'https://www.stutterchats.com/contact-us', 'stutterchats@gmail.com'), '');
  assert.equal(cleanCreatorName('Contact 3', 'https://www.dreamfulstories.com/contact', 'dreamfulpodcast@gmail.com'), '');
  assert.equal(cleanCreatorName('Become A Podcast Sponsor', 'https://www.thechewjitsupodcast.com/become-a-podcast-sponsor-1', 'thechewjitsupodcast@gmail.com'), '');
  assert.equal(cleanCreatorName('In Alignment with Jaz Turner', 'https://podcasts.apple.com/us/podcast/in-alignment-with-jaz-turner/id1886923578', 'inalignmentwithjaz@gmail.com'), '');
  assert.equal(cleanCreatorName('FOOD ORIGINS PODCAST', 'https://www.foodoriginspodcast.com/contact', 'foodoriginspodcast@gmail.com'), '');
  assert.equal(cleanCreatorName('Hinditechreview Business', 'https://www.youtube.com/watch', 'hinditechreview.business@gmail.com'), '');
  assert.equal(cleanCreatorName('Sponsorship Opportunities', 'https://www.thefellowoncall.com/sponsorshipopportunities', 'thefellowoncall@gmail.com'), '');
  assert.equal(cleanCreatorName('Welcome', 'https://www.austinbar.org', 'austinbar@austinbar.org'), '');
  assert.equal(cleanCreatorName('projared.bsky.social', 'https://projared.bsky.social', 'projared@gmail.com'), '');
  assert.equal(cleanCreatorName("ShinyaTheNinja's Videos", 'https://www.youtube.com/watch', 'shinya@gmail.com'), '');
  assert.equal(cleanCreatorName('Cool Short', 'https://www.youtube.com/shorts/0Mnnlf61fBs', 'creator@gmail.com'), '');
  assert.equal(cleanCreatorName('“Funny clip”', 'https://www.youtube.com/shorts/E2wv_h3RhQE', 'attahalilintar.business@gmail.com'), '');
  assert.equal(cleanCreatorName('Sponsorship Opportunities', 'https://www.thefellowoncall.com/sponsorshipopportunities', 'ronak.h.mistrydo@gmail.com'), '');
  assert.equal(cleanCreatorName('Contact Us', 'https://www.thecoopwithkit.com/contact', 'caseyladd.thecoopwithkit@gmail.com'), '');
});

test('Creator AI Video Lab drafts are clean, concise, accurate, and free of spam/AI-hype signals', () => {
  const subject = buildVideoLabSubject('Alex Rivera', 'podcaster');
  const text = buildVideoLabTextEmail('Alex Rivera', 'podcaster');
  const html = buildVideoLabHtmlEmail('Alex Rivera', subject, 'podcaster');

  // Calm subject line (no dollar signs, hype words, or redundant "Podcast episodes")
  assert.match(subject, /Alex Rivera/);
  assert.doesNotMatch(subject, /\$/);
  assert.doesNotMatch(subject, /viral|no sub/i);
  assert.equal(
    buildVideoLabSubject('Beergasm The Podcast', 'podcaster'),
    'Short-form clips from Beergasm The Podcast (pay per video)'
  );
  assert.equal(
    buildVideoLabSubject('Contact Steelers Realm', 'podcaster'),
    'Turning long podcast episodes into short clips (pay per video)'
  );

  // Accurate current product info (direct upload only, $4.50/video, real presets, 3 aspect ratios)
  assert.match(text, /Hi Alex Rivera,/);
  assert.match(text, /Quvirl AI Video Lab/);
  assert.match(text, /https:\/\/quvirl\.com\/videolab/);
  assert.match(text, /Upload your podcast video file directly/);
  assert.match(text, /\$4\.50 per video project/);
  assert.match(text, /Viral Impact Gold, Creator Neon, Minimal Clean, Red Alert/);
  assert.match(text, /9:16, 1:1, or 16:9/);
  assert.match(text, /https:\/\/quvirl\.com\/affiliates/);
  assert.match(text, /20% net commission/);
  assert.match(text, /Kelviq/);

  assert.match(html, /Hi Alex Rivera,/);
  assert.match(html, /Explore AI Video Lab/);
  assert.match(html, /\$4\.50 per video project/);
  assert.match(html, /https:\/\/quvirl\.com\/affiliates/);
  assert.match(html, /background-color: #ffffff/);

  // Fallback when creatorName is empty or noisy video title
  const fallbackSubject = buildVideoLabSubject('“Who Said You Could Use the Phone?”', 'youtuber');
  const fallbackText = buildVideoLabTextEmail('“Who Said You Could Use the Phone?”', 'youtuber');
  assert.doesNotMatch(fallbackSubject, /Who Said/i);
  assert.match(fallbackText, /^Hi there,/);

  // Guard against e-commerce leakage, outdated pricing/presets, URL-paste, contradictory banner, and GPU/hype jargon
  for (const forbidden of [
    /Shopify/i,
    /Product Radar/i,
    /AliExpress/i,
    /CJdropshipping/i,
    /email-product-radar\.png/i,
    /email-video-lab\.png/i,
    /Pay-On-Ready/i,
    /Free AI Preview/i,
    /Hormozi/i,
    /Paste (any|a|your)/i,
    /Ada Lovelace/i,
    /Faster-Whisper/i,
    /Qwen 27B/i,
    /SKIP \$39/i
  ]) {
    assert.doesNotMatch(text, forbidden);
    assert.doesNotMatch(html, forbidden);
  }
});

test('Preserved Shopify e-commerce helpers extract role emails, clean store names, and build clean dual-product drafts', () => {
  assert.equal(resolveProspectAudience({ email: 'info@wishbonespet.com' }), 'ecommerce');
  assert.equal(resolveProspectAudience({ email: 'info@wishbonespet.com', audience: 'ecommerce' }), 'ecommerce');
  assert.equal(resolveProspectAudience({ email: 'alex@gmail.com', audience: 'creator' }), 'creator');

  const emails = extractStoreEmails(
    'Contact us at info@wishbonespet.com or personal@gmail.com',
    '<a href="mailto:support@wishbonespet.com">Support</a>'
  );
  assert.deepEqual(emails.sort(), ['info@wishbonespet.com', 'support@wishbonespet.com']);

  assert.equal(
    cleanStoreName('Shopify Experts Agency | Certified Shopify Plus Partner | Webinopoly', 'https://webinopoly.com'),
    'Webinopoly'
  );

  const subj = buildEcommerceSubject('Wishbones');
  const text = buildEcommerceTextEmail('Wishbones');
  const html = buildEcommerceHtmlEmail('Wishbones', subj);
  assert.match(subj, /Wishbones/);
  assert.doesNotMatch(subj, /\$/);
  assert.match(text, /Product Demand Radar/);
  assert.match(text, /1,500\+ curated products/);
  assert.match(text, /AI Video Lab/);
  assert.match(text, /\$4\.50 per video/);
  assert.match(text, /https:\/\/quvirl\.com\/product-research/);
  assert.match(text, /https:\/\/quvirl\.com\/affiliates/);
  assert.match(text, /AI Video Lab only/);
  assert.match(text, /20% net commission/);
  assert.match(html, /Hi Wishbones team,/);
  assert.match(html, /Product Demand Radar/);
  assert.match(html, /AI Video Lab/);
  assert.match(html, /Affiliate program \(AI Video Lab only\):/);
  assert.match(html, /https:\/\/quvirl\.com\/affiliates/);
  assert.match(html, /background-color: #ffffff/);

  // Guard against outdated pricing/preset copy, URL paste, and outdated banners
  for (const outdated of [/Pay-On-Ready/i, /Free AI Preview/i, /Hormozi/i, /email-video-lab\.png/i, /Paste (any|a|your)/i]) {
    assert.doesNotMatch(text, outdated);
    assert.doesNotMatch(html, outdated);
  }
});
