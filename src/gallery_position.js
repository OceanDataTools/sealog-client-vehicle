// The camera and the time shown in the gallery, kept until the browser tab is closed, and the size
// of the images, kept in the browser
const PLACE_KEY = 'sealogGalleryPlace'
const SIZE_KEY = 'sealogGallerySize'

// Opens the gallery at an event. If that's on the page shown last, the gallery stays on that page.
export const savePlaceAt = (loweringID, { id, ts }) => {
  const place = savedPlace()
  const known = place.loweringID === loweringID ? place : { loweringID, camera: place.camera }
  savePlace(ts ? { ...known, target: ts, viewedID: id } : known)
}

// 0 for small, 1 for medium and 2 for large images
const DEFAULT_ZOOM = 1

export const savedPlace = () => {
  try {
    return JSON.parse(sessionStorage.getItem(PLACE_KEY)) || {}
  } catch {
    return {}
  }
}

export const savePlace = (place) => {
  try {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify(place))
  } catch {
    // Storage is unavailable, the place lasts until the page is closed
  }
}

export const savedZoom = () => {
  try {
    const zoom = localStorage.getItem(SIZE_KEY)
    return ['0', '1', '2'].includes(zoom) ? Number(zoom) : DEFAULT_ZOOM
  } catch {
    return DEFAULT_ZOOM
  }
}

export const saveZoom = (zoom) => {
  try {
    localStorage.setItem(SIZE_KEY, String(zoom))
  } catch {
    // Storage is unavailable, the size lasts until the page is closed
  }
}
