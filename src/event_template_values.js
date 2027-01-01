import { loadVocabularyTerms, resolveValues, VOCABULARY_OPTION_TYPES } from './components/vocabulary_option_field'
import { asList } from './components/visibility_values_field'
import { splitValues } from './vocabularies'

// The template to save for the values of the template form
export const fromFormValues = (values) => {
  // A copy: the form keeps its values if the save fails, so they're fixed
  // and sent again, and redux-form's own values mustn't be changed here
  const formProps = JSON.parse(JSON.stringify(values))
  formProps.system_template = formProps.system_template || false
  formProps.disabled = formProps.disabled || false
  formProps.admin_only = !formProps.system_template ? false : formProps.admin_only || false
  formProps.template_categories = formProps.template_categories || []

  if (typeof formProps.template_categories === 'string') {
    formProps.template_categories = formProps.template_categories.split(',').map((item) => item.trim().toLowerCase())
  }

  formProps.event_free_text_required = formProps.event_free_text_required || false
  formProps.event_options = formProps.event_options || []

  formProps.event_options = formProps.event_options.map((event_option) => {
    event_option.event_option_allow_freeform = event_option.event_option_allow_freeform || false
    event_option.event_option_required = event_option.event_option_required || false

    // The server fills in sequence IDs when events are saved
    if (event_option.event_option_type === 'sequence') {
      event_option.event_option_default_value = ''
      const conditions = (event_option.event_option_sequence_new_when || [])
        .filter((condition) => condition && condition.event_option_name)
        .map((condition) => ({
          event_option_name: condition.event_option_name,
          event_option_values: asList(condition.event_option_values)
        }))
      if (conditions.length) {
        event_option.event_option_sequence_new_when = conditions
      } else {
        delete event_option.event_option_sequence_new_when
      }

      const entries = (event_option.event_option_sequences || [])
        .filter((entry) => entry && entry.sequence)
        .map((entry) => ({
          sequence: entry.sequence,
          when: (entry.when || [])
            .filter((condition) => condition && condition.event_option_name)
            .map((condition) => ({
              event_option_name: condition.event_option_name,
              event_option_values: asList(condition.event_option_values)
            }))
        }))
      if (entries.length) {
        event_option.event_option_sequences = entries
      } else {
        delete event_option.event_option_sequences
      }

      // With sequences by condition, the fallback can be left out
      if (!event_option.event_option_sequence) {
        delete event_option.event_option_sequence
      }
    } else {
      delete event_option.event_option_sequence
      delete event_option.event_option_sequence_new_when
      delete event_option.event_option_sequences
    }

    // Values static text picks by condition: a term each with a
    // vocabulary, else a value
    if (event_option.event_option_type === 'static text') {
      const vocab = event_option.event_option_vocab
      const entries = (event_option.event_option_static_values || [])
        .filter((entry) => entry && (vocab ? entry.term : entry.value))
        .map((entry) => ({
          ...(vocab ? { term: entry.term } : { value: entry.value }),
          when: (entry.when || [])
            .filter((condition) => condition && condition.event_option_name)
            .map((condition) => ({
              event_option_name: condition.event_option_name,
              event_option_values: asList(condition.event_option_values)
            }))
        }))
      if (entries.length) {
        event_option.event_option_static_values = entries
        // Its own term can be left out then
        if (vocab && vocab.terms && !vocab.terms.length) {
          event_option.event_option_vocab = { collection: vocab.collection }
        }
      } else {
        delete event_option.event_option_static_values
      }
    } else {
      delete event_option.event_option_static_values
    }

    // The server fills in the values of vocabulary options
    if (!event_option.event_option_vocab || !VOCABULARY_OPTION_TYPES.includes(event_option.event_option_type)) {
      delete event_option.event_option_vocab
    } else {
      event_option.event_option_values = []
      if (event_option.event_option_type === 'static text') {
        event_option.event_option_default_value = ''
      }
    }

    if (['dropdown', 'checkboxes', 'radio buttons'].includes(event_option.event_option_type)) {
      if (typeof event_option.event_option_values === 'string') {
        event_option.event_option_values = event_option.event_option_values.split(',').map((item) => item.trim())
      }
    } else {
      event_option.event_option_values = []
    }

    if (event_option.event_option_visibility) {
      if (event_option.event_option_visibility.show_hide == 'always') {
        delete event_option.event_option_visibility
      } else {
        if (typeof event_option.event_option_visibility.event_option_values === 'string') {
          event_option.event_option_visibility.event_option_values = event_option.event_option_visibility.event_option_values
            .split(',')
            .map((item) => item.trim())
        }
      }
    }

    return event_option
  })

  return formProps
}

const fillOption = async (option, revision) => {
  const vocab = option.event_option_vocab
  if (!vocab) {
    return option
  }

  const terms = (await loadVocabularyTerms(vocab.collection, revision)) || []
  const valuesOf = (ids) => resolveValues({ ...vocab, terms: ids }, terms)

  if (option.event_option_type === 'static text') {
    const filled = { ...option, event_option_default_value: (vocab.terms && valuesOf(vocab.terms)[0]) || '' }
    if (option.event_option_static_values) {
      filled.event_option_static_values = option.event_option_static_values.map((entry) => ({
        ...entry,
        value: valuesOf([entry.term])[0] || ''
      }))
    }
    return filled
  }

  const known = valuesOf(vocab.terms)
  const chosen = option.event_option_default_value || ''
  const event_option_default_value =
    option.event_option_type === 'checkboxes'
      ? splitValues(chosen, ',', known)
          .filter((value) => known.includes(value))
          .join(', ')
      : known.includes(chosen)
        ? chosen
        : ''
  return { ...option, event_option_values: known, event_option_default_value }
}

// A template that isn't saved yet, with the vocabulary values that the server fills in when it returns
// one (see sealog-server lib/template_vocab.js)
export const fillVocabularyValues = async (template, revision) => ({
  ...template,
  event_options: await Promise.all(template.event_options.map((option) => fillOption(option, revision)))
})
