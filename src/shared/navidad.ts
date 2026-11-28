// Tipos de la API de las wishlists navideñas (plan/16-navidad.md), compartidos entre la página y el Worker.

export interface ChristmasItem {
  id: number;
  name: string;
  note: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null; // CLP
}

export interface ChristmasList {
  id: number;
  name: string;
  emoji: string | null;
  items: ChristmasItem[];
}

export interface ChristmasResponse {
  lists: ChristmasList[];
}

export interface ChristmasLogin {
  token: string;
}

/** Una persona nueva, o lo que se le cambia. */
export interface ChristmasListInput {
  name: string;
  emoji?: string | null;
}

/** Un regalo nuevo, o lo que se le cambia. */
export interface ChristmasItemInput {
  name: string;
  note?: string | null;
  url?: string | null;
  imageUrl?: string | null;
  price?: number | null;
}

export const CHRISTMAS_LIMITS = {
  maxLists: 30,
  maxItemsPerList: 60,
  maxPersonName: 40,
  maxEmoji: 16,
  maxItemName: 200,
  maxNote: 500,
  maxUrl: 2000,
} as const;
