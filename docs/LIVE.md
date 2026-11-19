# Match ke din: phone se YouTube + Facebook live

## 0. Pehle yeh jaan lein

- Pehli APK (19 Nov) ban kar phone par chal chuki hai. Us ke baad kaafi naya kaam aaya hai (naya design,
  aawaz, recording, screen band hone par bhi live) — **nayi APK** banayein aur **2 minute ka test live**
  zaroor karein (YouTube "unlisted").
- **Website abhi online nahi** (live link / QR / OBS dusron ke phone par tab chalenge jab website chadhegi —
  Cloudflare login ke baad). Tab tak live link sirf usi network par chalega jahan laptop ka web chal raha ho.
- Agar camera/live mein masla ho to bhi scoring, scorecard aur WhatsApp image chalti rahengi.

## 1. APK banana (laptop par)

```
cd E:\cricket-with-moosa\android
$env:JAVA_TOOL_OPTIONS='-Djava.net.preferIPv4Stack=true'
.\gradlew assembleRelease -x lint
```

- Pehle Chrome/VS Code ke ilawa baqi apps band kar dein (build ~3–4 GB RAM leta hai).
- `android\local.properties` mein `cmake.dir` (CMake 3.31.6) laga hai — lambe file raaston ka masla isi se hal hai.
- APK: `android\app\build\outputs\apk\release\app-release.apk` → WhatsApp/USB se phone par → install.

## 2. Naya match (3 qadam)

1. **Teams:** naam + rang (tayyar rang ya "+" se apna koi bhi rang). Players ke naam zaroori nahi.
2. **Match:** overs, khiladi, **Sikka uchhalein** (toss) → batting/bowling.
3. **Design:** 5 shaklein — Broadcast (patti), Floating (capsule), TV Ticker, Sport (tirchhi), Corner (kona).
   Neeche namoona dikhta hai; **Animation dekhein** se 6/4/W ki animation.

## 3. Live + scoring ek hi phone par

1. Phone **leta** (landscape), tripod par. Khara rakhenge to video khari jayegi (score bar phir bhi sahi).
2. Match → upar **🎥** → stream keys (pehli dafa) → **● Live**. `YT LIVE` / `FB LIVE` laal = live.
3. **Scoring** se keypad. Live peeche chalta rehta hai.
4. **Screen band ho jaye ya doosri app kholein to bhi live chalta rehta hai** — notification "Live chal raha hai".
5. Video par wahi design jo match mein chuna; har 4 / 6 / wicket / fifty par poori chaudai ki animation.

## 4. Scoring

- Openers: ek waqt mein ek sawal (strike, doosra batter, bowler).
- Har ball phone mein usi waqt save. **Undo** galti theek; ghalti se Undo ho jaye to **Wapas lao**.
- Header: 🎥 camera · 🔊 aawaz · **⋯** (live link, QR, OBS, WhatsApp, highlights, players).

## 5. Aawaz wali commentary

- 🔊 on → Urdu ya English. Bare lamhe (4, 6, wicket, fifty) bolti hai; "Har ball" se sab.
- **Apni aawaz:** ⋯ → aawaz → "Apni aawaz record karein" — har qism (chhakka, bowled…) ke clips record karein.
- **Khiladi ka naam:** ⋯ → Players ke naam → 🎤 — khiladi khud apna naam bole. App pehle naam, phir aap ka clip chalati hai.
- Phone ke speaker ki aawaz mic ke zariye live mein bhi jaati hai.

## 6. Dekhne wale

- **Live link / QR** (⋯ menu): WhatsApp par bhejein ya QR dikhayein — app ya browser mein live score + commentary.
- **OBS / Streamlabs:** ⋯ → OBS → link copy → Browser Source, 1280×720 (score upar ke liye `?pos=top`).
- Match ke baad: Scorecard → **Scorecard image share karein** (WhatsApp group ke liye tasveer).

## 7. Internet

- YouTube + Facebook ek saath ~5 Mbps upload. Kam ho to sirf YouTube.
- Signal jaye to score phone mein mehfooz; wapas aate hi link khud jud jata hai (~1 minute).
- Live ruk jaye to app saaf wajah batati hai (internet / stream key / app dobara kholein).
