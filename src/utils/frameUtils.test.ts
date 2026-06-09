import { describe, it, expect } from 'vitest';
import { calculateFrameCount } from './frameUtils';
import { MAX_FRAMES } from '../types';

describe('calculateFrameCount', () => {
  it('returns 0 for zero duration', () => {
    expect(calculateFrameCount(0)).toBe(0);
  });

  it('returns 0 for negative duration', () => {
    expect(calculateFrameCount(-5)).toBe(0);
  });

  it('returns floor of duration for short videos', () => {
    expect(calculateFrameCount(5.7)).toBe(5);
    expect(calculateFrameCount(10)).toBe(10);
    expect(calculateFrameCount(1.2)).toBe(1);
  });

  it('returns MAX_FRAMES for videos at exactly 60 seconds', () => {
    expect(calculateFrameCount(60)).toBe(MAX_FRAMES);
  });

  it('caps at MAX_FRAMES for videos longer than 60 seconds', () => {
    expect(calculateFrameCount(90)).toBe(MAX_FRAMES);
    expect(calculateFrameCount(120)).toBe(MAX_FRAMES);
    expect(calculateFrameCount(300)).toBe(MAX_FRAMES);
  });

  it('returns correct frame count for a 5-second video', () => {
    expect(calculateFrameCount(5)).toBe(5);
  });

  it('returns MAX_FRAMES (60) for a 120-second video', () => {
    expect(calculateFrameCount(120)).toBe(60);
  });

  it('returns 1 for duration just over 1 second', () => {
    expect(calculateFrameCount(1.01)).toBe(1);
  });

  it('returns 0 for duration less than 1 second', () => {
    expect(calculateFrameCount(0.5)).toBe(0);
  });
});
