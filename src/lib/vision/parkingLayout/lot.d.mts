export type Point = [number, number]
export type Status = 'unknown' | 'available' | 'occupied' | 'reserved'
export type Space = {
  id: string
  center: Point
  polygon: Point[]
  width: number
  depth: number
  angle: number
  status: Status
  source: 'detected' | 'inferred' | 'manual'
  support?: number
}
export type Row = { id: string; angle: number; spaces: Space[] }
export type DraftRow = { angle: number; spaces: Omit<Space, 'id'>[] }
export type Lot = {
  version: 1
  width: number
  height: number
  rows: Row[]
  count: number
  diagnostics: {
    angle: number
    widthPx: number | null
    reason?: string
    bands?: number
  }[]
}
export type Options = {
  minWidth?: number
  maxWidth?: number
  widthPx?: number
  minSpaces?: number
  angles?: number[]
  region?: Point[]
  depthRatio?: number
  contrast?: number
  bridge?: boolean
}
export type Pixels = {
  width: number
  height: number
  data: Uint8ClampedArray | Uint8Array
}
export function makeRow(
  start: Point,
  end: Point,
  count: number,
  depth: number,
): DraftRow
export function buildLot(
  width: number,
  height: number,
  rows: DraftRow[],
  diagnostics?: Lot['diagnostics'],
): Lot
export function detectPixels(image: Pixels, options?: Options): Lot
export function detectLot(
  image:
    | Blob
    | HTMLImageElement
    | HTMLCanvasElement
    | OffscreenCanvas
    | ImageBitmap
    | Pixels,
  options?: Options,
): Promise<Lot>
export function toScene(
  lot: Lot,
  unitsPerPixel?: number,
): {
  id: string
  position: [number, number, number]
  rotationY: number
  width: number
  depth: number
  corners: [number, number, number][]
  status: Status
}[]
