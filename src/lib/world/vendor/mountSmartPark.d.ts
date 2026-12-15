export type Point = [longitude: number, latitude: number]
export interface Bay {
  type: 'Feature'
  geometry: { type: 'Polygon'; coordinates: Point[][] }
  properties: {
    id: string
    lot: string
    source: string
    status: 'unknown'
    row?: number
    reviewRequired?: boolean
    evidence?: string
    imagery?: string
  }
}
export interface Lot {
  id: string
  name: string
  source: string
  access?: string
  pos: Point
  ring?: Point[]
  holes?: Point[][]
  parking?: string
  capacity?: string
  wsu?: boolean
  spaces: Bay[]
}
export interface World {
  readonly campus: Lot[]
  readonly lots: Lot[]
  readonly selected: Lot | null
  map: import('maplibre-gl').Map
  go(center: Point, label: string, zoom?: number): void
  goHome(): void
  mode(mode: 'aerial' | 'satellite' | 'drive'): void
  select(lot: Lot, fit?: boolean): void
  review(lot?: Lot | null): Promise<void>
  scanImage(
    image: ImageData,
    bounds: [number, number, number, number],
    ring?: Point[],
    options?: Record<string, unknown>,
  ): { type: 'FeatureCollection'; features: unknown[] }
}
export function mountSmartPark(
  host: HTMLElement,
  opts?: {
    src?: string
    onLot?: (lot: Lot) => void
    onSpace?: (bay: Bay) => void
    onDraft?: (lot: Lot) => void
    onLayout?: (lot: Lot) => void
    onExport?: (data: unknown) => void
  },
): { frame: HTMLIFrameElement; ready: Promise<World>; destroy(): void }
