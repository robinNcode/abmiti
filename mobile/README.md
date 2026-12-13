# Abmiti Flutter app

Flutter client for Abmiti's existing REST API. Authentication, summaries, transactions, categories, budgets, notifications, profile data, subscriptions, and checkout all use the backend contracts; no finance records or business rules are stored in a separate mobile data layer.

## API configuration & Physical Device Setup

The app dynamically resolves its API base URL via **`AppConfig`**, supporting compile-time flags, saved preferences, and in-app switching:

### Developing with a Physical Device

#### 1. Different Router / Isolated Network (USB cable) — Recommended
If your phone is on a different Wi-Fi router or mobile data while your PC is on Ethernet, connect your phone to the PC via USB with USB debugging enabled, then run:

```sh
# Setup port reverse (forwards phone localhost:5000 -> Ubuntu PC:5000)
./build.sh connect
# Or manually:
adb reverse tcp:5000 tcp:5000

# Run the app:
flutter run --dart-define=API_ENV=different_router
```

#### 2. Same Router / Local Wi-Fi (LAN IP)
If both the phone and Ubuntu PC are connected to the same Wi-Fi router / subnet:

```sh
flutter run --dart-define=API_ENV=same_router --dart-define=LAN_IP=192.168.26.65
```

#### 3. Production Server
```sh
flutter run --dart-define=API_ENV=production
```

#### 4. Custom Tunnel / URL (Cloudflare Tunnel, Localtunnel, Ngrok)
```sh
flutter run --dart-define=API_BASE_URL=https://your-subdomain.trycloudflare.com/api/v1
```

### In-App Runtime Switcher
You don't need to rebuild the app to change environments:
- On the **Login screen**, tap the **API chip** (or the URL at the bottom) to open the **API Environment & Network** modal.
- Once signed in, open the **Navigation Drawer** and tap **API Server**.
- Tap **Test Ping** to test live latency against the backend.
- Tap **Apply URL** to save to secure storage and switch immediately.

## Implemented API flows

- `POST /auth/login`, `POST /auth/register`, `POST /auth/refresh`, `GET /auth/me`, and `PATCH /auth/me`. Access and refresh tokens are kept in platform secure storage. The API client retries expired access tokens and signs out when refresh fails. Admin accounts are denied access to the personal finance screens.
- `GET /summary/monthly`, `GET /summary/categories`, `GET /summary/yearly`, `GET /summary/yearly-summary`, `GET /summary/budget-warnings`, `GET /entries`, `POST /entries`, `PATCH /entries/:id`, `DELETE /entries/:id`, and `GET /categories` power the overview, activity list, analytics, and transaction form. All six entry types (`income`, `expense`, `savings`, `investment`, `payable`, `receivable`) can be created and edited, with a date picker for back-dated entries.
- `GET /budgets`, `POST /budgets`, `PUT /budgets/:id`, `GET /budgets/:id/summary`, `GET /budgets/templates`, `POST /budgets/:id/save-as-template`, `POST /budgets/:id/lines`, `PUT /budgets/:id/lines/:lineId`, and `DELETE /budgets/:id/lines/:lineId` power the budget screen, including editing the estimated income and allocation lines. Template saving is disabled when the selected month has no lines or already has a saved template; duplicate saves receive a clear message.
- `GET /categories`, `POST /categories`, `PATCH /categories/:id`, and `DELETE /categories/:id` power the categories manager with per-type tabs.
- `GET /notifications`, `PATCH /notifications/read-all`, and `PATCH /notifications/:id/read` power the in-app notification inbox and the unread badge in the app bar.
- `GET /subscriptions` shows server-reported plan history. `POST /payments/start` opens the backend-created SSLCommerz checkout URL. A plan is never marked paid by the app; the backend verifies the gateway callback/IPN.

The existing API has no password reset route, mobile-native Google OAuth callback, account deletion route, or notification pagination. Google OAuth still redirects to the web client. The mobile app does not simulate those flows or expose them as native actions. Subscription checkout and reporting require the server's SSLCommerz configuration.

## Optional Android bank SMS suggestions

After the first successful login on an Android installation, users can opt in to local parsing of new SMS messages from supported payment and bank sender IDs (including bKash, Nagad, Rocket, Bank Asia, and BRAC Bank). The app requests Android's `RECEIVE_SMS` permission only after showing an in-app disclosure and the user accepts. iOS does not support monitoring arbitrary incoming SMS, so this setting is Android-only.

Parsing runs on-device. Full SMS text is not stored or sent to the API; only recognized transaction suggestions are kept locally (up to 25 pending reviews). SMS consent and pending suggestions are excluded from Android cloud and device backups. A suggestion opens the normal entry form, and no ledger entry is created until the user reviews and saves it. Users can turn the feature off under Profile & Settings. The sender registry and parser are intentionally extensible in `BankSmsParser.kt`.

Google Play restricts SMS permissions; Play releases must satisfy its applicable SMS permission policy and declaration requirements.

## Structure

```text
lib/
  core/                  Colors, theme, API environment switcher, EN/BN locale
  features/auth/         Login and registration
  features/shell/        App shell: drawer, bottom navigation, app bar
  features/home/         Overview, activity ledger, transaction form
  features/categories/   Category manager and form
  features/budgets/      Monthly budget with editable allocation lines
  features/analytics/    Yearly trend and category analytics
  features/reports/      Monthly reports
  features/profile/      Profile, subscription and checkout
  features/notifications/ In-app notification inbox
  features/bill_scan/    On-device OCR providers (ML Kit + Tesseract ben+eng) and bridge controller
  features/webview/      WebView shell with AbmitiNative & AbmitiBridge channels
  shared/data/           API client, token refresh, auth and finance repositories
  shared/widgets/        Reusable UI primitives

test/                    Widget and unit tests (auth, shell, tabs, config, widgets)
```

## Commands

```sh
flutter pub get
dart format lib test
flutter analyze
flutter test
```

## On-Device Bill Scan (`AbmitiBridge`)

`WebViewScreen` registers `JavaScriptChannel('AbmitiBridge')` for on-device English + Bengali receipt scanning:

1. **Traineddata assets:** Place `ben.traineddata` and `eng.traineddata` from `tesseract-ocr/tessdata_fast` into `mobile/assets/tessdata/` alongside `tessdata_config.json` before building.
2. **iOS setup:** Add `LatinOCRResources.bundle` to the `Runner` target's *Copy Bundle Resources* per `google_mlkit_text_recognition` README, then run `cd ios && pod install`.
3. **16 KB page-size compliance:** Verify `.so` alignment in the release AAB/APK (`readelf -h libtesseract.so | grep "Page size"`); if upstream ships 4 KB-aligned binaries, run `dart run android_16kb_patcher`.
4. **Device testing:** Test on a physical Android/iOS device in airplane mode with English receipts (ML Kit Latin fast path) and Bengali/mixed receipts (Tesseract `ben+eng` fallback).
5. **Known limitations:** Bengali printed receipts with low contrast or curved thermal paper have lower accuracy than English; handwritten cash memos produce `low` confidence and require manual review.
6. **Swapping / adding an OCR provider (including server-side):** Implement `OcrProvider.recognize(OcrRequest)` in `lib/features/bill_scan/ocr_provider.dart` and inject it into `FallbackOcrProvider` or `BillScanController` in `WebViewScreen`.
7. **Timings & APK size:** Not yet measured on a physical device in this environment (Flutter SDK not installed in the build container; expected `tessdata_fast` `ben+eng` asset delta is ~8–12 MB).
