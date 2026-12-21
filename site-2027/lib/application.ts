// One application contract for both languages, the browser and the API.
// Choice values are stable across languages and saved drafts.
export type Locale = 'en' | 'ja';
// Preserve key order for local submission retries. The form follows steps below.
export const emptyAnswers = {
  name: '', email: '', role: '', profile: '',
  company: '', stage: '', pitch: '', progress: '', website: '', deck: '',
  motivation: '', japan: '', availability: '', referral: '',
};
export type Answers = typeof emptyAnswers;
export type Field = keyof Answers;
export type Errors = Partial<Record<Field, string>>;
export const steps: Field[][] = [
  ['name', 'email', 'role', 'profile'],
  ['company', 'stage', 'pitch', 'progress', 'website', 'deck'],
  ['availability', 'japan', 'motivation', 'referral'],
];

export type Question = {
  label: string;
  hint?: string;
  placeholder?: string;
  optional?: boolean;
  type: 'text' | 'email' | 'url' | 'textarea' | 'select' | 'radio';
  maxLength: number;
  options?: { value: string; label: string }[];
};

const link = { type: 'url', maxLength: 2048, optional: true } as const;
const story = { type: 'textarea', maxLength: 1000 } as const;

function questionnaire(locale: Locale): Record<Field, Question> {
  const t = (en: string, ja: string) => locale === 'ja' ? ja : en;
  return {
    name: {
      type: 'text', label: t('Your name', 'お名前'), maxLength: 120,
      placeholder: t('John Doe', '氏名を入力'),
    },
    email: {
      type: 'email', label: t('Email address', 'メールアドレス'), maxLength: 254,
      placeholder: t('founder@example.com', 'contact@example.jp'),
    },
    role: {
      type: 'text', label: t('Your role', 'ご自身の役割'), maxLength: 120,
      placeholder: t('Co-founder and engineer', '共同創業者・開発担当'),
    },
    profile: {
      ...link, label: t('Profile or work sample', 'プロフィールや活動実績のURL'),
      placeholder: t('https://example.com/profile', 'https://example.jp/profile'),
    },
    company: {
      type: 'text', label: t('Company or project', '会社名・プロジェクト名'), maxLength: 160,
      placeholder: t('Cell Atlas Project', '細胞マッププロジェクト'),
    },
    stage: {
      type: 'select', label: t('Venture stage', '事業の段階'), maxLength: 20,
      options: [
        { value: 'idea', label: t('Exploring an idea', '構想・調査中') },
        { value: 'forming', label: t('Forming a team or company', 'チーム結成・会社設立の準備中') },
        { value: 'building', label: t('Building or testing a solution', '開発・検証中') },
        { value: 'pilot', label: t('First pilots or customers', '初期の実証・顧客獲得') },
        { value: 'scaling', label: t('Scaling the business', '事業拡大中') },
        { value: 'other', label: t('Other', 'その他') },
      ],
    },
    pitch: {
      ...story,
      placeholder: t('I’m building … for people who …', '…のために、…をつくっています。'),
      label: t('What are you building, and who needs it?', '誰のために、何を開発していますか？'),
      hint: t(
        'How does it improve regenerative medicine or the tools people use to do this work?',
        '再生医療そのものや、それを支える技術・サービスをどう改善しますか？',
      ),
    },
    progress: {
      ...story,
      placeholder: t('One thing I tried was…', '私が試したのは…'),
      label: t('What have you personally built or tested?', 'ご自身でつくったものや、試したことを一つ教えてください。'),
      hint: t(
        'Give one example. What did you learn and change? An early conversation or a failed experiment counts.',
        'そこから何を学び、何を変えましたか？ 初めての聞き取りや、うまくいかなかった実験でも構いません。',
      ),
    },
    website: {
      ...link, label: t('Website', 'ウェブサイト'),
      placeholder: t('https://example.com', 'https://example.com/ja'),
    },
    deck: {
      ...link, label: t('Pitch deck link', '事業紹介資料のURL'),
      placeholder: t('https://example.com/deck', 'https://example.com/ja/deck'),
    },
    availability: {
      type: 'radio', maxLength: 10,
      label: t('Can you spend four weeks in Japan in April 2027?', '2027年4月に日本で4週間参加できますか？'),
      options: [
        { value: 'yes', label: t('Yes', 'はい') },
        { value: 'unsure', label: t('Not sure yet', 'まだ未定') },
        { value: 'no', label: t('No', 'いいえ') },
      ],
    },
    japan: {
      ...story,
      label: t('What would you like to achieve in Japan?', '日本で何を実現したいですか？'),
      placeholder: t('One goal for my time in Japan is…', '日本での目標は…'),
    },
    motivation: {
      ...story,
      label: t('Why does this work matter to you?', 'この取り組みは、あなたにとってなぜ大切ですか？'),
      placeholder: t('It started when…', 'きっかけは…'),
    },
    referral: {
      type: 'text', optional: true, maxLength: 200,
      placeholder: t('A fellow founder', '知人の創業者から'),
      label: t('How did you hear about Mirai?', 'Miraiをどこで知りましたか？'),
    },
  };
}

