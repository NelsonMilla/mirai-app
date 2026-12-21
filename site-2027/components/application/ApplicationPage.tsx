import type { Metadata } from 'next';
import { site } from '@/content/site';
import { residency } from '@/content/residency';
import type { Locale } from '@/lib/application';
import { ApplicationForm } from './ApplicationForm';
import s from './Application.module.css';

export function applicationMetadata(locale: Locale): Metadata {
  const title = locale === 'ja'
    ? 'レジデンシー応募 · 2027年4月 · Mirai Tech City'
    : 'Residency application · April 2027 · Mirai Tech City';
  const description = locale === 'ja'
    ? '再生医療分野のスタートアップ創業者を対象とした、富士山麓と神戸での1か月間のプログラムに応募する。'
    : 'Apply for a month at Mount Fuji and in Kobe with other early-stage regenerative medicine founders.';
  const canonical = locale === 'ja' ? '/jp/apply' : '/apply';
  const images = [site.ogImage];
  return {
    title, description,
    alternates: { canonical, languages: { en: '/apply', ja: '/jp/apply', 'x-default': '/apply' } },
    openGraph: { siteName: site.name, title, description, images, url: canonical },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export function ApplicationPage({ locale }: { locale: Locale }) {
  const ja = locale === 'ja';
  return (
    <>
      <a className="skip" href="#application">{ja ? '応募フォームへ' : 'Skip to application'}</a>
      <main className={s.page}>
        <header className={`${s.scenery} grain`}>
          <a className={s.mark} href={ja ? '/jp' : '/'}>
            <span lang="ja" aria-hidden="true">未来</span>
            {site.name}
          </a>
          <div className={s.title}>
            <p>{ja ? '2027年4月' : 'April 2027'}</p>
            <h1 id="welcome-title" tabIndex={-1}>{ja ? <>レジデンシー<br />応募フォーム</> : <>Residency<br />application</>}</h1>
          </div>
          <p className={s.route}>
            {ja ? '富士山麓' : 'Mount Fuji'}
            <svg width="48" height="12" viewBox="0 0 48 12" fill="none" stroke="currentColor" aria-hidden="true">
              <path d="M0 6h46m-6-5 6 5-6 5" />
            </svg>
            {ja ? '神戸' : 'Kobe'}
          </p>
        </header>

        <div className={s.desk}>
          <h1 className={`${s.formTitle} sr-only`}>{ja ? 'レジデンシー応募フォーム' : 'Residency application'}</h1>
          <div className={s.content} id="application" tabIndex={-1}>
            <noscript>{ja ? '応募するにはJavaScriptを有効にしてください。' : 'Enable JavaScript to complete the application.'}</noscript>
            <ApplicationForm locale={locale} />
          </div>
          <footer className={s.credit}>
            <a href={residency.creditLinks.source} target="_blank" rel="noopener noreferrer">
              {ja ? '富士山の写真' : 'Fuji photo'} © hogeasdf
            </a>
            {' · '}<a href={residency.creditLinks.license} target="_blank" rel="noopener noreferrer">CC BY 2.0</a>
            {' · '}{ja ? 'トリミング・色調補正済み' : 'Cropped & graded'}
          </footer>
        </div>
      </main>
    </>
  );
}
