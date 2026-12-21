'use client';
// PostHog, same project and settings as new-site/posthog.js. The project token is publishable
// by design (event ingest only). Never loads on localhost, so dev traffic stays off the funnel.
// Page views come from the SDK (`defaults` also captures client-side navigation); the one custom
// event is `Apply Clicked` on marketing pages. Both providers receive the section.
// Vercel Web Analytics records the path itself.
import { useEffect, useState } from 'react';
import { track } from '@vercel/analytics';
import { Analytics } from '@vercel/analytics/next';
import { readAttribution } from '@/lib/application';

const TOKEN = 'phc_zLkJimThxemsd9r6RsEdfrPspU8TkfgNJfoSteH5uQjJ';

type PH = { init(t: string, o: object): void; capture(e: string, p?: object): void };
declare global { interface Window { posthog?: PH } }

export default function PostHog() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    // Same-tab <a> CTAs force a fresh document. Keep analytics and replay off
    // both application pages, including review where answers appear as text.
    if (document.getElementById('application') || /^\/(?:jp\/)?apply\/?$/.test(window.location.pathname)) return;
    readAttribution();
    if (['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname)) return;
    setEnabled(true);

    const s = document.createElement('script');
    s.src = 'https://us-assets.i.posthog.com/static/array.js';
    s.async = true;
    s.onload = () => window.posthog?.init(TOKEN, {
      api_host: 'https://us.i.posthog.com',
      ui_host: 'https://us.posthog.com',
      defaults: '2026-01-30',
      person_profiles: 'identified_only',
      capture_exceptions: true,
      enable_heatmaps: true,
      session_recording: { maskAllInputs: true },
    });
    document.head.appendChild(s);

    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href="/apply"], a[href="/jp/apply"]');
      if (!a) return;
      const where = a.closest('[id]')?.id || a.closest('header, nav, footer, aside')?.tagName.toLowerCase() || 'page';
      window.posthog?.capture('Apply Clicked', { location: where, path: window.location.pathname });
      track('Apply Clicked', { location: where });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  return enabled ? <Analytics /> : null;
}
