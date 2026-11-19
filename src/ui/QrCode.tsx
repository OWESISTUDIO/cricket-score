import { View } from 'react-native';
// The core builder only (pure JavaScript); the package's main entry also pulls in file and PNG
// writers meant for servers.
import { create } from 'qrcode/lib/core/qrcode';

/** The dark/light grid of a QR code, rows of booleans; tested so a bad build is caught early. */
export function qrMatrix(text: string): boolean[][] {
  const { modules } = create(text, { errorCorrectionLevel: 'M' });
  const n = modules.size;
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => modules.data[r * n + c] === 1));
}

/**
 * A QR code drawn from plain squares: sharp at any size, no native code. Black on white with the
 * standard quiet margin so phone cameras read it from a printout or another screen.
 */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const m = qrMatrix(value);
  const cell = Math.floor(size / (m.length + 8));
  const pad = cell * 4;
  return (
    <View style={{ backgroundColor: '#FFFFFF', padding: pad, borderRadius: 16 }}>
      {m.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {row.map((on, c) => (
            <View key={c} style={{ width: cell, height: cell, backgroundColor: on ? '#000000' : '#FFFFFF' }} />
          ))}
        </View>
      ))}
    </View>
  );
}
