import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Printer } from 'lucide-react';
import { LocationItem, Observation, Round } from '../../types';
import { Button } from '../../components/ui/Button';
import { useBackClose } from '../../hooks/useBackClose';
import {
  formatDuration,
  formatNumericDate,
  formatTime,
  OBSERVATION_STATUS_LABEL,
  ROUND_STATUS_LABEL,
  ROUND_TYPE_LABEL,
  toDate,
  toMillis,
} from '../../utils/formatters';
import { getRoundCode } from '../../utils/roundCode';
import './report.css';

// Optional branding for the printed header. The logo area is reserved even when empty.
const REPORT_LOGO_URL: string | null = null;
const REPORT_ORGANIZATION = 'مستشفى إرادة والصحة النفسية بالقريات — إدارة التشغيل والصيانة';

const PAPER_WIDTH_PX = (210 / 25.4) * 96;

interface RoundReportProps {
  round: Round;
  /** Oldest first. */
  observations: Observation[];
  locations?: LocationItem[];
  onClose: () => void;
}

interface DepartmentGroup {
  key: string;
  isDepartment: boolean;
  title: string;
  subtitle?: string;
  observations: Observation[];
}

function cssString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function sameDay(a: unknown, b: unknown): boolean {
  const da = toDate(a);
  const db = toDate(b);
  return !!da && !!db && formatNumericDate(da) === formatNumericDate(db);
}

