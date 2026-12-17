// World's scan worker, now SmartPark detector v3.5: the delivered
// detector/parking.mjs (scanParking) and detector/screen.mjs (screenDraft),
// unchanged, exactly as detector/worker.mjs pairs them. Kept here only:
// World's message shape ({ result, preview }) and its contrast preview.
//
// World only gets this far with an authorised source: the bundled county /
// NAIP crops, a host loadImagery() that declared commercialUse and
// analysisAllowed, or an upload whose rights box was ticked. The caller sends
// those declarations and the source credit with every scan.
import { scanParking } from "./detector/parking.mjs";
import { screenDraft } from "./detector/screen.mjs";

const DETECTOR = "smartpark-v3.5";

self.onmessage = ({ data }) => {
  try {
    const { image, options = {} } = data || {};
    const { allowEstimates, ...rest } = options; // World's own flag, not the detector's
    let preview = null;
    const settings = {
      mode: "balanced",
      useModel: true,
      includeInferred: false,
      ...rest,
      onEnhanced: (p) => { preview = p; },
    };
    // Screen against the exact source pixels (the image is not changed by the scan).
    const result = { ...screenDraft(image, scanParking(image, settings)), detector: DETECTOR };
    const sendPreview = preview && preview.data && preview.data.buffer !== image.data.buffer;
    self.postMessage({ result, preview: sendPreview ? preview : null }, sendPreview ? [preview.data.buffer] : []);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
