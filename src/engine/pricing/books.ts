// Sample price books, one per project type. The amounts are sample rates for an Indian
// freelancer and are meant to be replaced: the freelancer edits them in the Quote card and
// can save them as their own defaults. Option texts must match the template questions
// exactly; tests/pricing.test.ts checks that every option and slot named here exists.
import { findCounts, findDurations } from '../numbers';
import type { ProjectType } from '../types';
import type { Effect, PriceBook, Qty, Rate, SlotPrice } from './types';

const one = (rate: string, qty: Qty = 1): Effect => ({ lines: [{ rate, qty }] });
const NONE: Effect = {};
const RUSH: Effect = { rush: 1 };

function countQty(text: string, unit: RegExp): Qty | null {
  const q = findCounts(text).find((c) => unit.test(c.unit ?? ''));
  if (!q) return null;
  return q.max !== undefined ? [q.value, q.max] : q.value;
}

/** "within 4 days" → rush; "2 weeks", a date or no number → no rush. */
function parseDeadline(text: string): Effect | null {
  if (/\b(?:asap|urgent(?:ly)?|tomorrow|tonight|today|kal tak|turant)\b/i.test(text)) return RUSH;
  const d = findDurations(text)[0];
  if (d) return (d.max ?? d.value) <= 7 ? RUSH : NONE;
  if (/\b(?:within|in) (?:a|one) week\b/i.test(text)) return RUSH;
  if (/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\bby\b/i.test(text)) return NONE;
  return null;
}

/** "2 rounds" → one extra round over the first; "unlimited" cannot be priced (Risk Radar flags it). */
function parseRevisions(text: string): Effect | null {
  if (/unlimited|until (?:i am |we are )?(?:happy|satisfied)/i.test(text)) return null;
  const q = countQty(text, /^(?:round|revision)/);
  if (q === null) return null;
  const extra = (n: number) => Math.max(0, n - 1);
  return typeof q === 'number' ? one('revision', extra(q)) : one('revision', [extra(q[0]), extra(q[1])]);
}

const deadline: SlotPrice = {
  slot: 'deadline',
  options: { 'Within 1 week': RUSH, '2–4 weeks': NONE, 'By a specific date': NONE },
  parse: parseDeadline,
};

const revisions: SlotPrice = {
  slot: 'revisions',
  options: { '1 round': NONE, '2 rounds': one('revision', 1), '3 rounds': one('revision', 2) },
  parse: parseRevisions,
};

const rush: Rate = { id: 'rush', label: 'Rush surcharge (within 1 week)', amount: 30, unit: 'percent' };
/** Your day rate. Not billed by itself: a change order's extra days are its work divided by this rate. */
const day = (amount: number): Rate => ({ id: 'day', label: 'Your day rate (for extra-days estimates)', amount, unit: 'per day' });

