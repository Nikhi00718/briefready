// Words for reading clients who mix an Indian language with English: Tanglish, Tenglish, Kanglish,
// Manglish, Hinglish and the Marathi, Bengali, Gujarati and Punjabi mixes, typed in English letters or in
// their own script. Only the small words around the English ones are needed: want, don't want, for, my,
// numbers, weeks, "within", "quickly". Spellings vary, so stems take any ending.
// Written by the team; not yet checked by native speakers (docs/LANGUAGES.md).
import type { Lang } from '../i18n';

export interface IndicLanguage {
  code: Exclude<Lang, 'en'> | 'ml' | 'gu' | 'pa';
  /** What people call the mix. */
  mix: string;
  name: string;
  script?: RegExp;
  /** Words that give the language away. */
  cues: string;
  need: string;
  not: string;
  /** "for": a separate word or an ending after the business ("bakery ku", "kadaiku"). */
  forEnd: string;
  my: string;
  business?: string;
  soon: string;
  nice?: string;
}

export const INDIC: IndicLanguage[] = [
  { code: 'ta', mix: 'Tanglish', name: 'Tamil', script: /\p{Script=Tamil}/u,
    cues: 'venum|vendum|vendam|vendaam|enga|engalod\\p{L}*|engalu\\p{L}*|ellam|varaikum|aaganum|pannala|tharen|innum|engaluku|enaku|panna|pannanum|pananum|irukanum|irukum|iruku|podhum|podum|kudunga|kudukanum|seekiram|sikiram|aayiram|ayiram|vaaram|vaarathu\\p{L}*|kadai\\p{L}*|maari|oru|rendu|adutha|vanakkam',
    // "venam" is left out on purpose: in Tamil it means "don't want", in Malayalam "want" (see saysNo).
    need: 'venum|vendum|venumnga|வேணும்|வேண்டும்', not: 'vendam|venda|vendaam|thevai ?illa(?:i)?|வேண்டாம்|வேணாம்|தேவையில்லை',
    forEnd: 'ku|kku|kaga|kaaga|க்கு|கு|க்காக', my: 'en|enga|engal|ennoda|engaloda|என்|எங்க|எங்கள்', business: 'kadai|kada|கடை', soon: 'seekiram|seekirama|sikiram|sikkiram|udane|udanadi(?:ya)?|சீக்கிரம்|உடனே', nice: 'nalla|azhaga(?:na)?|semma(?:ya)?' },
  { code: 'te', mix: 'Tenglish', name: 'Telugu', script: /\p{Script=Telugu}/u,
    cues: 'kavali|kaavali|maa|maaku|naaku|naa|cheyyali|cheyandi|cheppandi|undali|vaddu|voddu|kosam|velu|veyyi|vaaral\\p{L}*|vaaram|rojul\\p{L}*|twaraga|entha|manchi|oka|chalu|varaku',
    need: 'kavali|kaavali|kaavaali|కావాలి|కావాల', not: 'vaddu|voddu|vadhu|akkar ?ledu|avasaram ledu|వద్దు|అక్కర్లేదు|అవసరం లేదు',
    forEnd: 'kosam|ki|ku|కోసం|కి|కు', my: 'maa|naa|ma|na|మా|నా', business: 'kottu|angadi|కొట్టు', soon: 'twaraga|thwaraga|tondaraga|thondaraga|ventane|త్వరగా|వెంటనే', nice: 'manchi|baagundali|andamaina' },
  { code: 'kn', mix: 'Kanglish', name: 'Kannada', script: /\p{Script=Kannada}/u,
    cues: 'beku|beda|namma|nam|nimma|nanage|namage|madbeku|maadbeku|madkodi|maadi|irbeku|saavira|savira|vaarad\\p{L}*|ondu|eradu|bega|mattu|angadi|kodtini|aagi|chennagi\\p{L}*',
    need: 'beku|bekagide|bekittu|ಬೇಕು|ಬೇಕಾಗಿದೆ', not: 'beda|bekagilla|bekilla|ಬೇಡ|ಬೇಕಾಗಿಲ್ಲ',
    forEnd: 'ge|ige|gagi|gaagi|goskara|ಗೆ|ಗಾಗಿ|ಗೋಸ್ಕರ', my: 'namma|nam|nanna|nan|ನಮ್ಮ|ನನ್ನ', business: 'angadi|mane|ಅಂಗಡಿ', soon: 'bega|begane|beganey|ಬೇಗ|ಬೇಗನೆ', nice: 'chennagi(?:rabeku)?|chanagi|sakkath' },
  { code: 'ml', mix: 'Manglish', name: 'Malayalam', script: /\p{Script=Malayalam}/u,
    cues: 'venam|venda|ente|njan|njangal\\p{L}*|njangalude|cheyyan|pattanam|pettennu|aazhcha\\p{L}*|randu|roopa|oru|vendi|undakkanam',
    need: 'venam|vennam|venamayirunnu|വേണം', not: 'venda|vendaa|avashyamilla|വേണ്ട|ആവശ്യമില്ല',
    forEnd: 'kku|ku|inu|nu|vendi|yude vendi|ക്ക്|ന്|വേണ്ടി', my: 'ente|njangalude|njangade|nammude|എന്റെ|ഞങ്ങളുടെ', business: 'kada|കട', soon: 'pettennu|pettannu|vegam|പെട്ടെന്ന്|വേഗം', nice: 'nalla|bhangiyulla' },
  { code: 'mr', mix: 'Marathi-English', name: 'Marathi', script: /\p{Script=Devanagari}/u,
    cues: 'pahije|pahijet|majhya|majha|mazya|amchya|aamchya|sathi|saathi|nako|nakoy|athavd\\p{L}*|lavkar|aahe|ahe|ani|karaycha|karaychi|paryant|पाहिजे|माझ्या|आमच्या|साठी|नको|आठवड\\p{L}*',
    need: 'pahije|pahijet|havi aahe|hava aahe|पाहिजे|हवी आहे|हवा आहे', not: 'nako|nakoy|nakot|garaj nahi|नको|गरज नाही',
    forEnd: 'sathi|saathi|साठी', my: 'majhya|mazya|majhi|majha|amchya|aamchya|माझ्या|आमच्या', business: 'dukan|दुकाना|दुकान', soon: 'lavkar|lawkar|patkan|लवकर|पटकन', nice: 'chhan|chaan|sundar' },
  { code: 'bn', mix: 'Benglish', name: 'Bengali', script: /\p{Script=Bengali}/u,
    cues: 'lagbe|amar|amader|jonno|jonnyo|ekta|thakbe|parbe|soptah\\p{L}*|shoptah\\p{L}*|taratari|moddhe|modhye|shudhu|korte|bhalo|hobe',
    need: 'lagbe|dorkar|chai|চাই|লাগবে|দরকার', not: 'lagbe na|lagbena|chai na|dorkar nei|dorkar nai|লাগবে না|চাই না|দরকার নেই',
    forEnd: '(?:er |r )?jonn?y?o|এর জন্য|র জন্য|জন্য', my: 'amar|amader|আমার|আমাদের', business: 'dokan|dokaner|দোকান|দোকানের', soon: 'taratari|tara tari|joldi|শিগগির|তাড়াতাড়ি', nice: 'bhalo|shundor|sundor' },
  { code: 'gu', mix: 'Gujarati-English', name: 'Gujarati', script: /\p{Script=Gujarati}/u,
    cues: 'joiye|joie|joito|joiti|nathi|mari|mara|amari|amara|mate|maate|athvadiy\\p{L}*|jaldi thi|chhe|che',
    need: 'joiye(?: chh?e)?|joie(?: chh?e)?|joishe|જોઈએ', not: 'nathi joit[oia]|nathi joiye|nathi joitu|નથી જોઈત[ોીું]',
    forEnd: 'mate|maate|માટે', my: 'mari|mara|maru|amari|amara|મારી|અમારી', business: 'dukan|દુકાન', soon: 'jaldi|zadpathi|જલ્દી', nice: 'saru|sari|mast' },
  { code: 'pa', mix: 'Punjabi-English', name: 'Punjabi', script: /\p{Script=Gurmukhi}/u,
    cues: 'chahida|chahidi|chahide|layi|meri|sadi|sada|saadi|vich|hafte vich|te|ਚਾਹੀਦ\\p{L}*',
    need: 'chahid[aie]|ਚਾਹੀਦ[ਾੀੇ]', not: 'nahi chahid[aie]|nai chahid[aie]|ਨਹੀਂ ਚਾਹੀਦ[ਾੀੇ]',
    forEnd: 'layi|lai|vaste|ਲਈ', my: 'meri|mere|sadi|saadi|sade|ਮੇਰੀ|ਸਾਡੀ', business: 'dukaan|ਦੁਕਾਨ', soon: 'chheti|jaldi|ਛੇਤੀ', nice: 'sohn[ia]|vadhiya' },
  { code: 'hi', mix: 'Hinglish', name: 'Hindi', script: /\p{Script=Devanagari}/u,
    cues: 'chahiye|chaiye|mujhe|mera|meri|hamara|hamari|hamare|apni|apne|banana hai|hona chahiye|jaldi|hafte|mahine|hazaar|nahi|aur|karna|sake|liye|चाहिए|मेरी|मेरे|हमार\\p{L}*|लिए|में',
    need: 'chahiye|chaiye|chahie|चाहिए|चाहिये', not: 'nahi chahiye|nahin chahiye|nai chahiye|नहीं चाहिए|मत',
    forEnd: '(?:ke|k) (?:liye|lie)|के लिए|के लिये', my: 'meri|mera|mere|hamari|hamare|apni|apne|मेरी|मेरे|हमारी|हमारे|अपनी', business: 'dukaan|dukan|बेकरी|दुकान|रेस्टोरेंट|कैफे|क्लिनिक|स्कूल', soon: 'jaldi|jaldi se|जल्दी|तुरंत', nice: 'accha|sundar' },
];

