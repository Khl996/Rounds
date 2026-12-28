import { t as translate } from '../language';
import { useState } from 'react';
import { Plus, ArrowUp, Trash2 } from 'lucide-react';
import { Sheet } from '../components/ui/Sheet';
import { useUsers } from '../hooks/useUsers';
import { save, update } from './data';
import { code, outside, type Field, type Job, type Task, type Template, dateKey } from './model';

const empty = (): Field => ({
  name: '',
  type: 'نص',
  min: '',
  max: '',
  options: '',
  unit: '',
  required: true,
});
export function Answer({ f, value, onChange }: { f: Field; value: string; onChange: (s: string) => void }) {
  const options =
    f.type === 'مطابقة'
      ? ['مطابق', 'غير مطابق', 'لا ينطبق']
      : f.type === 'نعم أو لا'
        ? ['نعم', 'لا']
        : f.options
            .split(/[,،]/)
            .map((v) => v.trim())
            .filter(Boolean);
  const props = {
    required: f.required,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };
  if (f.type === 'قسم') return <h3>{f.name}</h3>;
  return (
    <label>
      {f.name} {f.unit} {!f.required && ` (${translate('اختياري')})`}
      {['مطابقة', 'اختيار', 'نعم أو لا'].includes(f.type) ? (
        <select {...props}>
          <option value="">{translate('اختر')}</option>
          {options.map((o) => (
            <option key={o} value={o}>{translate(o)}</option>
          ))}
        </select>
      ) : f.type === 'ملاحظة' ? (
        <textarea {...props} />
      ) : f.type === 'متعدد' ? (
        <div>
          {options.map((o) => (
            <label className="check" key={o}>
              <input
                type="checkbox"
                checked={value.split('، ').includes(o)}
                onChange={(e) =>
                  onChange(
                    options
                      .filter((x) => (x === o ? e.target.checked : value.split('، ').includes(x)))
                      .join('، '),
                  )
                }
              />
              {o}
            </label>
          ))}
        </div>
      ) : (
        <input
          {...props}
          step="any"
          type={({ رقم: 'number', تاريخ: 'date', وقت: 'time' } as Record<string, string>)[f.type] || 'text'}
        />
      )}
      {outside(f, value) && (
        <small role="alert">{translate('خارج النطاق المحدد. راجع القراءة وسجّل ملاحظة عند الحاجة.')}</small>
      )}
    </label>
  );
}

