import { describe, expect, it } from 'vitest';
import { parseFeed } from '../scripts/youtube';

const xml = `<feed><title>Storyforge</title>
<entry><yt:videoId>abc123</yt:videoId><title>What &amp; Why | #2</title><published>2026-11-30T10:00:00+00:00</published></entry>
<entry><yt:videoId>def456</yt:videoId><title>First</title><published>2026-11-01T10:00:00+00:00</published></entry>
</feed>`;

describe('parseFeed', () => {
  it('extracts id, decoded title, date and thumbnail', () => {
    const v = parseFeed(xml);
    expect(v).toHaveLength(2);
    expect(v[0]).toEqual({ id: 'abc123', title: 'What & Why | #2', published: '2026-11-30T10:00:00+00:00', thumbnail: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg' });
  });
  it('respects the limit and tolerates empty feeds', () => {
    expect(parseFeed(xml, 1)).toHaveLength(1);
    expect(parseFeed('<feed></feed>')).toEqual([]);
  });
});
