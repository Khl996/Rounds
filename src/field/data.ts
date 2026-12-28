import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { presets, type Entry, type Job } from './model';

export function useRows<T>(name: string, owner = '', count = 0, targets: string = '') {
  const [rows, set] = useState<T[]>([]);
  const [state, status] = useState('loading');
  useEffect(() => {
    if (!name) {
      set([]);
      status('ready');
      return;
    }
    status('loading');
    const q = query(
      collection(db, name),
      ...(targets ? [where('target', 'in', targets.split('|'))] : []),
      ...(owner ? [where('owner', '==', owner)] : []),
      ...(count ? [orderBy('created', 'desc'), limit(count)] : []),
    );
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (s) => {
        set(s.docs.filter((x) => !x.metadata.hasPendingWrites).map((x) => ({ ...x.data(), id: x.id }) as T));
        status(s.metadata.fromCache ? 'cache' : 'ready');
      },
      () => {
        set([]);
        status('error');
      },
    );
  }, [name, owner, count, targets]);
  return { rows, state };
}
export const jobsWithDefaults = (rows: Job[]) => [
  ...presets
    .map(([name, ...actions], i) => ({ id: 'base' + i, name, actions, active: true }))
    .filter((j) => !rows.some((x) => x.id === j.id)),
  ...rows,
];
export const save = (name: string, id: string, data: object) =>
  setDoc(doc(db, name, id), { ...data, created: serverTimestamp() });
export const update = (name: string, id: string, data: object) =>
  updateDoc(doc(db, name, id), { ...data, updatedAt: serverTimestamp() });
export async function record(id: string, occurrence: string, owner: string, data: object) {
  const batch = writeBatch(db);
  if (occurrence) batch.set(doc(db, 'completions', occurrence), { owner, entry: id });
  batch.set(doc(db, 'workLogs', id), { ...data, owner, occurrence, created: serverTimestamp() });
  await batch.commit();
}
export async function fetchWorkLogsInRange(startDay: string, endDay: string, owner = ''): Promise<Entry[]> {
  // Riyadh is UTC+3 year-round (no DST). Expand range slightly by 1 hour to stay safe around boundaries.
  const from = Timestamp.fromDate(new Date(Date.parse(startDay + 'T00:00:00+03:00') - 3600000));
  const to = Timestamp.fromDate(new Date(Date.parse(endDay + 'T23:59:59.999+03:00') + 3600000));
  const q = query(
    collection(db, 'workLogs'),
    ...(owner ? [where('owner', '==', owner)] : []),
    where('created', '>=', from),
    where('created', '<=', to),
    orderBy('created', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((x) => ({ ...x.data(), id: x.id }) as Entry);
}

