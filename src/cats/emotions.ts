// Las emociones de los gatitos y qué dicen. Qué las dispara está en plan/12-gatitos.md.

import type { Emotion } from '../shared/cats';

export type { Emotion };

/** `label` es el nombre en Ajustes → Gatitos; `emoji` es el título de la burbuja del gatito. */
export const EMOTIONS: Record<Emotion, { label: string; emoji: string; messages: string[] }> = {
  ansioso: {
    label: 'Gatito ansioso',
    emoji: '😰',
    messages: ['¡¿Por qué tan rápido?!', 'Respira… el mouse no se va a escapar', 'Me estás poniendo nervioso'],
  },
  enojado: {
    label: 'Gatito enojado',
    emoji: '😾',
    messages: ['¡Deja de hacerme clic!', 'Un clic más y te boto el vaso de la mesa', 'Ya, ya, ya, entendí'],
  },
  aburrido: {
    label: 'Gatito aburrido',
    emoji: '🥱',
    messages: ['Zzz… avísame cuando vuelvas', 'Me aburrí y me quedé dormido', '¿Hola? ¿Hay alguien?'],
  },
  disociado: {
    label: 'Gatito disociado',
    emoji: '😶‍🌫️',
    messages: ['…', 'Estoy mirando a la nada', '¿Quién soy? ¿Dónde estoy?', 'Mi alma salió a dar una vuelta'],
  },
  triste: {
    label: 'Gatito triste',
    emoji: '😿',
    messages: ['Chao para siempre…', 'Ni siquiera le dijiste adiós'],
  },
  curioso: {
    label: 'Gatito curioso',
    emoji: '🤔',
    messages: ['¿Eso es todo? ¿No hay más?', 'Llegaste al final… ¿y ahora qué?'],
  },
  endeudado: {
    label: 'Gatito endeudado',
    emoji: '💸',
    messages: ['Otro gasto más… mi billetera llora', 'La deuda crece y yo con ella', 'Voy a tener que vender mis croquetas'],
  },
  millonario: {
    label: 'Gatito millonario',
    emoji: '🤑',
    messages: ['¡Plata! Ahora sí me compro el atún caro', 'Soy un gatito de negocios', 'Lucas, lucas, lucas'],
  },
  panico: {
    label: 'Gatito en pánico',
    emoji: '😱',
    messages: ['¡TE PASASTE DEL PRESUPUESTO!', 'Esto no es un simulacro'],
  },
  enamorado: {
    label: 'Gatito enamorado',
    emoji: '😻',
    messages: ['Lo quiero, lo necesito', 'Agregado al corazón (y a la wishlist)'],
  },
  orgulloso: {
    label: 'Gatito orgulloso',
    emoji: '😼',
    messages: ['Vas bien con el presupuesto, así se hace', 'Gatito ahorrador aprueba'],
  },
};

/** Una frase al azar: de las configuradas en Ajustes (`custom`) o, si no hay, de las de siempre. */
export function randomMessage(emotion: Emotion, custom: string[] = [], random = Math.random): string {
  const messages = custom.length ? custom : EMOTIONS[emotion].messages;
  return messages[Math.floor(random() * messages.length)];
}
