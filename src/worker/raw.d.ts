// Archivos de texto importados con `?raw` (Vite los incluye como string en el Worker).
declare module '*?raw' {
  const content: string;
  export default content;
}
