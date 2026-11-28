// Shared by the vocabulary pages and the template editor's vocabulary options

// Who can manage vocabularies (and see their pages)
export const VOCABULARY_EDIT_ROLES = ['admin', 'cruise_manager', 'template_manager']

// Term queries that include hidden and deprecated terms
export const ALL_TERMS = { include_hidden: true, include_deprecated: true }

// Device catalogues (and local equipment lists) are grouped by their L05
// device category
export const hasCategories = (vocabulary) => vocabulary.collection === 'L22' || vocabulary.source === 'local'

// The values in a list stored as text: checkbox defaults are joined with ','
// and checkbox event values with ';'. A vocabulary label can contain the
// delimiter itself (e.g. 'N200 - Kemp et al. (1929); Marr (1938)'), so each
// value is the longest run of pieces that's one of the known values; a piece
// that starts none stands alone. Values are trimmed. Matches the server's
// splitValues.
export const splitValues = (text, delimiter, known = []) => {
  const pieces = String(text || '').split(delimiter)
  const values = []

  for (let i = 0; i < pieces.length;) {
    let end = pieces.length
    while (end > i + 1 && !known.includes(pieces.slice(i, end).join(delimiter).trim())) {
      end--
    }

    values.push(pieces.slice(i, end).join(delimiter).trim())
    i = end
  }

  return values.filter(Boolean)
}
