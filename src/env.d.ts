/// <reference types="vite/client" />

declare module 'html-minifier-terser/dist/htmlminifier.esm.bundle' {
  export function minify(source: string, options: {
    collapseWhitespace: boolean; conservativeCollapse: boolean; removeComments: boolean;
    ignoreCustomFragments?: RegExp[];
  }): Promise<string>
}

declare module 'gifenc' {
  export type Palette = number[][]
  export function quantize(rgba: Uint8Array, colors: number, options?: { format: 'rgba4444' | 'rgb565' | 'rgb444' }): Palette
  export function applyPalette(rgba: Uint8Array, palette: Palette, format?: 'rgba4444' | 'rgb565' | 'rgb444'): Uint8Array
  export function GIFEncoder(): {
    writeFrame(indexed: Uint8Array, width: number, height: number, options: {
      palette: Palette; delay: number; transparent: boolean; transparentIndex: number; dispose: number; repeat: number;
    }): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
  }
}
