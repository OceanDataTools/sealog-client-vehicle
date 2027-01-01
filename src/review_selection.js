// The lowering last opened on the review page or in replay, whether its details are open there, and
// the previous cruise that is open. Kept until the browser tab is closed.
const SELECTION_KEY = 'sealogReviewSelection'

export const savedSelection = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SELECTION_KEY))
  } catch {
    return null
  }
}

export const saveSelection = (selection) => {
  try {
    sessionStorage.setItem(SELECTION_KEY, JSON.stringify(selection))
  } catch {
    // Storage is unavailable, the selection lasts until the page is closed
  }
}

// Going back from a replay that was opened with a link leads to its lowering
export const saveVisitedLowering = (loweringID) => {
  const selection = savedSelection()
  if (!selection || selection.loweringID !== loweringID) {
    saveSelection({ loweringID })
  }
}
