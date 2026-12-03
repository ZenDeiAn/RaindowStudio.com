import { describe, expect, it } from 'vitest';
import { detectLang, pickLang } from '../src/i18n/detect';

describe('detectLang', () => {
  it('prefers ?lang=, then the saved choice', () => {
    expect(detectLang({ search: '?lang=zh', stored: 'en', languages: ['ko-KR'] })).toBe('zh');
    expect(detectLang({ search: '?lang=fr', stored: 'en', languages: ['ko-KR'] })).toBe('en');
  });
  it('follows the first supported browser language', () => {
    expect(detectLang({ languages: ['fr-FR', 'zh-TW', 'en-US'] })).toBe('zh');
    expect(detectLang({ languages: ['en-GB'] })).toBe('en');
    expect(detectLang({ languages: ['KO'] })).toBe('ko');
  });
  it('falls back to Korean', () => {
    expect(detectLang({ languages: ['ja-JP', 'fr'] })).toBe('ko');
    expect(detectLang({})).toBe('ko');
  });
});

describe('pickLang', () => {
  it('uses the requested version, otherwise ko → en → zh', () => {
    expect(pickLang(['ko', 'en'], 'en')).toBe('en');
    expect(pickLang(['ko', 'en'], 'zh')).toBe('ko');
    expect(pickLang(['en', 'zh'], 'ko')).toBe('en');
    expect(pickLang(['zh'], 'en')).toBe('zh');
  });
});