const all = (k: 'need' | 'not' | 'forEnd' | 'my' | 'soon') => INDIC.map((l) => l[k]).join('|');
export const NEED_WORDS = all('need');
export const NOT_WORDS = all('not');
export const FOR_WORDS = all('forEnd');
export const MY_WORDS = all('my');
export const SOON_WORDS = all('soon');
export const SHOP_WORDS = [...new Set(INDIC.flatMap((l) => (l.business ?? '').split('|')).filter(Boolean))].join('|');

/** Number words used with weeks, days and thousands. English and Hindi ones are in numbers.ts. */
export const INDIC_NUM: Record<string, number> = {
  oru: 1, onnu: 1, oka: 1, okati: 1, ondu: 1, ek: 1, ekta: 1, 'ஒரு': 1, 'ఒక': 1, 'ಒಂದು': 1, 'एक': 1, 'এক': 1,
  rendu: 2, randu: 2, eradu: 2, don: 2, dui: 2, be: 2, do: 2, 'ரெண்டு': 2, 'இரண்டு': 2, 'రెండు': 2, 'ಎರಡು': 2, 'दो': 2, 'दोन': 2, 'দুই': 2, 'രണ്ട്': 2,
  moonu: 3, moodu: 3, mooru: 3, munnu: 3, teen: 3, tin: 3, tran: 3, tinn: 3, 'மூணு': 3, 'మూడు': 3, 'ಮೂರು': 3, 'तीन': 3, 'তিন': 3,
  naalu: 4, nalugu: 4, nalku: 4, naalku: 4, char: 4, 'चार': 4, 'চার': 4,
  anju: 5, aidu: 5, anchu: 5, paanch: 5, paach: 5, panch: 5, panj: 5, 'पांच': 5, 'पाच': 5, 'পাঁচ': 5,
  pathu: 10, padi: 10, hattu: 10, daha: 10, dosh: 10, das: 10, 'பத்து': 10, 'పది': 10, 'ಹತ್ತು': 10, 'दस': 10, 'দশ': 10,
  iruvathu: 20, irabathi: 20, ippathu: 20, vees: 20, bish: 20, 'बीस': 20, muppathu: 30, muppai: 30, muvathu: 30, tis: 30, 'तीस': 30, aimbathu: 50, yabhai: 50, aivathu: 50, pannas: 50, ponchash: 50,
};
export const INDIC_NUM_RE = Object.keys(INDIC_NUM).sort((a, b) => b.length - a.length).join('|');