const website: PriceBook = {
  type: 'website',
  base: [{ rate: 'setup', qty: 1 }],
  rates: [
    { id: 'setup', label: 'Set-up, design and launch', amount: 6000, unit: 'one-time' },
    { id: 'page', label: 'Page', amount: 2000, unit: 'per page' },
    { id: 'f-ordering', label: 'Online ordering', amount: 8000, unit: 'each' },
    { id: 'f-shop', label: 'Online store with cart', amount: 12000, unit: 'each' },
    { id: 'f-booking', label: 'Bookings / appointments', amount: 5000, unit: 'each' },
    { id: 'f-menu', label: 'Menu / catalogue', amount: 2000, unit: 'each' },
    { id: 'f-gallery', label: 'Photo gallery', amount: 1500, unit: 'each' },
    { id: 'f-contact', label: 'Contact / enquiry form', amount: 1000, unit: 'each' },
    { id: 'f-blog', label: 'Blog', amount: 3000, unit: 'each' },
    { id: 'f-login', label: 'User accounts and login', amount: 6000, unit: 'each' },
    { id: 'f-admin', label: 'Admin panel', amount: 5000, unit: 'each' },
    { id: 'f-seo', label: 'Search engine basics (SEO)', amount: 2500, unit: 'each' },
    { id: 'f-languages', label: 'Second language', amount: 4000, unit: 'each' },
    { id: 'feature', label: 'Other feature (standard rate)', amount: 2500, unit: 'each' },
    { id: 'pay-online', label: 'Online payments (UPI / card) set-up and testing', amount: 5000, unit: 'one-time', once: true },
    { id: 'gateway-help', label: 'Help opening the payment account', amount: 1500, unit: 'one-time' },
    { id: 'copy', label: 'Page text (copywriting)', amount: 4000, unit: 'one-time', once: true },
    { id: 'photos', label: 'Stock photos', amount: 1500, unit: 'one-time' },
    { id: 'domain', label: 'Domain and hosting, first year', amount: 3000, unit: 'one-time', atCost: true },
    { id: 'cms', label: 'Simple editing for prices and photos', amount: 3000, unit: 'one-time' },
    { id: 'care', label: 'Monthly updates', amount: 1500, unit: 'per month' },
    { id: 'revision', label: 'Extra round of changes', amount: 1500, unit: 'each' },
    day(4000),
    rush,
  ],
  slots: [
    {
      slot: 'pages',
      options: { 'One page': one('page', 1), '3–5 pages': one('page', [3, 5]), '6–10 pages': one('page', [6, 10]) },
      parse: (t) => {
        if (/\b(?:one|single)[- ]page\b|\blanding page\b/i.test(t)) return one('page', 1);
        const q = countQty(t, /^page/);
        return q === null ? null : one('page', q);
      },
    },
    {
      slot: 'features',
      multi: true,
      options: {
        'Contact form': one('f-contact'),
        'Online orders': one('f-ordering'),
        Bookings: one('f-booking'),
        'Photo gallery': one('f-gallery'),
        Blog: one('f-blog'),
      },
      keys: {
        ordering: one('f-ordering'),
        shop: one('f-shop'),
        booking: one('f-booking'),
        menu: one('f-menu'),
        gallery: one('f-gallery'),
        contact: one('f-contact'),
        blog: one('f-blog'),
        login: one('f-login'),
        admin: one('f-admin'),
        seo: one('f-seo'),
        languages: one('f-languages'),
      },
      defaultKeyRate: 'feature',
      freeKeys: ['mobile', 'whatsapp', 'map', 'social', 'delivery'],
    },
    {
      slot: 'payments',
      options: { 'Online (UPI or card)': one('pay-online'), 'Cash or UPI on delivery': NONE, Both: one('pay-online') },
      keys: { 'pay-upi': one('pay-online'), 'pay-card': one('pay-online'), 'pay-gateway': one('pay-online'), 'pay-online': one('pay-online'), 'pay-cod': NONE },
      parse: (t) => (/online|card|gateway|upi/i.test(t) && !/on delivery/i.test(t) ? one('pay-online') : /cash|cod|on delivery/i.test(t) ? NONE : null),
    },
    { slot: 'gateway', options: { 'No, please help me set one up': one('gateway-help') }, settledDefault: 'zero' },
    {
      slot: 'content',
      options: {
        "I'll send photos, you write the text": one('copy'),
        'You handle both (extra cost)': { lines: [{ rate: 'copy', qty: 1 }, { rate: 'photos', qty: 1 }] },
      },
      parse: (t) => (/you (?:write|handle)/i.test(t) ? one('copy') : null),
      settledDefault: 'zero',
    },
    {
      slot: 'copy',
      options: { 'You write it (extra cost)': one('copy'), "We'll write it together": one('copy', 0.5) },
      parse: (t) => (/you write|copywrit/i.test(t) ? one('copy') : null),
      settledDefault: 'zero',
    },
    deadline,
    {
      slot: 'domain',
      options: { 'No, please buy one for me': one('domain') },
      parse: (t) => (/already|own|have|existing/i.test(t) ? NONE : null),
      settledDefault: 'zero',
    },
    revisions,
    {
      slot: 'maintenance',
      options: { "I'll update it myself": one('cms'), 'You update it (monthly fee)': { monthly: [{ rate: 'care', qty: 1 }] } },
      parse: (t) => (/myself|ourselves|we will update|i will update/i.test(t) ? one('cms') : /monthly|you update|\bamc\b/i.test(t) ? { monthly: [{ rate: 'care', qty: 1 }] } : null),
      settledDefault: 'zero',
    },
  ],
};

