import { t as tr, english } from '../language';
import { Gallery } from './Photos';
import { useState, useEffect } from 'react';
import {
  Plus,
  ClipboardList,
  ArrowLeft,
  CheckCircle2,
  SlidersHorizontal,
  FilePenLine,
  ClipboardCheck,
  ChevronLeft,
  RotateCcw,
} from 'lucide-react';
import type { AppUser, LocationItem, Round, Observation } from '../types';
import { getRoundCode } from '../utils/roundCode';
import { useToast } from '../components/ui/Toast';
import { useRows, jobsWithDefaults, fetchWorkLogsInRange } from './data';
import {
  dateKey,
  reportDay,
  pendingDates,
  shift,
  due,
  clock,
  type Report,
  type Review,
  type Job,
  type Task,
  type Template,
  type Entry,
  type Line,
} from './model';
import { Work, type Draft } from './Work';
import { Setup } from './Setup';
import { ReportView } from './ReportView';
import './field.css';

type Props = {
  user: AppUser;
  admin: boolean;
  reports: boolean;
  locations: LocationItem[];
  rounds: Round[];
  observations: Observation[];
  openReports: () => void;
  openRound: () => void;
  openObservations: () => void;
  active: boolean;
  blocked: boolean;
};
export function Desk({
  user,
  admin,
  reports,
  locations,
  rounds,
  observations,
  openReports,
  openRound,
  openObservations,
  active,
  blocked,
}: Props) {
  const toast = useToast();
  const [today, tick] = useState(dateKey());
  useEffect(() => {
    const t = setInterval(() => tick(dateKey()), 30000);
    return () => clearInterval(t);
  }, []);
  const [count, more] = useState(100),
    [draft, compose] = useState<Draft>(),
    [setup, configure] = useState(false),
    [view, show] = useState<{ report?: Report; aggregate?: boolean; previous?: Report }>();
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [search, filter] = useState(''),
    [scope, focus] = useState('الكل');
  const owner = admin ? '' : user.id;
  const j = useRows<Job>('jobTitles'),
    f = useRows<Template>('formTemplates'),
    t = useRows<Task>(
      'tasks',
      '',
      0,
      admin ? '' : [user.id, ...(user.jobId ? ['job:' + user.jobId] : [])].join('|'),
    );
  const w = useRows<Entry>('workLogs', owner, count),
    r = useRows<Report>('reports', owner, count),
    v = useRows<Review>('reviews', owner),
    c = useRows<{ id: string; owner: string; entry: string }>('completions', owner);
  const [rangeLines, setRangeLines] = useState<Line[] | null>(null);
  const [loadingRange, setLoadingRange] = useState(false);
  const states = [j, f, t, w, r, v, c].map((x) => x.state);
  const jobs = jobsWithDefaults(j.rows);
  const job = jobs.find((x) => x.id === user.jobId && x.active);
  const me = { owner: user.id, number: user.employeeNo || '', author: user.fullName, job: job?.name || '' };
  const staff = useRows<AppUser>(admin ? 'users' : '');
  const team = admin ? staff.rows.filter((x) => x.active && x.role === 'supervisor') : [];
  const places = [...new Set(locations.map((l) => [l.building, l.name].filter(Boolean).join(' / ')))];
  const templates = f.rows.filter((x) => x.active && (!x.job || x.job === job?.id));
  const logs = w.rows.map((l) => ({ ...l, day: reportDay(l) }));
  const mine = logs.filter((x) => x.owner === user.id);
  const truncated = w.rows.length === count || r.rows.length === count;
  const unavailable = blocked || states.some((s) => s !== 'ready');
  const tasks = t.rows.filter((x) => x.target === user.id || x.target === 'job:' + job?.id);
  const [historyDays, extend] = useState(31);
  const completed = new Set([
    ...c.rows.filter((x) => x.owner === user.id).map((x) => x.id),
    ...mine.map((l) => l.occurrence).filter(Boolean),
  ]);
  const pending = tasks
    .flatMap((task) =>
      pendingDates(task, today, completed, user.id, historyDays).map((day) => ({ task, day })),
    )
    .sort((a, b) => b.day.localeCompare(a.day));
  const olderTasks = tasks.some(
    (task) => task.active && task.frequency !== 'مرة واحدة' && task.start <= shift(today, -historyDays),
  );
  const getDay = (val: Round['startedAt']) => dateKey(val instanceof Date ? val : val.toDate());
  const lines: (Line & { owner: string })[] = [
    ...logs.map(({ id, day, kind, location, detail, status, author, owner, photos }) => ({
      photos: photos || [],
      id,
      day,
      kind,
      location,
      detail,
      status,
      author,
      owner,
    })),
    ...rounds
      .filter((x) => x.completedAt)
      .map((x) => ({
        id: x.id,
        owner: x.supervisorId,
        author: x.supervisorName,
        day: getDay(x.completedAt!),
        kind: 'جولة إشرافية',
        location: getRoundCode(x),
        status: 'مكتمل',
        detail:
          [
            x.summary,
            ...observations
              .filter((o) => o.roundId === x.id)
              .map((o) => o.locationName + ' — ' + o.description),
          ]
            .filter(Boolean)
            .join('\n') || 'جولة دون ملاحظات',
      })),
    ...observations
      .filter((x) => !x.roundId && x.createdAt)
      .map((x) => ({
        id: x.id,
        owner: x.createdBy,
        author: x.createdByName,
        day: getDay(x.createdAt),
        kind: 'ملاحظة',
        location: x.locationName,
        status: x.status === 'open' ? 'يحتاج متابعة' : 'مكتمل',
        detail: x.description,
      })),
  ];
  lines.sort((a, b) => b.day.localeCompare(a.day));
  const first = from || today,
    last = to || today;
  const selected = lines.filter((l) => l.day >= first && l.day <= last);
  const own = selected.filter((l) => l.owner === user.id);
  const match = (...parts: string[]) => parts.join(' ').toLowerCase().includes(search.trim().toLowerCase());
  const status = (id: string) => v.rows.find((x) => x.id === id)?.result || 'مرسل';
  const filtered = logs.filter(
    (l) =>
      (scope === 'الكل' || l.status === scope) &&
      match(l.author, l.kind, l.detail, l.job, l.location, l.id) &&
      (!from || l.day >= from) &&
      (!to || l.day <= to),
  );
  const feed = r.rows.filter(
    (l) =>
      match(l.id, l.author, l.job, status(l.id), ...l.lines.map((x) => x.location)) &&
      (!from || l.end >= from) &&
      (!to || l.start <= to),
  );
  const group = selected.filter((l) =>
    match(l.author, l.location, l.kind, l.detail, l.id, w.rows.find((x) => x.id === l.id)?.job || ''),
  );
  const open = async (aggregate = false) => {
    if (!truncated) {
      setRangeLines(null);
      show({ aggregate });
      return;
    }
    setLoadingRange(true);
    try {
      const fetched = await fetchWorkLogsInRange(first, last, aggregate ? '' : user.id);
      const mappedFetched: (Line & { owner: string })[] = fetched
        .map((l) => ({ ...l, day: reportDay(l) }))
        .filter((l) => l.day >= first && l.day <= last)
        .map(({ id, day, kind, location, detail, status, author, owner, photos }) => ({
          photos: photos || [],
          id,
          day,
          kind,
          location,
          detail,
          status,
          author,
          owner,
        }));
      const nonWork = (aggregate ? selected : own).filter(
        (l) => !fetched.some((x) => x.id === l.id) && !l.id.startsWith('WRK-'),
      );
      const merged = [...mappedFetched, ...nonWork].sort((a, b) => b.day.localeCompare(a.day));
      setRangeLines(
        aggregate
          ? merged.filter((l) => match(l.author, l.location, l.kind, l.detail, l.id))
          : merged,
      );
      show({ aggregate });
    } catch {
      toast(tr('تعذّر تحميل سجلات الفترة المحددة.'));
    } finally {
      setLoadingRange(false);
    }
  };
  return (
    <div className="mdn desk">
      <div className="line">
        <div>
          <small>
            {reports
              ? tr('سجل التقارير')
              : new Intl.DateTimeFormat(english ? 'en-GB' : 'ar-SA-u-ca-gregory', {
                  timeZone: 'Asia/Riyadh',
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                }).format(new Date())}
          </small>
          <h1>{reports ? tr('التقارير') : user.fullName}</h1>
          {!reports && <p>{tr(job?.name || '') || (admin ? tr('الإدارة') : tr('الأعمال الميدانية'))}</p>}
        </div>
        {admin && !reports && (
          <button className="sub" onClick={() => configure(true)}>
            <SlidersHorizontal />
            {tr('إعداد العمل')}
          </button>
        )}
      </div>
      {states.includes('error') ? (
        <p role="alert">{tr('تعذّر تحميل السجلات. تحقق من الصلاحيات والفهارس.')}</p>
      ) : states.includes('loading') ? (
        <p>{tr('جارٍ التحميل…')}</p>
      ) : states.includes('cache') ? (
        <p role="alert">{tr('بانتظار المزامنة مع الخادم')}</p>
      ) : null}
      {blocked && <p role="alert">{tr('لم يكتمل تحميل الجولات والملاحظات')}</p>}
      {truncated && (
        <button className="sub" onClick={() => more(count + 250)}>
          {tr('تحميل المزيد لاستكمال السجل وإتاحة التقارير')}
        </button>
      )}
      {!reports && (
        <>
          <div className="action">
            <button className="primary" onClick={() => (active ? openRound() : compose({}))}>
              {active ? <ClipboardList /> : <Plus />}
              {active ? tr('استكمال الجولة') : tr('توثيق عمل')}
              <ArrowLeft />
            </button>
            <button className="sub" onClick={() => (active ? compose({}) : openRound())}>
              {active ? <Plus /> : <ClipboardCheck />}
              {active ? tr('توثيق عمل') : tr('بدء جولة')}
            </button>
          </div>
          {admin && (
            <div className="metrics">
              <button
                onClick={() => {
                  start('');
                  end('');
                  filter('مرسل');
                  openReports();
                }}
              >
                <strong>{r.rows.filter((x) => status(x.id) === 'مرسل').length}</strong>
                {tr('بانتظار المراجعة')}
              </button>
              <button onClick={openObservations}>
                <strong>{observations.filter((x) => x.status === 'open').length}</strong>
                {tr('ملاحظات مفتوحة')}
              </button>
              <button
                onClick={() => {
                  filter('');
                  start('');
                  end('');
                  focus('يحتاج متابعة');
                  document.getElementById('work-list')?.scrollIntoView();
                }}
              >
                <strong>{w.rows.filter((x) => x.status === 'يحتاج متابعة').length}</strong>
                {tr('تحتاج متابعة')}
              </button>
            </div>
          )}
          {admin && !truncated && team.length > 0 && (
            <section>
              <details>
                <summary className="row">
                  <ClipboardList />
                  <span>
                    {tr('متابعة اليوم')}
                    <small>
                      {
                        team.filter((u) =>
                          r.rows.some((x) => x.owner === u.id && x.start <= today && x.end >= today),
                        ).length
                      }{' '}
                      {english ? 'of' : 'من'} {team.length} رفعوا تقارير تشمل اليوم
                    </small>
                  </span>
                  <ChevronLeft />
                </summary>
                {team.map((u) => {
                  const assigned = t.rows.filter(
                    (x) => due(x, today) && (x.target === u.id || x.target === 'job:' + u.jobId),
                  );
                  const done = assigned.filter((x) => {
                    const key = u.id + '_' + x.id + '_' + today;
                    return c.rows.some((cm) => cm.id === key) || w.rows.some((l) => l.occurrence === key);
                  });
                  const submitted = r.rows.find(
                    (x) => x.owner === u.id && x.start <= today && x.end >= today,
                  );
                  return (
                    <button key={u.id} className="row" onClick={() => filter(u.fullName)}>
                      <span>
                        {u.fullName}
                        <small>
                          {tr('المهام المنجزة')} {done.length} {english ? 'of' : 'من'} {assigned.length}
                        </small>
                      </span>
                      <em>{submitted ? tr(status(submitted.id)) : tr('لم يرسل')}</em>
                    </button>
                  );
                })}
              </details>
            </section>
          )}
          {!truncated && !!pending.length && (
            <section>
              <h2>
                {tr('مهامي')} · {pending.length}
              </h2>
              {pending.map(({ task, day }) => (
                <button className="row" key={task.id + day} onClick={() => compose({ task, day })}>
                  <ClipboardList />
                  <span>
                    {task.name}
                    <small>
                      {task.location}{' '}
                      {day === today ? tr('اليوم') : (english ? 'Overdue · ' : 'متأخرة · ') + day}
                    </small>
                  </span>
                  <ChevronLeft />
                </button>
              ))}
            </section>
          )}
          {olderTasks && !truncated && (
            <button className="sub" onClick={() => extend(historyDays + 31)}>
              {english ? 'Check earlier tasks' : 'عرض المهام الأقدم'}
            </button>
          )}
          {!!templates.length && (
            <div className="chips">
              {templates.map((x) => (
                <button key={x.id} onClick={() => compose({ template: x })}>
                  <ClipboardList />
                  {x.name}
                </button>
              ))}
            </div>
          )}
          <button
            className="row banner"
            onClick={() => {
              filter('');
              start('');
              end('');
              openReports();
            }}
          >
            <FilePenLine />
            <span>
              {tr('مراجعة تقرير اليوم')}
              <small>
                {tr('أعمال اليوم')} · {lines.filter((l) => l.day === today && l.owner === user.id).length}
              </small>
            </span>
            <ChevronLeft />
          </button>
          <h2 id="work-list">{admin ? tr('سجل الفريق') : tr('سجل أعمالي')}</h2>
        </>
      )}
      {reports && (
        <>
          <div className="chips">
            {[1, 7, 30].map((n, i) => (
              <button
                key={n}
                aria-pressed={first === shift(today, 1 - n) && last === today}
                onClick={() => {
                  start(shift(today, 1 - n));
                  end(today);
                }}
              >
                {tr(['اليوم', 'آخر أسبوع', 'آخر 30 يوم'][i])}
              </button>
            ))}
          </div>
          <div className="line">
            <label>
              {tr('من')}
              <input type="date" value={first} max={last} onChange={(e) => start(e.target.value)} />
            </label>
            <label>
              {tr('إلى')}
              <input type="date" value={last} min={first} onChange={(e) => end(e.target.value)} />
            </label>
          </div>
          <button className="primary" disabled={unavailable || loadingRange || (!truncated && !own.length)} onClick={() => void open()}>
            <FilePenLine />
            {loadingRange ? tr('جارٍ التحميل…') : `${tr('مراجعة وتوقيع')} · ${truncated ? tr('الفترة') : own.length}`}
          </button>
          {admin && (
            <button className="sub" disabled={unavailable || loadingRange || (!truncated && !group.length)} onClick={() => void open(true)}>
              {tr('تقرير إنجاز مجمّع')} · {truncated ? tr('الفترة') : group.length}
            </button>
          )}
          <h2>{admin ? tr('تقارير الفريق') : tr('تقاريري الموقعة')}</h2>
        </>
      )}
      {!reports && (
        <details>
          <summary className="row">{english ? 'Filter by date' : 'تصفية حسب التاريخ'}</summary>
          <div className="line">
            <label>
              {tr('من')}
              <input type="date" value={from} max={to || today} onChange={(e) => start(e.target.value)} />
            </label>
            <label>
              {tr('إلى')}
              <input type="date" min={from} max={today} value={to} onChange={(e) => end(e.target.value)} />
            </label>
            <button
              onClick={() => {
                start('');
                end('');
              }}
            >
              {english ? 'Clear' : 'مسح'}
            </button>
          </div>
        </details>
      )}
      <input
        type="search"
        value={search}
        onChange={(e) => filter(e.target.value)}
        placeholder={tr('بحث بالاسم أو الرقم أو الموقع')}
        aria-label={tr('بحث')}
      />
      {reports ? (
        <section>
          {feed.map((l) => (
            <button className="row" key={l.id} onClick={() => show({ report: l })}>
              <span>
                {l.author} · {l.job}
                <small>
                  <bdi>{l.id}</bdi>
                </small>
              </span>
              <em>{tr(status(l.id))}</em>
              <ChevronLeft />
            </button>
          ))}
          {!feed.length && <p>{tr('لا توجد تقارير مطابقة')}</p>}
        </section>
      ) : (
        <>
          <div className="chips">
            {['الكل', 'مكتمل', 'يحتاج متابعة', 'قيد التنفيذ'].map((x) => (
              <button key={x} onClick={() => focus(x)} aria-pressed={scope === x}>
                {tr(x)}
              </button>
            ))}
          </div>
          <section>
            {filtered.map((l) => (
              <details key={l.id}>
                <summary className="row">
                  <CheckCircle2 />
                  <span>
                    {tr(l.kind)}
                    <small>
                      {admin ? l.author + ' · ' : ''}
                      {l.location} · {l.day === today ? clock(l.created) : l.day}
                    </small>
                  </span>
                  <em>{tr(l.status)}</em>
                </summary>
                <p className="whitespace-pre-wrap">{l.detail}</p>
                <small>{l.id}</small>
                <Gallery entry={l.id} photos={l.photos} />
                {l.owner === user.id && (
                  <button onClick={() => compose({ copy: l })}>
                    <RotateCcw />
                    {tr('تكرار العمل')}
                  </button>
                )}
              </details>
            ))}
            {!filtered.length && <p>{tr('لا توجد أعمال مطابقة')}</p>}
          </section>
        </>
      )}
      {setup && (
        <Setup
          jobs={jobs}
          savedJobIds={j.rows.map((x) => x.id)}
          locations={places}
          tasks={t.rows}
          templates={f.rows}
          close={() => configure(false)}
        />
      )}
      {draft && (
        <Work
          identity={me}
          draft={draft}
          templates={templates}
          places={places}
          actions={job?.actions || []}
          last={mine[0]?.location}
          close={(saved) => {
            compose(undefined);
            if (saved) toast(tr('تم حفظ العمل'));
          }}
        />
      )}
      {view && (
        <ReportView
          key={view.previous?.id || view.report?.id + 'view'}
          report={view.report}
          review={v.rows.find((x) => x.id === view.report?.id)}
          lines={view.report ? view.report.lines : rangeLines ?? (view.aggregate ? group : own)}
          start={view.report?.start || view.previous?.start || first}
          end={view.report?.end || view.previous?.end || last}
          me={me}
          admin={admin}
          aggregate={!!view.aggregate}
          previous={view.previous}
          revise={() => show({ previous: view.report })}
          close={(saved) => {
            show(undefined);
            setRangeLines(null);
            if (saved) toast(tr('تم الحفظ'));
          }}
        />
      )}
    </div>
  );
}
