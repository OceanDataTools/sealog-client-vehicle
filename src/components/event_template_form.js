import React, { Component } from 'react'
import { compose } from 'redux'
import { connect } from 'react-redux'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { reduxForm, Field, FieldArray, formValueSelector, getFormSyncErrors } from 'redux-form'
import { Alert, Badge, Button, Card, Col, Form, OverlayTrigger, Row, Tooltip } from 'react-bootstrap'
import PropTypes from 'prop-types'
import { Client } from '@hapi/nes/lib/client'
import {
  renderAlert,
  renderColorSelectField,
  renderHidden,
  renderMessage,
  renderSelectField,
  renderSwitch,
  renderTextField,
  renderTextArea,
  revalidateForm
} from './form_elements'
import VocabularyOptionField, { clearVocabularyCache, VOCABULARY_OPTION_TYPES } from './vocabulary_option_field'
import VisibilityValuesField, { asList } from './visibility_values_field'
import TermSelectField from './term_select_field'
import { get_id_conventions, get_sequences } from '../api'
import { sequenceExample, sequenceRefs } from '../sequences'
import * as mapDispatchToProps from '../actions'
import { CREATE_EVENT_TEMPLATE_ERROR, UPDATE_EVENT_TEMPLATE_ERROR } from '../actions/types'
import { DEFAULT_EVENT_TEMPLATE_BUTTON_COLOR, WS_ROOT_URL } from '../client_settings'
import { connectWSClient } from '../utils'
import {
  EventTemplateOptionTypes,
  EventTemplateVisibilityOptionTypes,
  EventTemplateButtonColorOptions
} from '../event_template_option_types'

const isConditional = (option) =>
  Boolean(option && option.event_option_visibility && ['show if', 'hide if'].includes(option.event_option_visibility.show_hide))

// The option names around a loop of visibility conditions that leads back
// to the option at index, or null
const visibilityLoop = (options, index) => {
  const names = []
  const visited = new Set()
  let current = index

  while (isConditional(options[current]) && !visited.has(current)) {
    visited.add(current)
    names.push(options[current].event_option_name)

    const controller = options[current].event_option_visibility.event_option_name
    current = options.findIndex((option) => option.event_option_name === controller)
    if (current === index) {
      return [...names, options[index].event_option_name]
    }
  }

  return null
}

// Switches that sit side by side on one line
const SWITCH_COL = { xs: 'auto', sm: 'auto', md: 'auto', lg: 'auto' }

const vocabularySummary = (vocab) =>
  `${vocab.collection}: ${vocab.terms ? `${vocab.terms.length} term${vocab.terms.length === 1 ? '' : 's'}` : 'all shown terms'}`

// The note on a sequence-by-condition entry's conditions: its error when it
// has none (a string; errors of single conditions are shown on their fields)
const renderConditionsNote = ({ meta: { error } }) =>
  typeof error === 'string' ? <small className='text-danger'>{error}</small> : <small className='text-muted'>all of these match</small>

// One line describing a collapsed option (its name is in the header)
const optionSummary = (option, sequences) => {
  const parts = [option.event_option_type || 'no type']
  const vocab = option.event_option_vocab

  if (option.event_option_type === 'sequence') {
    const describe = (conditions) =>
      conditions
        .map((condition) => `${condition.event_option_name || '?'} = ${asList(condition.event_option_values).join('/') || '?'}`)
        .join(', ')
    const entries = option.event_option_sequences || []
    entries.forEach((entry) => parts.push(`${entry.sequence || '?'} if ${describe(entry.when || []) || '?'}`))
    if (option.event_option_sequence || !entries.length) {
      const sequence = sequences.find((item) => item.name === option.event_option_sequence)
      const name = sequence ? `${sequence.name} (${sequence.format})` : option.event_option_sequence || 'no sequence'
      parts.push(entries.length ? `else ${name}` : name)
    }
    const conditions = option.event_option_sequence_new_when || []
    if (conditions.length) {
      parts.push(`new when ${describe(conditions)}`)
    }
  } else if (vocab && vocab.collection) {
    parts.push(vocabularySummary(vocab))
  } else if (['dropdown', 'radio buttons', 'checkboxes'].includes(option.event_option_type)) {
    const values = asList(option.event_option_values)
    if (values.length) {
      parts.push(values.length > 3 ? `${values.slice(0, 3).join(', ')} +${values.length - 3} more` : values.join(', '))
    }
  } else if (option.event_option_default_value) {
    parts.push(
      option.event_option_type === 'static text' ? option.event_option_default_value : `default ${option.event_option_default_value}`
    )
  }

  if (option.event_option_type === 'static text') {
    ;(option.event_option_static_values || []).forEach((entry) => {
      const when = (entry.when || [])
        .map((condition) => `${condition.event_option_name || '?'} = ${asList(condition.event_option_values).join('/') || '?'}`)
        .join(', ')
      parts.push(`${entry.value || entry.term || '?'} if ${when || '?'}`)
    })
  }

  if (option.event_option_type === 'text' && option.event_option_pattern) {
    parts.push(`checked against ${option.event_option_pattern}`)
  }

  if (isConditional(option)) {
    parts.push(`${option.event_option_visibility.show_hide} ${option.event_option_visibility.event_option_name || '?'}`)
  }

  if (option.event_option_required) {
    parts.push('required')
  }

  return parts.join(' · ')
}

const hasErrors = (errors) => Boolean(errors) && (typeof errors === 'string' || Object.values(errors).some((value) => hasErrors(value)))

