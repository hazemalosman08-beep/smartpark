/**
 * Framework-independent host for the ready-to-run map.
 * Serve dist/ from the same origin as the parent page.
 */
export function mountSmartPark(container, options = {}) {
  const url = new URL(options.src ?? '/smartpark-world/', location.href)
  if (url.origin !== location.origin)
    throw new Error('Mount the map on this origin to enable direct access')
  const frame = document.createElement('iframe')
  frame.title = 'SmartPark world and parking spaces'
  frame.allow = 'geolocation'
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0'
  const events = {
    lot: options.onLot,
    space: options.onSpace,
    layout: options.onLayout,
    draft: options.onDraft,
    export: options.onExport,
  }
  let resolveReady, rejectReady
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve
    rejectReady = reject
  })
  const controller = new AbortController()
  frame.addEventListener(
    'load',
    () => {
      try {
        const child = frame.contentWindow
        const loaded = () => {
          for (const [k, fn] of Object.entries(events)) {
            if (fn)
              child.addEventListener(
                'smartpark:' + k,
                (e) => fn(structuredClone(e.detail)),
                { signal: controller.signal },
              )
          }
          resolveReady(child.smartPark)
        }
        if (child.smartPark) loaded()
        else if (child.document.getElementById('map'))
          child.addEventListener('smartpark:ready', loaded, {
            once: true,
            signal: controller.signal,
          })
        else
          rejectReady(
            new Error(
              'Expected SmartPark index.html. Check the static directory.',
            ),
          )
      } catch (error) {
        rejectReady(error)
      }
    },
    { signal: controller.signal },
  )
  frame.src = url.href
  container.append(frame)
  return {
    ready,
    frame,
    destroy() {
      controller.abort()
      frame.contentWindow?.smartPark?.map.remove()
      frame.remove()
    },
  }
}
