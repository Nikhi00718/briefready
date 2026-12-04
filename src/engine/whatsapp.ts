// WhatsApp chat-export cleaner (FR-32). Exported chats look like
//   "12/03/26, 9:41 pm - Ravi Bakery: Need a website…"  (Android)
//   "[12/03/26, 9:41:05 PM] Ravi Bakery: Need a website…" (iPhone)
// We strip timestamps and system lines and let the freelancer keep only the
// client's messages.

export interface ChatLine {
  sender: string;
  text: string;
}

export interface ChatExport {
  isExport: boolean;
  senders: { name: string; messages: number; words: number }[];
  lines: ChatLine[];
}

const LINE = /^‎?\[?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:-\s*)?([^:\n]{1,40}?):\s?(.*)$/i;
const SYSTEM = /^(?:<media omitted>|<attached:.*>|this message was deleted|you deleted this message|messages and calls are end-to-end encrypted.*|missed (?:voice|video) call|.*\.(?:jpg|jpeg|png|opus|mp4|pdf) \(file attached\)|null)$/i;

export function parseChatExport(text: string): ChatExport {
  const lines: ChatLine[] = [];
  let matched = 0;
  let total = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    total++;
    const m = raw.match(LINE);
    if (m) {
      matched++;
      const msg = m[4].replace(/‎/g, '').trim();
      if (!msg || SYSTEM.test(msg)) continue;
      lines.push({ sender: m[3].trim(), text: msg });
    } else if (lines.length) {
      // Continuation of a multi-line message.
      lines[lines.length - 1].text += '\n' + raw.trim();
    }
  }
  const isExport = matched >= 2 && matched / Math.max(1, total) >= 0.5;
  const stats = new Map<string, { messages: number; words: number }>();
  for (const l of lines) {
    const s = stats.get(l.sender) ?? { messages: 0, words: 0 };
    s.messages++;
    s.words += l.text.split(/\s+/).length;
    stats.set(l.sender, s);
  }
  return {
    isExport,
    senders: [...stats.entries()].map(([name, s]) => ({ name, ...s })).sort((a, b) => b.words - a.words),
    lines,
  };
}

/** Join the chosen senders' messages into one request text. */
export function joinMessages(chat: ChatExport, keep: Set<string>): string {
  return chat.lines
    .filter((l) => keep.has(l.sender))
    .map((l) => l.text)
    .join('\n');
}
