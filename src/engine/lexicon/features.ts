// Feature glossary: concrete capabilities a client may name. A match becomes a
// confirmed item whose quote is the matched words (Quote Lock by construction).
import type { ProjectType } from '../types';
import { DO_VERBS } from './indic';

export interface FeatureEntry {
  key: string;
  label: string;
  pattern: string;
  /** Slot the item belongs to. Defaults to 'features'. */
  slot?: string;
  /** Project types this entry applies to (default: all). */
  types?: ProjectType[];
  /** Choosing this feature means the project needs a payment decision. */
  impliesPayments?: boolean;
  /** Choosing this feature means someone must manage data after launch. */
  impliesAdmin?: boolean;
}

export const FEATURES: FeatureEntry[] = [
  { key: 'ordering', label: 'Online ordering', pattern: String.raw`online order(?:ing|s)?|order(?:ing)? online|take orders?|accept orders?|ordering system|place (?:an )?orders?|order (?:kar|karna|kar sake)|orders? ${DO_VERBS}|(?:ऑनलाइन )?ऑर्डर|ஆர்டர்|ఆర్డర్|ಆರ್ಡರ್|অর্ডার`, impliesPayments: true, impliesAdmin: true },
  { key: 'shop', label: 'Online store with cart', pattern: String.raw`online (?:store|shop|dukaan)|e-?commerce|sell (?:my |our )?(?:products|items|clothes|sarees|jewell?ery|cakes|food)? ?online|shopping cart|add to cart|\bcart\b|checkout`, impliesPayments: true, impliesAdmin: true },
  { key: 'booking', label: 'Bookings / appointments', pattern: String.raw`(?:online )?bookings?|book (?:a |an )?(?:slot|table|appointment|session|class|room|service)|appointments?|reservations?|reserve (?:a )?table|slot booking|(?:class |appointment |slot |table )?book ${DO_VERBS}|बुकिंग|புக்கிங்|బుకింగ్|ಬುಕಿಂಗ್|বুকিং|schedule (?:a )?(?:call|visit|meeting)`, impliesAdmin: true },
  { key: 'menu', label: 'Menu / catalogue on the site', pattern: String.raw`(?:show|display|list)(?:ing)? (?:our |my |the )?(?:menu|products|items|services|catalog(?:ue)?|price list|rates)|\bmenu\b(?! card| bar)|price list|catalog(?:ue)?|product (?:list|listing|catalog(?:ue)?|pages?)`, types: ['website', 'app', 'custom'] },
  { key: 'gallery', label: 'Photo gallery / portfolio', pattern: String.raw`(?:photo |image )?gallery|portfolio(?! (?:website|site|web))(?: section| page)?|showcase (?:our |my )?(?:work|projects)|photos? of (?:our|my) (?:work|shop|products|cakes|food|projects)` },
  { key: 'contact', label: 'Contact / enquiry form', pattern: String.raw`contact (?:form|page|us page)|enquiry form|inquiry form|lead form|query form|get a quote form|callback (?:form|request)` },
  { key: 'whatsapp', label: 'WhatsApp / chat button', pattern: String.raw`whatsapp (?:button|chat|link|integration|icon|ordering)|chat (?:button|widget|support)|live chat|chat ?bot` },
  { key: 'login', label: 'User accounts and login', pattern: String.raw`log ?in|लॉगिन|லாகின்|లాగిన్|ಲಾಗಿನ್|লগইন|sign ?up|sign ?in|user accounts?|customer accounts?|registration|register(?: page)?|user profiles?|otp login`, impliesAdmin: true },
  { key: 'admin', label: 'Admin panel to manage content', pattern: String.raw`admin (?:panel|dashboard|page|side|login)|back ?office|\bcms\b|update (?:the )?(?:menu|prices|content|products|photos) (?:myself|ourselves|by myself)|manage (?:orders|products|bookings|content|inventory|stock) (?:myself|ourselves)?|dashboard`, slot: 'features' },
  { key: 'blog', label: 'Blog / articles', pattern: String.raw`\bblogs?\b|ब्लॉग|ப்ளாக்|வலைப்பதிவு|బ్లాగ్|ಬ್ಲಾಗ್|ব্লগ|articles section|news section|news page` },
  { key: 'map', label: 'Map and directions', pattern: String.raw`google maps?|\bmaps?\b|directions|store locator|location page` },
  { key: 'reviews', label: 'Reviews / testimonials', pattern: String.raw`reviews?|testimonials?|ratings?|customer feedback` },
  { key: 'seo', label: 'Search engine basics (SEO)', pattern: String.raw`\bseo\b|google ranking|rank on google|show up on google|search engine` },
  { key: 'languages', label: 'More than one language', pattern: String.raw`multi-?lingual|multiple languages|(?:hindi|tamil|telugu|kannada|marathi|bengali|gujarati|malayalam|punjabi) (?:and|&) english|english (?:and|&) (?:hindi|tamil|telugu|kannada|marathi|bengali|gujarati|malayalam|punjabi)|two languages|bilingual` },
  { key: 'notifications', label: 'Notifications / alerts', pattern: String.raw`push notifications?|notifications?|sms alerts?|email alerts?|order alerts?|reminders?` },
  { key: 'tracking', label: 'Order / delivery tracking', pattern: String.raw`delivery tracking|track(?:ing)? (?:the )?(?:orders?|delivery|deliveries|shipments?)|order tracking|live tracking|order status` },
  { key: 'search', label: 'Search and filters', pattern: String.raw`search (?:bar|box|option|feature)|filters?|sort by` },
  { key: 'newsletter', label: 'Newsletter sign-up', pattern: String.raw`newsletter|mailing list|email (?:list|subscription)|subscribe (?:form|button)` },
  { key: 'social', label: 'Social media links / feed', pattern: String.raw`instagram (?:feed|link|page|integration)|social media (?:links|icons|integration|feed)|facebook page link|youtube (?:videos|channel) (?:on|embedded)` },
  { key: 'loyalty', label: 'Offers, coupons or loyalty points', pattern: String.raw`loyalty(?: points| program)?|reward points?|coupons?|discount codes?|promo codes?|referral (?:program|code)` },
  { key: 'analytics', label: 'Reports / sales analytics', pattern: String.raw`analytics|sales reports?|reports? (?:of|for) (?:sales|orders)|insights dashboard` },
  { key: 'inventory', label: 'Stock / inventory management', pattern: String.raw`inventory|stock (?:management|tracking|levels)` },
  { key: 'invoice', label: 'Invoices / GST bills', pattern: String.raw`invoices?|gst bills?|billing (?:system|software)|receipts?` },
  { key: 'video', label: 'Video section', pattern: String.raw`videos? (?:section|gallery|on the (?:home ?page|site))|background video|reels? section` },
  { key: 'qr', label: 'QR code / scanning', pattern: String.raw`qr (?:code|menu|scan(?:ning)?)|scan(?:ning)? (?:a )?(?:qr|barcode)|barcode` },
  { key: 'gps', label: 'Live location / GPS', pattern: String.raw`gps|live location|location tracking|nearby (?:shops|stores|drivers)`, types: ['app', 'custom'] },
  { key: 'chat-users', label: 'In-app messaging', pattern: String.raw`in-app (?:chat|messaging)|chat between (?:users|customers|buyers and sellers)|messaging feature`, types: ['app', 'custom'] },
  { key: 'mobile', label: 'Works well on phones', pattern: String.raw`mobile[- ]friendly|mobile responsive|responsive|works on (?:phones?|mobile)|phone pe (?:bhi )?(?:chale|dikhe)` , types: ['website', 'custom'] },
  { key: 'upload', label: 'Customers can upload files', pattern: String.raw`upload (?:a |their |my )?(?:photos?|files?|documents?|prescriptions?|resumes?|designs?)`, impliesAdmin: true },
  { key: 'subscription', label: 'Subscriptions / memberships', pattern: String.raw`subscriptions?|memberships?|monthly plans?|recurring payments?`, impliesPayments: true },
  { key: 'delivery', label: 'Home delivery option', pattern: String.raw`home delivery|deliver(?:y)? to (?:customers|homes|your door)|delivery (?:option|charges|area|radius)`, types: ['website', 'app', 'custom'] },
];

