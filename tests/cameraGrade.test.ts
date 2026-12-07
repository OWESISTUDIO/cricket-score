import { describe, expect, it, vi } from 'vitest';
import { planFps } from '@/accounts/plan';
import { DEFAULT_GRADE, clampGradeValue, gradeToNative, isNeutralGrade, loadGrade, sanitizeGrade, saveGrade } from '@/camera/grade';

// In-memory AsyncStorage, same pattern as tests/autoSpeed.test.ts (vi.mock is
// hoisted by vitest, so the imports above still get the mock).
const disk = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(disk.get(k) ?? null),
    setItem: (k: string, v: string) => {
      disk.set(k, v);
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      disk.delete(k);
      return Promise.resolve();
    },
  },
}));

describe('grade values', () => {
  it('clamps one slider value to -100..100 and rounds it', () => {
    expect(clampGradeValue(0)).toBe(0);
    expect(clampGradeValue(42.6)).toBe(43);
    expect(clampGradeValue(-42.4)).toBe(-42);
    expect(clampGradeValue(150)).toBe(100);
    expect(clampGradeValue(-150)).toBe(-100);
  });

  it('reads non-numbers as neutral', () => {
    expect(clampGradeValue('50')).toBe(0);
    expect(clampGradeValue(null)).toBe(0);
    expect(clampGradeValue(undefined)).toBe(0);
    expect(clampGradeValue(Number.NaN)).toBe(0);
    expect(clampGradeValue(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('sanitizes any stored shape, keeping only the five sliders', () => {
    expect(sanitizeGrade(null)).toEqual(DEFAULT_GRADE);
    expect(sanitizeGrade('junk')).toEqual(DEFAULT_GRADE);
    expect(sanitizeGrade({ brightness: 25, warmth: -30 })).toEqual({ exposure: 0, brightness: 25, contrast: 0, saturation: 0, warmth: -30 });
    expect(sanitizeGrade({ exposure: 999, contrast: 'high', extra: 5 })).toEqual({ exposure: 100, brightness: 0, contrast: 0, saturation: 0, warmth: 0 });
  });

  it('knows the neutral grade', () => {
    expect(isNeutralGrade(DEFAULT_GRADE)).toBe(true);
    expect(isNeutralGrade({ ...DEFAULT_GRADE, warmth: 1 })).toBe(false);
  });
});

describe('grade to native filter values', () => {
  it('maps neutral sliders to neutral filters', () => {
    expect(gradeToNative(DEFAULT_GRADE)).toEqual({ brightness: 1, exposure: 0, contrast: 1, saturation: 1, temperature: 0.5 });
  });

  it('maps the slider ends to the filter ends', () => {
    expect(gradeToNative({ exposure: 100, brightness: 100, contrast: 100, saturation: 100, warmth: 100 })).toEqual({
      brightness: 1.5,
      exposure: 1,
      contrast: 2,
      saturation: 2,
      temperature: 1,
    });
    expect(gradeToNative({ exposure: -100, brightness: -100, contrast: -100, saturation: -100, warmth: -100 })).toEqual({
      brightness: 0.5,
      exposure: -1,
      contrast: 0.05,
      saturation: 0,
      temperature: 0,
    });
  });

  it('maps mid positions proportionally', () => {
    expect(gradeToNative({ exposure: 50, brightness: -50, contrast: 25, saturation: -25, warmth: 10 })).toEqual({
      brightness: 0.75,
      exposure: 0.5,
      contrast: 1.25,
      saturation: 0.75,
      temperature: 0.55,
    });
  });
});

describe('grade persistence', () => {
  it('round-trips through storage', async () => {
    disk.clear();
    await saveGrade({ exposure: 10, brightness: -20, contrast: 30, saturation: -40, warmth: 50 });
    await expect(loadGrade()).resolves.toEqual({ exposure: 10, brightness: -20, contrast: 30, saturation: -40, warmth: 50 });
  });

  it('saves the sanitized shape, not the raw input', async () => {
    disk.clear();
    await saveGrade({ exposure: 500, brightness: 0, contrast: 0, saturation: 0, warmth: 0 });
    await expect(loadGrade()).resolves.toEqual({ exposure: 100, brightness: 0, contrast: 0, saturation: 0, warmth: 0 });
  });

  it('reads a corrupt stored value back as neutral', async () => {
    disk.clear();
    disk.set('cwm:cameraGrade', '{not json');
    await expect(loadGrade()).resolves.toEqual(DEFAULT_GRADE);
    disk.set('cwm:cameraGrade', JSON.stringify({ brightness: 'loud' }));
    await expect(loadGrade()).resolves.toEqual(DEFAULT_GRADE);
  });

  it('defaults to neutral when nothing is stored', async () => {
    disk.clear();
    await expect(loadGrade()).resolves.toEqual(DEFAULT_GRADE);
  });
});

describe('plan fps', () => {
  it('is 60 only when the plan explicitly says 60', () => {
    expect(planFps({ fps: 60 })).toBe(60);
    expect(planFps({ fps: 30 })).toBe(30);
    expect(planFps({})).toBe(30);
    expect(planFps(null)).toBe(30);
    expect(planFps(undefined)).toBe(30);
    expect(planFps({ fps: 45 as never })).toBe(30);
  });
});
