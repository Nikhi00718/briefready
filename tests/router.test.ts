import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/ui/router';

describe('routes', () => {
  it('opens the landing page first, with a link to its steps', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/how-it-works')).toEqual({ name: 'home', section: 'how-it-works' });
  });

  it('keeps the analyzer and saved briefs on their own page', () => {
    expect(parseRoute('#/new')).toEqual({ name: 'new' });
    expect(parseRoute('#/briefs')).toEqual({ name: 'new', section: 'briefs' });
  });

  it('still opens links that were already shared', () => {
    expect(parseRoute('#/b/b_123')).toEqual({ name: 'brief', id: 'b_123' });
    expect(parseRoute('#/a/z.abc_DEF-1')).toEqual({ name: 'answer', payload: 'z.abc_DEF-1' });
    expect(parseRoute('#/r/z.abc_DEF-1')).toEqual({ name: 'reply', payload: 'z.abc_DEF-1' });
    expect(parseRoute('#/how')).toEqual({ name: 'how' });
    expect(parseRoute('#/nope')).toEqual({ name: 'notfound' });
  });
});
