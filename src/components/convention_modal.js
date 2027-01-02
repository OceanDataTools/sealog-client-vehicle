import React, { Component } from 'react'
import { connectModal } from 'redux-modal'
import PropTypes from 'prop-types'
import { Alert, Button, Col, Form, Modal, Row } from 'react-bootstrap'
import PatternGuide from './pattern_guide'
import { create_convention, update_convention } from '../api'
import { bareExample, canNumber, conventionWarning, parsePattern, RECORD_CONVENTIONS } from '../conventions'
import { sequenceExample } from '../sequences'
import { apiErrorMessage } from '../utils'
import { _cruise_, _Cruise_, _lowering_, _Lowering_ } from '../vocab'

const NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

const RECORD_NAMES = { cruise_id: _cruise_, lowering_id: _lowering_ }

export const RECORD_TITLES = { cruise_id: `${_Cruise_} IDs`, lowering_id: `${_Lowering_} IDs` }

// Create a pattern, or edit one (convention given); its name can't change.
// The ones for new cruises and lowerings can use a sequence instead.
class ConventionModal extends Component {
  constructor(props) {
    super(props)

    const { convention } = props
    const values = convention || {}
    this.state = {
      name: values.name || '',
      source: values.sequence ? 'sequence' : values.pattern || !convention || !RECORD_CONVENTIONS[values.name] ? 'pattern' : 'none',
      pattern: values.pattern || '',
      hint: values.hint || '',
      example: values.example || '',
      sequence: values.sequence || '',
      description: values.description || '',
      trial: '',
      error: null,
      submitting: false
    }

    this.handleSubmit = this.handleSubmit.bind(this)
  }

  isRecord() {
    return Boolean(this.props.convention && RECORD_CONVENTIONS[this.props.convention.name])
  }

  validate() {
    const { name, source, pattern, sequence } = this.state

    if (!this.props.convention && !NAME_PATTERN.test(name)) {
      return 'The name must be letters, digits, - or _, e.g. bottle_number'
    }

    if (source === 'pattern' && !pattern) {
      return 'Enter a pattern'
    }

    if (source === 'pattern' && !parsePattern(pattern)) {
      return "The pattern isn't a valid regular expression"
    }

    return source === 'sequence' && !sequence ? 'Choose a sequence' : null
  }

  async handleSubmit(event) {
    event.preventDefault()

    const error = this.validate()
    if (error) {
      this.setState({ error })
      return
    }

    const { convention } = this.props
    const { name, source } = this.state
    const fields = {
      pattern: source === 'pattern' ? this.state.pattern : '',
      hint: source === 'pattern' ? this.state.hint.trim() : '',
      example: source === 'sequence' ? '' : this.state.example.trim(),
      sequence: source === 'sequence' ? this.state.sequence : '',
      description: this.state.description.trim()
    }

    this.setState({ submitting: true, error: null })
    const response = convention ? await update_convention(convention.name, fields) : await create_convention({ name, ...fields })

    if (response.error) {
      this.setState({ submitting: false, error: apiErrorMessage(response.error) })
      return
    }

    // Before hiding: redux-modal drops the props on hide
    this.props.handleDone(convention ? `Updated ${convention.name}.` : `Created ${name}.`)
    this.props.handleHide()
  }

  set(field) {
    return (e) => this.setState({ [field]: e.target.value, error: null })
  }

  renderSource() {
    const record = RECORD_NAMES[this.state.name]
    const choices = [
      ['none', 'Anything: no check'],
      ['pattern', "A pattern: warn about IDs that don't match"],
      ['sequence', `A sequence: suggest the next ID for a new ${record}`]
    ]

    return (
      <Form.Group className='mb-2'>
        <Form.Label>New {record} IDs follow</Form.Label>
        {choices.map(([value, label]) => (
          <Form.Check
            key={value}
            type='radio'
            id={`source_${value}`}
            name='source'
            value={value}
            label={label}
            checked={this.state.source === value}
            onChange={this.set('source')}
          />
        ))}
      </Form.Group>
    )
  }

