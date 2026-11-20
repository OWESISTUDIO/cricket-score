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
 * One word per moment, as the user asked: "Six!", "Four!", "Wide ball!", "Out!"... no sentences.
 * The Urdu set is in Devanagari so a phone's Hindi/Urdu voice says it naturally.
 */
const UR = {
  six: ['सिक्स!'],
  four: ['चौका!'],
  bowled: ['बोल्ड!'],
  caught: ['कैच आउट!'],
  runout: ['रन आउट!'],
  lbw: ['एल बी डब्ल्यू!'],
  stumped: ['स्टंप्ड!'],
  out: ['आउट!'],
  wide: ['वाइड बॉल!'],
  noball: ['नो बॉल!'],
  dot: ['डॉट बॉल'],
  one: ['एक रन'],
  runs: ['{n} रन'],
  fifty: 'फिफ्टी!',
  hundred: 'सेंचुरी!',
  result: 'मैच ख़त्म!',
};

const EN = {
  six: ['Six!'],
  four: ['Four!'],
  bowled: ['Bowled!'],
  caught: ['Caught!'],
  runout: ['Run out!'],
  lbw: ['L B W!'],
  stumped: ['Stumped!'],
  out: ['Out!'],
  wide: ['Wide ball!'],
  noball: ['No ball!'],
  dot: ['Dot ball'],
  one: ['One run'],
  runs: ['{n} runs'],
  fifty: 'Fifty!',
  hundred: 'Hundred!',
  result: 'Match over!',
};


/*
 * The full style: a lively line per moment, with the player's name, a few ways to say each so
 * it does not repeat. Urdu again in Devanagari for the phone's Hindi/Urdu voice.
 */
const UR_FULL = {
  six: ['क्या ज़बरदस्त छक्का! {bat} ने गेंद सीधी स्टैंड्स में पहुँचा दी!', 'छक्का! {bat} का शानदार शॉट!', 'ऊँचा... और लंबा... ये छक्का!', 'गेंद मैदान से बाहर! {bat} का छक्का!'],
  four: ['चौका! {bat} ने गैप ढूंढ लिया!', 'शानदार चौका, गेंद बाउंड्री के पार!', 'क्या टाइमिंग! चार रन!'],
  bowled: ['बोल्ड! {bowl} ने गिल्लियाँ उड़ा दीं!', 'क्लीन बोल्ड! {bat} कुछ नहीं कर सके!'],
  caught: ['कैच! {bat} आउट, {bowl} को विकेट!', 'हवा में गेंद... और कैच! {bat} वापस!'],
  runout: ['रन आउट! क्या ज़बरदस्त थ्रो था!', 'रन आउट! एक रन ज़्यादा भारी पड़ गया!'],
  lbw: ['एल बी डब्ल्यू! अंपायर ने उंगली उठा दी!'],
  stumped: ['स्टंप्ड! विकेटकीपर ने पलक झपकते काम कर दिया!'],
  out: ['आउट! {bat} पवेलियन लौटे!'],
  wide: ['वाइड बॉल, एक रन मुफ़्त!'],
  noball: ['नो बॉल! अगली गेंद फ्री हिट!'],
  dot: ['डॉट बॉल, अच्छी गेंदबाज़ी!', 'कोई रन नहीं!'],
  one: ['एक रन!', 'एक रन लिया!'],
  runs: ['{n} रन!', '{n} रन, अच्छी दौड़!'],
  fifty: 'शानदार फिफ्टी! तालियाँ!',
  hundred: 'सेंचुरी! क्या पारी है!',
  result: 'और मैच ख़त्म! क्या मुक़ाबला था!',
};

const EN_FULL = {
  six: ['What a six! {bat} sends it into the stands!', 'Six! A huge hit from {bat}!', 'High... and long... that is six!'],
  four: ['Four! {bat} finds the gap!', 'Lovely shot, races away for four!', 'What timing! Four runs!'],
  bowled: ['Bowled him! {bowl} knocks the bails off!', 'Clean bowled! {bat} has to go!'],
  caught: ['Caught! {bat} is out, a wicket for {bowl}!', 'Up in the air... and taken! {bat} goes!'],
  runout: ['Run out! What a throw!', 'Run out! One run too many!'],
  lbw: ['L B W! The finger goes up!'],
  stumped: ['Stumped! Lightning work from the keeper!'],
  out: ['Out! {bat} walks back!'],
  wide: ['Wide ball, a free run!'],
  noball: ['No ball! Free hit next!'],
  dot: ['Dot ball, good bowling!', 'No run!'],
  one: ['One run!', 'A quick single!'],
  runs: ['{n} runs!', '{n} runs, well run!'],
  fifty: 'A brilliant fifty! Take a bow!',
  hundred: 'A hundred! What an innings!',
  result: 'And that is the match! What a game!',
};

const setFor = (lang: VoiceLang, full: boolean) => (lang === 'en' ? (full ? EN_FULL : EN) : full ? UR_FULL : UR);

function ballLine(b: BallMark, bat: string, bowl: string, n: number, lang: VoiceLang, full = false): Utterance {
  const L = setFor(lang, full);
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
    if (b.label.startsWith('Wd')) return { text: fill(pick(L.wide, n)), big: true };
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
export function speakLatest(setup: MatchSetup, events: readonly MatchEvent[], lang: VoiceLang, everyBall = false, full = false): Utterance[] {
  const last = events.length;
  if (last === 0) return [];
  const items = feed(setup, events, lang)
    .filter((it) => stepOf(it) === last)
    .reverse();
  const names = new Map(setup.teams.flatMap((t) => t.players.map((p) => [p.id, p.name] as const)));
  const out: Utterance[] = [];
  for (const it of items) {
    if (it.kind === 'ball') {
      const u = ballLine(it.mark, names.get(it.mark.batter ?? '') ?? '', names.get(it.mark.bowler ?? '') ?? '', last, lang, full);
      const quiet = !u.big && (it.mark.kind === 'dot' || it.mark.kind === 'run' || it.mark.label.startsWith('Wd'));
      if (u.text && (everyBall || !quiet)) out.push(u);
    } else if (it.kind === 'over') {
      // Over summaries are not spoken: one word per moment only.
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
      const L = setFor(lang, full);
      // Only these moments speak, each as one word; partnerships and innings breaks stay quiet.
      if (clip === 'fifty' || clip === 'hundred' || clip === 'result') out.push({ text: L[clip], big: true, clip });
    }
  }
  return out;
}
