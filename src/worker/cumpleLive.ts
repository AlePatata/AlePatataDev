import { DurableObject } from 'cloudflare:workers';
import type { LiveMessage, LiveShared } from '../shared/cumpleLive';
import { EMPTY_KARAOKE } from '../shared/karaoke';
import type { Secrets } from './auth';
import { boardCells, loadCloud } from './cumple';
import { loadGifts } from './cumpleGifts';
import { MAX_CONNECTIONS, nextChileMidnight } from './cumpleLiveLogic';
import { loadLiveWordle } from './cumpleWordle';
import { todayInChile } from './db';
import type { LiveKind } from './live';

/**
 * /cum en vivo (plan/20-cumple-en-vivo.md): una sola instancia a la que cada celular se conecta por
 * WebSocket. D1 sigue siendo la fuente de verdad; esto solo guarda la última foto de lo que es igual para
 * todos y reparte los cambios. Usa la Hibernation API: mientras nadie hace nada, duerme.
 */
export class CumpleLive extends DurableObject<Env & Secrets> {
  private shared: LiveShared | undefined;

  constructor(ctx: DurableObjectState, env: Env & Secrets) {
    super(ctx, env);
    // El ping del celular se responde sin despertar al objeto
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Se necesita WebSocket', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) return new Response('Demasiadas conexiones', { status: 503 });
    const snapshot = await this.current();
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.send(JSON.stringify({ type: 'snapshot', build: __BUILD_ID__, ...snapshot } satisfies LiveMessage));
    await this.scheduleMidnight();
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Guarda y reparte un pedazo ya calculado (RPC desde el Worker). */
  async publish(patch: Partial<LiveShared>): Promise<void> {
    if (!Object.keys(patch).length) return;
    this.shared = { ...(await this.stored()), ...patch };
    await this.ctx.storage.put('shared', this.shared);
    const message = JSON.stringify({ type: 'update', ...patch } satisfies LiveMessage);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(message);
      } catch {
        // Se estaba cerrando
      }
    }
  }

  /** Lee de D1 los pedazos que cambiaron y los reparte (RPC desde el Worker). */
  async refresh(kinds: LiveKind[]): Promise<void> {
    await this.publish(await this.load(kinds));
  }

  async alarm(): Promise<void> {
    const shared = await this.stored();
    if (shared.wordle.date !== todayInChile()) await this.refresh(['wordle']);
    if (this.ctx.getWebSockets().length) await this.scheduleMidnight();
  }

  async webSocketMessage(): Promise<void> {
    // El celular solo manda `ping`, que se responde solo; lo demás se ignora
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Ya estaba cerrado
    }
  }

  /** La foto para alguien que se conecta, con el Wordle del día al día. */
  private async current(): Promise<LiveShared> {
    const shared = await this.stored();
    if (shared.wordle.date !== todayInChile()) await this.refresh(['wordle']);
    return this.shared!;
  }

  /**
   * La última foto: en memoria, si no en el storage del objeto, y si no (la primera vez) desde D1. El
   * karaoke no está en D1: parte vacío hasta que sincronice la playlist.
   */
  private async stored(): Promise<LiveShared> {
    this.shared ??= await this.ctx.storage.get<LiveShared>('shared');
    if (!this.shared) {
      this.shared = { ...(await this.load(['cloud', 'board', 'wordle', 'gifts'])), karaoke: EMPTY_KARAOKE } as LiveShared;
      await this.ctx.storage.put('shared', this.shared);
    }
    // Fotos guardadas antes de que existiera el karaoke
    this.shared.karaoke ??= EMPTY_KARAOKE;
    // …o la lista de regalos
    if (!this.shared.gifts) {
      this.shared.gifts = (await this.load(['gifts'])).gifts!;
      await this.ctx.storage.put('shared', this.shared);
    }
    return this.shared;
  }

  /** Lee de D1 la nube, la pizarra, el Wordle o los regalos (el karaoke no se lee de aquí). */
  private async load(kinds: LiveKind[]): Promise<Partial<LiveShared>> {
    const db = this.env.DB;
    const [cloud, cells, wordle, gifts] = await Promise.all([
      kinds.includes('cloud') ? loadCloud(db) : undefined,
      kinds.includes('board') ? boardCells(db) : undefined,
      kinds.includes('wordle') ? loadLiveWordle(db, todayInChile()) : undefined,
      kinds.includes('gifts') ? loadGifts(db) : undefined,
    ]);
    return { ...(cloud && { cloud }), ...(cells !== undefined && { board: { cells } }), ...(wordle && { wordle }), ...(gifts && { gifts }) };
  }

  private async scheduleMidnight(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) {
      // Unos segundos después, para que `todayInChile` ya diga el día nuevo
      await this.ctx.storage.setAlarm(nextChileMidnight(Date.now()) + 5000);
    }
  }
}
