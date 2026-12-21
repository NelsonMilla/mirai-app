import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { checkAdmissionsBuild } from './lib/server/admissions';

// Every page the 2026 static site (new-site/) served on www.miraitech.city, sent
// permanently to its closest home here, so indexed pages and inbound links keep
// working (and keep their ranking) when this site takes over the domain.
// `/:rest*` also matches the bare path and any trailing slash or subpage.
const OLD_PAGES: [string, string][] = [
  ['/experience', '/#life'],
  ['/program', '/2026#agenda'],
  ['/conferences', '/why-japan'], // the 2026 page's Japan thesis lives on there
  ['/summit-i', '/2026#summit-i'],
  ['/summit-ii', '/2026#summit-ii'],
  ['/fashion-show', '/#cohort-0'],
  ['/pricing', '/#apply'],
  ['/summit-bundle', '/#apply'],
  ['/startups', '/#apply'],
  ['/sponsor', '/#apply'],
  ['/stay', '/#apply'],
  ['/citizens', '/'],
  ['/conduct', '/'], // TODO: bring the code of conduct over before 2027 registration opens
  ['/jp/summit-i', '/jp'],
];

const nextConfig: NextConfig = {
  // Two root layouts (English and Japanese) need one global 404: app/global-not-found.tsx.
  experimental: { globalNotFound: true },
  async redirects() {
    return [
      ...OLD_PAGES.map(([from, to]) => ({ source: `${from}/:rest*`, destination: to, permanent: true })),
      { source: '/mirai_oct1.ics', destination: '/', permanent: true },
    ];
  },
};

export default function config(phase: string): NextConfig {
  // Next also loads production build config for its standalone type generator.
  if (phase === PHASE_PRODUCTION_BUILD && process.argv[2] !== 'typegen') checkAdmissionsBuild();
  return nextConfig;
}