/** Payment methods (payments slot). */
export const PAYMENT_METHODS: FeatureEntry[] = [
  { key: 'pay-upi', label: 'UPI', pattern: String.raw`\bupi\b|gpay|google pay|phonepe|phone pe|bhim`, slot: 'payments' },
  { key: 'pay-card', label: 'Card payments', pattern: String.raw`(?:credit|debit) cards?|card payments?|pay by card`, slot: 'payments' },
  { key: 'pay-gateway', label: 'Payment gateway', pattern: String.raw`razorpay|paytm|stripe|paypal|cashfree|instamojo|ccavenue|payu|payment gateway`, slot: 'payments' },
  { key: 'pay-cod', label: 'Cash on delivery', pattern: String.raw`cash on delivery|\bcod\b|pay on delivery|cash payment`, slot: 'payments' },
  { key: 'pay-online', label: 'Online payments', pattern: String.raw`online payments?|pay online|accept payments?|net ?banking`, slot: 'payments' },
];

/** Platforms (apps). */
export const PLATFORMS: FeatureEntry[] = [
  { key: 'plat-android', label: 'Android', pattern: String.raw`android|play ?store`, slot: 'platforms' },
  { key: 'plat-ios', label: 'iPhone (iOS)', pattern: String.raw`\bios\b|iphone|app ?store|apple`, slot: 'platforms' },
  { key: 'plat-both', label: 'Android and iPhone', pattern: String.raw`both (?:android and ios|platforms)|cross[- ]platform|flutter|react native`, slot: 'platforms' },
  { key: 'plat-web', label: 'Web app (runs in a browser)', pattern: String.raw`web ?app|pwa|progressive web app|browser based`, slot: 'platforms' },
];

