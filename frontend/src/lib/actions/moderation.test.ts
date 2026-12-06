// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePathMock = vi.fn();
const requireRoleMock = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => revalidatePathMock(...args),
}));

vi.mock('@/lib/auth', () => ({
  requireRole: (...args: unknown[]) => requireRoleMock(...args),
}));

import { revalidateModeratedContent } from './moderation';

const TARGET_ID = '6736f0b2c5a1b2c3d4e5f610';
const AUTHOR_ID = '6736f0b2c5a1b2c3d4e5f699';
const PARENT_ID = '6736f0b2c5a1b2c3d4e5f655';

describe('revalidateModeratedContent', () => {
  beforeEach(() => {
    revalidatePathMock.mockReset();
    requireRoleMock.mockReset();
    requireRoleMock.mockResolvedValue({ _id: 'admin1', role: 'admin' });
  });

  it('rejects non-admin callers via requireRole', async () => {
    requireRoleMock.mockRejectedValue(new Error('FORBIDDEN'));

    await expect(
      revalidateModeratedContent({ targetType: 'post', targetId: TARGET_ID }),
    ).rejects.toThrow('FORBIDDEN');
    expect(requireRoleMock).toHaveBeenCalledWith('admin');
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it('rejects IDs that are not 24-character hex strings', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const badTarget = await revalidateModeratedContent({
      targetType: 'post',
      targetId: 'not-an-object-id',
    });
    expect(badTarget).toEqual({
      ok: false,
      message: 'Could not refresh the public page.',
    });

    const badAuthor = await revalidateModeratedContent({
      targetType: 'post',
      targetId: TARGET_ID,
      authorId: '../etc/passwd',
    });
    expect(badAuthor).toEqual({
      ok: false,
      message: 'Could not refresh the public page.',
    });

    const badParent = await revalidateModeratedContent({
      targetType: 'comment',
      targetId: TARGET_ID,
      parentId: 'bad-parent',
    });
    expect(badParent).toEqual({
      ok: false,
      message: 'Could not refresh the public page.',
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('computes ISR paths per targetType and ignores any client-supplied path', async () => {
    const payload = {
      targetType: 'post' as const,
      targetId: TARGET_ID,
      authorId: AUTHOR_ID,
      path: '/admin/override',
    };
    expect(await revalidateModeratedContent(payload)).toEqual({ ok: true });
    expect(revalidatePathMock).toHaveBeenCalledTimes(2);
    expect(revalidatePathMock).toHaveBeenNthCalledWith(1, `/blog/${TARGET_ID}`);
    expect(revalidatePathMock).toHaveBeenNthCalledWith(
      2,
      `/authors/${AUTHOR_ID}`,
    );

    revalidatePathMock.mockReset();
    expect(
      await revalidateModeratedContent({
        targetType: 'itinerary',
        targetId: TARGET_ID,
        authorId: AUTHOR_ID,
      }),
    ).toEqual({ ok: true });
    expect(revalidatePathMock).toHaveBeenCalledTimes(2);
    expect(revalidatePathMock).toHaveBeenNthCalledWith(
      1,
      `/explore/${TARGET_ID}`,
    );
    expect(revalidatePathMock).toHaveBeenNthCalledWith(
      2,
      `/authors/${AUTHOR_ID}`,
    );
  });

  it('makes no revalidatePath call for content types without a statically cached public page', async () => {
    expect(
      await revalidateModeratedContent({
        targetType: 'comment',
        targetId: TARGET_ID,
        parentId: PARENT_ID,
        authorId: AUTHOR_ID,
      }),
    ).toEqual({ ok: true });
    expect(
      await revalidateModeratedContent({
        targetType: 'review',
        targetId: TARGET_ID,
        parentId: PARENT_ID,
        authorId: AUTHOR_ID,
      }),
    ).toEqual({ ok: true });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it('returns { ok: false } with safe generic message when revalidatePath throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    revalidatePathMock.mockImplementation(() => {
      throw new Error('secret internal stack details');
    });

    const result = await revalidateModeratedContent({
      targetType: 'post',
      targetId: TARGET_ID,
    });
    expect(result).toEqual({
      ok: false,
      message: 'Could not refresh the public page.',
    });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
