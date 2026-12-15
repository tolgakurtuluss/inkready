# Android app

The Android app is the same web app (`web/`) packaged with [Capacitor](https://capacitorjs.com/).
It works fully offline. Inside the app, **Save** writes to `Documents/InkReady` and **Share**
opens the Android share sheet (Kindle, Kobo, Boox, reMarkable apps, mail, Drive, ...).

## Getting the APK

Every tag like `v0.3.0` runs `.github/workflows/release.yml`, which attaches
`InkReady-<version>.apk` to the GitHub Release. Running the workflow by hand
(Actions → Release → Run workflow) builds the same files as downloadable artifacts
without publishing a release.

## A permanent signing key (one-time setup)

Android only updates an app in place when the new APK is signed with the same key.
Until the repository has a key, each release is signed with a temporary one, so
installing a newer release needs an uninstall first.

1. Create a key (any computer with Java, or Termux with `pkg install openjdk-21`):

   ```sh
   keytool -genkeypair -v -keystore inkready.jks -alias inkready \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

   Keep `inkready.jks` and its password somewhere safe (a password manager).
   Losing it means users must reinstall to get updates.

2. Turn it into one line of text:

   ```sh
   base64 -w0 inkready.jks > inkready.jks.txt     # macOS: base64 -i inkready.jks -o inkready.jks.txt
   ```

3. In the repository: **Settings → Secrets and variables → Actions → New repository secret**, add:

   | Name | Value |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | contents of `inkready.jks.txt` |
   | `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
   | `ANDROID_KEY_ALIAS` | `inkready` |
   | `ANDROID_KEY_PASSWORD` | the key password (same as the keystore password if you pressed Enter) |

The next release is signed with this key, and every release after it updates in place.

## Building locally

Needs Node.js 22+, JDK 21 and the Android SDK (Android Studio installs it).

```sh
cd android-app
npm ci
npm run sync          # copies ../web into the Android project
cd android && ./gradlew assembleDebug    # app/build/outputs/apk/debug/app-debug.apk
```

`npx cap open android` opens the project in Android Studio.

## Ideas for the Android app

- Receive files from the share sheet and "Open with" (an intent filter plus a small native plugin).
- Google Play: build an `.aab` with `./gradlew bundleRelease` and enrol in Play App Signing.
- F-Droid: the app has no trackers or proprietary libraries, so it can be submitted as is.