const app: PriceBook = {
  type: 'app',
  base: [{ rate: 'setup', qty: 1 }],
  rates: [
    { id: 'setup', label: 'Project set-up, design system and backend', amount: 15000, unit: 'one-time' },
    { id: 'android', label: 'Android app', amount: 25000, unit: 'one-time' },
    { id: 'ios', label: 'iPhone app', amount: 20000, unit: 'one-time' },
    { id: 'webapp', label: 'Web app', amount: 18000, unit: 'one-time' },
    { id: 'role', label: 'Extra user type (staff, delivery partner)', amount: 8000, unit: 'each' },
    { id: 'f-ordering', label: 'Orders or bookings', amount: 12000, unit: 'each' },
    { id: 'f-notifications', label: 'Notifications', amount: 4000, unit: 'each' },
    { id: 'f-chat', label: 'Chat', amount: 10000, unit: 'each' },
    { id: 'f-gps', label: 'Live location', amount: 12000, unit: 'each' },
    { id: 'f-login', label: 'Accounts and login', amount: 6000, unit: 'each' },
    { id: 'f-tracking', label: 'Order tracking', amount: 10000, unit: 'each' },
    { id: 'f-loyalty', label: 'Offers and loyalty points', amount: 6000, unit: 'each' },
    { id: 'f-analytics', label: 'Sales reports', amount: 8000, unit: 'each' },
    { id: 'f-inventory', label: 'Stock management', amount: 10000, unit: 'each' },
    { id: 'feature', label: 'Other feature (standard rate)', amount: 6000, unit: 'each' },
    { id: 'pay-online', label: 'In-app payments (UPI / card)', amount: 8000, unit: 'one-time', once: true },
    { id: 'admin-web', label: 'Web admin panel', amount: 12000, unit: 'one-time' },
    { id: 'admin-app', label: 'Admin screens inside the app', amount: 6000, unit: 'one-time' },
    { id: 'store-help', label: 'Help creating Play Store / App Store accounts', amount: 2000, unit: 'one-time' },
    { id: 'care', label: 'Monthly support plan', amount: 5000, unit: 'per month' },
    { id: 'revision', label: 'Extra round of changes', amount: 3000, unit: 'each' },
    day(5000),
    rush,
  ],
  slots: [
    {
      slot: 'platforms',
      options: {
        'Android only': one('android'),
        'Android and iPhone': { lines: [{ rate: 'android', qty: 1 }, { rate: 'ios', qty: 1 }] },
        'Only in a web browser': one('webapp'),
      },
      keys: {
        'plat-android': one('android'),
        'plat-ios': one('ios'),
        'plat-both': { lines: [{ rate: 'android', qty: 1 }, { rate: 'ios', qty: 1 }] },
        'plat-web': one('webapp'),
      },
    },
    {
      slot: 'users',
      options: { 'Customers and our staff': one('role', 1), 'Customers, staff and delivery partners': one('role', 2) },
      settledDefault: 'zero',
    },
    {
      slot: 'features',
      multi: true,
      options: {
        'Orders or bookings': one('f-ordering'),
        Payments: one('pay-online'),
        Notifications: one('f-notifications'),
        Chat: one('f-chat'),
        'Live location': one('f-gps'),
      },
      keys: {
        ordering: one('f-ordering'),
        booking: one('f-ordering'),
        shop: one('f-ordering'),
        notifications: one('f-notifications'),
        'chat-users': one('f-chat'),
        gps: one('f-gps'),
        login: one('f-login'),
        tracking: one('f-tracking'),
        loyalty: one('f-loyalty'),
        analytics: one('f-analytics'),
        inventory: one('f-inventory'),
      },
      defaultKeyRate: 'feature',
      freeKeys: ['mobile', 'whatsapp', 'social', 'delivery', 'menu'],
    },
    {
      slot: 'payments',
      options: { 'In the app (UPI or card)': one('pay-online'), 'Cash or UPI on delivery': NONE, Both: one('pay-online') },
      keys: { 'pay-upi': one('pay-online'), 'pay-card': one('pay-online'), 'pay-gateway': one('pay-online'), 'pay-online': one('pay-online'), 'pay-cod': NONE },
      parse: (t) => (/online|card|gateway|upi|in the app/i.test(t) && !/on delivery/i.test(t) ? one('pay-online') : /cash|cod|on delivery/i.test(t) ? NONE : null),
    },
    {
      slot: 'admin',
      options: { 'A web admin panel': one('admin-web'), 'Inside the same app (admin login)': one('admin-app') },
      settledDefault: 'zero',
    },
    deadline,
    { slot: 'publishing', options: { 'No, please help me create one': one('store-help') }, settledDefault: 'zero' },
    revisions,
    { slot: 'maintenance', options: { 'You, with a monthly plan': { monthly: [{ rate: 'care', qty: 1 }] } }, settledDefault: 'zero' },
  ],
};

