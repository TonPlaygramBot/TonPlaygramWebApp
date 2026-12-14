# Android launcher APK

The launcher is a signed, direct-download candidate for review. It needs a
working HTTPS site for some game media. No APK is committed. The workflow
creates a private review artifact in Actions and never creates a GitHub release
or a Play submission. See the [store scope](../../docs/mobile-store-release-scope.md)
for the separate store approval process.

## Prepare and test

Use Node 22, JDK 17, Android SDK 36 and build tools 36.0.0. The project uses
AGP 8.10.1 and Gradle 8.11.1. Both the wrapper and distribution have pinned
SHA-256 checksums. From the repository root, run the focused checks.

```sh
npm ci --prefix webapp --ignore-scripts
node --test test/androidLauncher.node.mjs test/appPackManifest.node.mjs
npm --prefix webapp run test:navigation -- ReleaseReadiness PwaDownloadFrame
```

Set the correct HTTPS `VITE_API_BASE_URL` for the target environment and any
required public socket and login settings. The build needs provider access
and space for the [complete web collection](../../docs/full-app-download.md).

```sh
npm --prefix webapp run android:sync:launcher
cd webapp/android
./gradlew --no-daemon testDebugUnitTest lintDebug assembleDebug
```

The script generates native icons and splash assets, builds and verifies the
full web collection, then stages a separate copy in `android/build/launcher`.
It omits APKs and only the image, model and binary paths selected from the
complete app manifest under `assets/external/`. JavaScript, HTML, the manifest,
icons and other local assets stay in the package. The original web build
remains intact. A normal Capacitor sync switches back to the full package.

For this launcher, WebView requests the listed media from the configured
Capacitor HTTPS origin. Same-origin API and Socket.IO requests also reach
the network. App navigation stays local. The complete app download still
checks asset hashes. On-demand WebView loads rely on HTTPS and the hosting
service. Keep media paths available and immutable for supported app versions.
An app download in browser storage does not establish offline availability
inside Android WebView.

## Produce a signed candidate

1. Run **Android launcher (signed APK for review)** from a reviewed commit.
   Supply an unused Android version code above the last distributed one.
   Protect the `mobile-store-release` environment with trusted branch and
   reviewer rules. Configure `VITE_API_BASE_URL` and any required
   `VITE_SOCKET_URL`, `VITE_SOCKET_PATH`, `VITE_GOOGLE_CLIENT_ID` there.
2. Use the owner's existing distribution identity for upgrades. Provision
   `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`
   and `ANDROID_KEY_PASSWORD` through the environment's secret manager.
   The Play upload key may differ from the certificate installed by Play.
3. The workflow checks that the HTTPS site's full app manifest lists each
   streamed file with the same size and SHA-256. This requires a matching web
   deployment. It does not download or test every remote file. The workflow
   then runs Android unit tests and lint, builds `assembleRelease`, verifies
   the signature and checks the signer fingerprint against the chosen key.
4. Download the `tonplaygram-signed-launcher` Actions artifact within 14 days.
   After extracting, run `sha256sum -c tonplaygram-launcher.apk.sha256` and
   check `certificate.txt` against the trusted distribution certificate.

For a local signed candidate, copy `keystore.properties.example` to
`keystore.properties` in this directory and configure the absolute key path
and signing values outside version control. After the launcher sync, run
`node ../scripts/android-launcher.mjs --check-host`, set
`ANDROID_VERSION_CODE` and run `./gradlew --no-daemon assembleRelease`.
Verify `app/build/outputs/apk/release/app-release.apk` using
`apksigner verify --verbose --print-certs` and record its SHA-256.

## Distribution checks

Check final APK size, fresh install, upgrade with the same key, cold start,
sign-in, games using streamed images and models, interrupted downloads,
offline recovery, deep links and existing balances on real phones. Verify
the presale remains informational. The automatic debug APK never qualifies
as a public release.

Only after approval, host the exact verified APK at a versioned public HTTPS
URL ending in `.apk` without credentials, query or fragment. Set both
`VITE_LAUNCHER_URL` and `VITE_LAUNCHER_SHA256` (64 hex digits) on the web
build. Home displays the Android option under the browser download outside
native shells. Recheck the hosted bytes against the published hash. Remove
both settings and rebuild the website to withdraw the link.
