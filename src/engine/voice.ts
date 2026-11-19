import { feed, type FeedItem } from './feed';
import type { BallMark, MatchEvent, MatchSetup } from './types';

export type VoiceLang = 'ur' | 'en';

/** The kinds of moment a recorded commentary clip can be made for. */
export const CLIP_KINDS = ['six', 'four', 'bowled', 'caught', 'runout', 'lbw', 'stumped', 'out', 'noball', 'fifty', 'hundred', 'partnership', 'innings', 'result'] as const;
export type ClipKind = (typeof CLIP_KINDS)[number];

/**
 * One thing to say: the words, whether it is a big moment (said faster and higher), which kind
 * of recorded clip may stand in for it, and whose name to say first when a name clip exists.
 */
export interface Utterance {
  text: string;
  big: boolean;
  clip?: ClipKind;
  who?: string;
}

const pick = (options: string[], n: number) => options[n % options.length] ?? options[0] ?? '';

/*
 * Spoken lines are short and punchy, written for the ear. The Urdu set is in Devanagari so a
 * phone's Hindi/Urdu voice pronounces it naturally — spoken, it is the same Hindustani the
 * written commentary uses. Names stay as typed.
 */
const UR = {
  six: ['छक्का! {bat} ने गेंद मैदान से बाहर भेज दी!', 'क्या शॉट है! सीधा छक्का!', 'बड़ा शॉट! {bat} का ज़बरदस्त छक्का!'],
  four: ['चौका! {bat} ने गैप ढूंढ लिया!', 'शानदार चौका!', 'गेंद सीधी बाउंड्री के पार! चार रन!'],
  bowled: ['बोल्ड! गिल्लियां उड़ गईं!', 'क्लीन बोल्ड! {bowl} ने कमाल कर दिया!'],
  caught: ['कैच! {bat} आउट!', 'हवा में गई और कैच हो गई! {bat} वापस पवेलियन!'],
  runout: ['रन आउट! {bat} क्रीज़ तक नहीं पहुंचे!'],
  lbw: ['एल बी डब्ल्यू! अंपायर की उंगली उठ गई!'],
  stumped: ['स्टंप्ड! {bat} आउट!'],
  out: ['आउट! {bowl} को विकेट मिल गई!', 'विकेट! {bat} को जाना होगा!'],
  wide: ['वाइड!'],
  noball: ['नो बॉल! अगली गेंद फ्री हिट!'],
  dot: ['डॉट बॉल।', 'कोई रन नहीं।'],
  one: ['एक रन।', '{bat} ने एक रन लिया।'],
  runs: ['{n} रन।'],
  over: (o: number, score: string) => `ओवर ${String(o)} ख़त्म। स्कोर ${score.replace('-', ' पर ')}।`,
  need: (runs: string, balls: string) => `अब ${balls} गेंदों पर ${runs} रन चाहिए!`,
};

const EN = {
  six: ['SIX! {bat} sends it into the stands!', "That's huge! Six runs!", 'Massive hit from {bat}! Six!'],
  four: ['FOUR! {bat} finds the gap!', 'Cracking shot! Four runs!', 'Races away to the boundary! Four!'],
  bowled: ['Bowled him! The bails are off!', 'Clean bowled! {bowl} strikes!'],
  caught: ['Caught! {bat} has to go!', 'Up in the air and taken! {bat} is out!'],
  runout: ['Run out! {bat} is short of the crease!'],
  lbw: ['L B W! The finger goes up!'],
  stumped: ['Stumped! {bat} is out!'],
  out: ['Out! {bowl} gets the wicket!', 'Wicket! {bat} has to walk back!'],
  wide: ['Wide ball.'],
  noball: ['No ball! Free hit coming up!'],
  dot: ['Dot ball.', 'No run.'],
  one: ['Single taken.', '{bat} takes one.'],
  runs: ['{n} runs.'],
  over: (o: number, score: string) => `End of over ${String(o)}. The score, ${score.replace('-', ' for ')}.`,
  need: (runs: string, balls: string) => `They need ${runs} off ${balls}!`,
};

