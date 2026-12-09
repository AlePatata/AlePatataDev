import { Check, ExternalLink, Gift, Lightbulb, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { feel } from '../../cats/catBus';
import { formatCLP } from '../../app/format';
import { GIFTS, type GiftsState, type LiveGifts, type PublicGift } from '../../shared/cumpleGifts';
import { CumpleError, cumpleApi } from './api';
import { stamp, useActivityLoad, type Stamped } from './useCumpleLive';

// Lista de regalos de /cum (plan/22-regalos.md): reservar el que vas a regalar y sugerir ideas anónimas.

const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';
const input =
  'w-full bg-card rounded-xl border border-line px-4 text-base text-ink placeholder:text-ink-faint focus:border-mark focus:outline-none';

/** La lista llega en vivo; lo propio (qué reservé y qué sugerí) por HTTP. */
export function GiftsActivity({ live }: { live: Stamped<LiveGifts> | undefined }) {
  const [own, setOwn] = useState<Stamped<GiftsState>>();
  const [loadError, setLoadError] = useState<string>();
  const [busy, setBusy] = useState<number | 'new'>();
  const [error, setError] = useState<string>();
  const [suggesting, setSuggesting] = useState(false);

  useActivityLoad(
    () =>
      cumpleApi<GiftsState>('/gifts').then(
        (s) => {
          setOwn(stamp(s));
          setLoadError(undefined);
        },
        (e) => setLoadError(e.message),
      ),
  );

  if (!own) return <p className={`${card} p-6 text-center text-ink-muted`}>{loadError ?? 'Cargando…'}</p>;

  // La lista más nueva entre la que llegó en vivo y la respuesta a lo último que hice
  const gifts = live && live.at > own.at ? live.value.gifts : own.value.gifts;
  const claimed = new Set(own.value.claimed);
  const suggested = new Set(own.value.suggested);
  const mine = gifts.filter((g) => !g.suggested);
  const ideas = gifts.filter((g) => g.suggested);

  async function run(id: number | 'new', action: () => Promise<GiftsState>): Promise<boolean> {
    setBusy(id);
    setError(undefined);
    try {
      setOwn(stamp(await action()));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      // Si alguien se adelantó, la respuesta trae la lista al día
      const data = e instanceof CumpleError ? e.data : null;
      if (data && Array.isArray(data.gifts)) setOwn(stamp(data as unknown as GiftsState));
      return false;
    } finally {
      setBusy(undefined);
    }
  }

  const claim = (gift: PublicGift) =>
    run(gift.id, () => cumpleApi<GiftsState>(`/gifts/${gift.id}/claim`, {})).then(
      (ok) => ok && feel('orgulloso', { message: '¡Anotado! Nadie más lo va a regalar 🎁', cooldownMs: 0 }),
    );
  const release = (gift: PublicGift) => run(gift.id, () => cumpleApi<GiftsState>(`/gifts/${gift.id}/claim`, undefined, 'DELETE'));
  const remove = (gift: PublicGift) =>
    confirm(`¿Borrar tu sugerencia "${gift.name}"?`) &&
    run(gift.id, () => cumpleApi<GiftsState>(`/gifts/suggestions/${gift.id}`, undefined, 'DELETE'));

  const item = (gift: PublicGift) => (
    <GiftItem
      key={gift.id}
      gift={gift}
      mine={claimed.has(gift.id)}
      ownSuggestion={suggested.has(gift.id)}
      busy={busy === gift.id}
      onClaim={() => claim(gift)}
      onRelease={() => release(gift)}
      onRemove={() => remove(gift)}
    />
  );

  const canSuggest = suggested.size < GIFTS.maxSuggestionsPerVoter && gifts.length < GIFTS.maxGifts;

  return (
    <div className={`${card} p-4 sm:p-6 space-y-4`}>
      <div className="text-center">
        <h3 className="text-lg font-semibold text-ink flex items-center justify-center gap-2">
          <Gift size={20} className="text-accent" aria-hidden="true" />
          Regalos
        </h3>
        <p className="text-[11px] leading-snug text-ink-faint">
          Marca el que vas a regalar para que no se repita. Nadie ve quién lo marcó.
        </p>
      </div>

      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2" role="alert">{error}</p>}

      {mine.length ? (
        <ul className="space-y-2">{mine.map(item)}</ul>
      ) : (
        <p className="text-sm text-ink-muted text-center">Todavía no armo mi lista. ¡Sugiere algo mientras! 🎈</p>
      )}

      {ideas.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium text-ink-soft flex items-center gap-1.5">
            <Lightbulb size={16} className="text-accent" aria-hidden="true" />
            Ideas de los invitados
          </h4>
          <ul className="space-y-2">{ideas.map(item)}</ul>
        </div>
      )}

      {suggesting ? (
        <SuggestionForm
          busy={busy === 'new'}
          onCancel={() => setSuggesting(false)}
          onSave={async (body) => {
            if (await run('new', () => cumpleApi<GiftsState>('/gifts/suggestions', body))) {
              setSuggesting(false);
              feel('orgulloso', { message: '¡Gracias por la idea! 💡', cooldownMs: 0 });
            }
          }}
        />
      ) : canSuggest ? (
        <button
          type="button"
          onClick={() => setSuggesting(true)}
          className="h-11 w-full px-4 flex items-center justify-center gap-2 rounded-xl border border-line text-ink-soft font-medium hover:text-accent hover:border-accent"
        >
          <Plus size={18} /> Sugerir un regalo (anónimo)
        </button>
      ) : null}
    </div>
  );
}

