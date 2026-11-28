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
