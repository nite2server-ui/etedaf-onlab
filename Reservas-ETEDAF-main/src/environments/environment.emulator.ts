export const environment = {
  production: false,
  // Use localhost in the WebView so auth cookies remain same-site. The emulator
  // must expose the host backend through `adb reverse tcp:5000 tcp:5000`.
  apiUrl: 'http://localhost:5000/api',
  sentryDsn:
    'https://17783e93da2f257bf2cd301e4cfb64c8@o4512643178627072.ingest.de.sentry.io/4512643618373712',
  sentryTracesSampleRate: 1.0,
};
