# Match ke din: phone se YouTube + Facebook live

## 0. Sab se pehle — kya abhi test nahi hua

- **Phone se live (camera + YouTube/Facebook) abhi ek dafa bhi phone par nahi chala.** Iska native hissa
  (`modules/live-studio`, Kotlin) abhi tak compile bhi nahi hua — build raat ko RAM kam hone se ruk gaya tha.
- Match se pehle **APK banayein aur 2 minute ka test live zaroor karein** (YouTube "unlisted" par).
- Agar build ya live mein masla aaye: scoring aur live link (neeche #5) camera wale hisse par depend nahi
  karte — woh phir bhi chalenge. (Inke engine ke 41 automatic tests pass hain; phone par haath se bhi ek dafa chala lein.)

## 1. APK banana (laptop par)

```
cd E:\cricket-with-moosa\android
.\gradlew assembleRelease -x lint
```

- Pehli dafa 20–40 minute, baad mein 3–5 minute. Pehle Chrome/VS Code band kar dein (build ~4 GB RAM leta hai).
- `android\gradle.properties` mein yeh settings pehle se hain (`npx expo prebuild` ke baad dobara daalni hongi):
  `reactNativeArchitectures=arm64-v8a,armeabi-v7a`, `org.gradle.workers.max=2`,
  `org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m`, `kotlin.daemon.jvmargs=-Xmx1024m`
- APK: `android\app\build\outputs\apk\release\app-release.apk` — WhatsApp/USB se phone par bhejein,
  install karein ("Unknown apps" ki ijazat dein).

## 2. Stream keys

- **YouTube:** YouTube Studio → Create → Go live → Stream → **Stream key** copy.
- **Facebook:** Facebook → Live video → Streaming software → **Stream key** copy.
- App: match kholein → **📹 Live camera** → **🔑** → dono keys paste → Save. (Keys sirf phone mein rehti hain.)

## 3. Live + scoring ek hi phone par

1. Phone **landscape** (letaa hua), tripod par.
2. **● Live** dabayein. Upar `YT LIVE` / `FB LIVE` laal ho jayein to live chal raha hai.
3. **🏏 Scoring** — keypad khulta hai, live peeche chalta rehta hai. **Chhupayein** se band.
4. Har 4 / 6 / wicket par video mein khud animation aata hai.

## 4. Scoring ki baatein

- Naya match: **↺ Pichle match jaisa** se pichli teams, players aur overs ek tap mein bhar jaate hain.
- Toss: **"Toss kis ne jeeta"** + **"Kya chuna"** — pehle kaun batting karega, app khud bata deti hai.
- Har ball usi waqt phone mein save hoti hai — app band ho, battery khatam ho ya signal na ho, score nahi jata.
- Galat ball? **Undo** — bilkul pehle jaisa ho jata hai. Ghalti se Undo dab jaye to **Wapas lao**.
- Ungli do dafa lag jaye to doosri ball (400 ms ke andar) khud nazar-andaz hoti hai.
- **Retired out** ab ball nahi ginta (over aur free hit wahi rehte hain).
- No-ball par sirf run-out, free hit par sirf run-out — app ghalat wicket khud rok deti hai.
- Match ke baad: **📋 Scorecard**, **⭐ Highlights**, **🏅 Player of the Match**, **💬 WhatsApp**.

## 5. Live link (baqi log score dekhein — app ya browser)

- Match screen → **📡 Live link** → WhatsApp par bhej dein. Kisi aur ko scoring deni ho to yahi link/code dein.
- Signal chala jaye to: score phone par mehfooz rehta hai; signal aate hi link khud jur jata hai aur
  sab ke paas taaza score pahunch jata hai (taqreeban 1 minute ke andar).

## 6. Internet

- YouTube + Facebook ek saath ke liye ~5 Mbps upload. Ground mein sab se ache signal wali jagah dhoondein.
- Upload kam ho to sirf YouTube rakhein (Facebook key khaali chhor dein).
- Live ruk jaye to app saaf wajah batati hai (internet / stream key / app dobara kholein) — wahi karke dobara **● Live**.
