# Android release and signing

What signs the app, where the key lives, how a release is built, and what happens if the key is lost.

## One key, two places

The same upload key signs the Google Play upload and the APK published on the public release mirror. There is one Android key for this app, not two.

| | |
|---|---|
| Keystore | `kashif-upload.jks` |
| Alias | `kashif` |
| Algorithm | RSA 4096 |
| Valid | 21 December 2026 to 8 May 2054 (10,000 days) |
| Subject | `CN=Amr Hamdy, OU=Kashif, O=Kashif, L=Cairo, ST=Cairo, C=EG` |
| Certificate SHA-256 | `D7:FF:32:54:DB:73:99:12:43:0A:BA:D2:ED:14:39:05:D0:F8:97:ED:C5:3F:25:CA:AC:C4:7B:D8:63:B6:DF:E5` |
| Certificate SHA-1 | `31:61:AC:D2:CE:50:18:3A:AE:8B:3E:60:F7:3F:59:7E:48:5B:D0:45` |

The keystore file is **not in this repository** and must never be committed. It lives with Amr, and a copy of its password is in the vault under the entry `kashif android upload key`.

The keystore is PKCS12, which is what `keytool` produces by default since JDK 9. PKCS12 does not support a key password different from the store password: `keytool` silently uses the store password for the key. JKS, the older format, does allow two, but it is deprecated. So there is one password, used for both, and `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_PASSWORD` carry the same value.

## Repository secrets

Set in Settings, Secrets and variables, Actions:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the keystore, base64-encoded, one line |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `kashif` |
| `ANDROID_KEY_PASSWORD` | the same password as the store |
| `RELEASES_TOKEN` | token used to publish to `amrhamdy3/kashif-releases` |

To produce the base64 on a machine that has the file:

```
base64 -w0 kashif-upload.jks      # macOS: base64 -i kashif-upload.jks
```

## Building a release

Workflow: `.github/workflows/android-release.yml`, "Android release AAB", Run workflow.

Inputs: `version_name` (for example `2.5.0`) and `version_code`, which must increase with every upload to Play.

The job installs the Capacitor toolchain, copies `pwa/` into the native shell, syncs the Android project, sets the version, writes the keystore from the secret into the runner's temp directory, then runs `bundleRelease` and `assembleRelease`. It then checks that the merged manifest targets API 36, verifies the bundle with `jarsigner` and the APK with `apksigner --print-certs`, and fails if either signature is missing. The keystore file is deleted at the end of the job, including when the job fails.

Artifact: `kashif-<version>-signed`, containing `app-release.aab` and `app-release.apk`.

The SDK setup pins `android-actions/setup-android@v4` with an explicit package list. `v3` asked `sdkmanager` for the `tools` package, which the Android SDK no longer publishes, and the job died before any build step ran.

## Publishing the APK

The APK on the public release is published deliberately, not by the build job:

- `attach-apk.yml` fetches an APK from a URL, checks its sha256, and uploads it to the release tag `kashif-v<version>` in `amrhamdy3/kashif-releases` using `RELEASES_TOKEN`.
- `kashif-2.5.0.apk` was published from a local build on 21 December 2026, before the pipeline could build signed APKs on its own. It is signed with this key: certificate SHA-256 `d7ff3254db739912430abad2ed143905d0f897edc53f25caacc47bd863b6dfe5`, sha256 of the file `51ea1c8d46f6fb67ae5b6f2b6a1a9a34bc57aa84dcef324b2e25617f124f9d65`.

## History

Every Android build published before 21 December 2026 was debug-signed. `kashif-2.5.0-debug.apk` is kept on the release for history and should not be installed; `kashif-2.5.0.apk` is the first release-signed build.

## Play App Signing

If the app is uploaded to Google Play with Play App Signing enabled, this key is an **upload key**, not the app signing key: Google holds the app signing key and re-signs what it distributes. A lost or compromised upload key is then recoverable through Play support, which resets it. Without Play App Signing the key is the app signing key, and losing it means the app cannot be updated under the same identity.

## If the key is lost or must be replaced

1. Generate a new keystore, keeping the same alias, and store its password in the vault.
2. Replace `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_PASSWORD` in the repository secrets.
3. If Play App Signing is on, ask Play support to reset the upload key.
4. If it is off, a new key means a new app identity: Play will not accept an update signed with a different key.