/** Design items (design projects). */
export const DESIGN_ITEMS: FeatureEntry[] = [
  { key: 'd-logo', label: 'Logo', pattern: String.raw`\blogos?\b(?! (?:is|already))`, slot: 'items' },
  { key: 'd-poster', label: 'Poster', pattern: String.raw`posters?`, slot: 'items' },
  { key: 'd-banner', label: 'Banner', pattern: String.raw`banners?|hoardings?|flex`, slot: 'items' },
  { key: 'd-brochure', label: 'Brochure / flyer', pattern: String.raw`brochures?|flyers?|pamphlets?|leaflets?`, slot: 'items' },
  { key: 'd-card', label: 'Visiting / business card', pattern: String.raw`visiting cards?|business cards?`, slot: 'items' },
  { key: 'd-menu', label: 'Menu card', pattern: String.raw`menu cards?|menu design`, slot: 'items' },
  { key: 'd-social', label: 'Social media posts', pattern: String.raw`(?:instagram|insta|facebook|social media|linkedin) (?:posts?|creatives?|stories|reels? covers?|templates?)|social media designs?`, slot: 'items' },
  { key: 'd-packaging', label: 'Packaging / label', pattern: String.raw`packaging|labels?|stickers?|box design`, slot: 'items' },
  { key: 'd-brandkit', label: 'Brand kit / guidelines', pattern: String.raw`brand(?:ing)? (?:kit|guidelines?|identity|book)|branding`, slot: 'items' },
  { key: 'd-ui', label: 'App or website screens (UI)', pattern: String.raw`ui design|app design|website design|screens? design|figma (?:design|screens?)|mockups?|wireframes?`, slot: 'items' },
  { key: 'd-deck', label: 'Presentation / pitch deck', pattern: String.raw`presentation|pitch deck|slides?|ppt`, slot: 'items' },
  { key: 'd-invite', label: 'Invitation', pattern: String.raw`invitations?|invites?|wedding cards?`, slot: 'items' },
  { key: 'd-thumb', label: 'YouTube thumbnails', pattern: String.raw`thumbnails?`, slot: 'items' },
  { key: 'd-illus', label: 'Illustration', pattern: String.raw`illustrations?|mascot|character design`, slot: 'items' },
  { key: 'd-letterhead', label: 'Letterhead / stationery', pattern: String.raw`letterheads?|stationery|envelopes?`, slot: 'items' },
  { key: 'd-tshirt', label: 'T-shirt / merchandise', pattern: String.raw`t-?shirts?|merch(?:andise)?|mugs?`, slot: 'items' },
];

/** Words that make "X or Y" an undecided choice worth asking about (Paska: coordination ambiguity). */
export const CHOICE_TERMS = String.raw`android|ios|iphone|web|website|app|instagram|facebook|google|email|phone|whatsapp|sms|upi|card|cash|cod|razorpay|paytm|stripe|english|hindi|tamil|telugu|kannada|marathi|logo|poster|banner|blue|red|green|black|white|gold|light|dark|wordpress|shopify|wix|flutter|react|login|otp|delivery|pickup|takeaway|monthly|yearly|one page|multi page`;
