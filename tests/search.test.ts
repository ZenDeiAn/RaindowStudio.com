import { describe, expect, it } from 'vitest';
import { tokenize } from '../src/lib/search';

describe('tokenize', () => {
  it('splits latin words', () => {
    expect(tokenize('Trap It — Unity 6!')).toEqual(['trap', 'it', 'unity', '6']);
  });
  it('turns Korean and Chinese runs into bigrams so spaces are optional', () => {
    expect(tokenize('카페사진')).toEqual(['카페', '페사', '사진']);
    expect(tokenize('咖啡店')).toEqual(['咖啡', '啡店']);
    expect(tokenize('게임 개발')).toEqual(['게임', '개발']);
  });
  it('keeps single CJK characters and mixed text', () => {
    expect(tokenize('Unity로 만든 게임')).toEqual(['unity', '로', '만든', '게임']);
  });
});
