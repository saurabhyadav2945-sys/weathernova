# WeatherNova – Android

App ka web code `www/` mein hai (same app, internet chahiye: Cesium + weather APIs online hain).

## Option 1 – Sabse aasaan: PWA (koi build nahi)
`www/` ko HTTPS hosting (Netlify) par deploy karo. Android Chrome mein kholo → menu → **Install app / Add to Home screen**.

## Option 2 – APK, apne PC par (Node 18+, JDK 17, Android SDK / Android Studio)
    ./setup-android.sh
    cd android && ./gradlew assembleDebug
APK: `android/app/build/outputs/apk/debug/app-debug.apk` (phone par install karo, "unknown sources" allow karke).
Android Studio mein kholna ho: `npx cap open android`.

## Option 3 – APK bina Android Studio ke (GitHub Actions)
Ye folder GitHub repo mein push karo → Actions tab → **Build APK** → artifact `weathernova-apk` download karo.

## Play Store ke liye
Debug APK store par nahi jaata. Signed release AAB banao (Android Studio → Build → Generate Signed Bundle). Store par daalne se pehle Open-Meteo ke commercial terms, RainViewer, OSM/Nominatim usage policy check karo.

## Code update karne par
`www/` edit karo → `npx cap sync android` → dobara build.