export function Setup({
  jobs,
  savedJobIds = [],
  templates,
  tasks,
  locations,
  close,
}: {
  jobs: Job[];
  savedJobIds?: string[];
  templates: (Template & { version?: number })[];
  tasks: Task[];
  locations: string[];
  close: () => void;
}) {
  const { users } = useUsers();
  const [tab, change] = useState(0),
    [id, select] = useState(''),
    [name, title] = useState(''),
    [actions, action] = useState(''),
    [job, target] = useState(''),
    [fields, set] = useState<Field[]>([]),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [preview, show] = useState(false);
  const rows = [tasks, templates, jobs][tab];
  const group = ['tasks', 'formTemplates', 'jobTitles'][tab];
  const current = tasks.find((t) => t.id === id);
  const currentTemplate = templates.find((t) => t.id === id);
  function edit(r?: Job | Task | Template, copy = false) {
    select(copy ? 'new' : r?.id || 'new');
    title((r?.name || '') + (copy ? ' — نسخة' : ''));
    action(r && 'actions' in r ? r.actions.join('، ') : '');
    target(r && 'target' in r ? r.target : r && 'job' in r ? r.job : '');
    set(r && 'fields' in r ? r.fields : [empty()]);
    show(false);
    fail('');
  }
  const patch = (i: number, v: Partial<Field>) => set(fields.map((f, j) => (i === j ? { ...f, ...v } : f)));
  const write = async (data: object, key: string, isNew = true) => {
    wait(true);
    fail('');
    try {
      if (isNew) await save(group, key, data);
      else await update(group, key, data);
      select('');
    } catch {
      fail(translate('تعذّر الحفظ. تحقق من الاتصال والصلاحية.'));
    } finally {
      wait(false);
    }
  };
  const jobOptions = jobs
    .filter((j) => j.active)
    .map((j) => (
      <option key={j.id} value={tab === 0 ? 'job:' + j.id : j.id}>
        {translate(j.name)}
      </option>
    ));
  return (
    <Sheet
      title={id ? translate('تفاصيل الإعداد') : translate('إعداد العمل')}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="mdn">
        {!id ? (
          <>
            <div className="tabs">
              {['المهام', 'النماذج', 'المسميات'].map((v, i) => (
                <button key={i} aria-pressed={i === tab} onClick={() => change(i)}>
                  {translate(v)}
                </button>
              ))}
            </div>
            <button className="primary" onClick={() => edit()}>
              <Plus /> {translate(['مهمة جديدة', 'نموذج جديد', 'مسمى جديد'][tab])}
            </button>
            {rows.map((r) => (
              <div className="line" key={r.id}>
                <button disabled={busy} onClick={() => edit(r)}>
                  {translate(r.name)}
                  {tab === 1 && (r as Template & { version?: number }).version
                    ? ` (v${(r as Template & { version?: number }).version})`
                    : ''}
                </button>
                {tab === 1 && <button onClick={() => edit(r, true)}>{translate('نسخ')}</button>}
                <button
                  disabled={busy}
                  onClick={() => {
                    const isBasePreset = tab === 2 && /^base\d+$/.test(r.id) && !savedJobIds.includes(r.id);
                    const { id: _ignore, ...rest } = r as Job & Task & Template;
                    void write({ ...rest, active: !r.active }, r.id, isBasePreset);
                  }}
                >
                  {r.active ? translate('تعطيل') : translate('تفعيل')}
                </button>
              </div>
            ))}
          </>
        ) : (
          <form
            key={id}
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || busy) return;
              if (
                tab === 1 &&
                (!fields.some((f) => f.type !== 'قسم') ||
                  fields.some((f) => !f.name.trim() || (f.min && f.max && +f.min > +f.max)))
              )
                return fail(translate('راجع الحقول والحدود المحددة'));
              const d = new FormData(e.currentTarget);
              const value =
                tab === 2
                  ? {
                      actions: actions
                        .split(/[,،]/)
                        .map((s) => s.trim())
                        .filter(Boolean),
                    }
                  : tab === 1
                    ? { job, fields, version: id === 'new' ? 1 : (currentTemplate?.version ?? 1) + 1 }
                    : {
                        target: job,
                        start: d.get('start'),
                        frequency: d.get('frequency'),
                        location: d.get('location'),
                        template: templates.find((t) => t.id === d.get('template')) || null,
                      };
              const isNew = id === 'new' || (tab === 2 && /^base\d+$/.test(id) && !savedJobIds.includes(id));
              void write(
                { ...value, name: name.trim(), active: true },
                id === 'new' ? code(['TSK', 'FRM', 'JOB'][tab]) : id,
                isNew,
              );
            }}
          >
            <label>
              {translate('الاسم')}
              <input required value={name} onChange={(e) => title(e.target.value)} />
            </label>
            {tab === 2 ? (
              <label>
                {translate('الأعمال السريعة، افصل بينها بفاصلة')}
                <textarea value={actions} onChange={(e) => action(e.target.value)} />
              </label>
            ) : (
              <label>
                {translate('التخصيص')}
                <select required={!tab} value={job} onChange={(e) => target(e.target.value)}>
                  <option value="">{tab ? translate('جميع المسميات') : translate('اختر موظفًا أو مسمى')}</option>
                  {!tab &&
                    users
                      .filter((u) => u.active)
                      .map((u) => (
                        <option value={u.id} key={u.id}>
                          {u.fullName}
                        </option>
                      ))}
                  {jobOptions}
                </select>
              </label>
            )}
            {tab === 0 && (
              <>
                <label>
                  {translate('الموقع')}
                  <select name="location" defaultValue={current?.location}>
                    <option value="">{translate('يحدده الموظف')}</option>
                    {locations.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {translate('تاريخ الاستحقاق')}
                  <input name="start" type="date" required defaultValue={current?.start || dateKey()} />
                </label>
                <label>
                  {translate('التكرار')}
                  <select name="frequency" defaultValue={current?.frequency}>
                    {['مرة واحدة', 'يوميًا', 'أسبوعيًا', 'شهريًا'].map((f) => (
                      <option key={f} value={f}>{translate(f)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {translate('النموذج')}
                  <select name="template" defaultValue={current?.template?.id}>
                    <option value="">{translate('بدون نموذج')}</option>
                    {templates
                      .filter((t) => t.active)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
            {tab === 1 && (
              <>
                {fields.map((f, i) =>
                  preview ? (
                    <Answer key={i} f={{ ...f, required: false }} value="" onChange={() => {}} />
                  ) : (
                    <section key={i}>
                      <div className="line">
                        <input
                          aria-label={translate('اسم الحقل')}
                          placeholder={translate('اسم الحقل')}
                          required
                          value={f.name}
                          onChange={(e) => patch(i, { name: e.target.value })}
                        />
                        <button
                          type="button"
                          aria-label={translate('تحريك لأعلى')}
                          disabled={!i}
                          onClick={() => {
                            const a = fields.slice();
                            a.splice(i - 1, 0, ...a.splice(i, 1));
                            set(a);
                          }}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          type="button"
                          aria-label={translate('حذف الحقل')}
                          onClick={() => set(fields.filter((_, j) => j !== i))}
                        >
                          <Trash2 />
                        </button>
                      </div>
                      <select
                        aria-label={translate('نوع الحقل')}
                        value={f.type}
                        onChange={(e) => patch(i, { ...empty(), name: f.name, type: e.target.value })}
                      >
                        {[
                          'نص',
                          'ملاحظة',
                          'رقم',
                          'تاريخ',
                          'وقت',
                          'مطابقة',
                          'نعم أو لا',
                          'اختيار',
                          'متعدد',
                          'قسم',
                        ].map((v) => (
                          <option key={v} value={v}>{translate(v)}</option>
                        ))}
                      </select>
                      {f.type === 'رقم' && (
                        <div className="line">
                          {(['unit', 'min', 'max'] as const).map((k, j) => (
                            <input
                              key={k}
                              type={j ? 'number' : 'text'}
                              step="any"
                              placeholder={translate(['الوحدة', 'الأدنى', 'الأعلى'][j])}
                              value={f[k]}
                              onChange={(e) => patch(i, { [k]: e.target.value })}
                            />
                          ))}
                        </div>
                      )}
                      {['متعدد', 'اختيار'].includes(f.type) && (
                        <input
                          required
                          placeholder={translate('الخيارات مفصولة بفاصلة')}
                          value={f.options}
                          onChange={(e) => patch(i, { options: e.target.value })}
                        />
                      )}
                      {f.type !== 'قسم' && (
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={f.required}
                            onChange={(e) => patch(i, { required: e.target.checked })}
                          />
                          {translate('مطلوب')}
                        </label>
                      )}
                    </section>
                  ),
                )}
                <div className="line">
                  <button
                    type="button"
                    onClick={() => {
                      show(false);
                      set([...fields, empty()]);
                    }}
                  >
                    {translate('إضافة حقل')}
                  </button>
                  <button type="button" onClick={() => show(!preview)}>
                    {preview ? translate('تعديل') : translate('معاينة')}
                  </button>
                </div>
              </>
            )}
            <button className="primary" disabled={busy}>
              {translate('حفظ وتفعيل')}
            </button>
            <button type="button" disabled={busy} onClick={() => select('')}>
              {translate('رجوع')}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}
