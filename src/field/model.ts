import type { Timestamp } from 'firebase/firestore';
export const dateKey = (d = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Riyadh' }).format(d);
export const shift = (day: string, n: number) =>
  dateKey(new Date(Date.parse(day + 'T09:00Z') + n * 86400000));
export const clock = (d: Timestamp) =>
  d.toDate().toLocaleTimeString('ar-SA', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' });
export const presets = [
  ['مشرف نظافة داخلية', 'تفقد الأقسام', 'متابعة التطهير', 'متابعة المواد'],
  ['مشرف نظافة خارجية', 'تفقد الساحات', 'متابعة الحاويات', 'رصد بيئي'],
  ['فني إلكترونيات', 'فحص نظام', 'تشخيص عطل', 'اختبار بعد الإصلاح'],
  ['فني محطات', 'قراءات محطة RO', 'فحص المضخات', 'مستوى الخزانات'],
  ['فني تكييف', 'صيانة وقائية', 'صيانة تصحيحية', 'فحص الفلاتر', 'تسجيل قراءة'],
  ['كهربائي', 'فحص لوحة', 'فحص الإنارة', 'قراءات المولدات'],
  ['سباك', 'إصلاح تسرب', 'فحص شبكة', 'صيانة تجهيزات'],
  ['مشغل معدات مغسلة', 'فحص الجاهزية', 'تسجيل تشغيل', 'كمية الغسيل'],
];
export type Job = { id: string; name: string; actions: string[]; active: boolean };
export type Field = {
  name: string;
  type: string;
  unit: string;
  min: string;
  max: string;
  options: string;
  required: boolean;
};
export type Template = { id: string; name: string; job: string; active: boolean; fields: Field[] };
export type Task = {
  id: string;
  name: string;
  target: string;
  start: string;
  frequency: string;
  location: string;
  template: Template | null;
  active: boolean;
};
export type Entry = {
  photos?: import('./Photos').Photo[];
  id: string;
  day: string;
  owner: string;
  author: string;
  job: string;
  number: string;
  kind: string;
  location: string;
  detail: string;
  status: string;
  created: Timestamp;
  occurrence: string;
  template: Template | null;
  answers: string[];
};
export type Line = Pick<
  Entry,
  'photos' | 'id' | 'day' | 'kind' | 'location' | 'detail' | 'status' | 'author'
>;
export type Report = {
  id: string;
  owner: string;
  author: string;
  job: string;
  number: string;
  start: string;
  end: string;
  lines: Line[];
  note: string;
  created: Timestamp;
  previous: string;
};
export type Review = {
  id: string;
  owner: string;
  author: string;
  reviewer: string;
  result: string;
  note: string;
  created: Timestamp;
};
export const code = (prefix: string) =>
  prefix + '-' + dateKey().replaceAll('-', '') + '-' + crypto.randomUUID().slice(0, 8).toUpperCase();
export function due(t: Task, day: string) {
  if (!t.active || day < t.start) return false;
  const days = (Date.parse(day) - Date.parse(t.start)) / 86400000;
  if (t.frequency === 'شهريًا') {
    const [y, m, d] = day.split('-').map(Number);
    return d === Math.min(Number(t.start.slice(-2)), new Date(Date.UTC(y, m, 0)).getUTCDate());
  }
  return days === 0 || t.frequency === 'يوميًا' || (t.frequency === 'أسبوعيًا' && days % 7 === 0);
}
export function outside(f: Field, v: string) {
  return (
    f.type === 'رقم' &&
    v !== '' &&
    ((f.min !== '' && Number(v) < Number(f.min)) || (f.max !== '' && Number(v) > Number(f.max)))
  );
}

// Keep the due date for the completion key. Late work belongs in the report for the day it was done.
export function reportDay(row: Pick<Entry, 'created' | 'day'>) {
  return row.created?.toDate ? dateKey(row.created.toDate()) : row.day;
}
export function pendingDates(
  task: Task,
  today: string,
  completed: Set<string>,
  owner: string,
  lookback = 31,
) {
  if (!task.active || task.start > today) return [];
  const days =
    task.frequency === 'مرة واحدة'
      ? [task.start]
      : Array.from({ length: lookback }, (_, i) => shift(today, -i));
  return days.filter((day) => due(task, day) && !completed.has(owner + '_' + task.id + '_' + day));
}
