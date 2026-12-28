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
import { useRows, jobsWithDefaults } from './data';
import {
  dateKey,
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
    v = useRows<Review>('reviews', owner);
  const states = [j, f, t, w, r, v].map((x) => x.state);
  const jobs = jobsWithDefaults(j.rows);
  const job = jobs.find((x) => x.id === user.jobId && x.active);
  const me = { owner: user.id, number: user.employeeNo || '', author: user.fullName, job: job?.name || '' };
  const staff = useRows<AppUser>(admin ? 'users' : '');
  const team = admin ? staff.rows.filter((x) => x.active && x.role === 'supervisor') : [];
  const places = [...new Set(locations.map((l) => [l.building, l.name].filter(Boolean).join(' / ')))];
  const templates = f.rows.filter((x) => x.active && (!x.job || x.job === job?.id));
  const mine = w.rows.filter((x) => x.owner === user.id);
  const truncated = w.rows.length === count || r.rows.length === count;
  const unavailable = blocked || states.some((s) => s !== 'ready') || truncated;
  const tasks = t.rows.filter((x) => x.target === user.id || x.target === 'job:' + job?.id);
  const pending = tasks.flatMap((task) => {
    const days =
      task.frequency === 'مرة واحدة' ? [task.start] : Array.from({ length: 31 }, (_, i) => shift(today, -i));
    return days
      .filter(
        (day) =>
          day <= today &&
          due(task, day) &&
          !mine.some((l) => l.occurrence === user.id + '_' + task.id + '_' + day),
      )
      .map((day) => ({ day, task }));
  });
  const getDay = (val: Round['startedAt']) => dateKey(val instanceof Date ? val : val.toDate());
  const lines: (Line & { owner: string })[] = [
    ...w.rows.map(({ id, day, kind, location, detail, status, author, owner }) => ({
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
  const first = from || today,
    last = to || today;
  const selected = lines.filter((l) => l.day >= first && l.day <= last);
  const own = selected.filter((l) => l.owner === user.id);
  const match = (...parts: string[]) => parts.join(' ').toLowerCase().includes(search.trim().toLowerCase());
  const status = (id: string) => v.rows.find((x) => x.id === id)?.result || 'مرسل';
  const filtered = w.rows.filter(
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
  const open = (aggregate = false) => show({ aggregate });
  return (
    <div className="mdn desk">
      <div className="line">
        <div>
          <small>
            {reports
              ? 'سجل التقارير'
              : new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
                  timeZone: 'Asia/Riyadh',
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                }).format(new Date())}
          </small>
          <h1>{reports ? 'التقارير' : user.fullName}</h1>
          {!reports && <p>{job?.name || (admin ? 'الإدارة' : 'الأعمال الميدانية')}</p>}
        </div>
        {admin && !reports && (
          <button className="sub" onClick={() => configure(true)}>
            <SlidersHorizontal />
            إعداد العمل
          </button>
        )}
      </div>
      {states.includes('error') ? (
        <p role="alert">تعذّر تحميل السجلات. تحقق من الصلاحيات والفهارس.</p>
      ) : states.includes('loading') ? (
        <p>جارٍ التحميل…</p>
      ) : states.includes('cache') ? (
        <p role="alert">بانتظار المزامنة مع الخادم</p>
      ) : null}
      {blocked && <p role="alert">لم يكتمل تحميل الجولات والملاحظات</p>}
      {truncated && (
        <button className="sub" onClick={() => more(count + 250)}>
          تحميل المزيد لاستكمال السجل وإتاحة التقارير
        </button>
      )}
      {!reports && (
        <>
          <div className="action">
            <button className="primary" onClick={() => (active ? openRound() : compose({}))}>
              {active ? <ClipboardList /> : <Plus />}
              {active ? 'استكمال الجولة' : 'توثيق عمل'}
              <ArrowLeft />
            </button>
            <button className="sub" onClick={() => (active ? compose({}) : openRound())}>
              {active ? <Plus /> : <ClipboardCheck />}
              {active ? 'توثيق عمل' : 'بدء جولة'}
            </button>
          </div>
          {admin && (
            <div className="metrics">
              <button
                onClick={() => {
                  filter('مرسل');
                  openReports();
                }}
              >
                <strong>{r.rows.filter((x) => status(x.id) === 'مرسل').length}</strong>بانتظار المراجعة
              </button>
              <button onClick={openObservations}>
                <strong>{observations.filter((x) => x.status === 'open').length}</strong>ملاحظات مفتوحة
              </button>
              <button
                onClick={() => {
                  focus('يحتاج متابعة');
                  document.getElementById('work-list')?.scrollIntoView();
                }}
              >
                <strong>{w.rows.filter((x) => x.status === 'يحتاج متابعة').length}</strong>تحتاج متابعة
              </button>
            </div>
          )}
          {admin && !truncated && team.length > 0 && (
            <section>
              <details>
                <summary className="row">
                  <ClipboardList />
                  <span>
                    متابعة اليوم
                    <small>
                      {
                        team.filter((u) =>
                          r.rows.some((x) => x.owner === u.id && x.start <= today && x.end >= today),
                        ).length
                      }{' '}
                      من {team.length} رفعوا تقارير تشمل اليوم
                    </small>
                  </span>
                  <ChevronLeft />
                </summary>
                {team.map((u) => {
                  const assigned = t.rows.filter(
                    (x) => due(x, today) && (x.target === u.id || x.target === 'job:' + u.jobId),
                  );
                  const done = assigned.filter((x) =>
                    w.rows.some((l) => l.occurrence === u.id + '_' + x.id + '_' + today),
                  );
                  const submitted = r.rows.find(
                    (x) => x.owner === u.id && x.start <= today && x.end >= today,
                  );
                  return (
                    <button key={u.id} className="row" onClick={() => filter(u.fullName)}>
                      <span>
                        {u.fullName}
                        <small>
                          المهام المنجزة {done.length} من {assigned.length}
                        </small>
                      </span>
                      <em>{submitted ? status(submitted.id) : 'لم يرسل'}</em>
                    </button>
                  );
                })}
              </details>
            </section>
          )}
          {!truncated && !!pending.length && (
            <section>
              <h2>مهامي · {pending.length}</h2>
              {pending.map(({ task, day }) => (
                <button className="row" key={task.id + day} onClick={() => compose({ task, day })}>
                  <ClipboardList />
                  <span>
                    {task.name}
                    <small>
                      {task.location} {day === today ? 'اليوم' : 'متأخرة · ' + day}
                    </small>
                  </span>
                  <ChevronLeft />
                </button>
              ))}
            </section>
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
              مراجعة تقرير اليوم
              <small>
                أعمال اليوم · {lines.filter((l) => l.day === today && l.owner === user.id).length}
              </small>
            </span>
            <ChevronLeft />
          </button>
          <h2 id="work-list">{admin ? 'سجل الفريق' : 'سجل أعمالي'}</h2>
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
                {['اليوم', 'آخر أسبوع', 'آخر 30 يوم'][i]}
              </button>
            ))}
          </div>
          <div className="line">
            <label>
              من
              <input type="date" value={first} max={last} onChange={(e) => start(e.target.value)} />
            </label>
            <label>
              إلى
              <input type="date" value={last} min={first} onChange={(e) => end(e.target.value)} />
            </label>
          </div>
          <button className="primary" disabled={unavailable || !own.length} onClick={() => open()}>
            <FilePenLine />
            مراجعة وتوقيع · {own.length}
          </button>
          {admin && (
            <button className="sub" disabled={!group.length || unavailable} onClick={() => open(true)}>
              تقرير إنجاز مجمّع · {group.length}
            </button>
          )}
          <h2>{admin ? 'تقارير الفريق' : 'تقاريري الموقعة'}</h2>
        </>
      )}
      <input
        type="search"
        value={search}
        onChange={(e) => filter(e.target.value)}
        placeholder="بحث بالاسم أو الرقم أو الموقع"
        aria-label="بحث"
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
              <em>{status(l.id)}</em>
              <ChevronLeft />
            </button>
          ))}
          {!feed.length && <p>لا توجد تقارير مطابقة</p>}
        </section>
      ) : (
        <>
          <div className="chips">
            {['الكل', 'مكتمل', 'يحتاج متابعة', 'قيد التنفيذ'].map((x) => (
              <button key={x} onClick={() => focus(x)} aria-pressed={scope === x}>
                {x}
              </button>
            ))}
          </div>
          <section>
            {filtered.map((l) => (
              <details key={l.id}>
                <summary className="row">
                  <CheckCircle2 />
                  <span>
                    {l.kind}
                    <small>
                      {admin ? l.author + ' · ' : ''}
                      {l.location} · {l.day === today ? clock(l.created) : l.day}
                    </small>
                  </span>
                  <em>{l.status}</em>
                </summary>
                <p className="whitespace-pre-wrap">{l.detail}</p>
                <small>{l.id}</small>
                {l.owner === user.id && (
                  <button onClick={() => compose({ copy: l })}>
                    <RotateCcw />
                    تكرار العمل
                  </button>
                )}
              </details>
            ))}
            {!filtered.length && <p>لا توجد أعمال مطابقة</p>}
          </section>
        </>
      )}
      {setup && (
        <Setup
          jobs={jobs}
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
            if (saved) toast('تم حفظ العمل');
          }}
        />
      )}
      {view && (
        <ReportView
          key={view.previous?.id || view.report?.id + 'view'}
          report={view.report}
          review={v.rows.find((x) => x.id === view.report?.id)}
          lines={view.aggregate ? group : own}
          start={view.report?.start || view.previous?.start || first}
          end={view.report?.end || view.previous?.end || last}
          me={me}
          admin={admin}
          aggregate={!!view.aggregate}
          previous={view.previous}
          revise={() => show({ previous: view.report })}
          close={(saved) => {
            show(undefined);
            if (saved) toast('تم الحفظ');
          }}
        />
      )}
    </div>
  );
}
