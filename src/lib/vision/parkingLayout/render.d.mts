import type { Lot, Status, toScene } from './lot.mjs'
type Colors = Partial<Record<Status, string>>
export function drawLot(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  lot: Lot,
  options?: { progress?: number; alpha?: number; colors?: Colors },
): void
export function createLotMesh<
  T extends {
    Group: new () => any
    InstancedMesh: new (...args: any[]) => any
  },
>(
  THREE: T,
  lot: Lot,
  options?: { unitsPerPixel?: number; colors?: Colors },
): {
  group: InstanceType<T['Group']>
  tiles: InstanceType<T['InstancedMesh']>
  bays: ReturnType<typeof toScene>
  setProgress(progress: number): void
  setStatus(index: number, status: Status): void
  dispose(): void
}
