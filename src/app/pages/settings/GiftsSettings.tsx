import { ExternalLink, Gift, Link2, Lightbulb, Pencil, Plus, Trash2, Unlock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { GIFTS, type GiftInput, type LiveGifts, type PublicGift } from '../../../shared/cumpleGifts';
import type { ProductMeta } from '../../../shared/wishlist';
import { newest, stamp, type LiveSlices, type Stamped } from '../../../pages/cumple/useCumpleLive';
import { api } from '../../api';
import { formatCLP } from '../../format';
import { card, errorText, input, primary } from './ui';

const small =
  'min-h-10 px-3 flex items-center gap-1.5 rounded-full border border-line text-sm text-ink-soft hover:text-accent hover:border-accent disabled:opacity-50';

/** "49.990" → 49990; vacío → null */
const parseCLP = (s: string) => (s.trim() ? Number(s.replace(/\D/g, '') || NaN) : null);

/**
 * La lista de regalos de /cum (plan/22-regalos.md): los míos, las sugerencias de los invitados y qué está
 * reservado (nunca por quién).
 */
export function GiftsSettings({ live }: { live: LiveSlices['gifts'] }) {
  const [own, setOwn] = useState<Stamped<LiveGifts>>();
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [error, setError] = useState<string>();

  const reload = useCallback(() => {
    api<LiveGifts>('/api/cumple/gifts').then((s) => setOwn(stamp(s)), (e) => setError(errorText(e)));
  }, []);
  useEffect(reload, [reload]);
  // Lo que hacen los invitados llega solo por el WebSocket: se muestra lo más nuevo
  const gifts = newest(own, live)?.gifts;

  async function run(action: () => Promise<LiveGifts>): Promise<string | undefined> {
    setError(undefined);
    try {
      setOwn(stamp(await action()));
      return undefined;
    } catch (e) {
      return errorText(e);
    }
  }

  const act = async (action: () => Promise<LiveGifts>) => setError(await run(action));

  const mine = gifts?.filter((g) => !g.suggested) ?? [];
  const ideas = gifts?.filter((g) => g.suggested) ?? [];
  const claimedCount = gifts?.filter((g) => g.claimed).length ?? 0;

  const row = (g: PublicGift) =>
    editing === g.id ? (
      <li key={g.id} className="py-3">
        <GiftForm
          gift={g}
          onCancel={() => setEditing(null)}
          onSave={async (body) => {
            const err = await run(() => api<LiveGifts>(`/api/cumple/gifts/${g.id}`, { method: 'PATCH', body }));
            if (!err) setEditing(null);
            return err;
          }}
        />
      </li>
    ) : (
      <li key={g.id} className="py-3 flex gap-3">
        {!g.suggested && <Thumb src={g.imageUrl} />}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium text-ink break-words">
              {g.url ? (
                <a href={g.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-accent">
                  {g.name} <ExternalLink size={14} className="inline -mt-0.5 text-accent" aria-hidden="true" />
                </a>
              ) : (
                g.name
              )}
            </p>
            {g.price != null && <span className="text-sm font-semibold text-ink whitespace-nowrap">{formatCLP(g.price)}</span>}
          </div>
          {g.note && <p className="text-sm text-ink-muted break-words whitespace-pre-line">{g.note}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs rounded-full px-2 py-0.5 ${g.claimed ? 'bg-accent text-on-accent' : 'bg-soft text-ink-muted'}`}>
              {g.claimed ? 'Reservado' : 'Libre'}
            </span>
            <span className="flex-1" />
            {g.claimed && (
              <button
                type="button"
                className={small}
                title="Por si quien lo reservó ya no puede soltarlo"
                onClick={() =>
                  confirm(`¿Liberar "${g.name}"? Quien lo reservó ya no lo verá como suyo.`) &&
                  act(() => api<LiveGifts>(`/api/cumple/gifts/${g.id}/claim`, { method: 'DELETE' }))
                }
              >
                <Unlock size={16} /> Liberar
              </button>
            )}
            <button type="button" className={small} aria-label={`Editar "${g.name}"`} onClick={() => setEditing(g.id)}>
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className={`${small} hover:text-danger hover:border-danger`}
              aria-label={`Borrar "${g.name}"`}
              onClick={() =>
                confirm(`¿Borrar "${g.name}"?${g.claimed ? ' Alguien ya lo había reservado.' : ''}`) &&
                act(() => api<LiveGifts>(`/api/cumple/gifts/${g.id}`, { method: 'DELETE' }))
              }
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </li>
    );

  return (
    <div className={card}>
      <div>
        <h2 className="text-lg font-semibold text-ink">Regalos</h2>
        <p className="text-sm text-ink-muted">
          Los invitados marcan en{' '}
          <a href="/cum" className="underline decoration-mark hover:text-accent">
            /cum
          </a>{' '}
          el que van a regalar (sin nombre) y pueden sugerir ideas anónimas, hasta {GIFTS.maxSuggestionsPerVoter} cada uno.
          {gifts && ` ${claimedCount} de ${gifts.length} reservados.`}
        </p>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {editing === 'new' ? (
        <GiftForm
          onCancel={() => setEditing(null)}
          onSave={async (body) => {
            const err = await run(() => api<LiveGifts>('/api/cumple/gifts', { method: 'POST', body }));
            if (!err) setEditing(null);
            return err;
          }}
        />
      ) : (
        <button type="button" className={primary} onClick={() => setEditing('new')} disabled={!!gifts && gifts.length >= GIFTS.maxGifts}>
          <Plus size={16} /> Agregar regalo
        </button>
      )}

      {!gifts ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : (
        <>
          {mine.length ? (
            <ul className="divide-y divide-line-soft">{mine.map(row)}</ul>
          ) : (
            <p className="text-sm text-ink-muted">Todavía no hay regalos en tu lista.</p>
          )}
          {ideas.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-ink-soft flex items-center gap-1.5">
                <Lightbulb size={16} className="text-accent" aria-hidden="true" /> Sugerencias de los invitados
              </h3>
              <ul className="divide-y divide-line-soft">{ideas.map(row)}</ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function GiftForm({
  gift,
  onSave,
  onCancel,
}: {
  gift?: PublicGift;
  onSave: (body: GiftInput) => Promise<string | undefined>;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState(gift?.url ?? '');
  const [name, setName] = useState(gift?.name ?? '');
  const [price, setPrice] = useState(gift?.price != null ? gift.price.toLocaleString('es-CL') : '');
  const [imageUrl, setImageUrl] = useState(gift?.imageUrl ?? '');
  const [note, setNote] = useState(gift?.note ?? '');
  const [reading, setReading] = useState<'idle' | 'reading' | 'done' | 'empty'>('idle');
  const [lastRead, setLastRead] = useState(gift?.url ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  /** Completa lo que esté vacío con lo que se pueda leer de la tienda (el mismo lector de la wishlist). */
  async function readLink(value = url) {
    const link = value.trim();
    if (!/^https?:\/\/\S+\.\S+/.test(link) || link === lastRead) return;
    setLastRead(link);
    setReading('reading');
    try {
      const meta = await api<ProductMeta>('/api/wishlist/preview', { method: 'POST', body: { url: link } });
      if (meta.title) setName((n) => n || meta.title!.slice(0, GIFTS.maxName));
      if (meta.price != null) setPrice((p) => p || meta.price!.toLocaleString('es-CL'));
      if (meta.imageUrl) setImageUrl((i) => i || meta.imageUrl!);
      setReading(meta.title || meta.imageUrl || meta.price != null ? 'done' : 'empty');
    } catch {
      setReading('empty');
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = parseCLP(price);
    if (value !== null && !Number.isSafeInteger(value)) return setError('Escribe el precio en pesos');
    setSaving(true);
    setError(
      await onSave({ name, price: value, url: url.trim() || null, imageUrl: imageUrl.trim() || null, note: note.trim() || null }),
    );
    setSaving(false);
  }

  const field = `${input} w-full h-10 text-base`;

  return (
    <form onSubmit={submit} className="rounded-xl border border-line-soft p-3 space-y-3">
      <label className="block space-y-1">
        <span className="text-sm text-ink-soft">Link de la tienda (opcional)</span>
        <div className="flex gap-2">
          <input
            type="url"
            inputMode="url"
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onPaste={(e) => readLink(e.clipboardData.getData('text'))}
            onBlur={() => readLink()}
            maxLength={GIFTS.maxUrl}
            className={`${field} min-w-0`}
          />
          <button
            type="button"
            onClick={() => readLink()}
            aria-label="Leer link"
            className="size-10 shrink-0 flex items-center justify-center rounded-lg border border-line text-accent hover:bg-soft"
          >
            <Link2 size={18} />
          </button>
        </div>
        <span className="block text-xs text-ink-muted">
          {reading === 'reading' && 'Leyendo la página…'}
          {reading === 'done' && 'Listo: revisa lo que se completó.'}
          {reading === 'empty' && 'Esta tienda no entregó datos; complétalos a mano.'}
          {reading === 'idle' && 'Al pegarlo se completan el nombre, la imagen y el precio, si la tienda los publica.'}
        </span>
      </label>
      <div className="flex gap-3">
        <Thumb src={imageUrl.trim() || null} />
        <div className="flex-1 min-w-0 space-y-2">
          <input required placeholder="Qué regalo es" aria-label="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={GIFTS.maxName} className={field} />
          <input inputMode="numeric" placeholder="Precio (opcional)" aria-label="Precio en pesos" value={price} onChange={(e) => setPrice(e.target.value)} className={field} />
        </div>
      </div>
      <input placeholder="Link de la imagen (opcional)" aria-label="Link de la imagen" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} maxLength={GIFTS.maxUrl} className={field} />
      <textarea
        placeholder="Nota (opcional): talla, color, dónde se encuentra…"
        aria-label="Nota"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={GIFTS.maxNote}
        rows={2}
        className={`${input} w-full text-base`}
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="min-h-10 px-4 rounded-full text-sm text-ink-soft hover:text-accent">
          Cancelar
        </button>
        <button type="submit" disabled={saving || !name.trim()} className={primary}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

function Thumb({ src }: { src: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = src && failed !== src;
  return (
    <div className="size-16 shrink-0 rounded-lg bg-soft overflow-hidden flex items-center justify-center">
      {show ? (
        <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(src)} className="size-full object-cover" />
      ) : (
        <Gift className="text-ink-faint" size={24} aria-hidden="true" />
      )}
    </div>
  );
}