const THOUSAND = 'aayiram|ayiram|aayiratt?hu|velu|vela|veyyi|veyilu|saavira|savira|hajaar|hajar|ஆயிரம்|వేలు|వెయ్యి|ಸಾವಿರ|ആയിരം|हज़ार|हजार|হাজার|હજાર|ਹਜ਼ਾਰ';
const LAKH = 'latcham|latchathu|laksham|lakshalu|laksha|laksh|lokkho|லட்சம்|లక్ష|ಲಕ್ಷ|ലക്ഷം|लाख|লাখ|લાખ|ਲੱਖ';
export const INDIC_MULT_RE = `${THOUSAND}|${LAKH}`;
export const indicMult = (w: string) => (new RegExp(`^(?:${LAKH})$`, 'iu').test(w) ? 1e5 : 1e3);
export const RUPEE_WORDS = 'rupayi|rupayya|rupaayalu|rupayalu|roopa|roobai|rubai|taka|rupaye|रुपये|रुपए|ரூபாய்|రూపాయలు|ರೂಪಾಯಿ|രൂപ|টাকা|રૂપિયા|ਰੁਪਏ';
export const BUDGET_WORDS = 'பட்ஜெட்|బడ్జెట్|ಬಜೆಟ್|ബജറ്റ്|बजट|বাজেট|બજેટ|ਬਜਟ';