function ballLine(b: BallMark, bat: string, bowl: string, n: number, lang: VoiceLang): Utterance {
  const L = lang === 'en' ? EN : UR;
  const fill = (s: string) => s.replace('{bat}', bat).replace('{bowl}', bowl).replace('{n}', String(b.runs));
  if (b.kind === 'six') return { text: fill(pick(L.six, n)), big: true, clip: 'six', who: bat };
  if (b.kind === 'four') return { text: fill(pick(L.four, n)), big: true, clip: 'four', who: bat };
  if (b.kind === 'wicket') {
    if (b.dismissal === 'retired') return { text: '', big: false };
    const d = b.dismissal;
    const set = d === 'bowled' ? L.bowled : d === 'caught' ? L.caught : d === 'runout' ? L.runout : d === 'lbw' ? L.lbw : d === 'stumped' ? L.stumped : L.out;
    const clip: ClipKind = d === 'bowled' || d === 'caught' || d === 'runout' || d === 'lbw' || d === 'stumped' ? d : 'out';
    return { text: fill(pick(set, n)), big: true, clip, who: bat };
  }
  if (b.kind === 'extra') {
    if (b.label.startsWith('Wd')) return { text: fill(pick(L.wide, n)), big: false };
    if (b.label.startsWith('Nb')) return { text: fill(pick(L.noball, n)), big: true, clip: 'noball' };
    return { text: fill(pick(L.runs, n)), big: false };
  }
  if (b.kind === 'dot') return { text: fill(pick(L.dot, n)), big: false };
  return { text: fill(pick(b.runs === 1 ? L.one : L.runs, n)), big: false };
}

/** The step a feed item belongs to: ids end in "-<step>" or carry it second ("m-<step>-50"). */
const stepOf = (it: FeedItem) => Number(it.id.split('-')[1]);

/**
 * What to say for the newest entry: the ball, then any fifty, partnership, end of over, innings
 * break or result it brought, in that order. `everyBall` false keeps quiet on dots and singles
 * so the commentary stays on the moments that matter.
 */
export function speakLatest(setup: MatchSetup, events: readonly MatchEvent[], lang: VoiceLang, everyBall = false): Utterance[] {
  const last = events.length;
  if (last === 0) return [];
  const items = feed(setup, events, lang)
    .filter((it) => stepOf(it) === last)
    .reverse();
  const names = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const out: Utterance[] = [];
  for (const it of items) {
    if (it.kind === 'ball') {
      const u = ballLine(it.mark, names.get(it.mark.batter ?? '') ?? '', names.get(it.mark.bowler ?? '') ?? '', last, lang);
      const quiet = !u.big && (it.mark.kind === 'dot' || it.mark.kind === 'run' || it.mark.label.startsWith('Wd'));
      if (u.text && (everyBall || !quiet)) out.push(u);
      if (it.note) {
        const m = /(\d+)\D+(\d+)/.exec(it.note);
        if (m) {
          // Notes read "Ab 12 balls par 20 chahiye" / "Need 20 off 12".
          const [a, b] = [m[1] ?? '', m[2] ?? ''];
          out.push({ text: lang === 'en' ? EN.need(a, b) : UR.need(b, a), big: true });
        }
      }
    } else if (it.kind === 'over') {
      out.push({ text: (lang === 'en' ? EN : UR).over(it.over, it.score), big: false });
    } else {
      const title = it.title.toUpperCase();
      const clip: ClipKind | undefined = title.startsWith('FIFTY')
        ? 'fifty'
        : title.startsWith('HUNDRED')
          ? 'hundred'
          : title.includes('PARTNERSHIP')
            ? 'partnership'
            : title.includes('INNINGS')
              ? 'innings'
              : title === 'NATIJA' || title === 'RESULT'
                ? 'result'
                : undefined;
      out.push({ text: `${it.title.replace(/!$/, '')}! ${it.text}`, big: true, ...(clip ? { clip } : {}) });
    }
  }
  return out;
}
