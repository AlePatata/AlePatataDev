import { describe, expect, it } from 'vitest';
import {
  activityLeaders,
  champion,
  drawSeeds,
  normalizeBracket,
  placeSeed,
  resolveBracket,
  scoreboard,
  setWinner,
  videoEmbed,
  type BracketSlots,
  type TournamentActivity,
  type TournamentTeam,
} from './torneo';

const empty = (n: number) => Array<number | null>(n).fill(null);
const full: BracketSlots = { seeds: [1, 2, 3, 4, 5, 6, 7, 8], winners: empty(7) };

/** Juega varios partidos seguidos, fallando si alguno no es válido. */
function play(state: BracketSlots, ...results: [number, number | null][]): BracketSlots {
  return results.reduce((s, [index, winner]) => {
    const next = setWinner(s, index, winner);
    if (!next) throw new Error(`partido ${index} inválido`);
    return next;
  }, state);
}

describe('resolveBracket', () => {
  it('arma cuartos con las semillas en pares y deja vacío lo que no se ha jugado', () => {
    const rounds = resolveBracket(full);
    expect(rounds.map((r) => r.length)).toEqual([4, 2, 1]);
    expect(rounds[0].map((m) => [m.a, m.b])).toEqual([
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
    ]);
    expect(rounds[1][0]).toEqual({ index: 4, round: 1, a: null, b: null, winner: null });
  });

  it('pasa los ganadores a la ronda siguiente hasta el campeón', () => {
    const state = play(full, [0, 1], [1, 4], [2, 6], [3, 7], [4, 4], [5, 6], [6, 6]);
    const rounds = resolveBracket(state);
    expect(rounds[1].map((m) => [m.a, m.b])).toEqual([
      [1, 4],
      [6, 7],
    ]);
    expect(rounds[2][0]).toMatchObject({ a: 4, b: 6, winner: 6 });
    expect(champion(state)).toBe(6);
  });

  it('acepta listas cortas o rotas como vacías', () => {
    expect(resolveBracket({ seeds: [1], winners: [] })[0][0]).toMatchObject({ a: 1, b: null, winner: null });
    expect(champion({ seeds: [], winners: [] })).toBeNull();
  });
});

describe('setWinner', () => {
  it('rechaza un equipo que no juega ese partido o un partido que no existe', () => {
    expect(setWinner(full, 0, 3)).toBeNull();
    expect(setWinner(full, 4, 1)).toBeNull(); // la semi todavía no tiene equipos
    expect(setWinner(full, 7, 1)).toBeNull();
    expect(setWinner(full, -1, null)).toBeNull();
  });

  it('al cambiar un resultado, descarta lo que dependía de él', () => {
    const played = play(full, [0, 1], [1, 4], [4, 1]);
    expect(played.winners.slice(0, 5)).toEqual([1, 4, null, null, 1]);
    const changed = play(played, [0, 2]);
    expect(changed.winners.slice(0, 5)).toEqual([2, 4, null, null, null]);
    expect(play(played, [0, null]).winners[4]).toBeNull();
  });

  it('deja pasar libre al único equipo de un partido', () => {
    const state = { seeds: [1, null, 3, 4, null, null, null, null], winners: empty(7) };
    expect(play(state, [0, 1]).winners[0]).toBe(1);
    expect(setWinner(state, 2, 1)).toBeNull();
  });
});

describe('normalizeBracket', () => {
  it('saca equipos borrados o repetidos y los resultados que dependían de ellos', () => {
    const played = play(full, [0, 1], [1, 4], [4, 1]);
    const result = normalizeBracket({ ...played, seeds: [1, 2, 3, 4, 5, 6, 7, 1] }, new Set([2, 3, 4, 5, 6, 7, 8]));
    expect(result.seeds).toEqual([null, 2, 3, 4, 5, 6, 7, null]);
    expect(result.winners).toEqual([null, 4, null, null, null, null, null]);
  });

  it('completa largos y descarta ganadores que no juegan', () => {
    expect(normalizeBracket({ seeds: [1, 2], winners: [3] })).toEqual({ seeds: [1, 2, null, null, null, null, null, null], winners: empty(7) });
  });
});