/** Weeks, days and months: the stem, then any ending ("vaarathukulla", "vaarallo", "vaaradalli"). */
export const INDIC_UNITS: [RegExp, number][] = [
  [/^(?:vaara|vaaram|vaarathu|vaaral|aazhcha|athavd|aathavd|athvadiy|haft|hapt|soptah|shoptah|saptah|வார|వార|ವಾರ|ആഴ്ച|आठवड|हफ्त|हफ़्त|সপ্তাহ|અઠવાડિય|ਹਫ਼ਤ)/iu, 7],
  [/^(?:maasa|maadham|maasam|masam|nela|tingal|mahin|maas|mash|maash|மாத|నెల|ತಿಂಗಳ|മാസ|महिन|महीन|মাস|મહિન|ਮਹੀਨ)/iu, 30],
  [/^(?:naal|naat|roju|rojul|dina|divas|din|நாள|நாட|రోజు|ದಿನ|ദിവസ|दिन|दिवस|দিন|દિવસ|ਦਿਨ)/iu, 1],
];
const UNIT_STEMS = 'vaara|aazhcha|athavd|aathavd|athvadiy|haft|hapt|soptah|shoptah|saptah|maasa|maadha|nela|tingal|mahin|mash|maash|naal|naat|roju|dina|divas|வார|மாச|மாத|வாரம்|மாத|நாள|நாட|వార|నెల|రోజు|ವಾರ|ತಿಂಗಳ|ದಿನ|ആഴ്ച|മാസ|ദിവസ|आठवड|हफ्त|हफ़्त|महिन|महीन|दिन|दिवस|সপ্তাহ|মাস|দিন|અઠવાડિય|મહિન|દિવસ|ਹਫ਼ਤ|ਮਹੀਨ|ਦਿਨ';
/** "rendu vaarathukulla", "3 vaarallo", "2 வாரத்துல" */
export const INDIC_DURATION_RE = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}])(\d{1,3}|${INDIC_NUM_RE})(?:\s*(?:-|to)\s*(\d{1,3}))?\s+((?:${UNIT_STEMS})[\p{L}\p{M}]*)(?:\s+(?:kulla|ulla|ullil|lopu|lopala|lo|olage|madhye|moddhe|modhye|vich|ma|aat|me|mein|में|মধ্যে|లోపు))?(?![\p{L}\p{M}\p{N}])`, 'giu');
/** "adutha vaaram", "next week" in each mix; "naalaiku" (tomorrow). */
export const INDIC_DATE_RE = new RegExp(String.raw`(?<![\p{L}\p{M}])(?:(?:adutha|intha|indha|vache|ee|mundina|ee|aduttha|pudhchya|pudhil|ya|agami|ei|avta|aavta|aa|agle|is|is|அடுத்த|వచ్చే|ಮುಂದಿನ|पुढच्या|अगले|इस|আগামী)\s+(?:${UNIT_STEMS})[\p{L}\p{M}]*|naalaiku|naalaikku|repu|naale|naalekke|naale(?:kku)?|udya|udyaparyant|kalke|agami ?kal|aavtikale|நாளைக்கு|రేపు|ನಾಳೆ|उद्या|আগামীকাল)(?![\p{L}\p{M}])`, 'giu');
export const UPTO_AFTER = 'olage|olagade|lopu|ullil|varaikum|varaikkum|varai|varaku|varegu|vare|paryant|paryanta|porjonto|er moddhe|sudhi|tak|takk|வரை|వరకు|ವರೆಗೆ|पर्यंत|तक|এর মধ্যে|સુધી|ਤੱਕ';
export const AROUND_AFTER = 'kitta|kitte|pakkam|daggara|hattira|aaspaas|aaspass|maathram';
export const AROUND_BEFORE = 'sumaar|sumaaru|sumar|daadapu|dadapu|kareeb|andaje|lagbhag|praay|pray|ekadesham|சுமார்|దాదాపు|ಸುಮಾರು|करीब|लगभग|প্রায়';

/** Verbs that turn an English noun into a request: "order panra", "book cheyyali", "pay madbeku". */
export const DO_VERBS = String.raw`(?:panna?|pann|pana|podan|chey|cheyy|mad|maad|kar|kor|thakb|undal|irbek|irukan|pattan|ho\s*na|honi)[\p{L}]*`;

/**
 * "COD venam" in a Tamil mix rules COD out; "booking venam" in a Malayalam mix asks for it. The same
 * spelling, so the language of the message decides.
 */
export function saysNo(text: string, after: string): boolean {
  return /^\s*(?:\p{L}+\s+)?(?:venam|venaam|vena)(?!\p{L})/iu.test(after) && detectIndic(text)?.code === 'ta';
}

const W = (s: string) => new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}])(?:${s})(?![\p{L}\p{M}\p{N}])`, 'giu');
const CUES = INDIC.map((l) => ({ l, re: W(l.cues), need: W(`${l.need}|${l.not}`) }));
/** Words shared by several mixes say little on their own. */
const SHARED = W('oru|te|che|ki|meri|mate|aur|ma|na|en|do|mara|mari');

/**
 * The Indian language a message mixes with English, if any. Own script decides at once (Devanagari:
 * Marathi when its own words appear); otherwise distinctive words are counted.
 */
export function detectIndic(text: string): IndicLanguage | undefined {
  const score = (c: (typeof CUES)[0]) => [...text.matchAll(c.re)].reduce((a, m) => a + (new RegExp(SHARED.source, 'iu').test(m[0]) ? 0.5 : 1), 0) + [...text.matchAll(c.need)].length;
  const ranked = CUES.map((c) => ({ l: c.l, s: score(c) })).sort((a, b) => b.s - a.s);
  const scripted = INDIC.filter((l) => l.script && (text.match(new RegExp(l.script.source, 'gu'))?.length ?? 0) >= 3);
  if (scripted.length === 1) return scripted[0];
  if (scripted.length > 1) return ranked.find((r) => scripted.includes(r.l))!.l;
  return ranked[0].s >= 2 ? ranked[0].l : undefined;
}
