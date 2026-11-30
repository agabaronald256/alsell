# AlSell Mobile

Expo and React Native application for Android and iOS. It uses the same AlSell API and marketplace data as the website, with mobile-native screens and navigation.

## Run on a phone

1. Start the AlSell API from `../server` with `npm run dev`.
2. Make sure the phone and development computer are on the same Wi-Fi network.
3. From this folder, run `npm start` and scan the QR code with Expo Go.

During development the app reads the Expo Metro host and uses that computer's address on port `3000` for the API. If the computer has several network adapters or the phone cannot reach the API, create a `.env` file from `.env.example` and set `EXPO_PUBLIC_API_URL` to the computer's Wi-Fi address, for example `http://192.168.1.20:3000/api`. Windows Firewall must allow the API port from the local network.

For a production build, configure `EXPO_PUBLIC_API_URL` as `https://alsell.onrender.com/api`.

## Native builds

- `npm run android` starts Expo and opens an Android emulator when one is configured.
- `npx expo run:android` builds and installs the native Android app locally; Android Studio and the Android SDK are required.
- iOS simulator and device builds require macOS with Xcode, or a configured cloud build service.

The mobile app currently includes marketplace browsing and search, category filtering, listing details, account sign-in and registration, saved listings, offers, and listing creation with photo upload.
