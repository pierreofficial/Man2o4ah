import { describe, expect, it } from 'vitest';
import { COMMENT_BODY_MAX, commentSchema } from './comment';

describe('commentSchema', () => {
  it('rejects empty and whitespace-only comments', () => {
    expect(commentSchema.safeParse({ body: '' }).success).toBe(false);
    expect(commentSchema.safeParse({ body: '   \n\t  ' }).success).toBe(false);
  });

  it('trims and accepts a 1-character comment', () => {
    const parsed = commentSchema.safeParse({ body: '  x  ' });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.body).toBe('x');
    }
  });

  it(`accepts ${COMMENT_BODY_MAX} characters and rejects ${COMMENT_BODY_MAX + 1}`, () => {
    expect(
      commentSchema.safeParse({ body: 'a'.repeat(COMMENT_BODY_MAX) }).success,
    ).toBe(true);
    expect(
      commentSchema.safeParse({ body: 'a'.repeat(COMMENT_BODY_MAX + 1) })
        .success,
    ).toBe(false);
  });

  it(`counts emoji as 1 code point each (${COMMENT_BODY_MAX} valid, ${COMMENT_BODY_MAX + 1} invalid)`, () => {
    expect(
      commentSchema.safeParse({ body: '😀'.repeat(COMMENT_BODY_MAX) }).success,
    ).toBe(true);
    expect(
      commentSchema.safeParse({ body: '😀'.repeat(COMMENT_BODY_MAX + 1) })
        .success,
    ).toBe(false);
  });
});
