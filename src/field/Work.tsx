import { t as tr, english } from '../language';
import { enabled, Picker, upload, type Picked } from './Photos';
import { useState } from 'react';
import { Sheet } from '../components/ui/Sheet';
import { Answer } from './Setup';
import { code, dateKey, outside, type Template, type Task, type Entry } from './model';
import { record } from './data';

export type Identity = { author: string; number: string; owner: string; job: string };
export type Draft = { task?: Task; day?: string; template?: Template; copy?: Entry };
export function Work({
  draft,
  templates,
  identity,
  places,
  actions,
  close,
  last,
}: {
  draft: Draft;
  templates: Template[];
  identity: Identity;
  places: string[];
  actions: string[];
  close: (saved?: boolean) => void;
  last?: string;
}) {
  const { task, copy } = draft;
  const [id] = useState(() => code('WRK'));
  const [template, choose] = useState(draft.template || task?.template || undefined);
  const [answers, fill] = useState<string[]>([]),
    [kind, select] = useState(task?.name || copy?.kind || '');
  const [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const [photos, change] = useState<Picked[]>([]);
  const [preparing, processing] = useState(false);
  const [progress, track] = useState(0);
  const alert = template?.fields.some((f, i) => outside(f, answers[i] || '') || answers[i] === 'غير مطابق');
  const cancel = () => {
    if (!busy && !preparing && window.confirm(tr('تجاهل البيانات والعودة؟'))) close();
  };
  return (
    <Sheet title={task?.name || tr('توثيق عمل')} onClose={cancel}>
      <form
        inert={busy}
        className="mdn"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || preparing) return;
          const data = new FormData(e.currentTarget);
          const detail = [
            data.get('detail')?.toString().trim(),
            ...(template?.fields.map((f, i) =>
              answers[i] ? f.name + ' — ' + answers[i] + ' ' + f.unit : '',
            ) || []),
          ]
            .filter(Boolean)
            .join('\n');
          if (
            !detail ||
            template?.fields.some((f, i) => f.type !== 'قسم' && f.required && !answers[i]?.trim())
          )
            return fail(tr('أكمل الحقول المطلوبة'));
          if (!navigator.onLine)
            return fail(
              english
                ? 'Reconnect to save. Your data is still here.'
                : 'أعد الاتصال للحفظ. بياناتك باقية في النموذج.',
            );
          const day = draft.day || dateKey();
          wait(true);
          fail('');
          try {
            const refs = await upload(id, photos, track);
            await record(id, task ? identity.owner + '_' + task.id + '_' + day : '', identity.owner, {
              ...identity,
              photos: refs,
              task: task?.id || '',
              day,
              kind: kind.trim() || template?.name || 'عمل ميداني',
              location: task?.location || data.get('location') || '',
              detail,
              status: data.get('status'),
              template: template || null,
              answers: template?.fields.map((_, i) => answers[i] || '') || [],
            });
            close(true);
          } catch {
            track(0);
            wait(false);
            fail(tr('تعذر الحفظ. تحقق من الاتصال وأن المهمة لم تُنجز مسبقًا.'));
          }
        }}
      >
        {!task && (
          <>
            {actions.length > 0 && (
              <div className="chips">
                {actions.map((a) => (
                  <button type="button" key={a} aria-pressed={a === kind} onClick={() => select(a)}>
                    {tr(a)}
                  </button>
                ))}
              </div>
            )}
            <label>
              {tr('نوع العمل')}
              <input
                value={english && actions.includes(kind) ? tr(kind) : kind}
                onChange={(e) => select(e.target.value)}
                placeholder={tr('عمل ميداني')}
              />
            </label>
            {!!templates.length && (
              <label>
                {tr('النموذج')}
                <select
                  value={template?.id || ''}
                  onChange={(e) => {
                    choose(templates.find((t) => t.id === e.target.value));
                    fill([]);
                  }}
                >
                  <option value="">{tr('بدون نموذج')}</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {task?.location ? (
          <p>{task.location}</p>
        ) : (
          <label>
            {tr('الموقع')}
            <input
              list="places"
              name="location"
              defaultValue={copy?.location || last}
              placeholder={tr('المبنى / القسم')}
            />
            <datalist id="places">
              {places.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </datalist>
          </label>
        )}
        {template && (
          <section>
            <h3>{template.name}</h3>
            {template.fields.map((f, i) => (
              <Answer
                key={i}
                f={f}
                value={answers[i] || ''}
                onChange={(v) => {
                  const a = answers.slice();
                  a[i] = v;
                  fill(a);
                }}
              />
            ))}
          </section>
        )}
        <label>
          {template ? tr('ملاحظات إضافية') : tr('ماذا أنجزت؟')}
          <textarea
            name="detail"
            maxLength={3000}
            defaultValue={copy?.detail}
            required={!template}
            rows={3}
          />
        </label>
        {alert && <p role="alert">{tr('توجد نتيجة تحتاج مراجعة. تأكد من الحالة قبل الحفظ.')}</p>}
        <label>
          {tr('النتيجة')}
          <select key={String(alert)} name="status" defaultValue={alert ? 'يحتاج متابعة' : 'مكتمل'}>
            {(task ? ['مكتمل', 'يحتاج متابعة'] : ['مكتمل', 'يحتاج متابعة', 'قيد التنفيذ']).map((s) => (
              <option key={s} value={s}>
                {tr(s)}
              </option>
            ))}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        {enabled && (
          <Picker photos={photos} change={change} busy={busy || preparing} processing={processing} />
        )}
        {busy && photos.length > 0 && <progress max={100} value={progress} />}
        <button className="primary" disabled={busy || preparing}>
          {busy ? tr('بانتظار تأكيد الحفظ…') : task ? tr('حفظ وإنهاء المهمة') : tr('حفظ العمل')}
        </button>
      </form>
    </Sheet>
  );
}
