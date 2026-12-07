import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { Button } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/tokens';
import {
  accuracyEstimate,
  formatSpeed,
  speedFromTaps,
  type MarkingRate,
} from '@/engine/ballSpeed';
import {
  clearAutoSpeed,
  loadAutoSpeedSetting,
  setAutoSpeedEnabled,
  useAutoSpeed,
  useAutoSpeedEnabled,
} from '@/live/autoSpeed';

/**
 * Ball speed for the scorer. Automatic first, manual as the fallback:
 *
 * - AUTO (on by default): the camera phone measures the last delivery off its
 *   replay while it plays. A high-confidence speed attaches to the next ball on
 *   its own; a medium one is shown here to tap to use; when the detector is
 *   unsure it says so and the taps below are the fallback. The switch at the
 *   bottom turns auto off for low-end phones.
 * - MANUAL: tap "Release" as the bowler lets go and "Bat" as the ball reaches
 *   the bat, while watching live (1x) or the slow-motion replay (0.5x). The
 *   measured speed is handed to the next ball the scorer records, so it lands
 *   on that delivery in the scorecard and on the stream scorebar. The two taps
 *   share the scorer's reaction delay, so most of it cancels in the difference
 *   — the remaining error is shown next to the speed.
 *
 * The number is always an estimate (see src/engine/ballSpeed.ts): the pitch is
 * a known 22 yards, but the timing is by hand or by motion detection.
 */
export function SpeedTimer({ onMeasured }: { onMeasured: (speedKmh: number) => void }) {
  const c = useColors();
  const [rate, setRate] = useState<MarkingRate>(0.5);
  const [releaseAt, setReleaseAt] = useState<number | null>(null);
  const [speed, setSpeed] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const auto = useAutoSpeed();
  const autoOn = useAutoSpeedEnabled();

  useEffect(() => {
    void loadAutoSpeedSetting();
  }, []);

  // High-confidence auto speeds attach to the next ball in ScoringPanel's send;
  // this panel only shows them. A medium one waits here for the scorer to tap
  // Use; anything else is shown, not applied.

  const reset = () => {
    setReleaseAt(null);
    setSpeed(null);
    setAccuracy(null);
    setNote(null);
  };

  const markRelease = () => {
    reset();
    setReleaseAt(Date.now());
  };

  const markBat = () => {
    if (releaseAt === null) return;
    const arrival = Date.now();
    const flight = ((arrival - releaseAt) / 1000) * rate;
    const kmh = speedFromTaps(releaseAt, arrival, rate);
    if (kmh === null) {
      setNote('That gap was not a real delivery — try again, release then bat.');
      setReleaseAt(null);
      return;
    }
    const acc = accuracyEstimate(flight, rate);
    setSpeed(kmh);
    setAccuracy(acc ? `±${String(acc.plusMinusKmh)} km/h` : null);
    setNote(null);
    onMeasured(kmh);
  };

  const useAutoSuggestion = () => {
    if (auto.status !== 'measured') return;
    setSpeed(auto.speedKmh);
    setAccuracy('Auto · check it');
    setNote(null);
    onMeasured(auto.speedKmh);
    clearAutoSpeed();
  };

  const showAutoHigh = autoOn && auto.status === 'measured' && auto.confidence === 'high';
  const showAutoMedium = autoOn && auto.status === 'measured' && auto.confidence === 'medium';
  const showAutoFailed = autoOn && auto.status === 'failed';
  const showAutoMeasuring = autoOn && auto.status === 'measuring';

  return (
    <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space(3), gap: space(2) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <Text style={{ fontWeight: '800', flex: 1 }}>Ball speed · estimated</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => { setRate(1); reset(); }}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: rate === 1 ? c.primary : c.surface, borderWidth: 1, borderColor: c.line }}
        >
          <Text style={{ fontSize: 12, fontWeight: '800', color: rate === 1 ? '#FFFFFF' : c.text }}>Live 1x</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => { setRate(0.5); reset(); }}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: rate === 0.5 ? c.primary : c.surface, borderWidth: 1, borderColor: c.line }}
        >
          <Text style={{ fontSize: 12, fontWeight: '800', color: rate === 0.5 ? '#FFFFFF' : c.text }}>Replay ½x</Text>
        </Pressable>
      </View>
      {showAutoMeasuring ? (
        <Text style={{ color: c.muted, fontSize: 12 }}>Auto measuring the last ball from the replay…</Text>
      ) : null}
      {showAutoHigh ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <Text style={{ flex: 1, fontWeight: '800', fontSize: 16 }}>Auto: {formatSpeed(auto.speedKmh)}</Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>high confidence · goes on the next ball</Text>
          <Pressable accessibilityRole="button" onPress={clearAutoSpeed}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>Clear</Text>
          </Pressable>
        </View>
      ) : null}
      {showAutoMedium ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <Text style={{ flex: 1, fontSize: 13 }}>
            Auto thinks {formatSpeed(auto.speedKmh)} — tap Use to put it on the next ball.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={useAutoSuggestion}
            style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: c.primary }}
          >
            <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>Use</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={clearAutoSpeed}>
            <Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
      {showAutoFailed ? (
        <Text style={{ color: c.muted, fontSize: 12 }}>Auto couldn&apos;t measure this ball — mark it by hand below.</Text>
      ) : null}
      <Text style={{ color: c.muted, fontSize: 12 }}>
        {rate === 0.5
          ? 'Mark while the slow-motion replay plays — it is the most accurate way to time by hand.'
          : 'Mark while watching the ball live. The replay (½x) timing is more accurate.'}
      </Text>
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        <View style={{ flex: 1 }}>
          <Button title={releaseAt === null ? 'Release' : 'Release ✓'} tone={releaseAt === null ? 'primary' : 'secondary'} onPress={markRelease} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Bat" tone="primary" disabled={releaseAt === null} onPress={markBat} />
        </View>
      </View>
      {speed !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>{formatSpeed(speed)}</Text>
          {accuracy ? <Text style={{ color: c.muted, fontSize: 12 }}>{accuracy} · goes on the next ball</Text> : null}
          <Pressable accessibilityRole="button" onPress={reset}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>Clear</Text>
          </Pressable>
        </View>
      ) : null}
      {note ? <Text style={{ color: c.danger, fontSize: 12 }}>{note}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <Text style={{ flex: 1, color: c.muted, fontSize: 12 }}>
          Auto speed {autoOn ? 'on' : 'off'} — the app measures each ball from the replay. Turn it off on low-end phones.
        </Text>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: autoOn }}
          onPress={() => { void setAutoSpeedEnabled(!autoOn); }}
          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: autoOn ? c.primary : c.surface, borderWidth: 1, borderColor: c.line }}
        >
          <Text style={{ fontSize: 12, fontWeight: '800', color: autoOn ? '#FFFFFF' : c.text }}>{autoOn ? 'Auto on' : 'Auto off'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
