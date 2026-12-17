// Torneo familiar navideño (plan/23-torneo.md): tipos de la API y lógica pura de las llaves y el
// scoreboard, compartidos entre la página y el Worker.

export interface TournamentTeam {
  id: number;
  name: string;
  emoji: string | null;
  members: string | null;
}

export interface TournamentActivity {
  id: number;
  name: string;
  when: string | null;
  prize: string | null;
  rules: string | null;
  /** Video de TikTok o Instagram (u otro link) que muestra la actividad. */
  videoUrl: string | null;
  /** Puntos por id de equipo; un equipo que no está, no jugó (o no se anotó). */
  scores: Record<number, number>;
}

/** Semillas y ganadores de las llaves. `seeds` tiene `BRACKET_SIZE` lugares y `winners` uno menos. */
export interface BracketSlots {
  seeds: (number | null)[];
  winners: (number | null)[];
}

export interface Bracket extends BracketSlots {
  title: string | null;
  prize: string | null;
}

export interface TournamentResponse {
  teams: TournamentTeam[];
  activities: TournamentActivity[];
  bracket: Bracket;
}

export interface TournamentTeamInput {
  name: string;
  emoji?: string | null;
  members?: string | null;
}

export interface TournamentActivityInput {
  name: string;
  when?: string | null;
  prize?: string | null;
  rules?: string | null;
  videoUrl?: string | null;
}

export interface TournamentScoresInput {
  scores: Record<string, number | null>;
}

export interface BracketPatch {
  title?: string | null;
  prize?: string | null;
  seeds?: (number | null)[];
}

/** Eliminación simple de 8: cuartos, semis y final. */
export const BRACKET_SIZE = 8;

export const TOURNAMENT_LIMITS = {
  maxTeams: 16,
  maxActivities: 40,
  maxName: 40,
  maxEmoji: 16,
  maxMembers: 200,
  maxWhen: 40,
  maxPrize: 120,
  maxRules: 600,
  maxUrl: 2000,
  maxTitle: 80,
  maxPoints: 10_000,
} as const;

export interface BracketMatch {
  /** Posición en `winners`: primero los cuartos, después las semis, al final la final. */
  index: number;
  round: number;
  a: number | null;
  b: number | null;
  winner: number | null;
}

const slot = (list: readonly (number | null)[], i: number) => list[i] ?? null;

/**
 * Deja las llaves consistentes: semillas desconocidas (equipo borrado) o repetidas quedan vacías, y un
 * ganador que no juega su partido (porque cambió algo antes) se descarta, con lo que también se descartan
 * los que dependían de él en las rondas siguientes.
 */
export function normalizeBracket(state: BracketSlots, teamIds?: ReadonlySet<number>): BracketSlots {
  const seen = new Set<number>();
  const seeds = Array.from({ length: BRACKET_SIZE }, (_, i) => {
    const id = slot(state.seeds, i);
    if (id === null || (teamIds && !teamIds.has(id)) || seen.has(id)) return null;
    seen.add(id);
    return id;
  });
  const winners = resolveBracket({ seeds, winners: state.winners }).flat().map((m) => m.winner);
  return { seeds, winners };
}

/** Los partidos por ronda (cuartos, semis, final), con quién juega cada uno según lo anterior. */
export function resolveBracket(state: BracketSlots): BracketMatch[][] {
  const rounds: BracketMatch[][] = [];
  let players = Array.from({ length: BRACKET_SIZE }, (_, i) => slot(state.seeds, i));
  let index = 0;
  while (players.length > 1) {
    const round: BracketMatch[] = [];
    for (let i = 0; i < players.length; i += 2) {
      const a = players[i];
      const b = players[i + 1];
      const wanted = slot(state.winners, index);
      // Si falta uno de los dos, el que está puede pasar igual (pase libre)
      const winner = wanted !== null && (wanted === a || wanted === b) ? wanted : null;
      round.push({ index: index++, round: rounds.length, a, b, winner });
    }
    rounds.push(round);
    players = round.map((m) => m.winner);
  }
  return rounds;
}

/** El ganador de la final, o `null`. */
export const champion = (state: BracketSlots) => resolveBracket(state).at(-1)?.[0].winner ?? null;

/**
 * Da `winner` como ganador del partido `index` (o lo quita con `null`). Devuelve `null` si ese partido no
 * existe o ese equipo no lo juega.
 */
