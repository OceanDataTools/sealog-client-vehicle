// Helpers for ID sequences (sealog-server lib/sequences.js)

export const SEQUENCE_SCOPES = ['global', 'cruise', 'lowering']

const pad = (value, width) => String(value).padStart(width, '0')

// The date pieces of formats and placeholders for a date, in UTC
export const dateValues = (date) => ({
  yyyy: String(date.getUTCFullYear()),
  yy: pad(date.getUTCFullYear() % 100, 2),
  mm: pad(date.getUTCMonth() + 1, 2),
  dd: pad(date.getUTCDate(), 2),
  doy: pad(Math.floor((date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000) + 1, 3)
})

// An example ID in a sequence's format, with placeholder cruise and lowering
// IDs and today's date (see sealog-server lib/sequences.js)
export const sequenceExample = ({ format, start = 1 }) => {
  const values = { cruise_id: 'CRUISE', lowering_id: 'LOWERING', ...dateValues(new Date()) }

  return format.replace(/\{([a-z_]+)(?::(\d+))?\}/g, (match, token, width) =>
    token === 'n' ? pad(start, Number(width || 0)) : values[token] !== undefined ? values[token] : match
  )
}

// A text option's default value can hold placeholders, with text around
// them, filled in by the server on save: a sequence's ID ({seq:name}), the
// cruise or lowering covering the event ({cruise_id}, {lowering_id}) and the
// event's date ({yyyy} {yy} {mm} {dd} {doy}, UTC), e.g. {seq:sample_id}.jpg
const PLACEHOLDER_PATTERN = /\{(seq:[A-Za-z0-9_-]{1,64}|cruise_id|lowering_id|yyyy|yy|mm|dd|doy)\}/g

export const DATE_PLACEHOLDERS = ['yyyy', 'yy', 'mm', 'dd', 'doy']

// The placeholders in a text, without braces (e.g. 'seq:ctd_cast', 'yyyy'),
// each once
export const placeholders = (text) => [...new Set([...String(text || '').matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]))]

// The sequence names in a text's placeholders
export const sequenceRefs = (text) =>
  placeholders(text)
    .filter((placeholder) => placeholder.startsWith('seq:'))
    .map((placeholder) => placeholder.slice(4))

// The text with each placeholder replaced by values[placeholder]
export const fillPlaceholders = (text, values) => text.replace(PLACEHOLDER_PATTERN, (match, placeholder) => values[placeholder])

// The counter's width in a format ({n:03} -> 3), 0 when it isn't padded
export const counterWidth = (format) => {
  const match = /\{n(?::(\d+))?\}/.exec(format || '')
  return match && match[1] ? Number(match[1]) : 0
}

// Whether a counter's digits are padded as the format pads them: 007 for
// {n:03}, and no extra zeros (C07 and C0007 aren't C007)
export const paddedLike = (digits, width) => String(Number(digits)).padStart(width, '0') === digits

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const DATE_PATTERNS = { yyyy: '\\d{4}', yy: '\\d{2}', mm: '\\d{2}', dd: '\\d{2}', doy: '\\d{3}' }

// Whether an ID has a format's shape: its fixed text, digits for its date
// pieces, any text for its cruise (or lowering) ID and the counter padded
// as the format pads it. The date and cruise aren't checked, so an ID
// issued on another day or reused from earlier matches.
export const matchesFormat = (id, format) => {
  let pattern = ''
  let last = 0
  for (const match of format.matchAll(/\{([a-z_]+)(?::\d+)?\}/g)) {
    const token = match[1]
    pattern += escapeRegex(format.slice(last, match.index))
    pattern += token === 'n' ? '(\\d+)' : DATE_PATTERNS[token] || '.+?'
    last = match.index + match[0].length
  }
  pattern += escapeRegex(format.slice(last))

  const found = new RegExp(`^${pattern}$`).exec(id)
  return Boolean(found) && paddedLike(found[1], counterWidth(format))
}
