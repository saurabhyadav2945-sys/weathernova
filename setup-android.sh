#!/bin/sh
# Run once: creates the android/ project and adds GPS permissions.
set -e
npm install
npx cap add android
sed -i 's#<application#<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>\n    <application#' android/app/src/main/AndroidManifest.xml
npx cap sync android
echo "Done. Build APK: cd android && ./gradlew assembleDebug  (or: npx cap open android)"
