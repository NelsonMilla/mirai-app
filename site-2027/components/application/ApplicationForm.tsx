'use client';

import { useEffect, useRef, useState } from 'react';
import { readAttribution, steps, validateAnswers, type Errors, type Locale } from '@/lib/application';
import { Questions, Review, downloadAnswers } from './Questions';
import { useDraft } from './useDraft';
import s from './Application.module.css';

const review = steps.length;

function Check() {
  return (
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M2 8l4 4 8-8" />
    </svg>
  );
}

export function ApplicationForm({ locale }: { locale: Locale }) {
  const ja = locale === 'ja';
  const t = (en: string, jp: string) => ja ? jp : en;
  const sections = ja ? ['創業者', '事業', '日本', '確認'] : ['Founder', 'Venture', 'Japan', 'Review'];
  const titles = ja ? ['あなたについて', '事業について', '日本での4週間', '応募内容を確認']
    : ['About you', 'Your venture', 'A month in Japan', 'Review your answers'];
  const descriptions = [
    t('For early-stage founders working on regenerative medicine or the tools it needs. Start with any section.', '再生医療やそれを支える技術に取り組む創業初期の方が対象です。どの項目からでも始められます。'),
    t('A few sentences per answer are enough. Leave out patient details and confidential information.', '各回答は数文で十分です。患者さんの情報や機密情報は記載しないでください。'),
    null,
    t('Check your answers before sharing them with the Mirai team.', 'Miraiのチームに送信する前に、内容をご確認ください。'),
  ];

  const { draft, hasAnswers, storage, synced, update, navigate, clear, revise } = useDraft();
  const { step, answers } = draft;
  const [errors, setErrors] = useState<Errors>({});
  const [editing, setEditing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<'conflict' | 'limit' | 'retry'>();
  const [success, setSuccess] = useState<'local' | 'sent'>();
  const submitLock = useRef(false);
  const trap = useRef<HTMLInputElement>(null);
  const validation = validateAnswers(answers, locale);
  const complete = steps.map(keys => keys.every(key => !validation[key]));
  const busy = sending || storage === 'loading';
  const blocked = storage === 'unavailable';
  const home = ja ? '/jp' : '/';
  const onReview = step === review;
  // Starting creates an empty draft, so a change of language or a refresh
  // returns to the form even before the first answer.
  const fresh = !draft.id;
  const switchPath = ja ? '/apply' : '/jp/apply';

  useEffect(() => {
    readAttribution();
    // With browser storage blocked, a language switch can still carry the
    // fact that the founder pressed Start. Answers never go into the URL.
    if (location.hash === '#started') {
      history.replaceState(history.state, '', location.pathname + location.search);
      navigate(0);
    }
  }, []);
  useEffect(() => {
    if (!sending && !(blocked && hasAnswers && !success)) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sending, blocked, hasAnswers, success]);

  function focus(id: string) {
    requestAnimationFrame(() => {
      const field = document.getElementById(id);
      field?.focus({ preventScroll: true });
      const top = id === 'heading' || id === 'success';
      const target = top ? document.getElementById('application') : field;
      target?.scrollIntoView({ behavior: 'instant', block: top ? 'start' : 'center' });
    });
  }

  function go(next: number, edit = false) {
    navigate(next);
    setEditing(edit);
    setErrors({});
    setConfirmClear(false);
    focus('heading');
  }

  function showErrors(problems: Errors, thisSectionOnly = false) {
    const keys = thisSectionOnly ? steps[step] : steps.flat();
    const first = keys.find(key => problems[key]);
    if (!first) return false;
    const target = steps.findIndex(fields => fields.includes(first));
    if (target !== step) go(target, true);
    setErrors(Object.fromEntries(steps[target].map(key => [key, problems[key]])));
    focus(first);
    return true;
  }

  function advance() {
    if (!showErrors(validation, true)) go(editing ? review : step + 1);
  }

  async function submit() {
    if (busy || submitLock.current || showErrors(validation)) return;
    submitLock.current = true;
    setSending(true);
    const submission = failure === 'conflict' ? revise() : draft;
    setFailure(undefined);
    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: submission.id, locale, answers: submission.answers,
          attribution: readAttribution(), websiteTrap: trap.current?.value || '',
        }),
        signal: AbortSignal.timeout(25000),
      });
      const data = await response.json();
      if (response.ok && data?.ok === true) {
        clear(submission);
        setSuccess(data.local ? 'local' : 'sent');
        focus('success');
      } else if (response.status === 422 && data?.errors && showErrors(data.errors)) {
        return;
      } else {
        setFailure(response.status === 409 ? 'conflict' : response.status === 429 ? 'limit' : 'retry');
        focus('submit-error');
      }
    } catch {
      setFailure('retry');
      focus('submit-error');
    } finally {
      submitLock.current = false;
      setSending(false);
    }
  }

  if (success) return (
    <div className={s.success}>
      <Check />
      <h2 id="success" tabIndex={-1}>
        {success === 'local' ? t('Preview saved', 'プレビューを保存しました') : t('Application received', '応募を受け付けました')}
      </h2>
      <p>{success === 'local'
        ? t('This test was saved locally. Nothing was sent to Mirai.', 'このテストはローカルに保存されました。Miraiには送信されていません。')
        : t('Thank you for applying. The Mirai team will review your answers and use your email for any follow-up.', 'ご応募ありがとうございます。Miraiのチームが内容を確認し、必要に応じてメールでご連絡します。')}</p>
      <a className={s.action} href={home}>{t('Back to Mirai', 'Miraiに戻る')}</a>
    </div>
  );

  return (
    <div className="ph-no-capture ph-mask" data-ph-no-capture=""
      data-entry={fresh ? (busy ? 'loading' : 'welcome') : undefined}>
      <div className={s.tools}>
        <span role="status" className={s.saveStatus}>
          {!blocked && hasAnswers && <Check />}
          {blocked ? t('Saving unavailable. Stay on this page or download your answers in Review.', '保存できません。このページを閉じずに「確認」で回答をダウンロードしてください。')
            : synced ? t('Draft updated in another tab', '別のタブで更新されました')
            : hasAnswers ? t('Saved in this browser', 'このブラウザに保存済み')
            : t('Autosaves in this browser', 'このブラウザに自動保存')}
        </span>
        <a className={s.language} href={blocked && !fresh ? switchPath + '#started' : switchPath} lang={ja ? 'en' : 'ja'}
          onClick={e => { if (sending) e.preventDefault(); }}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
            <circle cx="10" cy="10" r="8" /><ellipse cx="10" cy="10" rx="3" ry="8" /><path d="M2 10h16" />
          </svg>
          {t('日本語', 'English')}
        </a>
      </div>
      {fresh && (
        <div className={s.welcome}>
          <p>{t('A month in Japan for early-stage founders developing regenerative therapies or tools.', '再生医療やそれを支える技術に取り組む創業初期の方のための、日本での1か月。')}</p>
          <button type="button" className={s.action} id="start-application" disabled={busy} onClick={() => go(0)}>
            {t('Start application', '応募を始める')}<span aria-hidden="true">→</span>
          </button>
        </div>
      )}
      <nav className={s.progress} aria-label={t('Application sections', '応募項目')}>
        {sections.map((label, i) => (
          <button key={i} id={'step-' + i} type="button" disabled={busy} onClick={() => go(i)}
            aria-current={i === step ? 'step' : undefined} data-done={complete[i]}>
            {complete[i] ? <><Check /><span className="sr-only">{t('Complete', '入力済み')} </span></>
              : <span aria-hidden="true">0{i + 1}</span>}
            {label}
          </button>
        ))}
      </nav>

      <form method="post" noValidate onSubmit={e => { e.preventDefault(); if (!onReview) advance(); }}>
        <div className={s.intro}>
          <h2 id="heading" tabIndex={-1}>{titles[step]}</h2>
          {descriptions[step] && <p className={step === 0 ? s.audience : undefined}>{descriptions[step]}</p>}
          {step === 0 && <p className={s.order}>{t('Start with any section.', 'どの項目からでも始められます。')}</p>}
        </div>
        <input ref={trap} type="text" name="websiteTrap" tabIndex={-1} autoComplete="off" hidden />
        <fieldset disabled={busy} className={s.body}>
          {onReview ? (
            <>
              <button type="button" className={s.link} id="download" onClick={() => downloadAnswers(locale, answers)}>
                {t('Download questions and answers', '質問と回答をダウンロード')} ↓
              </button>
              <Review locale={locale} answers={answers} sections={sections} edit={i => go(i, true)} />
              <p className={s.notice}>
                {t('Mirai uses your answers to review your application and contact you about the residency. Please remove any patient details or confidential information.',
                  'Miraiは応募の審査とレジデンシーに関するご連絡のために回答を使用します。患者さんの情報や機密情報は削除してください。')}
              </p>
              {process.env.NODE_ENV === 'development' &&
                <p className={s.preview}>{t('Local preview. Submissions stay on this computer.', 'プレビュー中です。応募内容はこの端末にのみ保存されます。')}</p>}
              {failure && (
                <p id="submit-error" role="alert" tabIndex={-1} className={s.error}>
                  {failure === 'conflict' ? t('We received an earlier version. You can send these changes as a new application.', '以前の回答は送信済みです。変更後の内容を新たに送信できます。')
                    : failure === 'limit' ? t('Too many attempts. Please try again later.', '試行回数が多すぎます。しばらく経ってからお試しください。')
                    : t('We couldn’t confirm receipt. Your answers are still here. Please try again.', '送信を確認できませんでした。回答は残っています。もう一度お試しください。')}
                  {failure !== 'conflict' && (
                    <span className={s.support}>
                      {t('If the problem continues, download your answers above and contact ', '解決しない場合は、上のリンクから回答をダウンロードし、')}
                      <a href="mailto:team@miraitech.city">team@miraitech.city</a>{t('.', 'までご連絡ください。')}
                    </span>
                  )}
                </p>
              )}
            </>
          ) : (
            <Questions locale={locale} answers={answers} step={step} errors={errors} update={(key, value) => {
              update(key, value);
              if (errors[key]) setErrors({ ...errors, [key]: undefined });
            }} />
          )}
          <div className={s.actions}>
            {step > 0 && (
              <button type="button" id="back" className={s.link} onClick={() => go(step - 1)}>
                ← {t('Back', '戻る')}
              </button>
            )}
            {onReview ? (
              <button key="send" className={s.action} id="submit" type="button" onClick={submit}>
                {sending ? t('Submitting…', '送信中…') : failure === 'conflict'
                  ? t('Send revised application', '修正版を送信') : t('Submit application', '応募する')}
              </button>
            ) : (
              <button key="next" className={s.action} id="continue" type="submit">
                {editing || step === review - 1 ? t('Review answers', '回答を確認') : t('Continue', '次へ')}
                <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </fieldset>
      </form>

      <aside className={s.storage}>
        {confirmClear ? (
          <>
            <p role="alert">{t('Delete all answers from this browser?', 'このブラウザから回答をすべて削除しますか？')}</p>
            <button type="button" className={s.link} id="cancel-clear" disabled={sending}
              onClick={() => { setConfirmClear(false); focus('clear-draft'); }}>{t('Cancel', 'キャンセル')}</button>
            <button type="button" className={s.link} id="confirm-clear" disabled={sending}
              onClick={() => {
                clear(); setErrors({}); setConfirmClear(false); setFailure(undefined); setEditing(false);
                if (window.matchMedia('(max-width: 820px), (max-height: 520px)').matches) {
                  window.scrollTo({ top: 0, behavior: 'instant' });
                  requestAnimationFrame(() => document.getElementById('welcome-title')?.focus({ preventScroll: true }));
                } else focus('heading');
              }}>{t('Delete answers', '削除する')}</button>
          </>
        ) : (
          <>
            <p>{blocked
              ? t('Leaving this page will erase unsaved answers.', 'ページを離れると未保存の回答が失われます。')
              : t('Drafts expire after 30 days of inactivity.', '最終更新から30日後に下書きの有効期限が切れます。')}</p>
            {hasAnswers && (
              <button type="button" className={s.link} id="clear-draft" disabled={sending}
                onClick={() => { setConfirmClear(true); focus('cancel-clear'); }}>
                {t('Clear draft', '下書きを削除')}
              </button>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
