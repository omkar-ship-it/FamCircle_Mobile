# FamCircle for iPhone and Android

The native app for FamCircle (www.famcircle.in). Expo SDK 58, React Native 0.88, Expo Router.
It talks to the same backend as the website (repo `FamSpace`); sign-in uses a bearer token instead of the cookie.

## Run it

```bash
npm install
npx expo start            # needs a development build (Mapbox isn't in Expo Go)
```

Background location, push tokens and the heartbeat channels need a real build:

```bash
npx eas-cli@latest login
npx eas-cli@latest init                                   # once: links the Expo project
npx eas-cli@latest build --profile development --platform all
npx eas-cli@latest build --profile preview --platform android   # installable APK for the family
npx eas-cli@latest build --profile production --platform all    # store builds
npx eas-cli@latest submit --platform ios|android
```

## Config

- `EXPO_PUBLIC_API_URL`: backend (defaults to https://www.famcircle.in)
- `EXPO_PUBLIC_MAPBOX_TOKEN`: the public Mapbox token (maps on both phones, area names, check-in thumbnails). Locally in `.env`; for cloud builds set it as an Expo environment variable. No secret download token is needed.
- `EAS_PROJECT_ID`: filled by `eas init`

App ID on both stores: `in.famcircle.app`.

## Layout

- `src/app`: routes (`index` is the app; `join/[code]` handles invite links)
- `src/components`: screens (Map, Space, Calendar, Circle, sign-in) and shared UI
- `src/lib`: API client, background location task, push, haptics
