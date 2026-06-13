import { describe, it, expect } from 'vitest';
import { mergeLimitNotices, buildLimitNoticeMetadata } from '../data-limits';

describe('mergeLimitNotices', () => {
  it('should return empty object if no metadata and no notices', () => {
    const result = mergeLimitNotices(null, []);
    expect(result).toEqual({});
  });

  it('should return existing metadata if no notices', () => {
    const metadata = { existing: 'data' };
    const result = mergeLimitNotices(metadata, []);
    expect(result).toEqual(metadata);
  });

  it('should add storage limits metadata if there are notices', () => {
    const notice = buildLimitNoticeMetadata({
      value: 'foo',
      wasLimited: true,
      originalLength: 10,
      finalLength: 3,
      maxLength: 3
    }, 'testField');

    const result = mergeLimitNotices(null, [notice]);

    expect(result).toEqual({
      storageLimits: {
        applied: true,
        notices: [notice]
      }
    });
  });

  it('should merge storage limits with existing metadata', () => {
    const metadata = { existing: 'data' };
    const notice = buildLimitNoticeMetadata({
      value: 'foo',
      wasLimited: true,
      originalLength: 10,
      finalLength: 3,
      maxLength: 3
    }, 'testField');

    const result = mergeLimitNotices(metadata, [notice]);

    expect(result).toEqual({
      existing: 'data',
      storageLimits: {
        applied: true,
        notices: [notice]
      }
    });
  });

  it('should filter out null notices', () => {
    const notice = buildLimitNoticeMetadata({
      value: 'foo',
      wasLimited: true,
      originalLength: 10,
      finalLength: 3,
      maxLength: 3
    }, 'testField');

    const result = mergeLimitNotices(null, [null, notice, undefined] as any);

    expect(result).toEqual({
      storageLimits: {
        applied: true,
        notices: [notice]
      }
    });
  });

  it('should overwrite existing storageLimits if notices are provided', () => {
    const metadata = {
      storageLimits: {
        applied: false,
        notices: []
      }
    };
    const notice = buildLimitNoticeMetadata({
      value: 'foo',
      wasLimited: true,
      originalLength: 10,
      finalLength: 3,
      maxLength: 3
    }, 'testField');

    const result = mergeLimitNotices(metadata, [notice]);

    expect(result).toEqual({
      storageLimits: {
        applied: true,
        notices: [notice]
      }
    });
  });
});
