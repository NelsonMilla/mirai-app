import { useEffect, useRef, useState } from 'react';
import { emptyAnswers, steps, type Answers, type Field } from '@/lib/application';

const KEY = 'mirai.residency.2027-04';
const LIFETIME = 30 * 24 * 60 * 60 * 1000;
const fields = steps.flat();
type Draft = { id: string; answers: Answers; step: number; savedAt: number };
const blank: Draft = { id: '', answers: emptyAnswers, step: 0, savedAt: 0 };

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // randomUUID is restricted to secure contexts, including localhost but excluding LAN previews.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(bytes, (b, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + b.toString(16).padStart(2, '0')).join('');
}

// Treat browser storage as untrusted. Keep unfinished answers verbatim, including spaces.
function readDraft(): Draft {
  const raw = localStorage.getItem(KEY);
  if (!raw) return blank;
  let parsed: Draft | undefined;
  try { parsed = JSON.parse(raw); } catch { /* malformed, start over */ }
  if (parsed && Number.isInteger(parsed.step) && parsed.step >= 0 && parsed.step <= steps.length &&
      typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt < LIFETIME &&
      fields.every(field => typeof parsed.answers?.[field] === 'string')) {
    const { answers, id, step, savedAt } = parsed;
    const valid = typeof id === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id);
    const clean = {
      id: valid ? id : newId(), step, savedAt,
      answers: Object.fromEntries(fields.map(key => [key, answers[key]])) as Answers,
    };
    if (!valid) localStorage.setItem(KEY, JSON.stringify(clean));
    return clean;
  }
  localStorage.removeItem(KEY);
  return blank;
}

export function useDraft() {
  const [draft, setDraft] = useState(blank);
  const [storage, setStorage] = useState<'loading' | 'available' | 'unavailable'>('loading');
  const [synced, setSynced] = useState(false);
  const current = useRef(blank);
  const localOnly = useRef(false);

  function display(next: Draft, otherTab = false) {
    current.current = next;
    setDraft(next);
    setSynced(otherTab);
  }

  useEffect(() => {
    try {
      display(readDraft());
      setStorage('available');
    } catch { setStorage('unavailable'); }
    function sync(event: StorageEvent) {
      if (localOnly.current || (event.key !== KEY && event.key !== null)) return;
      try {
        const saved = readDraft();
        // Another tab can edit answers without taking over this tab's navigation.
        display(saved.id ? { ...saved, step: current.current.step } : blank, true);
      } catch { setStorage('unavailable'); }
    }
    function restore(e: PageTransitionEvent) {
      // A page returning from the browser's back/forward cache might predate a submission.
      if (e.persisted && !localOnly.current) {
        try { display(readDraft()); } catch { setStorage('unavailable'); }
      }
    }
    window.addEventListener('storage', sync);
    window.addEventListener('pageshow', restore);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('pageshow', restore);
    };
  }, []);

  function save(changes: { field?: Field; value?: string; step?: number; revision?: boolean }) {
    let source = current.current;
    try {
      // Merge into the latest answers even before a pending storage event arrives.
      if (!localOnly.current) {
        const saved = readDraft();
        // Keep the in-memory copy if the browser evicted the key mid-session.
        if (saved.id) source = saved;
      }
    } catch { setStorage('unavailable'); }
    const next: Draft = {
      id: changes.revision || !source.id ? newId() : source.id,
      answers: changes.field ? { ...source.answers, [changes.field]: changes.value } : source.answers,
      savedAt: Date.now(),
      step: changes.step ?? current.current.step,
    };
    display(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      localOnly.current = false;
      setStorage('available');
    } catch {
      localOnly.current = true;
      setStorage('unavailable');
    }
    return next;
  }

  function clear(submitted?: Draft) {
    try {
      const saved = readDraft();
      // A delayed server response must never delete newer work in another tab.
      if (!submitted || (saved.id === submitted.id && fields.every(f => saved.answers[f] === submitted.answers[f]))) {
        localStorage.removeItem(KEY);
      }
    } catch { setStorage('unavailable'); }
    localOnly.current = false;
    display(blank);
  }

  return {
    draft, storage, synced,
    hasAnswers: fields.some(field => draft.answers[field] !== ''),
    update: (field: Field, value: string) => save({ field, value }),
    navigate: (step: number) => save({ step }),
    revise: () => save({ revision: true }),
    clear,
  };
}
