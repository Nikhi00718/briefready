// Project type detection (FR-2). Keyword scoring; the user can always override.
import type { ProjectType } from './types';

const SIGNALS: Record<Exclude<ProjectType, 'custom'>, [RegExp, number][]> = {
  website: [
    [/\b(?:website|web ?site|web ?page|landing page|home ?page|portfolio site)\b/gi, 3],
    [/\b(?:online store|e-?commerce|shopify|wordpress|wix|domain|hosting)\b/gi, 2],
    [/\b(?:site)\b/gi, 1],
  ],
  app: [
    [/\b(?:mobile app|android app|ios app|iphone app|app for|an app|the app|application)\b/gi, 3],
    [/\b(?:play ?store|app ?store|android|ios|flutter|react native)\b/gi, 2],
    [/\b(?:app)\b/gi, 1],
  ],
  design: [
    [/\b(?:logos?|posters?|banners?|brochures?|flyers?|visiting cards?|business cards?|menu cards?|thumbnails?|packaging|branding|brand kit|invitations?|social media posts?|instagram posts?)\b/gi, 3],
    [/\b(?:graphic design|designer|illustrations?|mockups?|canva|photoshop|illustrator)\b/gi, 2],
  ],
};

export function detectProjectType(text: string): ProjectType {
  let best: ProjectType = 'custom';
  let bestScore = 0;
  for (const [type, signals] of Object.entries(SIGNALS) as [ProjectType, [RegExp, number][]][]) {
    let score = 0;
    for (const [re, w] of signals) score += (text.match(re)?.length ?? 0) * w;
    if (score > bestScore) {
      best = type;
      bestScore = score;
    }
  }
  return bestScore >= 2 ? best : 'custom';
}