  renderSequence() {
    const { name } = this.state
    const usable = (this.props.sequences || []).filter((sequence) => canNumber(name, sequence))
    const sequence = usable.find((item) => item.name === this.state.sequence)

    return (
      <Form.Group className='mb-2'>
        <Form.Label>Sequence</Form.Label>
        <Form.Select size='sm' value={this.state.sequence} onChange={this.set('sequence')}>
          <option value=''></option>
          {usable.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name}
            </option>
          ))}
        </Form.Select>
        <Form.Text className='d-block'>
          {sequence && (
            <React.Fragment>
              <code>{sequence.format}</code>, e.g. {sequenceExample(sequence)}. The ID can still be edited, and its number is taken when the{' '}
              {RECORD_NAMES[name]} is saved.
            </React.Fragment>
          )}
          {!usable.length && 'No sequence fits yet: create one on the Sequences page. '}
          {!sequence &&
            (name === 'cruise_id'
              ? `It must be numbered globally, without {cruise_id} or {lowering_id} in its format.`
              : `It can be numbered globally or per ${_cruise_}, without {lowering_id} in its format.`)}
        </Form.Text>
      </Form.Group>
    )
  }

  renderTrial() {
    const { trial, pattern } = this.state
    const valid = parsePattern(pattern)
    const warning = conventionWarning(this.state, trial, this.isRecord() ? 'ID' : 'value')

    return (
      <Form.Group className='mb-2'>
        <Form.Label>Try a value</Form.Label>
        <Form.Control size='sm' name='trial' value={trial} disabled={!valid} onChange={(e) => this.setState({ trial: e.target.value })} />
        <Form.Text className={`d-block ${trial && valid ? (warning ? 'text-warning' : 'text-success') : ''}`}>
          {trial && valid ? warning || 'Matches' : 'See what loggers will see.'}
        </Form.Text>
      </Form.Group>
    )
  }

  renderPattern() {
    const { pattern } = this.state

    return (
      <React.Fragment>
        <Form.Group className='mb-2'>
          <Form.Label>Pattern</Form.Label>
          <Form.Control
            size='sm'
            className='font-monospace'
            name='pattern'
            value={pattern}
            placeholder='e.g. ^[A-Z]{2}[0-9]{3}$'
            isInvalid={Boolean(pattern) && !parsePattern(pattern)}
            onChange={this.set('pattern')}
          />
          <Form.Control.Feedback type='invalid'>This isn&apos;t a valid regular expression</Form.Control.Feedback>
          <Form.Text className='d-block'>
            A regular expression, without slashes. Start it with <code>^</code> and end it with <code>$</code> to check the whole value, not
            just a part.
          </Form.Text>
        </Form.Group>
        <PatternGuide />
        <Row>
          <Form.Group as={Col} sm={8} className='mb-2'>
            <Form.Label>Hint (optional)</Form.Label>
            <Form.Control
              size='sm'
              name='hint'
              value={this.state.hint}
              placeholder='e.g. Use two letters and three digits'
              onChange={this.set('hint')}
            />
            <Form.Text>Shown in the warning.</Form.Text>
          </Form.Group>
          <Form.Group as={Col} sm={4} className='mb-2'>
            <Form.Label>Example (optional)</Form.Label>
            <Form.Control size='sm' name='example' value={this.state.example} placeholder='e.g. AB123' onChange={this.set('example')} />
            {this.state.example && conventionWarning({ pattern }, bareExample(this.state.example)) && (
              <Form.Text className='text-warning'>It doesn&apos;t match the pattern.</Form.Text>
            )}
          </Form.Group>
        </Row>
        {this.renderTrial()}
      </React.Fragment>
    )
  }

  render() {
    const { show, handleHide, convention } = this.props
    const { source } = this.state
    const record = this.isRecord()

    return (
      <Modal size='lg' show={show} onHide={handleHide}>
        <Form onSubmit={this.handleSubmit}>
          <Modal.Header className='bg-light' closeButton>
            <Modal.Title>{convention ? `Edit ${RECORD_TITLES[convention.name] || convention.name}` : 'New Pattern'}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {record ? (
              this.renderSource()
            ) : (
              <Form.Group className='mb-2'>
                <Form.Label>Name</Form.Label>
                <Form.Control
                  size='sm'
                  name='name'
                  value={this.state.name}
                  placeholder='e.g. bottle_number'
                  disabled={Boolean(convention)}
                  onChange={this.set('name')}
                />
                {convention && <Form.Text>Templates refer to it by name, so it can&apos;t change.</Form.Text>}
              </Form.Group>
            )}
            {record && convention.local && (convention.pattern || convention.example) && (
              <p className='small text-muted mb-2'>
                Filled in from this client&apos;s own settings. Saving makes it apply to every client of this server.
              </p>
            )}
            {source === 'pattern' && this.renderPattern()}
            {source === 'sequence' && this.renderSequence()}
            {source === 'none' && (
              <Form.Group className='mb-2'>
                <Form.Label>Example (optional)</Form.Label>
                <Form.Control
                  size='sm'
                  name='example'
                  value={this.state.example}
                  placeholder='e.g. CS2001'
                  onChange={this.set('example')}
                />
                <Form.Text>Shown in the empty field.</Form.Text>
              </Form.Group>
            )}
            {source === 'none' && !this.state.example && RECORD_CONVENTIONS[convention.name].pattern && (
              <p className='small text-warning mb-2'>
                This client&apos;s .env file still sets a pattern (SEALOG_{convention.name.toUpperCase()}_REGEX), which applies while
                nothing is set here. To stop the check, remove it there or enter an example above.
              </p>
            )}
            <Form.Group className='mb-2'>
              <Form.Label>Description (optional)</Form.Label>
              <Form.Control size='sm' name='description' value={this.state.description} onChange={this.set('description')} />
            </Form.Group>
            {this.state.error && (
              <Alert variant='danger' className='mb-0 mt-2 py-2'>
                {this.state.error}
              </Alert>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button size='sm' variant='secondary' onClick={handleHide}>
              Cancel
            </Button>
            <Button size='sm' variant='primary' type='submit' disabled={this.state.submitting}>
              {convention ? 'Save' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    )
  }
}

// handleDone is only missing while the modal animates closed
ConventionModal.propTypes = {
  convention: PropTypes.object,
  handleDone: PropTypes.func,
  handleHide: PropTypes.func.isRequired,
  sequences: PropTypes.array,
  show: PropTypes.bool.isRequired
}

export default connectModal({ name: 'convention', destroyOnHide: true })(ConventionModal)
