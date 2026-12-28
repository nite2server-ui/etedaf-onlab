import { Capacitor } from '@capacitor/core';

const NATIVE_API_URL = 'https://etedaf-onlab.onrender.com/api';

export const environment = {
  production: true,
  apiUrl: Capacitor.isNativePlatform() ? NATIVE_API_URL : '/api',
  sentryDsn:
    'https://17783e93da2f257bf2cd301e4cfb64c8@o4512643178627072.ingest.de.sentry.io/4512643618373712',
  sentryTracesSampleRate: 0.1,
};
