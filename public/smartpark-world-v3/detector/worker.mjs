import { screenDraft } from './screen.mjs'
import { scanParking } from './parking.mjs'
self.onmessage = ({ data: { image, options } }) => {
  try {
    self.postMessage({
      result: screenDraft(image, scanParking(image, options)),
    })
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
