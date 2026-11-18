# Match ke din: phone se YouTube + Facebook live

## 1. APK banana (laptop par, ek dafa)

```
cd E:\cricket-with-moosa\android
.\gradlew assembleRelease -x lint
```

- Pehli dafa 20–40 minute, baad mein 3–5 minute.
- RAM kam ho to pehle Chrome/VS Code band kar dein (build ~4 GB leta hai).
- `android\gradle.properties` mein yeh settings rakhein (`npx expo prebuild` ke baad dobara daalni hongi):
  `reactNativeArchitectures=arm64-v8a,armeabi-v7a`, `org.gradle.workers.max=2`,
  `org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m`, `kotlin.daemon.jvmargs=-Xmx1024m`

APK yahan banega: `android\app\build\outputs\apk\release\app-release.apk`
— WhatsApp/USB se phone par bhejein aur install karein ("Unknown apps" ki ijazat dein).

## 2. Stream keys

- **YouTube:** YouTube Studio → Create → Go live → Stream → **Stream key** copy.
- **Facebook:** Facebook → Live video → Streaming software → **Stream key** copy.
- App: match kholein → **📹 Live camera** → **🔑** → dono keys paste → Save. (Keys sirf phone mein rehti hain.)

## 3. Live

1. Phone ko **landscape** (letaa hua) pakrein, tripod par lagayein.
2. **● Live** dabayein. Upar `YT LIVE` / `FB LIVE` laal ho jayein to live chal raha hai.
3. **🏏 Scoring** — keypad khulta hai; live peeche chalta rehta hai. **Chhupayein** se band.
4. Har 4 / 6 / wicket par video mein khud animation aata hai.
5. Signal kamzor ho to app khud dobara jorta hai (`…` dikhega).

## 4. Internet

- Dono jagah ek saath ~5 Mbps upload chahiye. 4G par ground ke sab se ache signal wali jagah se try karein.
- Upload kam ho to sirf YouTube rakhein (Facebook key khaali chhor dein).
- Pehle 2 minute ka test live zaroor karein (YouTube "unlisted" par).