export const RoundReport: React.FC<RoundReportProps> = ({ round, observations, locations = [], onClose }) => {
  useBackClose(true, onClose);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const generatedAt = useMemo(() => new Date(), []);

  const code = getRoundCode(round);
  const openCount = observations.filter((o) => o.status === 'open').length;
  const completed = round.status === 'completed';

  const groups = useMemo<DepartmentGroup[]>(() => {
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const map = new Map<string, DepartmentGroup>();
    const sorted = [...observations].sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));

    for (const obs of sorted) {
      const loc = locMap.get(obs.locationId);
      const dept = loc?.department?.trim() || '';
      const bldg = loc?.building?.trim() || '';
      const locName = obs.locationName?.trim() || '';

      let key: string;
      let isDepartment = false;
      let title: string;
      let subtitle: string | undefined;

      if (dept) {
        isDepartment = true;
        key = `dept:${bldg}:${dept}`;
        title = dept;
        subtitle = bldg || undefined;
      } else if (locName.includes(' › ')) {
        const parts = locName.split(' › ');
        isDepartment = true;
        const parsedBldg = parts[0]?.trim() || '';
        const parsedDept = parts.slice(1).join(' › ').trim();
        key = `dept:${parsedBldg}:${parsedDept}`;
        title = parsedDept;
        subtitle = parsedBldg || undefined;
      } else if (bldg) {
        isDepartment = true;
        key = `loc:${bldg}:${locName}`;
        title = locName || bldg;
        subtitle = locName && bldg !== locName ? bldg : undefined;
      } else {
        isDepartment = !!locName;
        key = `loc:${locName || 'general'}`;
        title = locName || 'الموقع العام';
      }

      let group = map.get(key);
      if (!group) {
        group = { key, isDepartment, title, subtitle, observations: [] };
        map.set(key, group);
      }
      group.observations.push(obs);
    }

    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title, 'ar'));
  }, [observations, locations]);

  // Fit the A4 sheet to narrow screens.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const update = () => {
      const styles = getComputedStyle(el);
      const available = el.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
      setScale(Math.min(1, available / PAPER_WIDTH_PX));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const print = async () => {
    await document.fonts?.ready;
    const previousTitle = document.title;
    document.title = code;
    const restore = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  };

  // Page footer, repeated on every printed page.
  const footerStyle = `font-family: "IBM Plex Sans Arabic", sans-serif; font-size: 7.5pt; color: #64748b; direction: rtl; white-space: nowrap;`;
  const pageRules = `@page {
  @bottom-right { content: ${cssString(`رقم الجولة: ⁦${code}⁩`)}; ${footerStyle} }
  @bottom-center { content: ${cssString(`تاريخ إنشاء التقرير: ⁦${formatNumericDate(generatedAt)}⁩ — ${formatTime(generatedAt)}`)}; ${footerStyle} }
  @bottom-left { content: "الصفحة " counter(page) " من " counter(pages); ${footerStyle} }
  @top-left { content: ""; }
  @top-center { content: ""; }
  @top-right { content: ""; }
}`;

  const meta: [string, React.ReactNode][] = [
    ['رقم الجولة', <bdi dir="ltr">{code}</bdi>],
    ['نوع الجولة', ROUND_TYPE_LABEL[round.type] || 'إشرافية'],
    ['التاريخ', <bdi dir="ltr">{formatNumericDate(round.startedAt)}</bdi>],
    ['الحالة', ROUND_STATUS_LABEL[round.status]],
    ['المشرف', round.supervisorName],
    ['وقت البداية', formatTime(round.startedAt)],
    ['وقت النهاية', completed ? formatTime(round.completedAt) : '—'],
    ['المدة', completed ? formatDuration(round.startedAt, round.completedAt) : '—'],
  ];

  return createPortal(
    <div className="report-overlay fixed inset-0 z-50 flex flex-col bg-slate-100">
      <style>{pageRules}</style>

      <div className="no-print flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-2 sm:px-4">
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[15px] text-slate-600 hover:bg-slate-100"
        >
          <ArrowRight className="size-5" />
          رجوع
        </button>
        <Button size="sm" className="h-10 px-4" onClick={print}>
          <Printer className="size-4" />
          طباعة / PDF
        </Button>
      </div>

      <div ref={scrollerRef} className="report-scroller flex-1 overflow-auto px-3 py-4 sm:px-8 sm:py-8">
        <article className="report-paper" style={{ zoom: scale }} dir="rtl" lang="ar">
          <header className="rpt-header">
            <div>
              {REPORT_ORGANIZATION && <p className="rpt-org">{REPORT_ORGANIZATION}</p>}
              <h1 className="rpt-title">تقرير جولة إشرافية</h1>
            </div>
            <div className="rpt-logo">{REPORT_LOGO_URL && <img src={REPORT_LOGO_URL} alt="" />}</div>
          </header>

          <dl className="rpt-meta">
            {meta.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          <p className="rpt-counts">
            الملاحظات: {observations.length}
            <span className="sep">|</span>
            مفتوحة: {openCount}
            <span className="sep">|</span>
            مغلقة: {observations.length - openCount}
          </p>

          {observations.length === 0 ? (
            <table className="rpt-table">
              <tbody>
                <tr>
                  <td className="empty">لم تُسجَّل ملاحظات في هذه الجولة.</td>
                </tr>
              </tbody>
            </table>
          ) : (
            groups.map((group) => (
              <section key={group.key} className="rpt-dept-group">
                <div className="rpt-dept-header">
                  <h2 className="rpt-dept-title">{group.title}</h2>
                  {group.subtitle && <p className="rpt-dept-subtitle">{group.subtitle}</p>}
                </div>
                <table className="rpt-table">
                  <colgroup>
                    <col style={{ width: '8mm' }} />
                    <col style={{ width: '28mm' }} />
                    <col style={{ width: '20mm' }} />
                    <col />
                    <col style={{ width: '34mm' }} />
                    <col style={{ width: '28mm' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="num">م</th>
                      <th>الموقع</th>
                      <th>النوع</th>
                      <th>الملاحظة</th>
                      <th>الإجراء</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.observations.map((obs, index) => (
                      <tr key={obs.id}>
                        <td className="num">{index + 1}</td>
                        <td>{obs.locationName}</td>
                        <td>{obs.categoryName}</td>
                        <td>{obs.description}</td>
                        <td className={obs.actionTaken ? undefined : 'muted'}>{obs.actionTaken || '—'}</td>
                        <td>
                          <span className={`rpt-status ${obs.status}`}>
                            {OBSERVATION_STATUS_LABEL[obs.status]}
                          </span>
                          {obs.status === 'resolved' && (obs.resolvedByName || obs.resolvedAt) && (
                            <span className="rpt-resolution">
                              {obs.resolvedByName}
                              {obs.resolvedByName && obs.resolvedAt && <br />}
                              {obs.resolvedAt && (
                                <>
                                  {!sameDay(obs.resolvedAt, round.startedAt) && (
                                    <bdi dir="ltr">{formatNumericDate(obs.resolvedAt)} </bdi>
                                  )}
                                  {formatTime(obs.resolvedAt)}
                                </>
                              )}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {group.isDepartment && (
                  <div className="rpt-dept-signature">
                    <div className="rpt-dept-sig-row">
                      <div className="rpt-dept-sig-item">
                        <span className="rpt-dept-sig-label">رئيس القسم:</span>
                        <span className="rpt-dept-sig-line" />
                      </div>
                      <div className="rpt-dept-sig-item">
                        <span className="rpt-dept-sig-label">التوقيع:</span>
                        <span className="rpt-dept-sig-line" />
                      </div>
                      <div className="rpt-dept-sig-item">
                        <span className="rpt-dept-sig-label">التاريخ:</span>
                        <bdi dir="ltr" className="rpt-sig-date">____ / ____ / ______</bdi>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            ))
          )}

          {round.summary && (
            <section className="rpt-section">
              <h2>ملخص الجولة</h2>
              <p>{round.summary}</p>
            </section>
          )}

          <section className="rpt-final-signature">
            <div className="rpt-final-sig-box">
              <div className="rpt-final-sig-item">
                <span className="rpt-final-sig-label">مدير الصيانة:</span>
                <span className="rpt-final-sig-line" />
              </div>
              <div className="rpt-final-sig-item">
                <span className="rpt-final-sig-label">التوقيع:</span>
                <span className="rpt-final-sig-line rpt-final-sig-wide" />
              </div>
              <div className="rpt-final-sig-item">
                <span className="rpt-final-sig-label">التاريخ:</span>
                <bdi dir="ltr" className="rpt-sig-date">____ / ____ / ______</bdi>
              </div>
            </div>
          </section>
        </article>
      </div>
    </div>,
    document.body,
  );
};

