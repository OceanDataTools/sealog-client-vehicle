import { basename } from 'path'
import { API_ROOT_URL, ROOT_PATH, IMAGE_PATH } from './client_settings'
import { authorizationHeader, get_cruises } from './api'

// This function constructs a URL to an image served by the Sealog server.
// Normally, this should correspond to the server's IMAGE_ROUTE setting
// (defined in routes/default.js).
//
// Override this function to serve images through alternate methods, such as a
// caching proxy.
//
// Credit rgov (WHOIGit/ndsf-sealog-client)
export const getImageUrl = (image_path) => {
  return `${API_ROOT_URL}${IMAGE_PATH}/${basename(image_path)}`
  // return `${API_ROOT_URL}${IMAGE_PATH}${image_path}`<-- WHOI should use this code
}

export const handleMissingImage = (ev) => {
  ev.target.src = `${window.location.protocol}//${window.location.hostname}:${window.location.port}${ROOT_PATH}images/noimage.jpeg`
}

export const toTitlecase = (str) => {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

// Resolves the startTS constraint used to scope event queries to the current cruise for non-admin users.
// Returns undefined if roles are not yet available (caller should abort).
// Returns null if the user is an admin (no startTS constraint needed).
// Returns a timestamp string if a cruise boundary was found.
export const resolveStartTS = async (roles) => {
  if (!roles) return undefined
  if (roles.includes('admin')) return null

  const now = new Date().toISOString()
  const cruises = await get_cruises({ startTS: now, stopTS: now })
  if (cruises.length) return cruises[0].start_ts

  const allCruises = await get_cruises()
  if (allCruises.length) return allCruises[allCruises.length - 1].stop_ts

  return null
}

// The server's message for a failed API call (Boom errors carry one), else
// the error's own message
export const apiErrorMessage = (error) => {
  if (error && error.response && error.response.data && error.response.data.message) {
    return error.response.data.message
  }

  return (error && error.message) || 'Unknown error'
}

// The body of a failed API call, or just a message when the server never answered
export const apiErrorData = (error) => {
  return (error && error.response && error.response.data) || { message: 'Unable to reach server' }
}

export const isDatabaseID = (id) => /^[0-9a-f]{24}$/i.test(id)

// Images are stored as a source entry followed by a filename entry. Returns the
// pairs that have a filename, as incomplete records can't be shown.
export const imagePairs = (data_array) => {
  const pairs = []
  for (let i = 0; i + 1 < data_array.length; i += 2) {
    if (data_array[i + 1].data_value) {
      pairs.push({ source: data_array[i].data_value, filename: data_array[i + 1].data_value })
    }
  }
  return pairs
}

// Connects a @hapi/nes Client and subscribes to the given channels.
// subscriptions: { '/ws/channel': handlerFn, ... }
// Retries with exponential backoff on failure.
export const connectWSClient = async (client, subscriptions, { maxRetries = 3, baseDelay = 500, retryCount = 0 } = {}) => {
  try {
    await client.connect({ auth: authorizationHeader })
    for (const [channel, handler] of Object.entries(subscriptions)) {
      await client.subscribe(channel, handler)
    }
  } catch (error) {
    console.error('Problem connecting to websocket subscriptions')
    console.debug(error)
    if (retryCount >= maxRetries) {
      console.error('Max WS retries exceeded')
      return
    }
    const delay = baseDelay * Math.pow(2, retryCount)
    console.debug(`Retrying websocket in ${delay}ms`)
    await new Promise((resolve) => setTimeout(resolve, delay))
    return connectWSClient(client, subscriptions, { maxRetries, baseDelay, retryCount: retryCount + 1 })
  }
}

// Combines the free-text search filter with the Hide-ASNAP toggle so both apply together (AND), not one overriding the other.
const eventFilterKey = (page) => `sealogEventFilter_${page}`

// The event filter a page had before it was reloaded. Kept per browser tab, so that an old
// filter doesn't hide events the next time someone opens Sealog.
export const savedEventFilter = (page) => {
  try {
    const filter = JSON.parse(sessionStorage.getItem(eventFilterKey(page)))
    return filter && typeof filter === 'object' ? filter : {}
  } catch {
    return {}
  }
}

export const saveEventFilter = (page, filter) => {
  try {
    sessionStorage.setItem(eventFilterKey(page), JSON.stringify(filter))
  } catch {
    // Storage is unavailable, the filter lasts until the page is reloaded
  }
}

const hideASNAPKey = (page) => `sealogHideASNAP_${page}`

// Whether a page hid the ASNAP events before it was reloaded, kept like the event filter
export const savedHideASNAP = (page, defaultValue) => {
  try {
    const saved = sessionStorage.getItem(hideASNAPKey(page))
    return saved === null ? defaultValue : saved === 'true'
  } catch {
    return defaultValue
  }
}

export const saveHideASNAP = (page, hideASNAP) => {
  try {
    sessionStorage.setItem(hideASNAPKey(page), String(hideASNAP))
  } catch {
    // Storage is unavailable, the choice lasts until the page is reloaded
  }
}

export const combineFulltextFilter = (fulltext, hideASNAP) => {
  const terms = []
  if (hideASNAP) terms.push('!ASNAP')
  if (fulltext) terms.push(fulltext)
  return terms.length ? terms.join(',') : null
}

// Builds the query object for paginated event fetching.
// eventFilterValue: the active filter string (or null)
// extraFilter: additional fields to merge into the query (e.g. full filter object from event_management)
export const buildEventQuery = ({ startTS, eventFilterValue, hideASNAP, activePage, maxPerPage, extraFilter = {} }) => {
  const filterValue = combineFulltextFilter(eventFilterValue, hideASNAP)
  return {
    startTS,
    ...extraFilter,
    fulltext: filterValue ? filterValue.split(',') : null,
    sort: 'newest',
    offset: (activePage - 1) * maxPerPage,
    limit: maxPerPage
  }
}

export const generateRandomCharacters = (length) => {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let result = ''
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * characters.length)
    result += characters[randomIndex]
  }
  return result
}

// The lowering that an event filter's times were filled in from, if any
export const filteredLowering = ({ startTS, stopTS }, lowerings = []) => {
  const seconds = (time) => Math.floor(new Date(time).getTime() / 1000)
  return startTS && stopTS
    ? lowerings.find(({ start_ts, stop_ts }) => seconds(start_ts) === seconds(startTS) && seconds(stop_ts) === seconds(stopTS))
    : undefined
}
