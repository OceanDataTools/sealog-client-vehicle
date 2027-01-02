import React, { Component } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { connect } from 'react-redux'
import { Button, Card, Col, OverlayTrigger, Row, Table, Tooltip } from 'react-bootstrap'
import PropTypes from 'prop-types'
import { Client } from '@hapi/nes/lib/client'
import DeleteModal from './delete_modal'
import PatternGuide from './pattern_guide'
import ConventionModal, { RECORD_TITLES } from './convention_modal'
import { renderAlert, renderMessage } from './form_elements'
import { delete_convention, export_conventions, get_conventions, get_sequences, import_conventions } from '../api'
import { RECORD_CONVENTIONS, recordConvention } from '../conventions'
import { sequenceExample } from '../sequences'
import { apiErrorMessage, connectWSClient } from '../utils'
import { WS_ROOT_URL } from '../client_settings'
import { _cruises_, _lowerings_ } from '../vocab'
import * as mapDispatchToProps from '../actions'

// Conventions (sealog-server lib/conventions.js): what new cruise and
// lowering IDs follow, and the patterns text options in event templates are
// checked against. Admin only.
class Conventions extends Component {
  constructor(props) {
    super(props)

    this.state = {
      conventions: [],
      sequences: [],
      fetching: true,
      importing: false,
      error: null,
      message: null
    }

    this.client = new Client(`${WS_ROOT_URL}`)
    this.importInput = React.createRef()

    this.fetchConventions = this.fetchConventions.bind(this)
    this.handleImport = this.handleImport.bind(this)
  }

  componentDidMount() {
    this.fetchConventions()
    connectWSClient(this.client, {
      '/ws/status/updateConventions': this.fetchConventions,
      '/ws/status/updateSequences': this.fetchConventions
    })
  }

  componentWillUnmount() {
    this.client.disconnect()
  }

  async fetchConventions() {
    const [conventions, sequences] = await Promise.all([get_conventions(), get_sequences()])
    this.setState({ conventions, sequences, fetching: false })
  }

  showResult(error, message) {
    this.setState({ error, message })
  }

  handleEdit(convention = null) {
    this.showResult(null, null)
    this.props.showModal('convention', {
      convention,
      sequences: this.state.sequences,
      handleDone: (message) => {
        this.showResult(null, message)
        this.fetchConventions()
      }
    })
  }

  handleDelete(name) {
    this.props.showModal('deleteModal', {
      id: name,
      handleDelete: async (id) => {
        this.showResult(null, null)
        const response = await delete_convention(id)
        if (response.error) {
          this.showResult(`Could not delete ${id}: ${apiErrorMessage(response.error)}`, null)
        } else {
          this.showResult(null, `Deleted ${id}.`)
        }

        this.fetchConventions()
      },
      message: `the pattern ${name}`
    })
  }

  async handleExport() {
    this.showResult(null, null)
    const response = await export_conventions()
    if (response.error) {
      this.showResult(`Could not export: ${apiErrorMessage(response.error)}`, null)
    }
  }

  async handleImport(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) {
      return
    }

    this.showResult(null, null)
    this.setState({ importing: true })
    const response = await import_conventions(file)
    this.setState({ importing: false })

    if (response.error) {
      this.showResult(`Could not import ${file.name}: ${apiErrorMessage(response.error)}`, null)
      return
    }

