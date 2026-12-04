// Minimal, safe Markdown renderer for the brief document: builds React elements
// (headings, quotes, lists, task boxes, bold). No HTML strings, no innerHTML (T3).
import type { ReactNode } from 'react';

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|_(.+?)_/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${key}b${n++}`}>{m[1]}</strong>);
    else out.push(<em key={`${key}i${n++}`}>{m[2]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^#{1,6}\s/.test(line)) {
      const level = line.match(/^#+/)![0].length;
      const content = inline(line.replace(/^#+\s/, ''), `h${k}`);
      blocks.push(level === 1 ? <h1 key={k++}>{content}</h1> : level === 2 ? <h2 key={k++}>{content}</h2> : <h3 key={k++}>{content}</h3>);
      i++;
    } else if (line.startsWith('> ') || line === '>') {
      const quote: string[] = [];
      while (i < lines.length && (lines[i].startsWith('> ') || lines[i] === '>')) quote.push(lines[i++].replace(/^> ?/, ''));
      blocks.push(<blockquote key={k++}>{quote.join('\n')}</blockquote>);
    } else if (/^\s*[-•]\s/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*[-•]\s/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*[-•]\s/, '');
        const task = raw.match(/^\[( |x)\]\s(.*)$/);
        items.push(
          task ? (
            <li key={i} className="task">
              {task[1] === 'x' ? '☑' : '☐'} {inline(task[2], `l${i}`)}
            </li>
          ) : (
            <li key={i}>{inline(raw, `l${i}`)}</li>
          ),
        );
        i++;
      }
      blocks.push(<ul key={k++}>{items}</ul>);
    } else if (/^\d+\.\s/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(<li key={i}>{inline(lines[i].replace(/^\d+\.\s/, ''), `o${i}`)}</li>);
        i++;
      }
      blocks.push(<ol key={k++}>{items}</ol>);
    } else if (line.trim() === '---') {
      blocks.push(<hr key={k++} />);
      i++;
    } else if (line.trim()) {
      blocks.push(<p key={k++}>{inline(line, `p${k}`)}</p>);
      i++;
    } else {
      i++;
    }
  }
  return <div className="doc">{blocks}</div>;
}
