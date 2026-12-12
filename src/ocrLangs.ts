// Scripts a screenshot can be read in, next to English. Each is a data file served under /ocr/lang/,
// fetched only when that language is chosen. Chats typed in English letters need none of them.
export const OCR_LANGS: [code: string, label: string][] = [
  ['hin', 'Hindi'],
  ['tam', 'Tamil'],
  ['tel', 'Telugu'],
  ['kan', 'Kannada'],
  ['mal', 'Malayalam'],
  ['mar', 'Marathi'],
  ['ben', 'Bengali'],
  ['guj', 'Gujarati'],
  ['pan', 'Punjabi'],
];
