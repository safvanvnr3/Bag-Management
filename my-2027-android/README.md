# My 2027 for Android

An Android app around the planner in [`../my-2027`](../my-2027). The app holds the whole page, so it works without internet, and adds what a web page cannot do: reminders while the app is closed, the back button, vibration, and backups saved to the phone.

GitHub builds the APK on every push (`.github/workflows/planner-android.yml`), tries it on an emulator, and puts it under Releases.

To build it yourself you need Node 24, Java 21 and the Android SDK:

```sh
npm ci
npm run sync                                  # copies the planner page into the app
cd android && ./gradlew assemblePreview       # android/app/build/outputs/apk/preview
```

`android/app/capacitor.build.gradle` and `android/capacitor.settings.gradle` are written by `npm run sync`. The rest of `android/` is edited by hand.
