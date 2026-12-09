// Lista de regalos de /cum (plan/22-regalos.md), compartido entre la página y el Worker.

export const GIFTS = {
  maxName: 120,
  maxNote: 300,
  maxUrl: 2000,
  /** Regalos en total (míos + sugerencias). */
  maxGifts: 100,
  maxSuggestionsPerVoter: 5,
  maxClaimsPerVoter: 5,
} as const;

/** Un regalo como lo ve cualquiera: sin quién lo sugirió ni quién lo reservó. */
export interface PublicGift {
  id: number;
  name: string;
  note: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  /** Lo sugirió un invitado (si no, está en mi lista). */
  suggested: boolean;
  /** Alguien ya lo va a regalar. */
  claimed: boolean;
}

/** Lo que /cum en vivo reparte a todos. */
export interface LiveGifts {
  gifts: PublicGift[];
}

/** Lo que pide cada navegador por HTTP: la lista y lo suyo. */
export interface GiftsState extends LiveGifts {
  /** Los que reservó este navegador. */
  claimed: number[];
  /** Los que sugirió este navegador (los puede borrar). */
  suggested: number[];
}

/** Una sugerencia de un invitado. */
export interface SuggestionInput {
  name: string;
  note?: string | null;
  url?: string | null;
}

/** Un regalo mío, nuevo o lo que se le cambia. */
export interface GiftInput extends SuggestionInput {
  imageUrl?: string | null;
  price?: number | null;
}
