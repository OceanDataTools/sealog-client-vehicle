import React, { Component } from 'react'
import PropTypes from 'prop-types'
import { Button, Card, Col, Form, Row } from 'react-bootstrap'
import SequenceCounters from './sequence_counters'
import SequenceFormat from './sequence_format'
import { renderAlert, renderMessage } from './form_elements'
import { create_sequence, update_sequence } from '../api'
import { SEQUENCE_SCOPES, sequenceFormatError } from '../sequences'
import { apiErrorMessage } from '../utils'
import { _cruise_, _lowering_ } from '../vocab'

const NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

// Names with an address of their own on the server
const RESERVED_NAMES = ['export', 'import']

export const SCOPE_LABELS = { global: 'never', cruise: _cruise_, lowering: _lowering_ }

const FIELDS = ['name', 'format', 'scope', 'start', 'description']

const initialValues = (sequence) => ({
  name: sequence ? sequence.name : '',
  format: sequence ? sequence.format : '',
  scope: sequence ? sequence.scope : 'lowering',
  start: sequence ? String(sequence.start) : '1',
  description: sequence ? sequence.description || '' : ''
})

// The form for a new sequence, or for an existing one, whose name can't change and that has counters
class SequenceForm extends Component {
  constructor(props) {
    super(props)

    this.state = { ...initialValues(props.sequence), touched: {}, error: null, submitting: false }

    this.handleReset = this.handleReset.bind(this)
    this.handleSubmit = this.handleSubmit.bind(this)
  }

  componentDidMount() {
    this.mounted = true
  }

  componentDidUpdate(prevProps) {
    // Changed by this form or by someone else. Changes that aren't saved yet are kept.
    if (prevProps.sequence !== this.props.sequence && !this.isDirty(prevProps.sequence)) {
      this.handleReset()
    }
    this.props.onDirty(this.isDirty())
  }

  componentWillUnmount() {
    this.mounted = false
    this.props.onDirty(false)
  }

  isDirty(sequence = this.props.sequence) {
    const initial = initialValues(sequence)
    return FIELDS.some((field) => this.state[field] !== initial[field])
  }

  handleReset() {
    this.setState({ ...initialValues(this.props.sequence), touched: {}, error: null })
  }

  nameError() {
    const { name } = this.state
    if (this.props.sequence) {
      return null
    }
    if (!name) {
      return { message: 'Required', incomplete: true }
    }
    if (!NAME_PATTERN.test(name)) {
      return { message: 'Can only have letters, digits, - and _ (64 at most), e.g. sample_id' }
    }
    if (RESERVED_NAMES.includes(name)) {
      return { message: `The server uses ${name} for something else`, incomplete: true }
    }
    return this.props.names.includes(name) ? { message: 'There is already a sequence with this name', incomplete: true } : null
  }

  // What is wrong with each field
  errors() {
    const { format, scope, start, description } = this.state
    return {
      name: this.nameError(),
      format: sequenceFormatError(format, scope),
      start: /^\d+$/.test(start.trim()) ? null : { message: 'Must be a whole number, 0 or more', incomplete: !start },
      description: description.length > 1000 ? { message: 'Can be 1000 characters at most' } : null
    }
  }

  // The message to show at a field. What may still be typed only counts after leaving it.
  errorAt(field) {
    const error = this.errors()[field]
    return error && (!error.incomplete || this.state.touched[field]) ? error.message : undefined
  }

  touch(...fields) {
    this.setState(({ touched }) => ({ touched: { ...touched, ...Object.fromEntries(fields.map((field) => [field, true])) } }))
  }

  async handleSubmit(event) {
    event.preventDefault()

    if (Object.values(this.errors()).some(Boolean)) {
      this.touch(...FIELDS)
      return
    }

    const { sequence } = this.props
    const fields = {
      format: this.state.format.trim(),
      scope: this.state.scope,
      start: Number(this.state.start),
      description: this.state.description.trim()
    }

    this.setState({ format: fields.format, description: fields.description, start: String(fields.start), submitting: true, error: null })
    const response = sequence ? await update_sequence(sequence.name, fields) : await create_sequence({ name: this.state.name, ...fields })

    if (response.error) {
      this.setState({ submitting: false, error: apiErrorMessage(response.error) })
      return
    }

    await this.props.onSaved(sequence ? sequence.name : this.state.name, sequence ? 'Sequence updated' : 'Sequence created')
    this.mounted && this.setState({ submitting: false })
  }

  renderUsedBy() {
    const { onOpenTemplate, usedBy } = this.props
    if (!usedBy) {
      return null
    }
    if (!usedBy.length) {
      return <p className='text-muted'>No event template uses this sequence yet.</p>
    }
    return (
      <p>
        Used by{' '}
        {usedBy.map(({ id, event_name }, index) => (
          <React.Fragment key={id}>
            {index ? ', ' : ''}
            <Button variant='link' className='p-0 align-baseline' onClick={() => onOpenTemplate(id)}>
              {event_name}
            </Button>
          </React.Fragment>
        ))}
        . <span className='text-muted'>It can&apos;t be deleted while templates use it.</span>
      </p>
    )
  }

