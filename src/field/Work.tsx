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
  const alert = template?.fields.some((f, i) => outside(f, answers[i] || '') || answers[i] === 'غير مطابق');
  const cancel = () => {
    if (!busy && window.confirm('تجاهل البيانات والعودة؟')) close();
  };
  return (
    <Sheet title={task?.name || 'توثيق عمل'} onClose={cancel}>
      <form
        className="mdn"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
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
            return fail('أكمل الحقول المطلوبة');
          const day = draft.day || dateKey();
          wait(true);
          fail('');
          try {
            await record(id, task ? identity.owner + '_' + task.id + '_' + day : '', identity.owner, {
              ...identity,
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
            wait(false);
            fail('تعذر الحفظ. تحقق من الاتصال وأن المهمة لم تُنجز مسبقًا.');
          }
        }}
      >
        {!task && (
          <>
            {actions.length > 0 && (
              <div className="chips">
                {actions.map((a) => (
                  <button type="button" key={a} aria-pressed={a === kind} onClick={() => select(a)}>
                    {a}
                  </button>
                ))}
              </div>
            )}
            <label>
              نوع العمل
              <input value={kind} onChange={(e) => select(e.target.value)} placeholder="عمل ميداني" />
            </label>
            {!!templates.length && (
              <label>
                النموذج
                <select
                  value={template?.id || ''}
                  onChange={(e) => {
                    choose(templates.find((t) => t.id === e.target.value));
                    fill([]);
                  }}
                >
                  <option value="">بدون نموذج</option>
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
            الموقع
            <input
              list="places"
              name="location"
              defaultValue={copy?.location || last}
              placeholder="المبنى / القسم"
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
          {template ? 'ملاحظات إضافية' : 'ماذا أنجزت؟'}
          <textarea
            name="detail"
            maxLength={3000}
            defaultValue={copy?.detail}
            required={!template}
            rows={3}
          />
        </label>
        {alert && <p role="alert">توجد نتيجة تحتاج مراجعة. تأكد من الحالة قبل الحفظ.</p>}
        <label>
          النتيجة
          <select key={String(alert)} name="status" defaultValue={alert ? 'يحتاج متابعة' : 'مكتمل'}>
            {(task ? ['مكتمل', 'يحتاج متابعة'] : ['مكتمل', 'يحتاج متابعة', 'قيد التنفيذ']).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'بانتظار تأكيد الحفظ…' : task ? 'حفظ وإنهاء المهمة' : 'حفظ العمل'}
        </button>
      </form>
    </Sheet>
  );
}