function GiftItem({
  gift,
  mine,
  ownSuggestion,
  busy,
  onClaim,
  onRelease,
  onRemove,
}: {
  gift: PublicGift;
  mine: boolean;
  ownSuggestion: boolean;
  busy: boolean;
  onClaim: () => void;
  onRelease: () => void;
  onRemove: () => void;
}) {
  const taken = gift.claimed && !mine;
  return (
    <li className={`rounded-xl border p-3 flex gap-3 ${mine ? 'border-accent bg-soft' : 'border-line-soft'} ${taken ? 'opacity-60' : ''}`}>
      {!gift.suggested && <Thumb src={gift.imageUrl} />}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <p className={`font-medium text-ink break-words ${taken ? 'line-through decoration-ink-faint' : ''}`}>
            {gift.url ? (
              <a href={gift.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-accent">
                {gift.name} <ExternalLink size={14} className="inline -mt-0.5 text-accent" aria-label="(abre la tienda)" />
              </a>
            ) : (
              gift.name
            )}
          </p>
          {gift.price != null && <span className="text-sm font-semibold text-ink whitespace-nowrap">{formatCLP(gift.price)}</span>}
        </div>
        {gift.note && <p className="text-sm text-ink-muted break-words whitespace-pre-line">{gift.note}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {ownSuggestion && !taken && (
            <button
              type="button"
              disabled={busy}
              onClick={onRemove}
              aria-label={`Borrar tu sugerencia "${gift.name}"`}
              title="Borrar tu sugerencia"
              className="size-10 flex items-center justify-center rounded-full text-ink-faint hover:text-danger hover:bg-soft disabled:opacity-50"
            >
              <Trash2 size={16} />
            </button>
          )}
          {mine ? (
            <>
              <span className="text-sm font-medium text-accent flex items-center gap-1">
                <Check size={16} aria-hidden="true" /> Lo regalas tú
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={onRelease}
                className="min-h-10 px-3 flex items-center gap-1.5 rounded-full border border-line text-sm text-ink-soft hover:text-danger hover:border-danger disabled:opacity-50"
              >
                <X size={16} /> Soltar
              </button>
            </>
          ) : taken ? (
            <span className="text-sm text-ink-muted">Alguien ya lo va a regalar</span>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={onClaim}
              className="min-h-10 px-4 flex items-center gap-1.5 rounded-full bg-accent text-on-accent text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
            >
              <Gift size={16} /> Yo lo regalo
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function SuggestionForm({
  busy,
  onSave,
  onCancel,
}: {
  busy: boolean;
  onSave: (body: { name: string; url: string | null; note: string | null }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({ name, url: url.trim() || null, note: note.trim() || null });
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-line-soft p-3 space-y-2">
      <p className="text-sm text-ink-soft">
        Tu idea queda en la lista sin tu nombre, y cualquiera la puede marcar para regalarla.
      </p>
      <input
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={GIFTS.maxName}
        placeholder="Qué regalo es"
        aria-label="Qué regalo es"
        className={`${input} h-12`}
      />
      <input
        type="url"
        inputMode="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        maxLength={GIFTS.maxUrl}
        placeholder="Link (opcional)"
        aria-label="Link de la tienda (opcional)"
        className={`${input} h-12`}
      />
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={GIFTS.maxNote}
        rows={2}
        placeholder="Nota (opcional)"
        aria-label="Nota (opcional)"
        className={`${input} py-2`}
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="min-h-10 px-4 rounded-full text-sm text-ink-soft hover:text-accent">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="min-h-10 px-4 flex items-center gap-1.5 rounded-full bg-accent text-on-accent text-sm font-medium hover:bg-accent-hover disabled:opacity-50"
        >
          <Lightbulb size={16} /> Sugerir
        </button>
      </div>
    </form>
  );
}

/** Imagen de la tienda; si no carga (o no hay), un ícono. */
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
