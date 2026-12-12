// LangBench (docs/LANGUAGES.md): reading clients who mix an Indian language with English ("Blog vendam",
// "budget 20 saavira"), in English letters or their own script. Rules only; no AI.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import bench from '../bench/langbench.json';
import { analyze, type ProjectType } from '../src/engine';

interface Case { id: string; lang: string; type: string; text: string; settled: string[]; open: string[]; notWanted: string[] }
const rows = (bench.cases as Case[]).map((c) => {
  const b = analyze({ text: c.text, projectType: c.type as ProjectType });
  const st = new Map(b.slots.map((s) => [s.id, s.status]));
  const wrong = c.notWanted.filter((k) => b.items.some((i) => i.key === k && i.status === 'confirmed'));
  return {
    c, b, wrong,
    detected: analyze({ text: c.text }).projectType === c.type,
    missed: c.settled.filter((s) => st.get(s) !== 'settled'),
    falselySettled: c.open.filter((s) => st.get(s) === 'settled'),
    ruled: c.notWanted.filter((k) => b.notWanted?.some((n) => n.key === k)).length,
    exact: b.items.every((i) => !i.quote || b.original.slice(i.quote.span.start, i.quote.span.end) === i.quote.text),
  };
});
const sum = (f: (r: (typeof rows)[0]) => number) => rows.reduce((a, r) => a + f(r), 0);
const understood = sum((r) => r.c.settled.length - r.missed.length) / sum((r) => r.c.settled.length);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

describe('LangBench', () => {
  writeFileSync(new URL('../bench/LANG_RESULTS.md', import.meta.url), [
    '# LangBench results (rules only, no AI)', '',
    `${rows.length} messages in ${new Set(rows.map((r) => r.c.lang)).size} languages mixed with English, in English letters or their own script.`, '',
    '| Measure | Result |', '| --- | --- |',
    `| Stated decisions understood | ${pct(understood)} |`,
    `| Open decisions wrongly settled | ${sum((r) => r.falselySettled.length)} of ${sum((r) => r.c.open.length)} |`,
    `| Ruled-out features recognised ("blog vendam") | ${sum((r) => r.ruled)} of ${sum((r) => r.c.notWanted.length)} |`,
    `| Ruled-out features wrongly confirmed | ${sum((r) => r.wrong.length)} |`,
    `| Project type detected | ${sum((r) => Number(r.detected))} of ${rows.length} |`, '',
    '| Case | Language | Missed | Wrongly settled | Wrongly confirmed |', '| --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.c.id} | ${r.c.lang} | ${r.missed.join(', ') || '—'} | ${r.falselySettled.join(', ') || '—'} | ${r.wrong.join(', ') || '—'} |`), '',
    'Limitations: written by the team and not yet checked by native speakers. The first-run numbers, before any rule for these languages existed, are in docs/LANGUAGES.md.',
  ].join('\n') + '\n');
  it('every quote is an exact span', () => expect(rows.every((r) => r.exact)).toBe(true));
  it('never confirms what the client ruled out', () => expect(rows.flatMap((r) => r.wrong.map((w) => `${r.c.id}:${w}`))).toEqual([]));
  it('understands at least 85% of the stated decisions', () => expect(understood).toBeGreaterThanOrEqual(0.85));
});
