// Why an import skipped or refused a record, in words that help to fix the file

const WORDING = [
  [/^"([^"]+)" is required$/, '$1 is missing'],
  [/^"([^"]+)" is not allowed$/, '$1 is not a field that Sealog knows'],
  [/^"([^"]+)" is not allowed to be empty$/, '$1 is empty'],
  [/^"([^"]+)" must be in ISO 8601 date format$/, '$1 is not a date such as 2027-01-31T12:00:00.000Z'],
  [/^"([^"]+)" must be a valid email$/, '$1 is not a valid email address'],
  [/^"([^"]+)" length must be 24 characters long$/, '$1 is not a database ID (24 characters, 0-9 and a-f)'],
  [/^Start date must be older than stop date$/, 'The start date is not before the stop date'],
  [/^Record with the payload id already exists$/, 'Its database ID is already in use'],
  [/^event not found$/, 'Its event is not here; import the events first'],
  [/^database error$/, "The server's database could not save it"],
  [/^Unable to reach server$/, 'The server could not be reached']
]

export const errorReason = (message) => {
  const text = message || 'The server gave no reason'
  const wording = WORDING.find(([pattern]) => pattern.test(text))
  return wording ? text.replace(...wording) : text.replace(/"/g, '')
}

// existingName is given if the record that is already here may have another name
export const alreadyHere = (name, existingName) =>
  existingName && existingName !== name ? `Already here as ${existingName}` : 'Already here'

// [{ reason, names }], in the order the reasons came up
export const groupByReason = (items) => {
  const groups = new Map()
  items.forEach(({ reason, name }) => (groups.has(reason) ? groups.get(reason).push(name) : groups.set(reason, [name])))
  return [...groups].map(([reason, names]) => ({ reason, names }))
}
