// Configure only sources you have permission to use. Keep secret keys on your server.
window.SmartParkConfig =
  window.SmartParkConfig ||
  {
    // useScanDrafts: false, // use original campus row estimates instead of 2025 scan drafts
    // allowUSGS: false, // disable remote USGS display and scan requests
    // allowOakland: false, // disable 2025 county imagery in the UI
    // allowIGN: false, // disable French and Spanish WMS display
    // allowWorldCover: false, // disable Sentinel overview
    // allowTracing: true, // only with explicit commercial tracing rights for custom XYZ
    // parkingTiles: '/your-shortbread-v1/{z}/{x}/{y}.mvt', // z13-14, false disables. Use a production-capable service.
    // parkingCredit: 'Your provider credit',
    // vector: 'https://example.org/tiles.json', // OpenMapTiles schema
    // vectorCredit: 'Provider attribution',
    // glyphs: 'https://example.org/fonts/{fontstack}/{range}.pbf',
    // photon: '/api/photon/', // self-hosted service for production. false disables Photon.
    // Leaving both providers unset enables the occasional-use Photon demo.
    // geocoder: '/api/search', // optional contracted/self-hosted JSON search
    // searchCredit: 'Provider attribution',
    // satellite: 'https://example.org/imagery/{z}/{x}/{y}.jpg',
    // satelliteMaxZoom: 19,
    // satelliteCredit: 'Provider attribution',
    // loadLot: async lot => ({ring: closedLngLatRing, spaces: geojsonPolygonFeatures}),
    // loadImagery: async lot => ({
    //   blob: imageBlob, bounds: [west, south, east, north],
    //   analysisAllowed: true, commercialUse: true, attribution: 'Required credit'
    // })
  }
