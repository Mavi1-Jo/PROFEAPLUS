import { describe, it, expect } from 'vitest';
import { compactArray } from '../data-limits';

describe('compactArray', () => {
  it('should return the same array if its length is less than maxItems', () => {
    const input = [1, 2];
    const result = compactArray(input, 5);
    expect(result).toBe(input);
  });

  it('should return the same array if its length is equal to maxItems', () => {
    const input = [1, 2, 3];
    const result = compactArray(input, 3);
    expect(result).toBe(input);
  });

  it('should truncate the array to maxItems if its length is greater than maxItems', () => {
    const input = [1, 2, 3, 4, 5];
    const result = compactArray(input, 3);
    expect(result).toEqual([1, 2, 3]);
  });

  it('should handle empty arrays correctly', () => {
    const input: number[] = [];
    const result = compactArray(input, 3);
    expect(result).toBe(input);
  });

  it('should handle maxItems = 0 correctly', () => {
    const input = [1, 2, 3];
    const result = compactArray(input, 0);
    expect(result).toEqual([]);
  });

  it('should work with arrays of objects', () => {
    const input = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const result = compactArray(input, 2);
    expect(result).toEqual([{ id: 1 }, { id: 2 }]);
  });
});
