import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { gifSize } from '../vite-plugins/content-core';

const dir = mkdtempSync(path.join(os.tmpdir(), 'gif-size-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('gifSize', () => {
  it('reads width and height from the header', () => {
    const f = path.join(dir, 'ok.gif');
    writeFileSync(f, Buffer.from([...Buffer.from('GIF89a'), 0x1c, 0x02, 0xb0, 0x04]));
    expect(gifSize(f)).toEqual({ width: 540, height: 1200 });
  });
  it('is null for a missing file, a short file and another format', () => {
    const short = path.join(dir, 'short.gif');
    const png = path.join(dir, 'png.gif');
    writeFileSync(short, 'GIF');
    writeFileSync(png, Buffer.from('\x89PNG\r\n\x1a\n0000', 'latin1'));
    expect(gifSize(path.join(dir, 'none.gif'))).toBeNull();
    expect(gifSize(short)).toBeNull();
    expect(gifSize(png)).toBeNull();
  });
});
