// Helpers for conventions (sealog-server lib/conventions.js): patterns
// that IDs and other values are checked against, and the sequences new cruise
// and lowering IDs are suggested from. They only ever warn.

import { CRUISE_ID_PLACEHOLDER, CRUISE_ID_REGEX, LOWERING_ID_PLACEHOLDER, LOWERING_ID_REGEX } from './client_settings'

// The conventions for new cruises and lowerings, which are always there, and
// this client's own settings for them (.env), used until an admin sets one
export const RECORD_CONVENTIONS = {
  cruise_id: { pattern: CRUISE_ID_REGEX, example: CRUISE_ID_PLACEHOLDER },
  lowering_id: { pattern: LOWERING_ID_REGEX, example: LOWERING_ID_PLACEHOLDER }
}

// The pattern as a RegExp, or null if it's empty or not a valid one
export const parsePattern = (pattern) => {
  try {
    return pattern ? new RegExp(pattern) : null
  } catch (err) {
    return null
  }
}

// The example itself, when it's written like a placeholder: 'i.e. CS2001'
export const bareExample = (example) => (example || '').replace(/^\s*(i\.?e\.?|e\.?g\.?)[\s:,]+/i, '')

// The warning for a value that doesn't match the convention's pattern (what:
// 'ID' or 'value'), or undefined
export const conventionWarning = (convention, value, what = 'value') => {
  const pattern = convention && parsePattern(convention.pattern)
  if (!value || !pattern || pattern.test(value)) {
    return undefined
  }

  const { hint, example } = convention
  const advice = [hint && hint.replace(/[.\s]+$/, ''), example && `e.g. ${bareExample(example)}`].filter(Boolean).join(', ')
  return advice ? `Non-standard ${what}. ${advice[0].toUpperCase()}${advice.slice(1)}` : `Non-standard ${what}`
}

const isSet = (convention) => Boolean(convention && (convention.pattern || convention.example || convention.hint || convention.sequence))

// What applies to new cruise or lowering IDs (name): the server's convention,
// or this client's settings (local: true) while nothing is set there
export const recordConvention = (conventions, name) => {
  const convention = conventions.find((item) => item.name === name)
  if (isSet(convention)) {
    return convention
  }

  const { pattern, example } = RECORD_CONVENTIONS[name]
  return { ...convention, name, sequence: '', hint: '', pattern: pattern ? pattern.source : '', example: example || '', local: true }
}

// Whether new cruises or lowerings (name) can take their IDs from the
// sequence, as the server checks it
export const canNumber = (name, { scope, format }) =>
  name === 'cruise_id'
    ? scope === 'global' && !/\{(cruise|lowering)_id\}/.test(format)
    : scope !== 'lowering' && !format.includes('{lowering_id}')