export const questions = { en: questionnaire('en'), ja: questionnaire('ja') };

function record(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {};
}

// Bare domains are fine. Never turn arbitrary strings into clickable links.
function webLink(value: string): string | undefined {
  if (!value || /[\s\\]/u.test(value) || !/^(?:https?:\/\/)?[^/:?#]+\./i.test(value)) return;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value);
    if (url.username || url.password || !validDomain(url.hostname)) return;
    return url.href;
  } catch {
    return;
  }
}

function validDomain(host: string) {
  if (/\.(?:\d+|local|localhost)$/i.test(host)) return false;
  return host.includes('.') && host.length <= 253 && host.split('.').every(
    part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part),
  );
}

function validEmail(value: string) {
  const [user, domain, extra] = value.split('@');
  return extra === undefined && !!domain && validDomain(domain) &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/i.test(user) && !/(^\.|\.$|\.\.)/.test(user);
}

export function validateAnswers(input: unknown, locale: Locale): Errors {
  const raw = record(input);
  const errors: Errors = {};
  const t = (en: string, ja: string) => locale === 'ja' ? ja : en;
  for (const field of steps.flat()) {
    const question = questions[locale][field];
    const answer = raw[field] === undefined ? '' : raw[field];
    if (typeof answer !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ud800-\udfff]/u.test(answer) ||
        (question.type !== 'textarea' && /[\r\n\t]/.test(answer))) {
      errors[field] = t('Please check this answer.', '入力内容をご確認ください。');
      continue;
    }
    const value = answer.trim();
    if (answer.length > question.maxLength) {
      errors[field] = t(`Use ${question.maxLength} characters or fewer.`, `${question.maxLength}文字以内で入力してください。`);
    } else if (question.optional && !value) {
      continue;
    } else if (question.options && !question.options.some(option => option.value === value)) {
      errors[field] = t('Choose one option.', '一つ選んでください。');
    } else if (!value) {
      errors[field] = t('Please fill this in.', '入力してください。');
    } else if (question.type === 'email' && !validEmail(value)) {
      errors[field] = t('Enter an email like name@example.com.', 'name@example.com のように入力してください。');
    } else if (question.type === 'url' && !webLink(value)) {
      errors[field] = t('Enter a link like example.com or leave this blank.', 'example.com のように入力するか、空欄にしてください。');
    }
  }
  return errors;
}

// Called after validation. Construct a fresh allowlist so unknown keys never reach storage.
export function normalizeAnswers(input: unknown): Answers {
  const raw = record(input);
  const answers = { ...emptyAnswers };
  for (const field of steps.flat()) {
    const answer = raw[field];
    if (typeof answer !== 'string') continue;
    const value = answer.trim();
    answers[field] = questions.en[field].type === 'url' ? webLink(value) ?? '' : value;
  }
  return answers;
}

const campaigns = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
export type Attribution = Partial<Record<typeof campaigns[number] | 'referrer', string>>;

export function normalizeAttribution(input: unknown): Attribution {
  const raw = record(input);
  const data: Attribution = {};
  for (const key of campaigns) {
    const value = raw[key];
    if (typeof value === 'string' && value.trim() && /^[\p{L}\p{M}\p{N} _+.~-]{1,128}$/u.test(value)) {
      data[key] = value.trim();
    }
  }
  const link = typeof raw.referrer === 'string' && webLink(raw.referrer);
  if (link) data.referrer = new URL(link).origin;
  return data;
}

// Keep first-touch campaign tags and external origin for this tab, including language switches.
// Never persist the full landing URL, arbitrary query params or the referring page's path.
export function readAttribution(): Attribution {
  if (typeof window === 'undefined') return {};
  const key = 'mirai:2027:attribution';
  const params = new URLSearchParams(window.location.search);
  const data = normalizeAttribution({ ...Object.fromEntries(params), referrer: document.referrer });
  if (data.referrer === window.location.origin) delete data.referrer;
  try {
    const saved = window.sessionStorage.getItem(key);
    if (saved) return normalizeAttribution(JSON.parse(saved));
    if (Object.keys(data).length) window.sessionStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Storage can be blocked. Keep the form usable without attribution.
  }
  return data;
}
