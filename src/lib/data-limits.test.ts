import { describe, it, expect } from 'vitest';
import { assertTextWithinLimit, USER_TEXT_TOO_LONG } from './data-limits';

describe('assertTextWithinLimit', () => {
  it('does not throw when text length is below or equal to max', () => {
    expect(() => assertTextWithinLimit('hello', 10)).not.toThrow();
    expect(() => assertTextWithinLimit('hello', 5)).not.toThrow();
  });

  it('does not throw when text is null or undefined', () => {
    expect(() => assertTextWithinLimit(null, 10)).not.toThrow();
    expect(() => assertTextWithinLimit(undefined, 10)).not.toThrow();
  });

  it('does not throw when text is an empty string', () => {
    expect(() => assertTextWithinLimit('', 10)).not.toThrow();
    expect(() => assertTextWithinLimit('', 0)).not.toThrow();
  });

  it('throws an error when text length exceeds max', () => {
    expect(() => assertTextWithinLimit('hello', 4)).toThrow(USER_TEXT_TOO_LONG);
    expect(() => assertTextWithinLimit('a', 0)).toThrow(USER_TEXT_TOO_LONG);
  });
});