// A text option's default value, or a static text option's value, which can
// hold placeholders filled in for each event: a sequence's ID, the cruise,
// the lowering and the date (sealog-server lib/sequences.js). With brief, only unknown
// sequences are noted.
const renderTextDefaultField = (field) => {
  const { input, sequences, brief } = field
  const unknown = sequences.length ? sequenceRefs(input.value).filter((name) => !sequences.some((sequence) => sequence.name === name)) : []
  const example = sequences.length ? sequences[0].name : 'name'

  if (brief && !unknown.length) {
    return renderTextField(field)
  }

  return (
    <div>
      {renderTextField({ ...field, className: 'pb-0' })}
      <Form.Text className={`d-block pb-2 ${unknown.length ? 'text-danger' : 'text-muted'}`}>
        {unknown.length ? (
          `No sequence named ${unknown.join(', ')}`
        ) : (
          <React.Fragment>
            Can include <code>{`{seq:${example}}`}</code> (the sequence&apos;s current ID), <code>{'{cruise_id}'}</code>,{' '}
            <code>{'{lowering_id}'}</code> and the event&apos;s date as <code>{'{yyyy}'}</code> <code>{'{yy}'}</code> <code>{'{mm}'}</code>{' '}
            <code>{'{dd}'}</code> <code>{'{doy}'}</code> (UTC), with any text around them, e.g.{' '}
            <code>{'{lowering_id}_{yyyy}{mm}{dd}.jpg'}</code> or <code>{`{seq:${example}}.hex`}</code>
          </React.Fragment>
        )}
      </Form.Text>
    </div>
  )
}

class EventTemplateForm extends Component {
  constructor(props) {
    super(props)

    // Vocabularies may have changed while the editor was closed; its options
    // load as they mount, before componentDidMount
    clearVocabularyCache()

    this.renderOptions = this.renderOptions.bind(this)
    this.renderOptionOptions = this.renderOptionOptions.bind(this)
    this.renderVisibilityOptions = this.renderVisibilityOptions.bind(this)

    this.state = {
      // Bumped when a vocabulary changes, so vocabulary options reload terms
      vocabularyRevision: 0,
      // Indexes of the expanded options
      openOptions: new Set(),
      // For sequence options
      sequences: [],
      // For text options
      conventions: []
    }

    this.client = new Client(`${WS_ROOT_URL}`)
  }

  componentDidMount() {
    this.fetchSequences()
    this.fetchConventions()
    revalidateForm(this.props, validate)
    connectWSClient(this.client, {
      '/ws/status/updateVocabularies': () => this.setState((state) => ({ vocabularyRevision: state.vocabularyRevision + 1 })),
      '/ws/status/updateSequences': () => this.fetchSequences(),
      '/ws/status/updateIdConventions': () => this.fetchConventions()
    })
  }

  async fetchSequences() {
    const sequences = await get_sequences()
    if (!this.unmounted) {
      this.setState({ sequences })
    }
  }

  async fetchConventions() {
    const conventions = await get_id_conventions()
    if (!this.unmounted) {
      this.setState({ conventions })
    }
  }

  componentDidUpdate(prevProps) {
    // Another template: start with its options collapsed, and validate it
    if (prevProps.event_template.id !== this.props.event_template.id) {
      this.setState({ openOptions: new Set() })
      revalidateForm(this.props, validate)
    }
  }

  // Expanded options follow theirs through moves and removals
  remapOpenOptions(map) {
    this.setState((state) => ({
      openOptions: new Set([...state.openOptions].map(map).filter((index) => index !== null))
    }))
  }

  toggleOption(index) {
    this.setState((state) => {
      const openOptions = new Set(state.openOptions)
      openOptions.has(index) ? openOptions.delete(index) : openOptions.add(index)
      return { openOptions }
    })
  }

  componentWillUnmount() {
    this.unmounted = true
    this.client.disconnect()
    this.props.leaveEventTemplateForm()
  }

