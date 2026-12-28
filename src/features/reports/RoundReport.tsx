import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Printer } from 'lucide-react';
import { Observation, Round } from '../../types';
import { Button } from '../../components/ui/Button';
import { useBackClose } from '../../hooks/useBackClose';
import {
  formatDuration,
  formatPdfDate,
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
const REPORT_ORGANIZATION = '';

const PAPER_WIDTH_PX = (210 / 25.4) * 96;

interface RoundReportProps {
  round: Round;
  /** Oldest first. */
  observations: Observation[];
  onClose: () => void;
}

function cssString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function sameDay(a: unknown, b: unknown): boolean {
  const da = toDate(a);
  const db = toDate(b);
  return !!da && !!db && da.toDateString() === db.toDateString();
}

interface DepartmentGroup {
  key: string;
  isDepartment: boolean;
  buildingName: string;
  departmentName?: string;
  departmentHeadName?: string;
  observations: Observation[];
}

export const RoundReport: React.FC<RoundReportProps> = ({ round, observations, onClose }) => {
  useBackClose(true, onClose);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const generatedAt = useMemo(() => new Date(), []);

  const code = getRoundCode(round);
  const openCount = observations.filter((o) => o.status === 'open').length;
  const completed = round.status === 'completed';

  // Group observations by department, collecting all interleaved observations for the same department.
  const groups = useMemo(() => {
    const map = new Map<string, DepartmentGroup>();

    for (const obs of observations) {
      let key: string;
      let isDept = false;
      let bName = obs.buildingName?.trim() || '';
      let dName = obs.departmentName?.trim() || '';
      const dHead = obs.departmentHeadName?.trim() || '';

      if (dName) {
        isDept = true;
        key = `dept:${bName}:${dName}`;
      } else if (bName) {
        key = `bldg:${bName}`;
      } else {
        // Fallback for historical observations with combined locationName
        const loc = obs.locationName?.trim() || '';
        if (loc.includes(' › ')) {
          const parts = loc.split(' › ');
          bName = parts[0]?.trim() || '';
          dName = parts.slice(1).join(' › ').trim();
          isDept = true;
          key = `dept:${bName}:${dName}`;
        } else {
          bName = loc || 'الموقع العام';
          key = `bldg:${bName}`;
        }
      }

      let existing = map.get(key);
      if (!existing) {
        existing = {
          key,
          isDepartment: isDept,
          buildingName: bName,
          departmentName: dName || undefined,
          departmentHeadName: dHead || undefined,
          observations: [],
        };
        map.set(key, existing);
      } else if (!existing.departmentHeadName && dHead) {
        existing.departmentHeadName = dHead;
      }

      existing.observations.push(obs);
    }

    const result = [...map.values()];
    // Inside each group, sort chronologically by createdAt
    for (const grp of result) {
      grp.observations.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
    }
    return result;
  }, [observations]);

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

  // Page footer: date rendered in exact YYYY-M-D isolated as LTR
  const footerStyle = `font-family: "IBM Plex Sans Arabic", sans-serif; font-size: 7.5pt; color: #64748b; direction: rtl; white-space: nowrap;`;
  const formattedPdfDate = formatPdfDate(generatedAt);
  const pageRules = `@page {
  @bottom-right { content: ${cssString(`رقم الجولة: ⁦${code}⁩`)}; ${footerStyle} }
  @bottom-center { content: ${cssString(`تاريخ إنشاء التقرير: ⁦${formattedPdfDate}⁩ — ⁦${formatTime(generatedAt)}⁩`)}; ${footerStyle} }
  @bottom-left { content: "الصفحة " counter(page) " من " counter(pages); ${footerStyle} }
  @top-left { content: ""; }
  @top-center { content: ""; }
  @top-right { content: ""; }
}`;

  const meta: [string, React.ReactNode][] = [
    ['رقم الجولة', <span dir="ltr" className="font-mono">{code}</span>],
    ['التاريخ', <span dir="ltr" className="font-mono">{formatPdfDate(round.startedAt)}</span>],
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
            <div className="my-8 rounded border border-dashed border-slate-300 p-6 text-center text-slate-500">
              لم تُسجَّل ملاحظات في هذه الجولة.
            </div>
          ) : (
            groups.map((grp) => (
              <section key={grp.key} className="rpt-dept-group">
                <header className="rpt-dept-header">
                  {grp.isDepartment ? (
                    <h2 className="rpt-dept-title">
                      {grp.buildingName ? `${grp.buildingName} › ${grp.departmentName}` : grp.departmentName}
                    </h2>
                  ) : (
                    <div>
                      <h2 className="rpt-dept-title">{grp.buildingName}</h2>
                      <p className="rpt-dept-subtitle">ملاحظات عامة بالمبنى</p>
                    </div>
                  )}
                </header>

                <table className="rpt-table">
                  <colgroup>
                    <col style={{ width: '8mm' }} />
                    <col style={{ width: '20mm' }} />
                    <col style={{ width: '22mm' }} />
                    <col />
                    <col style={{ width: '38mm' }} />
                    <col style={{ width: '28mm' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="num">م</th>
                      <th>الوقت</th>
                      <th>النوع</th>
                      <th>الملاحظة</th>
                      <th>الإجراء</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grp.observations.map((obs, index) => (
                      <tr key={obs.id}>
                        <td className="num">{index + 1}</td>
                        <td className="muted">{formatTime(obs.createdAt)}</td>
                        <td>{obs.categoryName}</td>
                        <td>{obs.description}</td>
                        <td className={obs.actionTaken ? undefined : 'muted'}>{obs.actionTaken || '—'}</td>
                        <td>
                          <span className={`rpt-status ${obs.status}`}>{OBSERVATION_STATUS_LABEL[obs.status]}</span>
                          {obs.status === 'resolved' && (obs.resolvedByName || obs.resolvedAt) && (
                            <span className="rpt-resolution">
                              {obs.resolvedByName}
                              {obs.resolvedByName && obs.resolvedAt && <br />}
                              {obs.resolvedAt && (
                                <>
                                  {!sameDay(obs.resolvedAt, round.startedAt) && (
                                    <span dir="ltr" className="font-mono">
                                      {formatPdfDate(obs.resolvedAt)}{' '}
                                    </span>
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

                {/* Show signature block ONLY for department groups */}
                {grp.isDepartment && (
                  <div className="rpt-dept-signature">
                    <div className="rpt-dept-sig-row">
                      <div className="rpt-dept-sig-item">
                        <span className="rpt-dept-sig-label">رئيس القسم: </span>
                        <span className="rpt-dept-sig-val">
                          {grp.departmentHeadName ? grp.departmentHeadName : '____________________'}
                        </span>
                      </div>
                      <div className="rpt-dept-sig-item">
                        <span className="rpt-dept-sig-label">التوقيع: </span>
                        <span className="rpt-dept-sig-line" />
                      </div>
                      <div className="rpt-dept-sig-item">
                        <span className="rpt-dept-sig-label">التاريخ: </span>
                        <span dir="ltr" className="font-mono text-slate-400">
                          ____ / ____ / ______
                        </span>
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
                <span className="rpt-final-sig-line">____________________</span>
              </div>
              <div className="rpt-final-sig-item">
                <span className="rpt-final-sig-label">التوقيع:</span>
                <span className="rpt-final-sig-line">____________________________</span>
              </div>
              <div className="rpt-final-sig-item">
                <span className="rpt-final-sig-label">التاريخ:</span>
                <span dir="ltr" className="font-mono text-slate-500">
                  ____ / ____ / ______
                </span>
              </div>
            </div>
          </section>
        </article>
      </div>
    </div>,
    document.body
  );
};
