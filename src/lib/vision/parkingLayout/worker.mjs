// Optional module worker. Post a File, Blob or ImageData as image.
import { detectLot } from './lot.mjs'
self.onmessage = async ({ data: { id, image, options } }) => {
  try {
    self.postMessage({ id, lot: await detectLot(image, options) })
  } catch (e) {
    self.postMessage({ id, error: String(e.message ?? e) })
  }
}
