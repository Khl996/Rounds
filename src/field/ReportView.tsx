import { t as tr, english } from '../language';
import { Gallery } from './Photos';
import { createPortal } from 'react-dom';
import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { useBackClose } from '../hooks/useBackClose';
import { save } from './data';
import { clock, code, dateKey, type Report, type Review, type Line } from './model';
import type { Identity } from './Work';
export function ReportView({
  report,
  review,
  lines,
  start,
  end,
  me,
  admin,
  aggregate,
  previous,
  close,
  revise,
}: {
  report?: Report;
  review?: Review;
  lines: Line[];
  start: string;
  end: string;
  me: Identity;
  admin: boolean;
  aggregate: boolean;
  previous?: Report;
  close: (saved?: boolean) => void;
  revise: () => void;
}) {
  const [id] = useState(() => code('RPT'));
  const [note, set] = useState(previous?.note || ''),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const [items, change] = useState(report?.lines || previous?.lines || lines);
  const [dirty, mark] = useState(false);
  const [editing, edit] = useState(-1);
  const owner = report || me;
  const editable = !report && !aggregate;
  const cancel = () => {
    if (!busy && ((!note && !dirty) || confirm(tr('إغلاق دون حفظ؟')))) close();
  };
  useBackClose(true, cancel);
  const send = async (result: string) => {
    if (busy) return;
    if (result === 'معاد للتعديل' && !note.trim()) return fail(tr('اكتب سبب الإعادة'));
    wait(true);
    try {
      if (report)
        await save('reviews', report.id, {
          author: me.author,
          reviewer: me.owner,
          owner: report.owner,
          result,
          note,
        });
      else
        await save('reports', id, {
          ...me,
          lines: items,
          start,
          end,
          ack: true,
          note,
          previous: previous?.id || '',
        });
      close(true);
    } catch {
      wait(false);
      fail(tr('تعذر الإرسال. تحقق من الاتصال وحالة التقرير.'));
    }
  };
  return createPortal(
    <div className="paper-wrap" dir={english ? 'ltr' : 'rtl'}>
      <div className="mdn">
        <div className="line no-print">
          <button aria-label={tr('إغلاق')} disabled={busy} onClick={cancel}>
            <X />
          </button>
          <button onClick={() => window.print()}>
            <Printer /> {tr('طباعة / PDF')}
          </button>
        </div>
        <article className="paper" dir="rtl" lang="ar">
          <header>
            مستشفى إرادة والصحة النفسية بالقريات
            <br />
            إدارة التشغيل والصيانة
          </header>
          <h1>{aggregate ? 'تقرير إنجاز الأعمال' : 'تقرير الأعمال الميدانية'}</h1>
          <p>
            <bdi dir="ltr">{start}</bdi>
            {start !== end && (
              <>
                {' '}
                — <bdi dir="ltr">{end}</bdi>
              </>
            )}
          </p>
          {!aggregate && (
            <>
              <p>
                {owner.author} · {owner.job} · {owner.number}
              </p>
              <bdi dir="ltr">{report?.id || 'مسودة غير موقّعة'}</bdi>
            </>
          )}
          {(report?.previous || previous) && (
            <p>
              تعديل على <bdi dir="ltr">{report?.previous || previous?.id}</bdi>
            </p>
          )}
          <table>
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>العمل والموقع</th>
                <th>التفاصيل</th>
                <th>النتيجة</th>
              </tr>
            </thead>
            <tbody>
              {items.map((l, i) => (
                <tr key={l.id}>
                  <td>
                    <bdi dir="ltr">{l.day}</bdi>
                    {aggregate && <p>{l.author}</p>}
                  </td>
                  <td>
                    {l.kind}
                    <br />
                    {l.location}
                    <Gallery entry={l.id} photos={l.photos} />
                  </td>
                  <td>
                    {editable ? (
                      <>
                        {editing !== i ? (
                          <button
                            className="no-print"
                            style={{
                              fontSize: 'inherit',
                              color: 'inherit',
                              fontWeight: 400,
                              textAlign: 'start',
                              whiteSpace: 'pre-wrap',
                            }}
                            onClick={() => {
                              mark(true);
                              edit(i);
                            }}
                          >
                            {l.detail}
                          </button>
                        ) : (
                          <textarea
                            autoFocus
                            onBlur={() => edit(-1)}
                            aria-label={tr('تفاصيل العمل')}
                            className="no-print"
                            value={l.detail}
                            onChange={(e) =>
                              change(items.map((x, k) => (k === i ? { ...x, detail: e.target.value } : x)))
                            }
                          />
                        )}
                        <span className="print-detail">{l.detail}</span>
                      </>
                    ) : (
                      l.detail
                    )}
                  </td>
                  <td>{l.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report && (
            <>
              <p>{report.note}</p>
              <footer>
                إقرار الموظف بصحة التقرير · {report.author} ·{' '}
                <bdi dir="ltr">{dateKey(report.created.toDate())}</bdi> {clock(report.created)}
              </footer>
            </>
          )}
          {editable && <p className="print-detail">{note}</p>}
          {review && (
            <footer>
              {review.result} · {review.author} · <bdi dir="ltr">{dateKey(review.created.toDate())}</bdi>{' '}
              {clock(review.created)}
              <p>{review.note}</p>
            </footer>
          )}
          <small>
            تاريخ الاستخراج <bdi dir="ltr">{dateKey()}</bdi>
          </small>
        </article>
        {!aggregate && !review && (editable || (admin && report?.owner !== me.owner)) && (
          <form
            className="no-print"
            onSubmit={(e) => {
              e.preventDefault();
              void send('معتمد');
            }}
          >
            <label>
              {editable ? tr('ملخص التقرير') : tr('ملاحظة المراجعة')}
              <textarea value={note} onChange={(e) => set(e.target.value)} />
            </label>
            {editable && (
              <label className="check">
                <input type="checkbox" required />
                {tr('أقر بصحة البيانات وأوقّع باسمي')} {me.author}
              </label>
            )}
            <button
              className="primary"
              disabled={busy || !items.length || items.some((l) => !l.detail.trim())}
            >
              {busy ? tr('جارٍ الإرسال…') : editable ? tr('توقيع وإرسال') : tr('اعتماد التقرير')}
            </button>
            {report && (
              <button type="button" disabled={busy} onClick={() => send('معاد للتعديل')}>
                {tr('إعادة للتعديل')}
              </button>
            )}
            {error && <p role="alert">{error}</p>}
          </form>
        )}
        {review?.result === 'معاد للتعديل' && report?.owner === me.owner && (
          <button className="primary no-print" onClick={revise}>
            {tr('إعداد نسخة مصححة')}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
