import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyAnswers, normalizeAnswers, normalizeAttribution, questions, readAttribution, steps, validateAnswers,
} from '../lib/application.ts';

const valid = {
  name: '山田 葵', email: 'aoi+test@example.jp', role: 'Founder',
  company: 'Cell project', stage: 'idea', pitch: '培養記録を自動化したい。',
  progress: 'Three conversations.\nOne paper prototype.', motivation: 'Family experience.',
  japan: 'Find one lab partner to run a pilot.', availability: 'unsure',
};

test('every free-response control has a localized example separate from its label and answer', () => {
  for (const field of steps.flat()) {
    const en = questions.en[field];
    const ja = questions.ja[field];
    if (en.options) continue;
    for (const question of [en, ja]) {
      assert.ok(question.placeholder?.trim(), field);
      assert.notEqual(question.placeholder, question.label, field);
      assert.equal(emptyAnswers[field], '', field);
    }
    assert.notEqual(en.placeholder, ja.placeholder, field);
    if (en.type === 'text' || en.type === 'textarea') {
      assert.match(en.placeholder, /[a-z]/i, field);
      assert.match(ja.placeholder, /[一-龯ぁ-んァ-ン]/u, field);
    }
  }
});

test('both languages accept short answers with no website, credentials, deck or referrer', () => {
  assert.deepEqual(steps.flat().sort(), Object.keys(emptyAnswers).sort());
  for (const locale of ['en', 'ja']) {
    assert.deepEqual(Object.keys(questions[locale]), steps.flat());
    assert.deepEqual(validateAnswers(valid, locale), {});
    assert.deepEqual(validateAnswers({ ...valid, availability: 'no' }, locale), {});
    for (const key of steps.flat()) {
      const q = questions[locale][key];
      const blank = validateAnswers({ ...valid, [key]: '   ' }, locale);
      assert.equal(!!blank[key], !q.optional);
      assert.ok(validateAnswers({ ...valid, [key]: 'a'.repeat(q.maxLength + 1) }, locale)[key]);
      assert.ok(validateAnswers({ ...valid, [key]: [] }, locale)[key]);
      for (const option of q.options ?? []) {
        assert.deepEqual(validateAnswers({ ...valid, [key]: option.value }, locale), {});
      }
    }
  }
});

test('missing answers, forged choices and invalid Unicode return localized field errors', () => {
  assert.equal(Object.keys(validateAnswers(null, 'en')).length, 10);
  const errors = validateAnswers({
    ...valid, stage: 'invalid', availability: 'YES', name: 'Some\0name', role: 'CEO\nCC',
    progress: 'test\ud800', deck: null,
  }, 'ja');
  assert.deepEqual(Object.keys(errors), ['name', 'role', 'stage', 'progress', 'deck', 'availability']);
  assert.match(errors.name, /入力/);
  assert.match(errors.availability, /選/);
  assert.deepEqual(validateAnswers({ ...valid, pitch: '🧫' }, 'ja'), {});
});

test('invalid email or non-web link returns a field error', () => {
  for (const email of ['a.b', '@a.net', 'a@@b.net', 'a@127.0.0.1', 'a@b', 'a@-b.net', 'a@b.net\nbcc:c@d.org', 'a..b@c.com']) {
    assert.ok(validateAnswers({ ...valid, email }, 'en').email, email);
  }
  for (const deck of ['ftp://example.org', 'javascript:alert(1)', 'example', '127.0.0.1', 'lab.local', 'https://example..org',
    'https://example.org@bad.example', 'https://user:pass@example.org', '//example.org', 'a b.com']) {
    assert.ok(validateAnswers({ ...valid, deck }, 'en').deck, deck);
  }
});

test('trim text, add HTTPS to bare links, preserve sharing parameters and discard unknown keys', () => {
  const input = {
    ...valid, role: ' Founder ', deck: ' Example.org/pitch?share=123#slide ',
    profile: 'https://example.com/about', website: '研究.jp', other: 'ignored',
  };
  assert.deepEqual(validateAnswers(input, 'en'), {});
  assert.deepEqual(normalizeAnswers(input), {
    ...emptyAnswers, ...valid, deck: 'https://example.org/pitch?share=123#slide',
    profile: input.profile, website: new URL('https://研究.jp').href,
  });
});

test('attribution contains only recognized campaign tags and a web origin', () => {
  assert.deepEqual(normalizeAttribution({
    utm_source: ' partner ', utm_medium: '創業者', utm_campaign: 'x'.repeat(129),
    utm_term: 'name@example.com', referrer: 'https://events.example/some_path?private=1#notes',
    other: 'anything', utm_content: {},
  }), { utm_source: 'partner', utm_medium: '創業者', referrer: 'https://events.example' });
  assert.deepEqual(normalizeAttribution({ referrer: 'file:///path' }), {});
  assert.deepEqual(readAttribution(), {});
});
