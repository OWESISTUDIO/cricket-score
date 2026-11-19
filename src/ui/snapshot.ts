import { captureRef } from 'react-native-view-shot';

/** A view as a PNG, `scale` times its laid-out size: a file on a phone. */
export function snapshot(target: unknown, size: { width: number; height?: number }, scale: number): Promise<string> {
  return captureRef(target as Parameters<typeof captureRef>[0], {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
    width: size.width * scale,
    ...(size.height ? { height: size.height * scale } : {}),
  });
}