const design: PriceBook = {
  type: 'design',
  base: [],
  rates: [
    { id: 'd-logo', label: 'Logo', amount: 5000, unit: 'each' },
    { id: 'd-poster', label: 'Poster or flyer', amount: 1500, unit: 'each' },
    { id: 'd-brochure', label: 'Brochure', amount: 2500, unit: 'each' },
    { id: 'd-banner', label: 'Banner', amount: 1500, unit: 'each' },
    { id: 'd-social', label: 'Social media post', amount: 500, unit: 'per post' },
    { id: 'd-card', label: 'Visiting card', amount: 1000, unit: 'each' },
    { id: 'd-menu', label: 'Menu card', amount: 2500, unit: 'each' },
    { id: 'd-packaging', label: 'Packaging / label', amount: 4000, unit: 'each' },
    { id: 'd-brandkit', label: 'Brand kit', amount: 6000, unit: 'each' },
    { id: 'd-ui', label: 'App or website screen', amount: 2500, unit: 'each' },
    { id: 'd-deck', label: 'Presentation (up to 10 slides)', amount: 4000, unit: 'each' },
    { id: 'd-invite', label: 'Invitation', amount: 1000, unit: 'each' },
    { id: 'd-thumb', label: 'YouTube thumbnail', amount: 400, unit: 'each' },
    { id: 'd-illus', label: 'Illustration', amount: 3000, unit: 'each' },
    { id: 'd-letterhead', label: 'Letterhead / stationery', amount: 1000, unit: 'each' },
    { id: 'd-tshirt', label: 'T-shirt / merchandise design', amount: 1000, unit: 'each' },
    { id: 'feature', label: 'Other design item', amount: 1500, unit: 'each' },
    { id: 'concept', label: 'Extra concept', amount: 2000, unit: 'each' },
    { id: 'print', label: 'Print-ready files and printer check', amount: 1000, unit: 'one-time' },
    { id: 'brand', label: 'Brand basics (colours and fonts)', amount: 3000, unit: 'one-time' },
    { id: 'stock', label: 'Stock photos', amount: 1500, unit: 'one-time' },
    { id: 'copy', label: 'Short text writing', amount: 1500, unit: 'one-time' },
    { id: 'source', label: 'Editable source files', amount: 2000, unit: 'one-time' },
    { id: 'revision', label: 'Extra round of changes', amount: 1000, unit: 'each' },
    day(3000),
    rush,
  ],
  slots: [
    {
      slot: 'items',
      multi: true,
      countFromQuote: true,
      options: {
        Logo: one('d-logo'),
        'Poster or flyer': one('d-poster'),
        'Social media posts': one('d-social', [5, 10]),
        'Visiting card': one('d-card'),
        'Menu card': one('d-menu'),
      },
      keys: Object.fromEntries(
        ['d-logo', 'd-poster', 'd-brochure', 'd-banner', 'd-social', 'd-card', 'd-menu', 'd-packaging', 'd-brandkit', 'd-ui', 'd-deck', 'd-invite', 'd-thumb', 'd-illus', 'd-letterhead', 'd-tshirt'].map((k) => [
          k,
          one(k),
        ]),
      ),
      defaultKeyRate: 'feature',
    },
    {
      slot: 'quantity',
      options: { '2 concepts': one('concept', 1), '3 concepts': one('concept', 2) },
      parse: (t) => {
        const q = countQty(t, /^(?:concept|option|variation|design)/);
        if (q === null) return null;
        const extra = (n: number) => Math.max(0, n - 1);
        return typeof q === 'number' ? one('concept', extra(q)) : one('concept', [extra(q[0]), extra(q[1])]);
      },
    },
    {
      slot: 'usage',
      options: { Printed: one('print'), 'Both print and online': one('print') },
      parse: (t) => (/print/i.test(t) ? one('print') : /online|social|instagram|website/i.test(t) ? NONE : null),
    },
    { slot: 'brand', options: { 'No, start fresh': one('brand'), 'Some of them': one('brand', 0.5) }, settledDefault: 'zero' },
    {
      slot: 'content',
      options: { "I'll send text, you find photos": one('stock'), 'You handle both': { lines: [{ rate: 'stock', qty: 1 }, { rate: 'copy', qty: 1 }] } },
      settledDefault: 'zero',
    },
    deadline,
    revisions,
    {
      slot: 'files',
      options: { 'Final images and editable source files': one('source') },
      parse: (t) => (/source|editable|\b(?:psd|ai|figma|cdr)\b/i.test(t) ? one('source') : null),
      settledDefault: 'zero',
    },
  ],
};

