// Project type detection (FR-2). Keyword scoring; the user can always override.
import { isNegated } from './negation';
import type { ProjectType } from './types';

const SIGNALS: Record<Exclude<ProjectType, 'custom'>, [RegExp, number][]> = {
  website: [
    [/\b(?:website|web ?site|web ?page|landing page|home ?page|portfolio site)\b/gi, 3],
    [/वेबसाइट|संकेतस्थळ|வெப்சைட்|இணையதள|இணையத்தள|வலைத்தள|ಜಾಲತಾಣ|వెబ్\u200c?సైట్|ವೆಬ್\u200c?ಸೈಟ್|വെബ്സൈറ്റ്|ওয়েবসাইট|વેબસાઇટ|ਵੈੱਬਸਾਈਟ/g, 3],
    [/\b(?:online store|e-?commerce|shopify|wordpress|wix|domain|hosting)\b/gi, 2],
    [/\b(?:a|my|our|the|new|ek|simple|oru|ondu|oka|ekta) site\b(?! visit)/gi, 2],
    [/\bsite\b/gi, 1],
  ],
  app: [
    [/\bapp (?:venum|vendum|kavali|beku|venam|pahije|lagbe|chai|chahiye|joiye|chahida|madkodi)\b|ऐप|ஆப்|యాప్|ಆಪ್|ആപ്പ്|অ্যাপ/gi, 3],
    [/\b(?:mobile app|android app|ios app|iphone app|app for|an app|the app|application)\b/gi, 3],
    [/\b(?:play ?store|app ?store|android|ios|flutter|react native)\b/gi, 2],
    [/\b(?:app)\b/gi, 1],
  ],
  design: [
    [/\b(?:logos?|posters?|banners?|brochures?|flyers?|visiting cards?|business cards?|menu cards?|thumbnails?|packaging|branding|brand kit|invitations?|wedding cards?|reels? covers?|social media posts?|instagram posts?|(?:card|label|menu|poster|t-?shirt|invite) designs?)\b/gi, 3],
    [/\b(?:graphic design|designer|illustrations?|mockups?|canva|photoshop|illustrator)\b/gi, 2],
  ],
};

export function detectProjectType(text: string): ProjectType {
  let best: ProjectType = 'custom';
  let bestScore = 0;
  for (const [type, signals] of Object.entries(SIGNALS) as [ProjectType, [RegExp, number][]][]) {
    let score = 0;
    for (const [re, w] of signals) {
      // "We don't need an app, only a website" is not a request for an app.
      for (const m of text.matchAll(re)) if (!isNegated(text, { start: m.index!, end: m.index! + m[0].length })) score += w;
    }
    if (score > bestScore) {
      best = type;
      bestScore = score;
    }
  }
  return bestScore >= 2 ? best : 'custom';
}
