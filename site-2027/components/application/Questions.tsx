import { questions, steps, type Answers, type Errors, type Field, type Locale } from '@/lib/application';
import s from './Application.module.css';

const autocomplete: Partial<Record<Field, string>> = {
  name: 'name', email: 'email', role: 'organization-title', company: 'organization',
};

type Props = {
  locale: Locale;
  answers: Answers;
  step: number;
  errors: Errors;
  update: (field: Field, value: string) => void;
};

export function Questions({ locale, answers, step, errors, update }: Props) {
  const ja = locale === 'ja';
  return (
    <div className={s.fields}>
      {steps[step].map(field => {
        const { label, type, optional, hint, placeholder, options, maxLength } = questions[locale][field];
        const value = answers[field];
        const error = errors[field];
        const describedBy = [hint && field + '-hint', error && field + '-error'].filter(Boolean).join(' ');
        const props = {
          id: field, name: field, value, required: !optional,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': describedBy || undefined,
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
            update(field, event.target.value),
        };
        const warning = error && <p className={s.error} id={field + '-error'}>{error}</p>;
        if (type === 'radio') return (
          <fieldset key={field} className={s.field}>
            <legend>{label}</legend>
            <div className={s.choices}>
              {options?.map((option, i) => (
                <label key={option.value}>
                  <input {...props} type="radio" value={option.value} id={i ? field + i : field} checked={value === option.value} />
                  {option.label}
                </label>
              ))}
            </div>
            {warning}
          </fieldset>
        );
        return (
          <div key={field} className={s.field}>
            <label htmlFor={field}>
              {label}
              {optional && <span className={s.optional}> {ja ? '任意' : 'Optional'}</span>}
            </label>
            {hint && <p className={s.hint} id={field + '-hint'}>{hint}</p>}
            {type === 'select' ? (
              <select {...props}>
                <option value="">{ja ? '選択してください' : 'Select a stage'}</option>
                {options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            ) : type === 'textarea' ? (
              <>
                {/* No hard cut when pasting from a draft. The shared validator enforces the limit. */}
                <textarea {...props} placeholder={placeholder} rows={4} aria-describedby={`${describedBy} ${field}-count`.trim()} />
                <span id={field + '-count'} data-over={value.length > maxLength} className={s.count}>
                  {value.length} / {maxLength}
                </span>
              </>
            ) : (
              <input {...props} type={type} autoComplete={autocomplete[field] || 'off'}
                autoCapitalize={type === 'url' || type === 'email' ? 'none' : undefined}
                placeholder={placeholder} />
            )}
            {warning}
          </div>
        );
      })}
    </div>
  );
}

function answer(locale: Locale, field: Field, value: string) {
  const { options } = questions[locale][field];
  return options?.find(item => item.value === value)?.label ?? value.trim();
}

export function Review({ locale, answers, sections, edit }: Pick<Props, 'locale' | 'answers'> & {
  sections: string[]; edit: (step: number) => void;
}) {
  const ja = locale === 'ja';
  return steps.map((fields, i) => (
    <section key={i} className={s.review}>
      <div>
        <h3>{sections[i]}</h3>
        <button id={'edit-' + i} type="button" className={s.link} onClick={() => edit(i)}>
          {ja ? '編集' : 'Edit'}<span className="sr-only"> {sections[i]}</span>
        </button>
      </div>
      <dl>
        {fields.map(field => {
          const value = answer(locale, field, answers[field]);
          const question = questions[locale][field];
          if (!value && question.optional) return null;
          return (
            <div key={field}>
              <dt>{question.label}</dt>
              <dd>{value || <em>{ja ? '未入力' : 'Still needed'}</em>}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  ));
}

export function downloadAnswers(locale: Locale, answers: Answers) {
  const lines = steps.flat().map(field => {
    const { label, optional, hint, options } = questions[locale][field];
    const title = optional ? label + (locale === 'ja' ? '（任意）' : ' (optional)') : label;
    const prompt = [title, hint, options?.map(option => option.label).join(' / ')].filter(Boolean).join('\n');
    return prompt + '\n' + answer(locale, field, answers[field]);
  });
  const file = new Blob([lines.join('\n\n')], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = 'mirai-april-2027.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
