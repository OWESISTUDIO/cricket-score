import { View } from 'react-native';
import type { Design } from './themes';

/**
 * A tiny drawing of a design over a "video" frame: its construction (bar, capsules, ticker,
 * corner box, slanted segments) in its own colours, so designs can be told apart at a glance.
 */
export function DesignThumb({ d, team }: { d: Design; team: string }) {
  const p = d.palette;
  const r = d.shape === 'pill' ? 999 : d.shape === 'soft' ? 4 : 1;
  let art: React.ReactNode;
  switch (d.layout) {
    case 'pills':
      art = (
        <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}>
          <View style={{ width: 34, height: 12, borderRadius: 6, backgroundColor: p.bg, flexDirection: 'row', alignItems: 'center', paddingLeft: 2 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: team }} />
          </View>
          <View style={{ width: 28, height: 12, borderRadius: 6, backgroundColor: p.panel }} />
          <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: p.bg, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 3 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: p.accent }} />
          </View>
        </View>
      );
      break;
    case 'ticker':
      art = (
        <View style={{ marginHorizontal: -8 }}>
          <View style={{ height: 11, backgroundColor: p.bg, flexDirection: 'row' }}>
            <View style={{ width: 3, backgroundColor: team }} />
            <View style={{ width: 22, marginLeft: 18, backgroundColor: p.accent }} />
          </View>
          <View style={{ height: 1.5, backgroundColor: p.accent }} />
          <View style={{ height: 7, backgroundColor: p.panel }} />
        </View>
      );
      break;
    case 'corner':
      art = (
        <View style={{ width: 38, borderRadius: 3, overflow: 'hidden', backgroundColor: p.bg }}>
          <View style={{ height: 5, backgroundColor: team }} />
          <View style={{ height: 6, margin: 2, width: 16, backgroundColor: p.text, opacity: 0.85, borderRadius: 1 }} />
          <View style={{ height: 3, marginHorizontal: 2, marginBottom: 3, width: 26, backgroundColor: p.muted, borderRadius: 1 }} />
        </View>
      );
      break;
    case 'angled':
      art = (
        <View>
          <View style={{ flexDirection: 'row', gap: 2, paddingHorizontal: 3 }}>
            <View style={{ width: 14, height: 13, backgroundColor: team, transform: [{ skewX: '-16deg' }] }} />
            <View style={{ width: 20, height: 13, backgroundColor: p.bg, transform: [{ skewX: '-16deg' }] }} />
            <View style={{ flex: 1, height: 13, backgroundColor: p.panel, transform: [{ skewX: '-16deg' }] }} />
          </View>
          <View style={{ height: 2, marginTop: 2, marginHorizontal: 5, backgroundColor: team, transform: [{ skewX: '-16deg' }] }} />
        </View>
      );
      break;
    case 'probug':
      art = (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1.5, borderTopColor: p.accent, width: '78%' }}>
            <View style={{ width: 22, height: 13, backgroundColor: team }} />
            <View style={{ width: 26, height: 13, backgroundColor: p.bg }} />
            <View style={{ width: 18, height: 13, backgroundColor: '#0B142E' }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 2, marginTop: 2 }}>
            <View style={{ width: 12, height: 3, borderRadius: 1, backgroundColor: 'rgba(10,16,34,0.82)' }} />
            <View style={{ width: 12, height: 3, borderRadius: 1, backgroundColor: 'rgba(10,16,34,0.82)' }} />
          </View>
        </View>
      );
      break;
    case 'glassleague':
      art = (
        <View style={{ borderRadius: 6, backgroundColor: p.bg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', padding: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: team, borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)' }} />
            <View style={{ width: 18, height: 7, borderRadius: 1, backgroundColor: p.text, opacity: 0.9 }} />
            <View style={{ flex: 1 }} />
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.accent }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 2, marginTop: 3 }}>
            <View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: p.panel }} />
            <View style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: p.panel }} />
          </View>
        </View>
      );
      break;
    case 'psl':
      art = (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 7, height: 15, borderRadius: 2, backgroundColor: team, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' }} />
            <View style={{ flex: 1, height: 10, backgroundColor: team, borderRadius: 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3, gap: 3 }}>
              <View style={{ width: 10, height: 4, borderRadius: 1, backgroundColor: '#FFFFFF', opacity: 0.9 }} />
              <View style={{ width: 12, height: 5, borderRadius: 1, backgroundColor: '#FFFFFF', marginLeft: 'auto' }} />
            </View>
            <View style={{ width: 24, height: 10, backgroundColor: p.bg, borderRadius: 2, padding: 2, gap: 1.5 }}>
              <View style={{ height: 3, backgroundColor: p.panel }} />
              <View style={{ flexDirection: 'row', gap: 1.5 }}>
                <View style={{ width: 3.5, height: 3.5, borderRadius: 1, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' }} />
                <View style={{ width: 3.5, height: 3.5, borderRadius: 1, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' }} />
                <View style={{ width: 3.5, height: 3.5, borderRadius: 1, backgroundColor: p.wicket }} />
              </View>
            </View>
            <View style={{ width: 7, height: 15, borderRadius: 2, backgroundColor: p.bg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 2, marginTop: 1.5, marginHorizontal: 9 }}>
            <View style={{ flex: 1, height: 4.5, borderRadius: 2.5, backgroundColor: '#0A1230' }} />
            <View style={{ flex: 1, height: 4.5, borderRadius: 2.5, backgroundColor: '#0A1230' }} />
          </View>
        </View>
      );
      break;
    case 'grand':
      art = (
        <View>
          <View style={{ height: 9, backgroundColor: p.bg, borderBottomWidth: 1.5, borderBottomColor: '#D10F25', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3, gap: 3 }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: team }} />
            <View style={{ width: 14, height: 4, borderRadius: 1, backgroundColor: p.text, opacity: 0.9 }} />
            <View style={{ flex: 1 }} />
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.accent }} />
          </View>
          <View style={{ height: 10, backgroundColor: p.panel, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3, gap: 3 }}>
            <View style={{ width: 16, height: 6, borderRadius: 1, backgroundColor: p.text, opacity: 0.9 }} />
            <View style={{ flex: 1, height: 4, borderRadius: 1, backgroundColor: p.muted, opacity: 0.6 }} />
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: p.four }} />
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: p.wicket }} />
          </View>
        </View>
      );
      break;
    default:
      art = (
        <View style={{ height: 14, borderRadius: r, overflow: 'hidden', flexDirection: 'row', backgroundColor: p.bg }}>
          <View style={{ width: 14, backgroundColor: team }} />
          <View style={{ width: 16 }} />
          <View style={{ flex: 1, backgroundColor: p.panel }} />
          <View style={{ width: 18, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: p.accent }} />
          </View>
        </View>
      );
  }
  return (
    <View style={{ height: 56, backgroundColor: '#2F4A35', justifyContent: 'flex-end', padding: 8, paddingBottom: 7 }}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 26, backgroundColor: '#3E6B47' }} />
      {art}
    </View>
  );
}
