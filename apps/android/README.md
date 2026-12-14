# TAYO Player for Android and Android TV

This app is a secure, full-screen Android shell for the hosted TAYO Player at
`https://panel.redsom.so/player/`. Content, subscriptions, categories, and UI
updates continue to come directly from the server.

## Features

- Android phones, tablets, boxes, and Android TV launchers
- TV remote/D-pad navigation through the hosted player
- Full-screen HLS video support
- Persistent customer/device login through WebView storage
- HTTPS-only trusted-host navigation
- Offline screen with automatic reconnect and manual retry
- Website changes appear without publishing a new APK

## Build

The repository workflow **Build TAYO Android APK** builds an installable debug
APK and uploads it as the `tayo-player-android` artifact. A production store
release should use a private release signing key and increment `versionCode`.

To change the hosted player URL, edit `PLAYER_URL` in
`app/build.gradle.kts` and the host allowlist in `MainActivity.java`.