const custom: PriceBook = {
  type: 'custom',
  base: [{ rate: 'setup', qty: 1 }],
  rates: [
    { id: 'setup', label: 'Understanding the work and set-up', amount: 5000, unit: 'one-time' },
    { id: 'files', label: 'Finished files', amount: 5000, unit: 'one-time' },
    { id: 'tool', label: 'Working tool or system', amount: 20000, unit: 'one-time' },
    { id: 'report', label: 'Report or document', amount: 6000, unit: 'one-time' },
    { id: 'extras', label: 'Extra feature the client names later', amount: 5000, unit: 'each' },
    { id: 'content', label: 'Preparing content and data', amount: 4000, unit: 'one-time' },
    { id: 'revision', label: 'Extra round of changes', amount: 2000, unit: 'each' },
    day(4000),
    rush,
  ],
  slots: [
    {
      slot: 'deliverables',
      options: { 'Finished files': one('files'), 'A working tool or system': one('tool'), 'A report or document': one('report') },
      parse: (t) => (/tool|system|software|automation|app|bot|dashboard/i.test(t) ? one('tool') : /report|document|thesis|paper/i.test(t) ? one('report') : /file|design|video|edit/i.test(t) ? one('files') : null),
    },
    { slot: 'features', options: { 'What I listed plus a few more (I will name them)': one('extras', [1, 3]) }, settledDefault: 'zero' },
    { slot: 'content', options: { 'Some of it': one('content', 0.5), "Nothing, you'll handle it": one('content') }, settledDefault: 'zero' },
    deadline,
    revisions,
  ],
};

export const PRICE_BOOKS: Record<ProjectType, PriceBook> = { website, app, design, custom };

export function priceBook(type: ProjectType): PriceBook {
  return PRICE_BOOKS[type];
}
