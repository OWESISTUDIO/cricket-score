import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Camera picture grading (the Adjust panel on the camera screen): five sliders in
 * Google Photos style — each is -100..100 with 0 = neutral — applied to the camera
 * picture in the native GL filter chain, under the score graphics and sponsor
 * overlays, so grading never washes those out. The values persist, so a stream
 * restart (or the next match) keeps the look the operator chose.
 */

export interface GradeValues {
  /** GL exposure, in stops: the slider maps to -1..+1 (picture ×0.5..×2). */
  exposure: number;
  /** Added light: the slider maps to the brightness filter's 0.5..1.5 level. */
  brightness: number;
  /** Contrast around mid-grey: the slider maps to a 0.05..2 multiplier. */
  contrast: number;
  /** Colour strength: the slider maps to a 0..2 mix (0 = greyscale, 1 = as shot). */
  saturation: number;
  /** Warmth: the slider maps to the temperature filter's 0..1 (0.5 = as shot). */
  warmth: number;
}

export const DEFAULT_GRADE: GradeValues = { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0 };

export const GRADE_KEYS = ['exposure', 'brightness', 'contrast', 'saturation', 'warmth'] as const satisfies readonly (keyof GradeValues)[];

const GRADE_STORAGE_KEY = 'cwm:cameraGrade';

/** One slider value: a finite number rounded and clamped to -100..100; anything else is neutral. */
export function clampGradeValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(-100, Math.round(value)));
}

/** Any parsed JSON (or garbage) shaped into a valid set of grade values. */
export function sanitizeGrade(raw: unknown): GradeValues {
  const src = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof GradeValues, unknown>>;
  return {
    exposure: clampGradeValue(src.exposure),
    brightness: clampGradeValue(src.brightness),
    contrast: clampGradeValue(src.contrast),
    saturation: clampGradeValue(src.saturation),
    warmth: clampGradeValue(src.warmth),
  };
}

export function isNeutralGrade(grade: GradeValues): boolean {
  return GRADE_KEYS.every((k) => grade[k] === 0);
}

/** The values the native filters take, computed from the slider positions. */
export interface NativeGrade {
  /** BrightnessFilterRender level, 1.0 neutral (the native side turns it into its -0.5..0.5 offset). */
  brightness: number;
  /** ExposureFilterRender stops, 0 neutral (the shader multiplies by 2^stops). */
  exposure: number;
  /** ContrastFilterRender multiplier, 1.0 neutral. Floored so the picture can never go fully flat. */
  contrast: number;
  /** Saturation mix, 1.0 neutral, 0 = greyscale, 2 = double colour. */
  saturation: number;
  /** TemperatureFilterRender input 0..1, 0.5 neutral (it stores 2×input − 1). */
  temperature: number;
}

export function gradeToNative(grade: GradeValues): NativeGrade {
  const g = sanitizeGrade(grade);
  return {
    brightness: 1 + g.brightness / 200,
    exposure: g.exposure / 100,
    contrast: Math.max(0.05, 1 + g.contrast / 100),
    saturation: 1 + g.saturation / 100,
    temperature: 0.5 + g.warmth / 200,
  };
}

export async function loadGrade(): Promise<GradeValues> {
  try {
    const raw = await AsyncStorage.getItem(GRADE_STORAGE_KEY);
    if (raw) return sanitizeGrade(JSON.parse(raw) as unknown);
  } catch {
    // A broken stored value reads back as neutral; the next save replaces it.
  }
  return { ...DEFAULT_GRADE };
}

export async function saveGrade(grade: GradeValues): Promise<void> {
  try {
    await AsyncStorage.setItem(GRADE_STORAGE_KEY, JSON.stringify(sanitizeGrade(grade)));
  } catch {
    // The in-memory values still apply for this session.
  }
}
