// Compares the event templates of a file with those on this server, and finds what would stop an import.
// The server has the same rules (sealog-server lib/template_vocab.js and lib/sequences.js) and the last word.

import { sequenceRefs } from './sequences'
import { isDatabaseID } from './utils'

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value)

// What is sent to the server for a template of a file
export const importPayload = ({
  event_name,
  event_value,
  event_free_text_required = false,
  event_options = [],
  system_template = false,
  template_categories = [],
  template_style,
  admin_only = false,
  disabled = false,
  event_button_color = ''
}) => ({
  event_name,
  event_value,
  event_free_text_required,
  event_options,
  system_template,
  template_categories: template_categories.map((category) => category.trim().toLowerCase()),
  ...(template_style ? { template_style } : {}),
  // The server only keeps this for system templates
  admin_only: system_template && admin_only,
  disabled,
  event_button_color
})

// The same text for the same content: without what is empty, and with the keys in order
const canonical = (value) =>
  JSON.stringify(value, (key, item) =>
    isObject(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .filter((name) => ![undefined, null, '', false].includes(item[name]) && !(Array.isArray(item[name]) && !item[name].length))
            .map((name) => [name, item[name]])
        )
      : item
  )

// An option without what the server fills in from a vocabulary or sequence
const ownOption = (option) => {
  const own = { ...option }
  delete own.event_option_notations
  if (option.event_option_vocab || option.event_option_type === 'sequence') {
    delete own.event_option_values
  }
  if (option.event_option_type === 'sequence' || (option.event_option_vocab && option.event_option_type === 'static text')) {
    delete own.event_option_default_value
  }
  if (option.event_option_static_values) {
    own.event_option_static_values = option.event_option_static_values.map(({ term, value, when }) =>
      option.event_option_vocab ? { term, when } : { value, when }
    )
  }
  return own
}

const optionDifferences = (before, after) => {
  const [old, now] = [before, after].map((options) => options.map((option) => [option.event_option_name, canonical(ownOption(option))]))
  const names = [
    ...now.filter(([name, text]) => !old.some(([oldName, oldText]) => oldName === name && oldText === text)),
    ...old.filter(([name]) => !now.some(([newName]) => newName === name))
  ].map(([name]) => name)

  if (names.length) {
    return `options (${[...new Set(names)].join(', ')})`
  }
  return canonical(old) === canonical(now) ? null : 'order of the options'
}

const FIELDS = [
  ['event_name', 'name'],
  ['event_value', 'event value'],
  ['event_button_color', 'button color'],
  ['event_free_text_required', 'free text required'],
  ['disabled', 'disabled'],
  ['system_template', 'system template'],
  ['admin_only', 'admins and power loggers only'],
  ['template_style', 'style']
]

const sortedCategories = ({ template_categories }) => [...template_categories].sort()

// What differs between a template here and one in the file, in words
const differences = (here, payload) => {
  const existing = importPayload(here)
  return [
    ...FIELDS.filter(([field]) => canonical({ value: existing[field] }) !== canonical({ value: payload[field] })).map(([, label]) => label),
    canonical(sortedCategories(existing)) === canonical(sortedCategories(payload)) ? null : 'categories',
    optionDifferences(existing.event_options, payload.event_options)
  ].filter(Boolean)
}

// The vocabularies that the templates of a file use
export const usedVocabularies = (records) => [
  ...new Set(
    records
      .flatMap((record) => (isObject(record) && Array.isArray(record.event_options) ? record.event_options : []))
      .map((option) => isObject(option) && isObject(option.event_option_vocab) && option.event_option_vocab.collection)
      .filter(Boolean)
  )
]

const quoted = (items) => items.join(', ')

// Why the server would refuse a template
const problems = (record, { terms, sequences }) => {
  if (!isObject(record)) {
    return ['Not a template']
  }

  const found = new Set()
  if (!record.event_name) {
    found.add('It has no name')
  }
  if (!record.event_value) {
    found.add('It has no event value')
  }
  if (record.id && !isDatabaseID(record.id)) {
    found.add('Its database ID is not 24 characters of 0-9 and a-f')
  }

  for (const option of record.event_options || []) {
    const vocabulary = option.event_option_vocab
    const values = option.event_option_static_values || []

    if (vocabulary) {
      const known = terms.get(vocabulary.collection)
      if (!known) {
        found.add(`Needs vocabulary ${vocabulary.collection}, which isn't installed here`)
      } else {
        const unknown = [...(vocabulary.terms || []), ...values.map(({ term }) => term)].filter((id) => id && !known.has(id))
        if (unknown.length) {
          found.add(
            `Needs ${unknown.length === 1 ? 'term' : 'terms'} ${quoted([...new Set(unknown)])}, not in vocabulary ${vocabulary.collection} here`
          )
        }
      }
    }

    const names =
      option.event_option_type === 'sequence'
        ? [option.event_option_sequence, ...(option.event_option_sequences || []).map(({ sequence }) => sequence)]
        : [option.event_option_default_value, ...(vocabulary ? [] : values.map(({ value }) => value))].flatMap(sequenceRefs)
    names.filter((name) => name && !sequences.has(name)).forEach((name) => found.add(`Needs sequence ${name}, which doesn't exist here`))
  }

  return [...found]
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

// Sorts the records of a file into groups: new, different, identical and blocked. installed has the
// templates, terms (the IDs by vocabulary) and sequences (names) of this server.
export const reviewTemplates = (records, installed) => {
  const ids = new Set()
  const taken = new Set()

  return records.map((record, index) => {
    const name = (isObject(record) && (record.event_name || record.id)) || `Record ${index + 1} in the file`
    const row = { key: index, name: String(name), record }

    try {
      const reasons = problems(record, installed)
      if (isObject(record) && record.id && ids.has(record.id)) {
        reasons.push('It is in the file twice')
      }
      if (reasons.length) {
        return { ...row, group: 'blocked', reasons }
      }
      record.id && ids.add(record.id)

      const payload = importPayload(record)
      const details = { ...row, payload, value: payload.event_value, system: payload.system_template }
      const sameID = installed.templates.find(({ id }) => id === record.id)
      const sameNames = sameID ? [] : installed.templates.filter(({ event_name }) => sameName(event_name, payload.event_name))

      if (sameID ? !differences(sameID, payload).length : sameNames.some((template) => !differences(template, payload).length)) {
        return { ...details, group: 'identical' }
      }
      if (!sameID && !sameNames.length) {
        return { ...details, group: 'new' }
      }

      // Which one to overwrite isn't clear if several here have the name, or another in the file overwrites it
      const target = sameID || (sameNames.length === 1 && !taken.has(sameNames[0].id) ? sameNames[0] : null)
      target && taken.add(target.id)
      return {
        ...details,
        group: 'different',
        target,
        system: details.system || !!(target && target.system_template),
        canAdd: !sameID,
        differences: differences(target || sameNames[0], payload)
      }
    } catch (error) {
      console.debug(error)
      return { ...row, group: 'blocked', reasons: ['Some of its fields are not what Sealog expects'] }
    }
  })
}