export function setWinner(state: BracketSlots, index: number, winner: number | null): BracketSlots | null {
  const match = resolveBracket(state).flat()[index];
  if (!match || (winner !== null && winner !== match.a && winner !== match.b)) return null;
  const winners = Array.from({ length: BRACKET_SIZE - 1 }, (_, i) => (i === index ? winner : slot(state.winners, i)));
  return normalizeBracket({ seeds: state.seeds, winners });
}

/** Pone un equipo en un lugar de la llave; si ya estaba en otro, se intercambian. */
export function placeSeed(seeds: readonly (number | null)[], at: number, team: number | null): (number | null)[] {
  const next = Array.from({ length: BRACKET_SIZE }, (_, i) => slot(seeds, i));
  const from = team === null ? -1 : next.indexOf(team);
  if (from !== -1) next[from] = next[at];
  next[at] = team;
  return next;
}

/**
 * Sorteo: hasta 8 equipos al azar. Si faltan equipos, primero se llena un lado de cada partido, así nadie
 * queda en un partido vacío y los que sobran pasan libres.
 */
export function drawSeeds(teamIds: readonly number[], random: () => number = Math.random): (number | null)[] {
  const pool = [...teamIds];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const order = [...Array.from({ length: BRACKET_SIZE / 2 }, (_, i) => 2 * i), ...Array.from({ length: BRACKET_SIZE / 2 }, (_, i) => 2 * i + 1)];
  const seeds: (number | null)[] = Array(BRACKET_SIZE).fill(null);
  pool.slice(0, BRACKET_SIZE).forEach((id, i) => (seeds[order[i]] = id));
  return seeds;
}

export interface ScoreRow {
  team: TournamentTeam;
  total: number;
  /** Actividades en las que tiene puntos anotados. */
  played: number;
  /** Lugar con empates compartidos: 1, 1, 3. */
  rank: number;
}

/** El scoreboard: la suma de puntos de cada equipo, de mayor a menor (los empates, en el orden de los equipos). */
export function scoreboard(teams: readonly TournamentTeam[], activities: readonly TournamentActivity[]): ScoreRow[] {
  const rows = teams.map((team) => {
    let total = 0;
    let played = 0;
    for (const a of activities) {
      const points = a.scores[team.id];
      if (points === undefined) continue;
      total += points;
      played++;
    }
    return { team, total, played, rank: 0 };
  });
  rows.sort((x, y) => y.total - x.total);
  rows.forEach((row, i) => (row.rank = i > 0 && rows[i - 1].total === row.total ? rows[i - 1].rank : i + 1));
  return rows;
}

/** Los equipos con más puntos en una actividad (varios si empatan); vacío si nadie tiene puntos. */
export function activityLeaders(activity: TournamentActivity): number[] {
  const entries = Object.entries(activity.scores);
  if (entries.length === 0) return [];
  const best = Math.max(...entries.map(([, p]) => p));
  return entries.filter(([, p]) => p === best).map(([id]) => Number(id));
}

export interface VideoEmbed {
  provider: 'tiktok' | 'instagram';
  /** URL para un iframe, armada a partir del id (nunca del link tal cual). */
  embedUrl: string;
}

/**
 * Reconoce links de videos de TikTok (`tiktok.com/@usuario/video/123…`) e Instagram (`/reel/…`, `/p/…`,
 * `/tv/…`) y arma la URL de su reproductor embebido. Los links cortos (`vm.tiktok.com/…`) no traen el id,
 * así que para esos y para cualquier otro sitio devuelve `null` y la página muestra solo el link.
 */
export function videoEmbed(link: string | null | undefined): VideoEmbed | null {
  let url: URL;
  try {
    url = new URL(link ?? '');
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (host === 'tiktok.com') {
    const id = /^\/@[^/]+\/video\/(\d{5,25})\/?$/.exec(url.pathname)?.[1];
    return id ? { provider: 'tiktok', embedUrl: `https://www.tiktok.com/player/v1/${id}` } : null;
  }
  if (host === 'instagram.com') {
    const code = /^\/(?:[^/]+\/)?(?:p|reels?|tv)\/([\w-]{5,40})\/?$/.exec(url.pathname)?.[1];
    return code ? { provider: 'instagram', embedUrl: `https://www.instagram.com/p/${code}/embed/` } : null;
  }
  return null;
}