  async handleFormSubmit(values) {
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

      if (event_option.event_option_type !== 'text' || !event_option.event_option_pattern) {
        delete event_option.event_option_pattern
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

    const result = formProps.id ? await this.props.updateEventTemplate(formProps) : await this.props.createEventTemplate(formProps)

    // Only after a save: refreshing the templates reinitializes the form from
    // the stored template, which would drop the edits a failed save kept
    if (!result || ![UPDATE_EVENT_TEMPLATE_ERROR, CREATE_EVENT_TEMPLATE_ERROR].includes(result.type)) {
      this.props.handleFormSubmit()
    }
  }

  // A static text option's terms by condition belong to its old vocabulary:
  // clear them so new ones are picked
  clearStaticTerms(prefix, index) {
    const entries = this.props.event_options[index].event_option_static_values || []
    if (entries.some((entry) => entry.term)) {
      this.props.change(
        `${prefix}.event_option_static_values`,
        entries.map((entry) => ({ ...entry, term: '' }))
      )
    }
  }

  renderVocabularyField(prefix, index) {
    const option = this.props.event_options[index]

    if (!VOCABULARY_OPTION_TYPES.includes(option.event_option_type)) {
      return null
    }

    return (
      <Field
        name={`${prefix}.event_option_vocab`}
        component={VocabularyOptionField}
        optionType={option.event_option_type}
        defaultValue={option.event_option_default_value || ''}
        onDefaultChange={(value) => this.props.change(`${prefix}.event_option_default_value`, value)}
        onDetach={(values) => this.props.change(`${prefix}.event_option_values`, values)}
        onCollectionChange={() => this.clearStaticTerms(prefix, index)}
        revision={this.state.vocabularyRevision}
      />
    )
  }

  renderOptionOptions(prefix, index) {
    if (this.props.event_options && this.props.event_options.length > 0) {
      // The value fields stay mounted (hidden) while a vocabulary supplies
      // the values: unmounting them makes redux-form drop the option's errors
      return (
        <React.Fragment>
          {this.renderVocabularyField(prefix, index)}
          <div className={this.props.event_options[index].event_option_vocab ? 'd-none' : undefined}>
            {this.renderValueOptions(prefix, index)}
          </div>
          {this.props.event_options[index].event_option_type === 'static text' && this.renderStaticChoices(prefix, index)}
        </React.Fragment>
      )
    }
  }

  // The sequence names to choose from, keeping an unknown choice selectable
  // so the form shows what it holds
  sequenceNames(chosen) {
    const names = this.state.sequences.map((item) => item.name)
    return chosen && !names.includes(chosen) ? [...names, chosen] : names
  }

  renderSequenceOptions(prefix, index) {
    const { sequences } = this.state
    const chosen = this.props.event_options[index].event_option_sequence
    const sequence = sequences.find((item) => item.name === chosen)
    const byCondition = (this.props.event_options[index].event_option_sequences || []).length > 0

    return (
      <Row>
        {this.renderSequenceChoices(prefix, index)}
        <Field
          name={`${prefix}.event_option_sequence`}
          component={renderSelectField}
          options={this.sequenceNames(chosen)}
          label={byCondition ? 'Otherwise, sequence' : 'Sequence'}
          required={!byCondition}
          sm={6}
          lg={6}
        />
        <Col sm={6} lg={6} className='small text-muted pt-sm-4'>
          {sequence && (
            <React.Fragment>
              <code>{sequence.format}</code>, e.g. {sequenceExample(sequence)}. The server fills in the next ID (per {sequence.scope}) when
              an event is saved; loggers can type their own.
            </React.Fragment>
          )}
          {byCondition && !sequence && !chosen && 'Optional: leave empty for no ID when no condition matches.'}
          {!sequences.length && 'No sequences on this server yet: an admin needs to create one.'}
          {chosen && !sequence && sequences.length > 0 && <span className='text-danger'>{chosen} doesn&apos;t exist on this server.</span>}
        </Col>
        {this.renderSequenceConditions(prefix, index)}
      </Row>
    )
  }

  // Sequences the option takes its ID from by condition: the first whose
  // conditions all match, else the sequence below
  renderSequenceChoices(prefix, index) {
    const entries = this.props.event_options[index].event_option_sequences || []
    const path = `${prefix}.event_option_sequences`

    return (
      <Col xs={12} className='pb-2'>
        <Form.Label className='mb-0'>Pick the sequence by condition</Form.Label>{' '}
        <small className='text-muted'>
          {entries.length
            ? 'the first whose conditions all match; otherwise the sequence below.'
            : 'optional, e.g. a separate series for each cast type, stored under this one option.'}
        </small>
        {entries.map((entry, e) => {
          const sequence = this.state.sequences.find((item) => item.name === entry.sequence)
          const when = entry.when || []

          return (
            <div key={`${path}_${e}`} className='border rounded px-2 pt-1 mb-2'>
              <Row className='align-items-start'>
                <Field
                  name={`${path}[${e}].sequence`}
                  component={renderSelectField}
                  options={this.sequenceNames(entry.sequence)}
                  label='Use sequence'
                  required={true}
                  sm={6}
                  lg={6}
                />
                <Col sm={5} lg={5} className='small text-muted pt-sm-4'>
                  {sequence && (
                    <React.Fragment>
                      <code>{sequence.format}</code>, e.g. {sequenceExample(sequence)}
                    </React.Fragment>
                  )}
                  {entry.sequence && !sequence && this.state.sequences.length > 0 && (
                    <span className='text-danger'>{entry.sequence} doesn&apos;t exist on this server.</span>
                  )}
                </Col>
                <Col sm={1} lg={1} className='pt-sm-4'>
                  <FontAwesomeIcon
                    className='text-danger'
                    icon='times'
                    fixedWidth
                    role='button'
                    title='Remove this sequence'
                    onClick={() =>
                      this.props.change(
                        path,
                        entries.filter((item, i) => i !== e)
                      )
                    }
                  />
                </Col>
                <Col xs={12} className='pb-1'>
                  <Form.Label className='mb-0'>when</Form.Label> {/* Registered so its error (no conditions) keeps the form invalid */}
                  <Field name={`${path}[${e}].when`} component={renderConditionsNote} />
                  {this.renderConditionRows(index, `${path}[${e}].when`, when)}
                </Col>
              </Row>
            </div>
          )
        })}
        <div>
          <span
            className='text-primary small'
            role='button'
            onClick={() =>
              this.props.change(path, [...entries, { sequence: '', when: [{ event_option_name: '', event_option_values: [] }] }])
            }
          >
            <FontAwesomeIcon icon='plus' fixedWidth /> Add sequence by condition
          </span>
        </div>
      </Col>
    )
  }

  // Values a static text option shows by condition: the first whose
  // conditions all match, else its own value or term above
  renderStaticChoices(prefix, index) {
    const option = this.props.event_options[index]
    const entries = option.event_option_static_values || []
    const vocab = option.event_option_vocab
    const path = `${prefix}.event_option_static_values`

    return (
      <Row>
        <Col xs={12} className='pb-2'>
          <Form.Label className='mb-0'>Pick the {vocab ? 'term' : 'text'} by condition</Form.Label>{' '}
          <small className='text-muted'>
            {entries.length
              ? `the first whose conditions all match; otherwise the ${vocab ? 'term' : 'value'} above.`
              : 'optional, e.g. a different instrument for each cast type.'}
          </small>
          {entries.map((entry, e) => (
            <div key={`${path}_${e}`} className='border rounded px-2 pt-1 mb-2'>
              <Row className='align-items-start'>
                {vocab ? (
                  <Field
                    name={`${path}[${e}].term`}
                    component={TermSelectField}
                    collection={vocab.collection}
                    revision={this.state.vocabularyRevision}
                    label='Use term'
                    sm={11}
                    lg={11}
                  />
                ) : (
                  <Col sm={11} lg={11} className='px-0'>
                    <Field
                      name={`${path}[${e}].value`}
                      component={renderTextDefaultField}
                      sequences={this.state.sequences}
                      brief={true}
                      label='Use text'
                      required={true}
                    />
                  </Col>
                )}
                <Col sm={1} lg={1} className='pt-sm-4'>
                  <FontAwesomeIcon
                    className='text-danger'
                    icon='times'
                    fixedWidth
                    role='button'
                    title='Remove this value'
                    onClick={() =>
                      this.props.change(
                        path,
                        entries.filter((item, i) => i !== e)
                      )
                    }
                  />
                </Col>
                <Col xs={12} className='pb-1'>
                  <Form.Label className='mb-0'>when</Form.Label> {/* Registered so its error (no conditions) keeps the form invalid */}
                  <Field name={`${path}[${e}].when`} component={renderConditionsNote} />
                  {this.renderConditionRows(index, `${path}[${e}].when`, entry.when || [])}
                </Col>
              </Row>
            </div>
          ))}
          <div>
            <span
              className='text-primary small'
              role='button'
              onClick={() =>
                this.props.change(path, [
                  ...entries,
                  { ...(vocab ? { term: '' } : { value: '' }), when: [{ event_option_name: '', event_option_values: [] }] }
                ])
              }
            >
              <FontAwesomeIcon icon='plus' fixedWidth /> Add {vocab ? 'term' : 'text'} by condition
            </span>
          </div>
          {entries.length > 0 && vocab && vocab.terms && vocab.terms.length > 0 && (
            <div>
              <span
                className='text-primary small'
                role='button'
                onClick={() => this.props.change(`${prefix}.event_option_vocab`, { collection: vocab.collection, terms: [] })}
              >
                <FontAwesomeIcon icon='times' fixedWidth /> Clear the term above (no value when no condition matches)
              </span>
            </div>
          )}
        </Col>
      </Row>
    )
  }

  // When the option takes a new ID: conditions on the template's other
  // options, all of which must match; otherwise the current ID is reused
  renderSequenceConditions(prefix, index) {
    const conditions = this.props.event_options[index].event_option_sequence_new_when || []

    return (
      <Col xs={12} className='pb-2'>
        <Form.Label className='mb-0'>Take a new ID when</Form.Label>{' '}
        <small className='text-muted'>
          {conditions.length
            ? 'all of these match; other events reuse the current ID (e.g. a cast ID carried by the rest of the cast).'
            : 'always. Add a condition to reuse the current ID until it matches.'}
        </small>
        {this.renderConditionRows(index, `${prefix}.event_option_sequence_new_when`, conditions)}
      </Col>
    )
  }

  // Rows of conditions on the template's other options, with a link to add one
  renderConditionRows(index, path, conditions) {
    const options = this.props.event_options || []
    const names = options
      .filter((option, i) => i !== index && option.event_option_name && !['static text', 'sequence'].includes(option.event_option_type))
      .map((option) => option.event_option_name)

    return (
      <React.Fragment>
        {conditions.map((condition, c) => {
          const choices =
            condition.event_option_name && !names.includes(condition.event_option_name) ? [...names, condition.event_option_name] : names
          const controller = options.find((option, i) => i !== index && option.event_option_name === condition.event_option_name)

          return (
            <Row key={`${path}_${c}`} className='align-items-start'>
              <Field
                name={`${path}[${c}].event_option_name`}
                component={renderSelectField}
                options={choices}
                label='Option'
                required={true}
                onChange={() => this.props.change(`${path}[${c}].event_option_values`, [])}
                sm={4}
                lg={4}
              />
              <Col sm={7} lg={7}>
                <Row>
                  <Field
                    name={`${path}[${c}].event_option_values`}
                    component={VisibilityValuesField}
                    controller={controller}
                    label='Values'
                    revision={this.state.vocabularyRevision}
                  />
                </Row>
              </Col>
              <Col sm={1} lg={1} className='pt-sm-4'>
                <FontAwesomeIcon
                  className='text-danger'
                  icon='times'
                  fixedWidth
                  role='button'
                  title='Remove this condition'
                  onClick={() =>
                    this.props.change(
                      path,
                      conditions.filter((item, i) => i !== c)
                    )
                  }
                />
              </Col>
            </Row>
          )
        })}
        <div>
          <span
            className='text-primary small'
            role='button'
            onClick={() => this.props.change(path, [...conditions, { event_option_name: '', event_option_values: [] }])}
          >
            <FontAwesomeIcon icon='plus' fixedWidth /> Add condition
          </span>
        </div>
      </React.Fragment>
    )
  }

  // The ID convention a text option is checked against
  renderPatternField(prefix, index) {
    const chosen = this.props.event_options[index].event_option_pattern
    const convention = this.state.conventions.find((item) => item.name === chosen)
    const names = this.state.conventions.filter((item) => item.pattern || item.name === chosen).map((item) => item.name)
    if (!chosen && !names.length) {
      return null
    }

    return (
      <Row>
        <Field
          name={`${prefix}.event_option_pattern`}
          component={renderSelectField}
          options={chosen && !convention ? [...names, chosen] : names}
          label='Check against'
          sm={6}
          lg={6}
        />
        <Col sm={6} lg={6} className='small text-muted pt-sm-4'>
          {convention ? (
            <React.Fragment>
              {convention.pattern ? <code className='text-break'>{convention.pattern}</code> : 'No pattern set, so nothing is checked'}
              {convention.hint && `: ${convention.hint}`}. Loggers get a warning, but can still submit.
            </React.Fragment>
          ) : chosen && this.state.conventions.length ? (
            <span className='text-danger'>{chosen} doesn&apos;t exist on this server.</span>
          ) : (
            'Optional: an ID convention to warn about other values.'
          )}
        </Col>
      </Row>
    )
  }

  renderValueOptions(prefix, index) {
    if (this.props.event_options && this.props.event_options.length > 0) {
      if (this.props.event_options[index].event_option_type === 'static text') {
        return (
          <div>
            <Field
              name={`${prefix}.event_option_default_value`}
              component={renderTextDefaultField}
              sequences={this.state.sequences}
              label={(this.props.event_options[index].event_option_static_values || []).length ? 'Otherwise, value' : 'Value'}
              required={!(this.props.event_options[index].event_option_static_values || []).length}
            />
          </div>
        )
      } else if (this.props.event_options[index].event_option_type === 'text') {
        return (
          <div>
            <Field
              name={`${prefix}.event_option_default_value`}
              component={renderTextDefaultField}
              label='Default Value'
              sequences={this.state.sequences}
            />
            {this.renderPatternField(prefix, index)}
          </div>
        )
      } else if (this.props.event_options[index].event_option_type === 'dropdown') {
        return (
          <Row>
            <Field
              name={`${prefix}.event_option_values`}
              component={renderTextArea}
              label='Dropdown Options'
              required={true}
              rows={2}
              sm={6}
              lg={6}
            />
            <Field
              name={`${prefix}.event_option_default_value`}
              component={renderTextField}
              label='Default Selection'
              placeholder='i.e. a value from the list of options'
              sm={6}
              lg={6}
            />
          </Row>
        )
      } else if (this.props.event_options[index].event_option_type === 'checkboxes') {
        return (
          <div>
            <Field name={`${prefix}.event_option_values`} component={renderTextArea} label='Checkbox Options' required={true} rows={2} />
            <Field
              name={`${prefix}.event_option_default_value`}
              component={renderTextField}
              label='Default Selections'
              placeholder='i.e. a value from the list of options'
            />
          </div>
        )
      } else if (this.props.event_options[index].event_option_type === 'sequence') {
        return this.renderSequenceOptions(prefix, index)
      } else if (this.props.event_options[index].event_option_type === 'radio buttons') {
        return (
          <Row>
            <Field
              name={`${prefix}.event_option_values`}
              component={renderTextArea}
              label='Radio Button Options'
              required={true}
              rows={2}
            />
            <Field
              name={`${prefix}.event_option_default_value`}
              component={renderTextField}
              label='Default Selection'
              placeholder='i.e. a value from the list of options'
            />
          </Row>
        )
      } else {
        return
      }
    }
  }

  // Keep visibility conditions pointing at an option when it's renamed
  handleRename(index, from, to) {
    const options = this.props.event_options || []
    if (!from || from === to || options.some((option, i) => i !== index && option.event_option_name === from)) {
      return
    }

    options.forEach((option, i) => {
      if (option.event_option_visibility && option.event_option_visibility.event_option_name === from) {
        this.props.change(`event_options[${i}].event_option_visibility.event_option_name`, to)
      }

      ;(option.event_option_sequence_new_when || []).forEach((condition, c) => {
        if (condition && condition.event_option_name === from) {
          this.props.change(`event_options[${i}].event_option_sequence_new_when[${c}].event_option_name`, to)
        }
      })
      ;['event_option_sequences', 'event_option_static_values'].forEach((field) => {
        ;(option[field] || []).forEach((entry, e) => {
          ;((entry && entry.when) || []).forEach((condition, c) => {
            if (condition && condition.event_option_name === from) {
              this.props.change(`event_options[${i}].${field}[${e}].when[${c}].event_option_name`, to)
            }
          })
        })
      })
    })
  }

  renderVisibilityOptions(prefix, index) {
    const options = this.props.event_options || []
    const visibility = options[index] && options[index].event_option_visibility

    if (!visibility || !['show if', 'hide if'].includes(visibility.show_hide)) {
      return null
    }

    // Any other named option except static text, whose value never changes
    const names = options
      .filter((option, i) => i !== index && option.event_option_name && option.event_option_type !== 'static text')
      .map((option) => option.event_option_name)
    if (visibility.event_option_name && !names.includes(visibility.event_option_name)) {
      names.push(visibility.event_option_name)
    }

    const controller = options.find((option, i) => i !== index && option.event_option_name === visibility.event_option_name)
    const loop = visibilityLoop(options, index)

    return (
      <>
        <Field
          name={`${prefix}.event_option_visibility.event_option_name`}
          component={renderSelectField}
          options={names}
          label='Event option name'
          required={true}
          onChange={() => this.props.change(`${prefix}.event_option_visibility.event_option_values`, [])}
          sm={6}
          lg={6}
        />
        <Field
          name={`${prefix}.event_option_visibility.event_option_values`}
          component={VisibilityValuesField}
          controller={controller}
          revision={this.state.vocabularyRevision}
        />
        {loop && (
          <Col xs={12}>
            <Alert variant='warning' className='py-1 small'>
              Circular visibility: {loop.join(' → ')}. These options depend on each other and may never be shown.
            </Alert>
          </Col>
        )}
      </>
    )
  }

  renderVocabularyBadge(index) {
    const option = this.props.event_options && this.props.event_options[index]
    const vocab = option && option.event_option_vocab

    if (!vocab || !vocab.collection) {
      return null
    }

    return (
      <Badge bg='info' className='ms-2 fw-normal'>
        {vocabularySummary(vocab)}
      </Badge>
    )
  }

  renderOptions({ fields, meta: { touched, error } }) {
    const options = this.props.event_options || []
    // Options with errors stay open (from redux-form's own run of validate)
    const optionErrors = (this.props.formSyncErrors && this.props.formSyncErrors.event_options) || []

    const swap = (from, to) => {
      fields.swap(from, to)
      this.remapOpenOptions((i) => (i === from ? to : i === to ? from : i))
    }

    const remove = (index) => {
      fields.remove(index)
      this.remapOpenOptions((i) => (i === index ? null : i > index ? i - 1 : i))
    }

    const add = () => {
      const index = fields.length
      fields.push({})
      this.setState((state) => ({ openOptions: new Set([...state.openOptions, index]) }))
    }

    return (
      <div>
        {fields.map((prefix, index) => {
          // While the form re-initializes (e.g. when the template list
          // refreshes), fields can briefly list an option that
          // this.props.event_options doesn't have yet; the next render has it
          if (!options[index]) {
            return null
          }

          const invalid = hasErrors(optionErrors[index])
          const open = invalid || this.state.openOptions.has(index)

          return (
            <div key={`option_${index}`}>
              <hr className='border-secondary my-2' />
              <div className='d-flex align-items-center mb-1'>
                <span
                  className='d-flex align-items-center flex-grow-1 text-truncate'
                  role='button'
                  title={invalid ? 'Fix this option to collapse it' : open ? 'Collapse' : 'Expand'}
                  onClick={() => !invalid && this.toggleOption(index)}
                >
                  <FontAwesomeIcon className='text-primary me-1' icon={open ? 'chevron-down' : 'chevron-right'} fixedWidth />
                  <Form.Label
                    className={`mb-0 text-nowrap ${options[index] && options[index].event_option_name ? '' : 'fst-italic text-muted'}`}
                  >
                    {(options[index] && options[index].event_option_name) || 'New option'}
                  </Form.Label>
                  {open ? (
                    this.renderVocabularyBadge(index)
                  ) : (
                    <span className='ms-2 small text-muted text-truncate'>{optionSummary(options[index] || {}, this.state.sequences)}</span>
                  )}
                </span>
                {/* Missing arrows keep their space so the arrows line up */}
                <FontAwesomeIcon
                  className={`text-primary ms-1 ${index < fields.length - 1 ? '' : 'invisible'}`}
                  icon='chevron-down'
                  fixedWidth
                  role='button'
                  title='Move down'
                  onClick={() => index < fields.length - 1 && swap(index, index + 1)}
                />
                <FontAwesomeIcon
                  className={`text-primary ms-1 ${index > 0 ? '' : 'invisible'}`}
                  icon='chevron-up'
                  fixedWidth
                  role='button'
                  title='Move up'
                  onClick={() => index > 0 && swap(index, index - 1)}
                />
                <FontAwesomeIcon
                  className='text-danger ms-1'
                  icon='times'
                  fixedWidth
                  role='button'
                  title='Remove'
                  onClick={() => remove(index)}
                />
              </div>
              {/* Collapsed options stay mounted so their errors still count */}
              <div className={open ? undefined : 'd-none'}>
                <Row>
                  <Field
                    name={`${prefix}.event_option_name`}
                    component={renderTextField}
                    label='Name'
                    required={true}
                    onFocus={() => (this.nameAtFocus = this.props.event_options[index].event_option_name)}
                    onBlur={(event, name) => this.handleRename(index, this.nameAtFocus, name)}
                    sm={5}
                    lg={5}
                  />
                  <Field
                    name={`${prefix}.event_option_type`}
                    component={renderSelectField}
                    options={EventTemplateOptionTypes}
                    label='Type'
                    required={true}
                    sm={4}
                    lg={4}
                  />
                  <Field
                    name={`${prefix}.event_option_required`}
                    component={renderSwitch}
                    label='Required'
                    className='pb-3 d-flex align-items-end'
                    sm={3}
                    lg={3}
                  />
                </Row>
                {this.renderOptionOptions(prefix, index)}
                <Row>
                  <Field
                    name={`${prefix}.event_option_visibility.show_hide`}
                    component={renderSelectField}
                    options={EventTemplateVisibilityOptionTypes}
                    addDefaultOption={false}
                    label='Visibility'
                    required={true}
                    sm={6}
                    lg={6}
                  />
                  {this.renderVisibilityOptions(prefix, index)}
                </Row>
              </div>
            </div>
          )
        })}
        <span className='text-primary' role='button' onClick={add}>
          <FontAwesomeIcon icon='plus' fixedWidth /> Add Option
        </span>
        {touched && error && <span>{error}</span>}
      </div>
    )
  }

  renderAdminOptions() {
    if (this.props.roles.includes('admin')) {
      return (
        <React.Fragment>
          <Field name='system_template' component={renderSwitch} label='System template' {...SWITCH_COL} />
          {this.props.system_template ? (
            <Field name='admin_only' component={renderSwitch} label='Only available to admins and power loggers' {...SWITCH_COL} />
          ) : null}
        </React.Fragment>
      )
    }
  }

  render() {
    const { handleSubmit, pristine, reset, submitting, valid, initialValues } = this.props
    const formHeader = <div>{this.props.event_template.id ? 'Update' : 'Add'} Event Template</div>

    if (this.props.roles && this.props.roles.some((item) => ['admin', 'cruise_manager', 'template_manager'].includes(item))) {
      return (
        <Card className='border-secondary'>
          <Card.Header>{formHeader}</Card.Header>
          <Card.Body>
            <Form onSubmit={handleSubmit(this.handleFormSubmit.bind(this))}>
              <Field name='id' component={renderHidden} />
              <Row>
                <Field
                  name='event_name'
                  component={renderTextField}
                  label={
                    <OverlayTrigger
                      placement='top'
                      overlay={<Tooltip id='event_name_tooltip'>Button Name is not included in data</Tooltip>}
                    >
                      <span>
                        Button Name <FontAwesomeIcon className='text-muted' icon='circle-info' />
                      </span>
                    </OverlayTrigger>
                  }
                  required={true}
                  sm={6}
                  lg={6}
                />
                <Field name='event_value' component={renderTextField} label='Event Value' required={true} sm={6} lg={6} />
              </Row>
              <Row>
                <Field
                  name='event_button_color'
                  component={renderColorSelectField}
                  options={EventTemplateButtonColorOptions}
                  defaultColor={DEFAULT_EVENT_TEMPLATE_BUTTON_COLOR}
                  label='Button Color'
                  sm={4}
                  lg={4}
                />
                <Field
                  name={'template_categories'}
                  component={renderTextField}
                  label='Template Categories (comma delimited)'
                  placeholder='i.e. biology,geology'
                  sm={8}
                  lg={8}
                />
              </Row>
              <Row>
                <Field
                  name='event_free_text_required'
                  id='event_free_text_required'
                  component={renderSwitch}
                  label={'Free text Required?'}
                  {...SWITCH_COL}
                />
                <Field name='disabled' component={renderSwitch} label='Disable template' {...SWITCH_COL} />
                {this.renderAdminOptions(initialValues.system_template)}
              </Row>
              {/* FieldArray re-renders only on its own props: these pass the state the options use */}
              <FieldArray
                name='event_options'
                component={this.renderOptions}
                vocabularyRevision={this.state.vocabularyRevision}
                openOptions={this.state.openOptions}
                sequences={this.state.sequences}
                formSyncErrors={this.props.formSyncErrors}
              />
              {renderAlert(this.props.errorMessage)}
              {renderMessage(this.props.message)}
              <div className='float-end'>
                <Button className='me-1' variant='outline-secondary' size='sm' disabled={pristine || submitting} onClick={reset}>
                  Reset Form
                </Button>
                <Button variant='outline-primary' size='sm' type='submit' disabled={pristine || submitting || !valid}>
                  {this.props.event_template.id ? 'Update' : 'Add'}
                </Button>
              </div>
            </Form>
          </Card.Body>
        </Card>
      )
    } else {
      return <div>What are YOU doing here?</div>
    }
  }
}

EventTemplateForm.propTypes = {
  change: PropTypes.func.isRequired,
  createEventTemplate: PropTypes.func.isRequired,
  errorMessage: PropTypes.string.isRequired,
  event_options: PropTypes.array.isRequired,
  event_template: PropTypes.object.isRequired,
  handleFormSubmit: PropTypes.func.isRequired,
  handleSubmit: PropTypes.func.isRequired,
  initialValues: PropTypes.object.isRequired,
  leaveEventTemplateForm: PropTypes.func.isRequired,
  message: PropTypes.string.isRequired,
  pristine: PropTypes.bool.isRequired,
  reset: PropTypes.func.isRequired,
  roles: PropTypes.array,
  submitting: PropTypes.bool.isRequired,
  // Not syncErrors: reduxForm() takes that prop for itself
  formSyncErrors: PropTypes.object,
  system_template: PropTypes.object.isRequired,
  updateEventTemplate: PropTypes.func.isRequired,
  valid: PropTypes.bool.isRequired
}

const validate = (formProps) => {
  const errors = {}

  if (!formProps.event_name) {
    errors.event_name = 'Required'
  } else if (formProps.event_name.length > 32) {
    errors.event_name = 'Must be 32 characters or less'
  }

  if (!formProps.event_value) {
    errors.event_value = 'Required'
  }

  if (typeof formProps.template_categories === 'string' && formProps.template_categories !== '') {
    try {
      formProps.template_categories.split(',')
    } catch (err) {
      errors.template_categories = 'Invalid csv list'
    }
  }

  const event_optionsArrayErrors = []

  if (formProps.event_options) {
    // look for duplicate keys
    let seen = []
    let dupes = []

    formProps.event_options.forEach((event_option) => {
      if (event_option.event_option_name && event_option.event_option_name.length > 0) {
        if (seen.indexOf(event_option.event_option_name.toLowerCase()) >= 0) {
          dupes.push(event_option.event_option_name.toLowerCase())
        } else {
          seen.push(event_option.event_option_name.toLowerCase())
        }
      }
    })

    const event_option_names = formProps.event_options.map((event_option) => {
      return event_option.event_option_name
    })

    formProps.event_options.forEach((event_option, event_optionIndex) => {
      const event_optionErrors = { event_option_visibility: {} }

      if (!event_option.event_option_name) {
        event_optionErrors.event_option_name = 'Required'
      }

      if (event_option.event_option_name && dupes.indexOf(event_option.event_option_name.toLowerCase()) >= 0) {
        event_optionErrors.event_option_name = 'Option name must be unique'
        event_optionsArrayErrors[event_optionIndex] = event_optionErrors
      }

      if (!event_option.event_option_type) {
        event_optionErrors.event_option_type = 'Required'
      }

      const vocab = VOCABULARY_OPTION_TYPES.includes(event_option.event_option_type) && event_option.event_option_vocab

      if (vocab) {
        if (!vocab.collection) {
          event_optionErrors.event_option_vocab = 'Choose a vocabulary'
        } else if (event_option.event_option_type === 'static text') {
          // One term of its own, which is optional when it picks one by condition
          const own = (vocab.terms || []).length
          if (own > 1) {
            event_optionErrors.event_option_vocab = 'Static text takes one term: untick the others'
          } else if (!own && !(event_option.event_option_static_values || []).length) {
            event_optionErrors.event_option_vocab = 'Pick a term'
          }
        } else if (vocab.terms && !vocab.terms.length) {
          event_optionErrors.event_option_vocab = 'Tick at least one term, or use all shown terms'
        }
      } else if (['dropdown', 'checkboxes', 'radio buttons'].includes(event_option.event_option_type)) {
        let valueArray = []

        if (event_option.event_option_values === '') {
          event_optionErrors.event_option_values = 'Required'
        } else {
          try {
            valueArray = (
              typeof event_option.event_option_values === 'object'
                ? event_option.event_option_values
                : event_option.event_option_values.split(',')
            ).map((item) => item.trim())
          } catch (err) {
            event_optionErrors.event_option_values = 'Invalid csv list'
          }
        }

        if (['dropdown', 'radio buttons'].includes(event_option.event_option_type)) {
          if (event_option.event_option_default_value && !valueArray.includes(event_option.event_option_default_value.trim())) {
            event_optionErrors.event_option_default_value = 'Value is not in options list'
          }
        } else if (event_option.event_option_default_value) {
          let defaultValueArray = (
            typeof event_option.event_option_default_value === 'object'
              ? event_option.event_option_default_value
              : event_option.event_option_default_value.split(',')
          ).map((item) => item.trim())
          if (event_option.event_option_default_value && !defaultValueArray.every((element) => valueArray.includes(element))) {
            event_optionErrors.event_option_default_value = 'Value(s) is/are not in options list'
          }
        }
      }

      const conditionErrors = (conditions) => {
        const errors = conditions.map((condition) => {
          const conditionError = {}
          if (!condition || !condition.event_option_name || !event_option_names.includes(condition.event_option_name)) {
            conditionError.event_option_name = 'Choose an option'
          }
          if (!condition || !asList(condition.event_option_values).length) {
            conditionError.event_option_values = 'Pick at least one value'
          }
          return conditionError
        })
        return errors.some((conditionError) => Object.keys(conditionError).length) ? errors : null
      }

      const sequenceEntries = (event_option.event_option_type === 'sequence' && event_option.event_option_sequences) || []

      if (event_option.event_option_type === 'sequence' && !event_option.event_option_sequence && !sequenceEntries.length) {
        event_optionErrors.event_option_sequence = 'Choose a sequence'
      }

      if (event_option.event_option_type === 'sequence' && event_option.event_option_sequence_new_when) {
        const errors = conditionErrors(event_option.event_option_sequence_new_when)
        if (errors) {
          event_optionErrors.event_option_sequence_new_when = errors
        }
      }

      const entryErrors = sequenceEntries.map((entry) => {
        const entryError = {}
        if (!entry || !entry.sequence) {
          entryError.sequence = 'Choose a sequence'
        }
        const when = (entry && entry.when) || []
        if (when.length) {
          const errors = conditionErrors(when)
          if (errors) {
            entryError.when = errors
          }
        } else {
          // Shown by the entry itself
          entryError.when = 'Add at least one condition'
        }
        return entryError
      })
      if (entryErrors.some((entryError) => Object.keys(entryError).length)) {
        event_optionErrors.event_option_sequences = entryErrors
      }

      const staticEntries = (event_option.event_option_type === 'static text' && event_option.event_option_static_values) || []

      if (event_option.event_option_type === 'static text' && !vocab && !staticEntries.length) {
        if (!event_option.event_option_default_value || event_option.event_option_default_value.trim() === '') {
          event_optionErrors.event_option_default_value = 'Required'
        }
      }

      const staticErrors = staticEntries.map((entry) => {
        const entryError = {}
        if (vocab && (!entry || !entry.term)) {
          entryError.term = 'Choose a term'
        } else if (!vocab && (!entry || !entry.value || !entry.value.trim())) {
          entryError.value = 'Required'
        }
        const when = (entry && entry.when) || []
        if (when.length) {
          const errors = conditionErrors(when)
          if (errors) {
            entryError.when = errors
          }
        } else {
          // Shown by the entry itself
          entryError.when = 'Add at least one condition'
        }
        return entryError
      })
      if (staticErrors.some((entryError) => Object.keys(entryError).length)) {
        event_optionErrors.event_option_static_values = staticErrors
      }

      if (event_option.event_option_visibility && ['show if', 'hide if'].includes(event_option.event_option_visibility.show_hide)) {
        if (!event_option_names.includes(event_option.event_option_visibility.event_option_name)) {
          event_optionErrors.event_option_visibility.event_option_name = 'Invalid event option name'
        }

        const values = event_option.event_option_visibility.event_option_values
        if (!values || (Array.isArray(values) ? !values.length : !values.trim())) {
          event_optionErrors.event_option_visibility.event_option_values = 'Pick at least one value'
        }
      }

      event_optionsArrayErrors[event_optionIndex] = event_optionErrors
    })
  }

  if (event_optionsArrayErrors.length) {
    errors.event_options = event_optionsArrayErrors
  }

  return errors
}

EventTemplateForm.propTypes = {
  handleFormSubmit: PropTypes.func.isRequired
}

const mapStateToProps = (state) => {
  let initialValues = { ...state.event_template.event_template }

  return {
    errorMessage: state.event_template.event_template_error,
    message: state.event_template.event_template_message,
    initialValues: initialValues,
    event_template: state.event_template.event_template,
    roles: state.user.profile.roles,
    event_options: selector(state, 'event_options'),
    formSyncErrors: getFormSyncErrors('editEventTemplate')(state),
    system_template: selector(state, 'system_template')
  }
}

const selector = formValueSelector('editEventTemplate')

export default compose(
  connect(mapStateToProps, mapDispatchToProps),
  reduxForm({
    form: 'editEventTemplate',
    enableReinitialize: true,
    validate: validate
  })
)(EventTemplateForm)
