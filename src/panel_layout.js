// Which panels are open, which images are large and which cards are minimized. Shared by the
// pages that show an event's details, and remembered in the browser.
const LAYOUT_KEY = 'sealogReplayLayout'

export const savedLayout = () => {
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_KEY)) || {}
  } catch {
    return {}
  }
}

export const saveLayout = (change) => {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ ...savedLayout(), ...change }))
  } catch {
    // Storage is unavailable, the choice lasts until the page is closed
  }
}

// Opens or closes one of two panels. Side by side, closing the only open one brings the other back.
export const toggledPanels = (state, name, other) => {
  const layout = { [name]: !state[name] }
  if (state[name] && !state[other] && window.matchMedia('(min-width: 1000px)').matches) {
    layout[other] = true
  }
  return layout
}

// The newest choice goes first. Older ones are kept for events without that image.
export const withPrimaryImage = (primaryImages, source) => [source, ...primaryImages.filter((name) => name !== source)].slice(0, 10)

export const withToggledCard = (minimizedCards, name) =>
  minimizedCards.includes(name) ? minimizedCards.filter((card) => card !== name) : [...minimizedCards, name]
