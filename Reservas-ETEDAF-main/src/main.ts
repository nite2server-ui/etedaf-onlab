import { provideZoneChangeDetection } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import * as Sentry from '@sentry/angular';

import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

function scrubSensitiveUrl(url?: string): string | undefined {
  if (!url) {
    return url;
  }

  return url.replace(/([?&](?:token|password|secret|code)=)[^&#]*/gi, '$1[REDACTED]');
}

if (environment.sentryDsn) {
  Sentry.init({
    dsn: environment.sentryDsn,
    environment: environment.production ? 'production' : 'development',
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    tracesSampleRate: environment.sentryTracesSampleRate,
    tracePropagationTargets: [
      'localhost',
      /^\/api\//,
      /^https:\/\/etedaf-onlab\.onrender\.com\/api/,
    ],
    replaysSessionSampleRate: 0.0,
    replaysOnErrorSampleRate: environment.production ? 0.25 : 0.0,
    beforeSend(event) {
      if (event.request?.url) {
        event.request.url = scrubSensitiveUrl(event.request.url);
      }
      if (event.request?.query_string && typeof event.request.query_string === 'string') {
        event.request.query_string = scrubSensitiveUrl(`?${event.request.query_string}`)?.slice(1);
      }
      return event;
    },
    beforeSendTransaction(event) {
      if (event.request?.url) {
        event.request.url = scrubSensitiveUrl(event.request.url);
      }
      if (event.transaction) {
        event.transaction = scrubSensitiveUrl(event.transaction);
      }
      return event;
    },
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.data?.['url'] && typeof breadcrumb.data['url'] === 'string') {
        breadcrumb.data['url'] = scrubSensitiveUrl(breadcrumb.data['url']);
      }
      if (breadcrumb.data?.['to'] && typeof breadcrumb.data['to'] === 'string') {
        breadcrumb.data['to'] = scrubSensitiveUrl(breadcrumb.data['to']);
      }
      if (breadcrumb.data?.['from'] && typeof breadcrumb.data['from'] === 'string') {
        breadcrumb.data['from'] = scrubSensitiveUrl(breadcrumb.data['from']);
      }
      return breadcrumb;
    },
  });
}

platformBrowserDynamic()
  .bootstrapModule(AppModule, { applicationProviders: [provideZoneChangeDetection()] })
  .catch((err) => {
    Sentry.captureException(err);
  });
