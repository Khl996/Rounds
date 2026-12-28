import { t as tr } from '../language';
import { useEffect, useState } from 'react';
import { Camera, Images, X } from 'lucide-react';
import { auth } from '../firebase/config';
export const enabled = import.meta.env.VITE_FIELD_PHOTOS === 'true';
export type Photo = { id: string; stage: 'قبل' | 'بعد' | 'توثيق' };
export type Picked = Photo & { blob: Blob };
const endpoint = (entry: string, id: string) => {
  if (!/^WRK-\d{8}-[0-9A-F]{8}$/.test(entry) || !/^[a-f0-9-]{36}$/.test(id)) throw Error('Invalid photo key');
  return '/api/field-photos/' + entry + '/' + id;
};
async function token() {
  const user = auth.currentUser;
  if (!user) throw Error('Login required');
  return 'Bearer ' + (await user.getIdToken());
}
export async function prepare(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024)
    throw Error('Unsupported file');
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(image.width * scale));
    c.height = Math.max(1, Math.round(image.height * scale));
    const ctx = c.getContext('2d');
    if (!ctx) throw Error();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(image, 0, 0, c.width, c.height);
    for (const quality of [0.82, 0.65, 0.45]) {
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= 1024 * 1024) return blob;
    }
    throw Error('Too large');
  } finally {
    image.close();
  }
}
export async function upload(entry: string, photos: Picked[], progress: (n: number) => void) {
  const refs: Photo[] = [];
  for (const [i, { id, stage, blob }] of photos.entries()) {
    const bearer = await token();
    await new Promise<void>((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('PUT', endpoint(entry, id));
      x.timeout = 60000;
      x.setRequestHeader('Authorization', bearer);
      x.setRequestHeader('Content-Type', 'image/jpeg');
      x.upload.onprogress = (e) => {
        if (e.lengthComputable) progress(Math.floor((100 * (i + e.loaded / e.total)) / photos.length));
      };
      x.onerror = x.ontimeout = x.onabort = () => reject(Error('Upload failed'));
      x.onload = () => {
        try {
          if ([200, 201].includes(x.status) && JSON.parse(x.responseText).id === id) return resolve();
        } catch {}
        reject(Error('Missing receipt'));
      };
      x.send(blob);
    });
    refs.push({ id, stage });
  }
  return refs;
}
function Preview({ blob, label }: { blob: Blob; label: string }) {
  const [url, set] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      <img className="max-h-56 rounded-lg object-contain" alt={label} src={url} />
    </a>
  ) : null;
}
export function Picker({
  photos,
  change,
  busy,
  processing,
}: {
  photos: Picked[];
  change: (a: Picked[]) => void;
  busy: boolean;
  processing: (v: boolean) => void;
}) {
  const [error, fail] = useState('');
  const add = async (input: HTMLInputElement) => {
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;
    if (files.length + photos.length > 4) return fail('الحد أربع صور لكل عمل');
    processing(true);
    fail('');
    try {
      const next = photos.slice();
      for (const f of files) next.push({ id: crypto.randomUUID(), stage: 'توثيق', blob: await prepare(f) });
      change(next);
    } catch {
      fail('تعذّر تجهيز الصورة. اختر JPEG أو PNG أو WebP حتى 12 ميجابايت.');
    } finally {
      processing(false);
    }
  };
  return (
    <fieldset disabled={busy}>
      <legend>{tr('صور العمل')}</legend>
      <small>{tr('صوّر المعدة فقط. تجنّب المرضى والأسماء والشاشات والملفات الطبية.')}</small>
      <div className="chips">
        {[true, false].map((camera) => (
          <label key={String(camera)} className="check sub cursor-pointer">
            {camera ? <Camera /> : <Images />}
            {camera ? tr('تصوير') : tr('اختيار صور')}
            <input
              style={{ display: 'none' }}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture={camera ? 'environment' : undefined}
              multiple={!camera}
              onChange={(e) => void add(e.target)}
            />
          </label>
        ))}
      </div>
      {photos.map((p) => (
        <div key={p.id} className="line">
          <Preview blob={p.blob} label={p.stage} />
          <select
            aria-label={tr('مرحلة الصورة')}
            value={p.stage}
            onChange={(e) =>
              change(
                photos.map((x) => (x.id === p.id ? { ...p, stage: e.target.value as Photo['stage'] } : x)),
              )
            }
          >
            <option value="توثيق">{tr('توثيق')}</option>
            <option value="قبل">{tr('قبل')}</option>
            <option value="بعد">{tr('بعد')}</option>
          </select>
          <button
            type="button"
            aria-label={tr('إزالة الصورة')}
            onClick={() => change(photos.filter((x) => x !== p))}
          >
            <X />
          </button>
        </div>
      ))}
      {photos.length > 0 && (
        <label className="check">
          <input type="checkbox" required />
          {tr('راجعت الصور وهي خالية من بيانات المرضى ومصرح برفعها.')}
        </label>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
function PrivateImage({ entry, photo }: { entry: string; photo: Photo }) {
  const [blob, set] = useState<Blob>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    async function read() {
      const r = await fetch(endpoint(entry, photo.id), {
        headers: { Authorization: await token() },
        cache: 'no-store',
        redirect: 'error',
        signal: abort.signal,
      });
      if (!r.ok || r.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') throw Error();
      set(await r.blob());
    }
    void read().catch(() => {
      if (!abort.signal.aborted) fail(true);
    });
    return () => abort.abort();
  }, [entry, photo.id]);
  return (
    <figure>
      {blob ? <Preview blob={blob} label={photo.stage} /> : error ? 'تعذّر تحميل الصورة' : 'تحميل…'}
      <figcaption>{photo.stage}</figcaption>
    </figure>
  );
}
export function Gallery({ entry, photos }: { entry: string; photos?: Photo[] }) {
  const [open, show] = useState(false);
  if (!enabled || !Array.isArray(photos) || !photos.length) return null;
  return (
    <div>
      <button type="button" className="no-print" onClick={() => show(!open)}>
        {open ? tr('إخفاء الصور') : tr('عرض الصور')} ({photos.length})
      </button>
      {open && photos.slice(0, 4).map((p) => <PrivateImage key={p.id} photo={p} entry={entry} />)}
    </div>
  );
}
