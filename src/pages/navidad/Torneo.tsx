import { CalendarClock, Check, Crown, ExternalLink, Gift, ListOrdered, Minus, Pencil, Play, Plus, RefreshCw, Shuffle, Swords, Trash2, Trophy, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { feel } from '../../cats/catBus';
import {
  TOURNAMENT_LIMITS as L,
  activityLeaders,
  champion,
  drawSeeds,
  normalizeBracket,
  placeSeed,
  resolveBracket,
  scoreboard,
  setWinner,
  videoEmbed,
  type Bracket,
  type BracketMatch,
  type TournamentActivity,
  type TournamentActivityInput,
  type TournamentResponse,
  type TournamentTeam,
  type TournamentTeamInput,
} from '../../shared/torneo';
import { Segmented } from './Segmented';
import { ApiError, card, errorBox, errorText, iconButton, input, narrowInput, primary, saved, secondary, type Api } from './shared';

// Torneo familiar navideño (plan/23-torneo.md): scoreboard, actividades y llaves de 8 equipos.

type View = 'puntajes' | 'actividades' | 'llaves';
const VIEW_KEY = 'navidad-torneo-view';
const VIEWS: View[] = ['puntajes', 'actividades', 'llaves'];
/** Sin polling: al volver a la pestaña se recarga solo si pasó este rato. */
const STALE_MS = 30_000;

/** Qué formulario está abierto: solo uno a la vez. */
type Editing =
  | { kind: 'newTeam' }
  | { kind: 'team'; id: number }
  | { kind: 'newActivity' }
  | { kind: 'activity'; id: number }
  | { kind: 'scores'; id: number }
  | null;

/** Guarda algo y devuelve el error para mostrarlo en el formulario. */
type Run = (action: () => Promise<unknown>) => Promise<string | undefined>;

const points = (n: number) => `${n.toLocaleString('es-CL')} ${Math.abs(n) === 1 ? 'pt' : 'pts'}`;
const teamLabel = (t: TournamentTeam | undefined) => (t ? `${t.emoji ? `${t.emoji} ` : ''}${t.name}` : '');

export default function Torneo({ api, onUnauthorized }: { api: Api; onUnauthorized: () => void }) {
  const [data, setData] = useState<TournamentResponse>();
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [loadError, setLoadError] = useState<string>();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<Editing>(null);
  const [view, setView] = useState<View>(() => {
    const v = saved.get(VIEW_KEY) as View | null;
    return v && VIEWS.includes(v) ? v : 'puntajes';
  });
  const loadedAt = useRef(0);

  const fail = useCallback(
    (e: unknown) => {
      // Cambió la contraseña: se vuelve a pedir
      if (e instanceof ApiError && e.status === 401) {
        onUnauthorized();
        return undefined;
      }
      return errorText(e);
    },
    [onUnauthorized],
  );

  useEffect(() => {
    let cancelled = false;
    api<TournamentResponse>('/torneo')
      .then((d) => {
        if (cancelled) return;
        loadedAt.current = Date.now();
        setData(d);
        setLoadError(undefined);
      })
      .catch((e) => !cancelled && setLoadError(fail(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [api, version, fail]);

  const reload = useCallback(() => {
    setLoading(true);
    setVersion((v) => v + 1);
  }, []);

  // Al volver a la pestaña (p. ej. después de jugar), se ven los puntos que anotaron otros
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > STALE_MS) reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  const run: Run = async (action) => {
    setError(undefined);
    try {
      await action();
      setEditing(null);
      reload();
    } catch (e) {
      return fail(e);
    }
  };

  async function remove(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError(fail(e));
    }
    reload();
  }

  /** Cambio de las llaves: se ve al tiro (la lógica es la misma del Worker) y se guarda detrás. */
  async function updateBracket(next: Bracket, request: () => Promise<unknown>) {
    setError(undefined);
    setData((d) => d && { ...d, bracket: next });
    try {
      await request();
      loadedAt.current = Date.now();
    } catch (e) {
      setError(fail(e));
      reload();
    }
  }

  if (loadError && !data) return <p className={`${card} p-6 text-center text-ink-muted`}>{loadError}</p>;
  if (!data) return <p className="text-ink-muted text-center py-16">Preparando el torneo…</p>;

  const changeView = (v: View) => {
    setView(v);
    setEditing(null);
    saved.set(VIEW_KEY, v);
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h1 className="text-2xl font-bold text-ink">Torneo navideño</h1>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="h-10 px-3 -mr-2 flex items-center gap-1.5 rounded-full text-sm text-ink-muted hover:text-accent hover:bg-soft disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? 'motion-safe:animate-spin' : ''} />
          Actualizar
        </button>
      </div>

      <Segmented
        label="Torneo"
        className="mb-5"
        value={view}
        onChange={changeView}
        options={[
          { value: 'puntajes', label: <><ListOrdered size={16} /> Puntajes</> },
          { value: 'actividades', label: <><Gift size={16} /> Actividades</> },
          { value: 'llaves', label: <><Swords size={16} /> Llaves</> },
        ]}
      />

      {(error || loadError) && <p className={`${errorBox} mb-4`}>{error ?? loadError}</p>}

      {view === 'puntajes' && <Scores data={data} editing={editing} setEditing={setEditing} api={api} run={run} remove={remove} />}
      {view === 'actividades' && <Activities data={data} editing={editing} setEditing={setEditing} api={api} run={run} remove={remove} />}
      {view === 'llaves' && <BracketView data={data} api={api} update={updateBracket} />}
    </>
  );
}

interface SectionProps {
  data: TournamentResponse;
  editing: Editing;
  setEditing: (e: Editing) => void;
  api: Api;
  run: Run;
  remove: (action: () => Promise<unknown>) => Promise<void>;
}

/* ---------------------------------------------------------------- Puntajes */

const MEDALS = ['🥇', '🥈', '🥉'];

function Scores({ data, editing, setEditing, api, run, remove }: SectionProps) {
  const rows = scoreboard(data.teams, data.activities);
  const anyPoints = rows.some((r) => r.played > 0);
  const best = Math.max(1, ...rows.map((r) => r.total));
  const scored = data.activities.filter((a) => Object.keys(a.scores).length > 0).length;

  return (
    <div className="space-y-6">
      <section>
        {rows.length === 0 ? (
          <div className={`${card} p-8 text-center text-ink-muted`}>
            <Users className="mx-auto mb-2 text-accent" size={32} />
            Todavía no hay equipos. Agrega el primero abajo.
          </div>
        ) : (
          <>
            <p className="text-sm text-ink-muted mb-2">
              {anyPoints
                ? `Después de ${scored} de ${data.activities.length} ${data.activities.length === 1 ? 'actividad' : 'actividades'}`
                : 'Todavía no hay puntos: se anotan en Actividades.'}
            </p>
            <ol className={`${card} divide-y divide-line-soft`}>
              {rows.map((row) => {
                const medal = anyPoints && row.rank <= 3 ? MEDALS[row.rank - 1] : null;
                return (
                  <li key={row.team.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-8 shrink-0 text-center text-lg font-bold text-ink-muted tabular-nums" aria-label={`Lugar ${row.rank}`}>
                      {medal ?? row.rank}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-ink break-words">{teamLabel(row.team)}</span>
                        <span className="text-lg font-bold text-ink tabular-nums whitespace-nowrap">{points(row.total)}</span>
                      </div>
                      {row.team.members && <p className="text-sm text-ink-muted break-words">{row.team.members}</p>}
                      <div className="mt-1.5 h-1.5 rounded-full bg-soft overflow-hidden" aria-hidden>
                        <div
                          className="h-full rounded-full motion-safe:transition-[width] duration-500"
                          style={{ width: `${(Math.max(0, row.total) / best) * 100}%`, background: 'var(--color-chart-strong)' }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink mb-2">Equipos</h2>
        <ul className="space-y-2">
          {data.teams.map((team) =>
            editing?.kind === 'team' && editing.id === team.id ? (
              <li key={team.id}>
                <TeamForm
                  team={team}
                  onCancel={() => setEditing(null)}
                  onSave={(body) => run(() => api(`/torneo/teams/${team.id}`, { method: 'PATCH', body }))}
                />
              </li>
            ) : (
              <li key={team.id} className={`${card} flex items-center gap-2 pl-4 pr-1 py-1`}>
                <div className="flex-1 min-w-0 py-1">
                  <p className="font-medium text-ink break-words">{teamLabel(team)}</p>
                  {team.members && <p className="text-sm text-ink-muted break-words">{team.members}</p>}
                </div>
                <button aria-label={`Editar ${team.name}`} onClick={() => setEditing({ kind: 'team', id: team.id })} className={iconButton}>
                  <Pencil size={16} />
                </button>
                <button
                  aria-label={`Borrar ${team.name}`}
                  onClick={() =>
                    confirm(`¿Borrar el equipo ${team.name}? Se borran sus puntos y sale de las llaves.`) &&
                    remove(() => api(`/torneo/teams/${team.id}`, { method: 'DELETE' }))
                  }
                  className={iconButton}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ),
          )}
        </ul>
        {editing?.kind === 'newTeam' ? (
          <div className="mt-2">
            <TeamForm onCancel={() => setEditing(null)} onSave={(body) => run(() => api('/torneo/teams', { method: 'POST', body }))} />
          </div>
        ) : (
          data.teams.length < L.maxTeams && (
            <button onClick={() => setEditing({ kind: 'newTeam' })} className={`${primary} mt-3 w-full h-12 flex items-center justify-center gap-2`}>
              <Plus size={18} /> Agregar equipo
            </button>
          )
        )}
      </section>
    </div>
  );
}

function TeamForm({ team, onSave, onCancel }: { team?: TournamentTeam; onSave: (body: TournamentTeamInput) => Promise<string | undefined>; onCancel: () => void }) {
  const [name, setName] = useState(team?.name ?? '');
  const [emoji, setEmoji] = useState(team?.emoji ?? '');
  const [members, setMembers] = useState(team?.members ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(await onSave({ name, emoji: emoji.trim() || null, members: members.trim() || null }));
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className={`${card} p-4 space-y-3`}>
      <div className="flex gap-2">
        <input aria-label="Emoji" placeholder="🦌" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={L.maxEmoji} className={`${narrowInput} text-center`} />
        <input required autoFocus aria-label="Nombre del equipo" placeholder="Nombre del equipo" value={name} onChange={(e) => setName(e.target.value)} maxLength={L.maxName} className={input} />
      </div>
      <input aria-label="Integrantes" placeholder="Integrantes (opcional)" value={members} onChange={(e) => setMembers(e.target.value)} maxLength={L.maxMembers} className={input} />
      {error && <p className={errorBox}>{error}</p>}
      <FormButtons saving={saving} label={team ? 'Guardar' : 'Agregar'} onCancel={onCancel} />
    </form>
  );
}

function FormButtons({ saving, label, onCancel }: { saving: boolean; label: string; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onCancel} className={secondary}>
        Cancelar
      </button>
      <button type="submit" disabled={saving} className={primary}>
        {saving ? 'Guardando…' : label}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------- Actividades */

function Activities({ data, editing, setEditing, api, run, remove }: SectionProps) {
  const teams = new Map(data.teams.map((t) => [t.id, t]));

  return (
    <div className="space-y-3">
      {data.activities.length === 0 && editing?.kind !== 'newActivity' && (
        <div className={`${card} p-8 text-center text-ink-muted`}>
          <Gift className="mx-auto mb-2 text-accent" size={32} />
          Todavía no hay actividades. Agrega la primera con su premio.
        </div>
      )}

      <ol className="space-y-3">
        {data.activities.map((activity, i) => {
          if (editing?.kind === 'activity' && editing.id === activity.id) {
            return (
              <li key={activity.id}>
                <ActivityForm
                  activity={activity}
                  onCancel={() => setEditing(null)}
                  onSave={(body) => run(() => api(`/torneo/activities/${activity.id}`, { method: 'PATCH', body }))}
                />
              </li>
            );
          }
          const leaders = activityLeaders(activity);
          const results = Object.entries(activity.scores)
            .map(([id, p]) => ({ team: teams.get(Number(id)), points: p, id: Number(id) }))
            .filter((r) => r.team)
            .sort((a, b) => b.points - a.points);
          return (
            <li key={activity.id} className={`${card} p-4`}>
              <div className="flex items-start gap-3">
                <span className="size-8 shrink-0 rounded-full bg-soft text-accent font-bold flex items-center justify-center tabular-nums">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg font-semibold text-ink break-words leading-tight mt-0.5">{activity.name}</h2>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-sm">
                    {activity.when && (
                      <span className="flex items-center gap-1 text-ink-muted">
                        <CalendarClock size={14} /> {activity.when}
                      </span>
                    )}
                    {activity.prize && (
                      <span className="flex items-center gap-1 text-ink-soft font-medium">
                        <Trophy size={14} className="text-accent" /> {activity.prize}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 -mr-2 -mt-1">
                  <button aria-label={`Editar ${activity.name}`} onClick={() => setEditing({ kind: 'activity', id: activity.id })} className={iconButton}>
                    <Pencil size={16} />
                  </button>
                  <button
                    aria-label={`Borrar ${activity.name}`}
                    onClick={() =>
                      confirm(`¿Borrar la actividad ${activity.name} y sus puntos?`) &&
                      remove(() => api(`/torneo/activities/${activity.id}`, { method: 'DELETE' }))
                    }
                    className={iconButton}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              {activity.rules && <p className="text-sm text-ink-muted mt-2 whitespace-pre-line break-words">{activity.rules}</p>}
              {activity.videoUrl && <ActivityVideo key={activity.videoUrl} url={activity.videoUrl} name={activity.name} />}

              {editing?.kind === 'scores' && editing.id === activity.id ? (
                <ScoresForm
                  activity={activity}
                  teams={data.teams}
                  onCancel={() => setEditing(null)}
                  onSave={(scores) => run(() => api(`/torneo/activities/${activity.id}/scores`, { method: 'PUT', body: { scores } }))}
                />
              ) : (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {results.map((r) => {
                    const leader = leaders.includes(r.id);
                    return (
                      <span
                        key={r.id}
                        className={`h-8 px-3 rounded-full text-sm flex items-center gap-1.5 ${
                          leader ? 'bg-accent text-on-accent font-semibold' : 'bg-soft text-ink-soft'
                        }`}
                      >
                        {leader && <Trophy size={14} />}
                        {teamLabel(r.team)} · <span className="tabular-nums">{r.points.toLocaleString('es-CL')}</span>
                      </span>
                    );
                  })}
                  {results.length === 0 && <span className="text-sm text-ink-faint">Sin puntos todavía.</span>}
                  {data.teams.length > 0 && (
                    <button
                      onClick={() => setEditing({ kind: 'scores', id: activity.id })}
                      className="ml-auto h-10 px-3 rounded-full text-sm font-medium text-accent hover:bg-soft flex items-center gap-1.5"
                    >
                      <Pencil size={14} /> {results.length ? 'Cambiar puntos' : 'Anotar puntos'}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {editing?.kind === 'newActivity' ? (
        <ActivityForm onCancel={() => setEditing(null)} onSave={(body) => run(() => api('/torneo/activities', { method: 'POST', body }))} />
      ) : (
        data.activities.length < L.maxActivities && (
          <button onClick={() => setEditing({ kind: 'newActivity' })} className={`${primary} w-full h-12 flex items-center justify-center gap-2`}>
            <Plus size={18} /> Agregar actividad
          </button>
        )
      )}
      {data.teams.length === 0 && data.activities.length > 0 && (
        <p className="text-sm text-ink-muted text-center">Para anotar puntos, primero agrega los equipos en Puntajes.</p>
      )}
    </div>
  );
}

function ActivityForm({
  activity,
  onSave,
  onCancel,
}: {
  activity?: TournamentActivity;
  onSave: (body: TournamentActivityInput) => Promise<string | undefined>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(activity?.name ?? '');
  const [when, setWhen] = useState(activity?.when ?? '');
  const [prize, setPrize] = useState(activity?.prize ?? '');
  const [rules, setRules] = useState(activity?.rules ?? '');
  const [videoUrl, setVideoUrl] = useState(activity?.videoUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(await onSave({ name, when: when.trim() || null, prize: prize.trim() || null, rules: rules.trim() || null, videoUrl: videoUrl.trim() || null }));
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className={`${card} p-4 space-y-3`}>
      <input required autoFocus aria-label="Actividad" placeholder="Actividad (p. ej. Bingo)" value={name} onChange={(e) => setName(e.target.value)} maxLength={L.maxName} className={input} />
      <div className="flex flex-col md:flex-row gap-3">
        <input aria-label="Cuándo" placeholder="Cuándo (p. ej. 24 dic · 19:00)" value={when} onChange={(e) => setWhen(e.target.value)} maxLength={L.maxWhen} className={input} />
        <input aria-label="Premio" placeholder="Premio (opcional)" value={prize} onChange={(e) => setPrize(e.target.value)} maxLength={L.maxPrize} className={input} />
      </div>
      <textarea
        aria-label="Reglas"
        placeholder="Reglas y cómo se reparten los puntos (opcional)"
        value={rules}
        onChange={(e) => setRules(e.target.value)}
        maxLength={L.maxRules}
        rows={3}
        className={`${input} h-auto py-2`}
      />
      <label className="block space-y-1">
        <input
          type="url"
          inputMode="url"
          aria-label="Link del video"
          placeholder="Link del video de TikTok o Instagram (opcional)"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          maxLength={L.maxUrl}
          className={input}
        />
        {videoUrl.trim() && !videoEmbed(videoUrl.trim()) && (
          <span className="block text-xs text-ink-muted">
            Este link se va a mostrar como link, no como video. Para verlo aquí mismo, copia el link completo del video desde el navegador
            (los links cortos como vm.tiktok.com no sirven).
          </span>
        )}
      </label>
      {error && <p className={errorBox}>{error}</p>}
      <FormButtons saving={saving} label={activity ? 'Guardar' : 'Agregar'} onCancel={onCancel} />
    </form>
  );
}

const PROVIDER_NAMES = { tiktok: 'TikTok', instagram: 'Instagram' } as const;

/**
 * El video de la actividad: TikTok e Instagram se ven aquí mismo (el reproductor se carga solo al tocar "Ver
 * video", para no traer sus scripts con cada visita); cualquier otro link se abre aparte.
 */
function ActivityVideo({ url, name }: { url: string; name: string }) {
  const [open, setOpen] = useState(false);
  const embed = videoEmbed(url);
  const external = (
    <a href={url} target="_blank" rel="noopener noreferrer" className="h-10 px-3 -ml-3 rounded-full text-sm text-accent hover:bg-soft inline-flex items-center gap-1.5">
      <ExternalLink size={14} /> {embed ? `Abrir en ${PROVIDER_NAMES[embed.provider]}` : 'Ver video'}
    </a>
  );
  if (!embed) return <div className="mt-2">{external}</div>;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-x-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="h-10 px-3 -ml-3 rounded-full text-sm font-medium text-accent hover:bg-soft inline-flex items-center gap-1.5"
        >
          <Play size={14} /> {open ? 'Ocultar video' : 'Ver video'}
        </button>
        {open && external}
      </div>
      {open && (
        <iframe
          src={embed.embedUrl}
          title={`Video de ${name}`}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="mt-2 w-full max-w-[340px] mx-auto block rounded-xl border border-line-soft bg-soft"
          style={{ height: embed.provider === 'tiktok' ? 600 : 640 }}
        />
      )}
    </div>
  );
}

/** "12" → 12, "-3" → -3, "" → null, otra cosa → NaN. */
const parsePoints = (s: string) => (s.trim() === '' ? null : /^[-−]?\d+$/.test(s.trim()) ? Number(s.trim().replace('−', '-')) : NaN);

function ScoresForm({
  activity,
  teams,
  onSave,
  onCancel,
}: {
  activity: TournamentActivity;
  teams: TournamentTeam[];
  onSave: (scores: Record<number, number | null>) => Promise<string | undefined>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(teams.map((t) => [t.id, activity.scores[t.id] !== undefined ? String(activity.scores[t.id]) : ''])),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const set = (id: number, value: string) => setValues((v) => ({ ...v, [id]: value }));
  const step = (id: number, delta: number) => {
    const current = parsePoints(values[id] ?? '');
    set(id, String((Number.isNaN(current) ? 0 : (current ?? 0)) + delta));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const scores: Record<number, number | null> = {};
    for (const t of teams) {
      const p = parsePoints(values[t.id] ?? '');
      if (Number.isNaN(p)) return setError(`Los puntos de ${t.name} deben ser un número entero`);
      scores[t.id] = p;
    }
    setSaving(true);
    setError(await onSave(scores));
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="mt-3 pt-3 border-t border-line-soft space-y-2">
      <p className="text-sm text-ink-muted">Puntos de cada equipo. Vacío = no jugó.</p>
      {teams.map((t) => (
        <div key={t.id} className="flex items-center gap-2">
          <span className="flex-1 min-w-0 text-ink break-words">{teamLabel(t)}</span>
          <button type="button" aria-label={`Restar un punto a ${t.name}`} onClick={() => step(t.id, -1)} className={`${iconButton} border border-line text-ink-muted`}>
            <Minus size={16} />
          </button>
          <input
            inputMode="numeric"
            aria-label={`Puntos de ${t.name}`}
            placeholder="—"
            value={values[t.id] ?? ''}
            onChange={(e) => set(t.id, e.target.value)}
            className={`${narrowInput} text-center tabular-nums px-1`}
          />
          <button type="button" aria-label={`Sumar un punto a ${t.name}`} onClick={() => step(t.id, 1)} className={`${iconButton} border border-line text-ink-muted`}>
            <Plus size={16} />
          </button>
        </div>
      ))}
      {error && <p className={errorBox}>{error}</p>}
      <FormButtons saving={saving} label="Guardar puntos" onCancel={onCancel} />
    </form>
  );
}

/* ------------------------------------------------------------------ Llaves */

const ROUND_NAMES = ['Cuartos', 'Semis', 'Final'];

function BracketView({ data, api, update }: { data: TournamentResponse; api: Api; update: (next: Bracket, request: () => Promise<unknown>) => Promise<void> }) {
  const [editingBracket, setEditingBracket] = useState(false);
  const { bracket } = data;
  const teams = new Map(data.teams.map((t) => [t.id, t]));
  const rounds = resolveBracket(bracket);
  const winner = champion(bracket);
  const hasResults = bracket.winners.some((w) => w !== null);

  function pickWinner(match: BracketMatch, team: number | null) {
    if (team === null) return;
    const next = setWinner(bracket, match.index, match.winner === team ? null : team);
    if (!next) return;
    const final = match.index === bracket.winners.length - 1;
    if (final && next.winners[match.index] !== null) feel('orgulloso', { message: `¡${teams.get(team)?.name} campeón! 🏆`, cooldownMs: 0 });
    void update({ ...bracket, ...next }, () => api(`/torneo/bracket/matches/${match.index}`, { method: 'PUT', body: { winner: next.winners[match.index] } }));
  }

  function changeSeeds(seeds: (number | null)[]) {
    const next = normalizeBracket({ seeds, winners: bracket.winners });
    void update({ ...bracket, ...next }, () => api('/torneo/bracket', { method: 'PATCH', body: { seeds: next.seeds } }));
  }

  if (data.teams.length < 2) {
    return (
      <div className={`${card} p-8 text-center text-ink-muted`}>
        <Swords className="mx-auto mb-2 text-accent" size={32} />
        Para armar las llaves se necesitan al menos 2 equipos. Agrégalos en Puntajes.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-ink break-words">{bracket.title ?? 'Llaves'}</h2>
          {bracket.prize && (
            <p className="flex items-center gap-1 text-sm text-ink-soft font-medium mt-0.5">
              <Trophy size={14} className="text-accent" /> {bracket.prize}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditingBracket((e) => !e)}
          className={`${editingBracket ? primary : secondary} shrink-0 flex items-center gap-1.5`}
        >
          {editingBracket ? (
            <>
              <Check size={16} /> Listo
            </>
          ) : (
            <>
              <Pencil size={16} /> Editar llaves
            </>
          )}
        </button>
      </div>

      {editingBracket && (
        <BracketEditor
          key={`${bracket.title}|${bracket.prize}`}
          bracket={bracket}
          teams={data.teams}
          hasResults={hasResults}
          onSeeds={changeSeeds}
          onDetails={(body) => update({ ...bracket, ...body }, () => api('/torneo/bracket', { method: 'PATCH', body }))}
        />
      )}

      {editingBracket && <p className="text-sm text-ink-muted">Toca un equipo para darlo como ganador del partido; tócalo otra vez para quitarlo.</p>}

      {/* En el celular la final y el campeón quedan a la derecha, fuera de la pantalla */}
      <div className="md:hidden">
        {winner !== null ? (
          <p className="rounded-2xl bg-accent text-on-accent px-4 py-3 font-semibold flex items-center gap-2">
            <Crown size={20} className="shrink-0" /> Campeón: {teamLabel(teams.get(winner))}
          </p>
        ) : (
          <p className="text-xs text-ink-muted">Desliza hacia el lado para ver la final →</p>
        )}
      </div>

      {/* Columnas con flex: cada partido ocupa la mitad del alto de los dos que lo alimentan, y las líneas son bordes */}
      <div className="overflow-x-auto -mx-4 px-4 pb-2">
        <div className="flex gap-6 min-w-max">
          {rounds.map((round, r) => (
            <div key={r} className="w-40 flex flex-col">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted text-center mb-1">{ROUND_NAMES[r]}</h3>
              <div className="flex-1 flex flex-col">
                {round.map((match, i) => (
                  <div key={match.index} className="relative flex-1 flex items-center py-2">
                    {r > 0 && <span aria-hidden className="absolute -left-3 top-1/2 w-3 border-t border-line" />}
                    {r < rounds.length - 1 ? (
                      <span
                        aria-hidden
                        className={`absolute -right-3 w-3 border-r border-line ${i % 2 === 0 ? 'top-1/2 bottom-0 border-t rounded-tr-lg' : 'top-0 bottom-1/2 border-b rounded-br-lg'}`}
                      />
                    ) : (
                      <span aria-hidden className="absolute -right-3 top-1/2 w-3 border-t border-line" />
                    )}
                    <MatchCard match={match} teams={teams} editable={editingBracket} onPick={(team) => pickWinner(match, team)} />
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="w-36 flex flex-col">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted text-center mb-1">Campeón</h3>
            <div className="relative flex-1 flex items-center">
              <span aria-hidden className="absolute -left-3 top-1/2 w-3 border-t border-line" />
              <div
                className={`w-full rounded-2xl border p-3 text-center ${winner !== null ? 'bg-accent text-on-accent border-accent shadow-md' : 'bg-card border-dashed border-line text-ink-faint'}`}
              >
                <Crown className="mx-auto mb-1" size={28} />
                <p className="font-bold break-words">{winner !== null ? teamLabel(teams.get(winner)) : 'Por definir'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MatchCard({
  match,
  teams,
  editable,
  onPick,
}: {
  match: BracketMatch;
  teams: Map<number, TournamentTeam>;
  editable: boolean;
  onPick: (team: number | null) => void;
}) {
  return (
    <div className="w-full rounded-xl border border-line-soft bg-card shadow-sm overflow-hidden divide-y divide-line-soft">
      {[match.a, match.b].map((id, side) => {
        const won = id !== null && match.winner === id;
        const lost = id !== null && match.winner !== null && !won;
        const label = id === null ? 'Por definir' : teamLabel(teams.get(id));
        const className = `w-full min-h-10 px-2.5 py-1.5 flex items-center gap-1.5 text-left text-sm ${
          won ? 'bg-soft text-ink font-semibold' : lost ? 'text-ink-faint' : id === null ? 'text-ink-faint italic' : 'text-ink'
        }`;
        const content = (
          <>
            <span className="flex-1 min-w-0 break-words leading-tight">{label}</span>
            {won && <Crown size={14} className="shrink-0 text-accent" aria-label="Ganador" />}
          </>
        );
        return editable && id !== null ? (
          <button key={side} type="button" onClick={() => onPick(id)} aria-pressed={won} className={`${className} hover:bg-card-hover`}>
            {content}
          </button>
        ) : (
          <div key={side} className={className}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

function BracketEditor({
  bracket,
  teams,
  hasResults,
  onSeeds,
  onDetails,
}: {
  bracket: Bracket;
  teams: TournamentTeam[];
  hasResults: boolean;
  onSeeds: (seeds: (number | null)[]) => void;
  onDetails: (body: { title: string | null; prize: string | null }) => Promise<void>;
}) {
  const [title, setTitle] = useState(bracket.title ?? '');
  const [prize, setPrize] = useState(bracket.prize ?? '');
  const changed = (title.trim() || null) !== bracket.title || (prize.trim() || null) !== bracket.prize;

  function draw() {
    if (hasResults && !confirm('¿Sortear de nuevo? Se borran los resultados de las llaves.')) return;
    onSeeds(drawSeeds(teams.map((t) => t.id)));
  }

  const select = (at: number) => (
    <select
      aria-label={`Equipo ${at + 1} de las llaves`}
      value={bracket.seeds[at] ?? ''}
      onChange={(e) => onSeeds(placeSeed(bracket.seeds, at, e.target.value ? Number(e.target.value) : null))}
      className={`${input} min-w-0 px-2`}
    >
      <option value="">— Vacío —</option>
      {teams.map((t) => (
        <option key={t.id} value={t.id}>
          {teamLabel(t)}
        </option>
      ))}
    </select>
  );

  return (
    <div className={`${card} p-4 space-y-4`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onDetails({ title: title.trim() || null, prize: prize.trim() || null });
        }}
        className="space-y-2"
      >
        <div className="flex flex-col md:flex-row gap-2">
          <input aria-label="Qué se juega" placeholder="Qué se juega (p. ej. Ping-pong)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={L.maxTitle} className={input} />
          <input aria-label="Premio de las llaves" placeholder="Premio (opcional)" value={prize} onChange={(e) => setPrize(e.target.value)} maxLength={L.maxPrize} className={input} />
        </div>
        {changed && (
          <button type="submit" className={`${primary} w-full md:w-auto`}>
            Guardar título y premio
          </button>
        )}
      </form>

      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="font-semibold text-ink">Cuartos de final</h3>
          <button type="button" onClick={draw} className={`${secondary} flex items-center gap-1.5`}>
            <Shuffle size={16} /> Sortear
          </button>
        </div>
        <p className="text-sm text-ink-muted mb-2">Si eliges un equipo que ya estaba en otra llave, se intercambian. Si falta su rival, pasa libre.</p>
        <ol className="space-y-2">
          {[0, 1, 2, 3].map((m) => (
            <li key={m} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-sm text-ink-muted tabular-nums">{m + 1}.</span>
              {select(2 * m)}
              <span className="text-xs text-ink-faint shrink-0">vs</span>
              {select(2 * m + 1)}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