    const { created, updated } = response.data
    const parts = [created.length && `created ${created.join(', ')}`, updated.length && `updated ${updated.join(', ')}`].filter(Boolean)
    this.showResult(null, `Imported ${file.name}: ${parts.join('; ')}.`)
    this.fetchConventions()
  }

  renderActions(convention) {
    const action = (key, tooltip, icon, className, onClick) => (
      <OverlayTrigger key={key} placement='top' overlay={<Tooltip id={`${key}_${convention.name}`}>{tooltip}</Tooltip>}>
        <FontAwesomeIcon className={className} onClick={onClick} icon={icon} fixedWidth role='button' />
      </OverlayTrigger>
    )

    return [
      action('edit', 'Edit', 'pencil-alt', 'text-warning', () => this.handleEdit(convention)),
      // Cruise and lowering IDs always have one
      RECORD_CONVENTIONS[convention.name] ? (
        <FontAwesomeIcon key='delete' className='invisible' icon='trash' fixedWidth />
      ) : (
        action('delete', 'Delete this pattern', 'trash', 'text-danger', () => this.handleDelete(convention.name))
      )
    ]
  }

  renderRule(convention) {
    if (convention.sequence) {
      const sequence = this.state.sequences.find((item) => item.name === convention.sequence)
      return (
        <React.Fragment>
          Next from sequence <strong>{convention.sequence}</strong>
          {sequence && (
            <div>
              <code>{sequence.format}</code>
            </div>
          )}
        </React.Fragment>
      )
    }

    return (
      <React.Fragment>
        {convention.pattern ? <code>{convention.pattern}</code> : <span className='text-muted'>No check</span>}
        {convention.hint && <div className='small'>{convention.hint}</div>}
        {convention.local && convention.pattern && <div className='small text-muted'>From this client&apos;s settings</div>}
      </React.Fragment>
    )
  }

  renderExample(convention) {
    const sequence = convention.sequence && this.state.sequences.find((item) => item.name === convention.sequence)
    return sequence ? sequenceExample(sequence) : convention.example
  }

  renderRows(conventions, empty) {
    if (this.state.fetching || !conventions.length) {
      return (
        <tr>
          <td colSpan={4}>{this.state.fetching ? 'Loading...' : empty}</td>
        </tr>
      )
    }

    return conventions.map((convention) => (
      <tr key={convention.name}>
        <td>
          <strong>{RECORD_TITLES[convention.name] || convention.name}</strong>
          {convention.description && <div className='small'>{convention.description}</div>}
        </td>
        <td className='text-break'>{this.renderRule(convention)}</td>
        <td className='small'>{this.renderExample(convention)}</td>
        <td className='text-center text-nowrap'>{this.renderActions(convention)}</td>
      </tr>
    ))
  }

  renderTable(heading, conventions, empty) {
    return (
      <Table className='mb-3' bordered striped size='sm' responsive>
        <thead>
          <tr>
            <th style={{ width: '30%' }}>{heading}</th>
            <th>Follows</th>
            <th style={{ width: '20%' }}>Example</th>
            <th className='text-center' style={{ width: '90px' }}>
              Actions
            </th>
          </tr>
        </thead>
        <tbody>{this.renderRows(conventions, empty)}</tbody>
      </Table>
    )
  }

  renderButtons() {
    return (
      <div className='float-end my-2'>
        <input ref={this.importInput} type='file' accept='.json,application/json' hidden onChange={this.handleImport} />
        <Button
          className='me-1'
          variant='outline-primary'
          size='sm'
          disabled={this.state.importing}
          onClick={() => this.importInput.current.click()}
        >
          {this.state.importing ? 'Importing…' : 'Import From File'}
        </Button>
        <Button
          className='me-1'
          variant='outline-primary'
          size='sm'
          disabled={!this.state.conventions.length}
          onClick={() => this.handleExport()}
        >
          Export All
        </Button>
        <Button variant='outline-primary' size='sm' onClick={() => this.handleEdit()}>
          New Pattern
        </Button>
      </div>
    )
  }

  render() {
    if (!this.props.roles) {
      return <div>Loading...</div>
    }

    if (!this.props.roles.includes('admin')) {
      return <div>What are YOU doing here?</div>
    }

    const { conventions } = this.state
    const records = this.state.fetching ? [] : Object.keys(RECORD_CONVENTIONS).map((name) => recordConvention(conventions, name))
    const patterns = conventions.filter((convention) => !RECORD_CONVENTIONS[convention.name])

    return (
      <React.Fragment>
        <DeleteModal />
        <ConventionModal />
        <Row className='py-2 px-1 d-flex justify-content-center'>
          <Col className='px-1' sm={12} lg={10} xl={8}>
            <Card className='border-secondary'>
              <Card.Header>Conventions</Card.Header>
              <Card.Body className='pb-1'>
                <p className='small text-muted'>
                  Values that don&apos;t follow a pattern get a warning, but can still be saved. New {_cruises_} and {_lowerings_} can take
                  their IDs from a sequence instead. <strong>Text</strong> options in event templates can be checked against the patterns
                  below.
                </p>
                <PatternGuide />
                {this.state.fetching || this.state.conventions.length ? (
                  <React.Fragment>
                    {this.renderTable('New records', records, '')}
                    {this.renderTable('Patterns for event options', patterns, 'No patterns yet.')}
                  </React.Fragment>
                ) : (
                  <p>This server doesn&apos;t have conventions. They need sealog-server 2.8.0 or later.</p>
                )}
                {renderAlert(this.state.error)}
                {renderMessage(this.state.message)}
              </Card.Body>
            </Card>
            {this.renderButtons()}
          </Col>
        </Row>
      </React.Fragment>
    )
  }
}

Conventions.propTypes = {
  roles: PropTypes.array,
  showModal: PropTypes.func.isRequired
}

const mapStateToProps = (state) => {
  return {
    roles: state.user.profile.roles
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Conventions)