describe('placeSeed', () => {
  it('pone un equipo en un lugar vacío', () => {
    expect(placeSeed(empty(8), 3, 9)).toEqual([null, null, null, 9, null, null, null, null]);
  });

  it('intercambia si el equipo ya estaba en otra llave', () => {
    expect(placeSeed([1, 2, 3, 4, 5, 6, 7, 8], 0, 8)).toEqual([8, 2, 3, 4, 5, 6, 7, 1]);
    expect(placeSeed([1, 2, null, null, null, null, null, null], 5, 1)).toEqual([null, 2, null, null, null, 1, null, null]);
  });

  it('vacía un lugar con null', () => {
    expect(placeSeed([1, 2, 3, 4, 5, 6, 7, 8], 1, null)).toEqual([1, null, 3, 4, 5, 6, 7, 8]);
  });
});

describe('drawSeeds', () => {
  it('usa a todos los equipos una vez', () => {
    const seeds = drawSeeds([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...seeds].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('con menos de 8, nadie queda en un partido vacío', () => {
    const seeds = drawSeeds([1, 2, 3, 4, 5], () => 0.5);
    for (let i = 0; i < 8; i += 2) expect(seeds[i] ?? seeds[i + 1]).not.toBeNull();
    expect(seeds.filter((s) => s !== null)).toHaveLength(5);
  });

  it('con más de 8, elige 8', () => {
    const seeds = drawSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], () => 0);
    expect(new Set(seeds).size).toBe(8);
    expect(seeds).not.toContain(null);
  });
});

const team = (id: number): TournamentTeam => ({ id, name: `Equipo ${id}`, emoji: null, members: null });
const activity = (id: number, scores: Record<number, number>): TournamentActivity => ({ id, name: `Juego ${id}`, when: null, prize: null, rules: null, videoUrl: null, scores });

describe('scoreboard', () => {
  it('suma, ordena y comparte el lugar en los empates', () => {
    const rows = scoreboard([team(1), team(2), team(3), team(4)], [activity(1, { 1: 3, 2: 5, 3: 1 }), activity(2, { 1: 2, 3: 4, 4: -1 })]);
    expect(rows.map((r) => [r.team.id, r.total, r.played, r.rank])).toEqual([
      [1, 5, 2, 1],
      [2, 5, 1, 1],
      [3, 5, 2, 1],
      [4, -1, 1, 4],
    ]);
  });

  it('un equipo sin puntos queda con 0', () => {
    expect(scoreboard([team(1), team(2)], [activity(1, { 2: 1 })]).map((r) => [r.team.id, r.total, r.played, r.rank])).toEqual([
      [2, 1, 1, 1],
      [1, 0, 0, 2],
    ]);
  });
});

describe('activityLeaders', () => {
  it('devuelve a los que más puntos sacaron, con empates', () => {
    expect(activityLeaders(activity(1, { 1: 3, 2: 5, 3: 5 }))).toEqual([2, 3]);
    expect(activityLeaders(activity(1, {}))).toEqual([]);
  });
});

describe('videoEmbed', () => {
  it('arma el reproductor de un video de TikTok', () => {
    expect(videoEmbed('https://www.tiktok.com/@alguien/video/7312345678901234567?is_from_webapp=1&sender_device=pc')).toEqual({
      provider: 'tiktok',
      embedUrl: 'https://www.tiktok.com/player/v1/7312345678901234567',
    });
    expect(videoEmbed('https://m.tiktok.com/@a.b_c/video/7312345678901234567/')?.provider).toBe('tiktok');
  });

  it('arma el embed de un reel o post de Instagram', () => {
    const embed = { provider: 'instagram', embedUrl: 'https://www.instagram.com/p/C1aB2c-D_3e/embed/' };
    expect(videoEmbed('https://www.instagram.com/reel/C1aB2c-D_3e/?igsh=abc')).toEqual(embed);
    expect(videoEmbed('https://instagram.com/reels/C1aB2c-D_3e')).toEqual(embed);
    expect(videoEmbed('https://www.instagram.com/p/C1aB2c-D_3e/')).toEqual(embed);
    expect(videoEmbed('https://www.instagram.com/alguien/reel/C1aB2c-D_3e/')).toEqual(embed);
  });

  it('devuelve null para links cortos, perfiles, otros sitios o basura', () => {
    expect(videoEmbed('https://vm.tiktok.com/ZMabc123/')).toBeNull();
    expect(videoEmbed('https://www.tiktok.com/@alguien')).toBeNull();
    expect(videoEmbed('https://www.instagram.com/alguien/')).toBeNull();
    expect(videoEmbed('https://evil.com/@a/video/7312345678901234567')).toBeNull();
    expect(videoEmbed('https://tiktok.com.evil.com/@a/video/7312345678901234567')).toBeNull();
    expect(videoEmbed('javascript:alert(1)')).toBeNull();
    expect(videoEmbed('no es un link')).toBeNull();
    expect(videoEmbed(null)).toBeNull();
  });
});