  renderInput(field, label, { required, ...props }) {
    const error = this.errorAt(field)
    return (
      <React.Fragment>
        <Form.Label>
          {label}
          {required ? <span className='text-danger'> *</span> : null}
        </Form.Label>
        <Form.Control
          size='sm'
          value={this.state[field]}
          isInvalid={!!error}
          onChange={(event) => this.setState({ [field]: event.target.value, error: null })}
          onBlur={() => this.state[field] && this.touch(field)}
          {...props}
        />
        <Form.Control.Feedback type='invalid'>{error}</Form.Control.Feedback>
      </React.Fragment>
    )
  }

  renderFields() {
    const { counters, sequence } = this.props
    const { scope } = this.state
    // The server refuses to change it once there are counters
    const locked = !!sequence && (!counters || counters.length > 0)

    return (
      <React.Fragment>
        {sequence ? this.renderUsedBy() : null}
        {sequence ? null : (
          <Form.Group className='mb-2' controlId='sequence-name'>
            {this.renderInput('name', 'Name', { required: true, placeholder: 'e.g. sample_id' })}
            <Form.Text>Event templates refer to it by name, so it can&apos;t change later.</Form.Text>
          </Form.Group>
        )}
        <SequenceFormat
          value={this.state.format}
          error={this.errorAt('format')}
          onChange={(format) => this.setState({ format, error: null })}
          onBlur={() => this.state.format && this.touch('format')}
        />
        {sequence ? <Form.Text>Changing the format doesn&apos;t change IDs that events already have.</Form.Text> : null}
        <Row className='mt-2'>
          <Form.Group as={Col} sm={6} className='mb-2' controlId='sequence-scope'>
            <Form.Label>Reset every</Form.Label>
            <Form.Select
              size='sm'
              value={scope}
              disabled={locked}
              onChange={(event) => {
                this.setState({ scope: event.target.value, error: null })
                // It can need another ID in the format
                this.state.format && this.touch('format')
              }}
            >
              {SEQUENCE_SCOPES.map((option) => (
                <option key={option} value={option}>
                  {SCOPE_LABELS[option]}
                </option>
              ))}
            </Form.Select>
            {locked && counters ? (
              <Form.Text>It can&apos;t change any more, as it already has a counter.</Form.Text>
            ) : (
              <Form.Text>
                {scope === 'global' ? 'The counter never starts again.' : `The counter starts again for each ${SCOPE_LABELS[scope]}.`}
              </Form.Text>
            )}
          </Form.Group>
          <Form.Group as={Col} sm={6} className='mb-2' controlId='sequence-start'>
            {this.renderInput('start', 'First number', { required: true })}
          </Form.Group>
        </Row>
        <Form.Group className='mb-2' controlId='sequence-description'>
          {this.renderInput('description', 'Description (optional)', {})}
        </Form.Group>
      </React.Fragment>
    )
  }

  renderCounters() {
    const { counters, countersError, cruises, current, lowerings, onReloadCounters, sequence } = this.props
    if (!sequence || !counters) {
      return renderAlert(countersError)
    }

    const records = { cruise: cruises, lowering: lowerings }[sequence.scope] || []
    return (
      <SequenceCounters
        sequence={sequence}
        counters={counters}
        scopes={records.map((record) => ({ key: record[`${sequence.scope}_id`], start_ts: record.start_ts, stop_ts: record.stop_ts }))}
        current={current}
        onReload={onReloadCounters}
      />
    )
  }

  renderFooter() {
    const dirty = this.isDirty()

    return (
      <Card.Footer>
        {renderAlert(this.state.error)}
        {dirty ? null : renderMessage(this.props.message)}
        <div className='record-form-buttons'>
          <Button variant='text' size='sm' disabled={!dirty || this.state.submitting} onClick={this.handleReset}>
            Reset Values
          </Button>
          <Button variant='primary' size='sm' type='submit' disabled={!dirty || this.state.submitting}>
            {this.props.sequence ? 'Update' : 'Add'}
          </Button>
        </div>
      </Card.Footer>
    )
  }

  render() {
    const { actions, sequence } = this.props

    return (
      <Card>
        <Card.Header>
          <div className='record-header'>
            {sequence ? (
              <span>
                Sequence <span className='text-warning'>{sequence.name}</span>
              </span>
            ) : (
              <span>Add Sequence</span>
            )}
            {actions}
          </div>
        </Card.Header>
        <Form className='record-form-fields' onSubmit={this.handleSubmit}>
          <Card.Body>
            {this.renderFields()}
            {this.renderCounters()}
          </Card.Body>
          {this.renderFooter()}
        </Form>
      </Card>
    )
  }
}

SequenceForm.propTypes = {
  actions: PropTypes.node,
  // Not there while they are loaded
  counters: PropTypes.array,
  countersError: PropTypes.string,
  cruises: PropTypes.array.isRequired,
  // The IDs of the cruise and lowering in progress
  current: PropTypes.object.isRequired,
  lowerings: PropTypes.array.isRequired,
  message: PropTypes.string,
  names: PropTypes.array.isRequired,
  onDirty: PropTypes.func.isRequired,
  onOpenTemplate: PropTypes.func.isRequired,
  onReloadCounters: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
  sequence: PropTypes.object,
  usedBy: PropTypes.array
}

export default SequenceForm
