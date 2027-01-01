import React, { Component } from 'react'
import { connectModal } from 'redux-modal'
import PropTypes from 'prop-types'
import { Alert, Button, Form, Modal } from 'react-bootstrap'
import { add_vocabulary_source, create_vocabulary } from '../api'
import { apiErrorMessage } from '../utils'

const CODE_PATTERN = /^[A-Z0-9]{2,8}$/
const PREFIX_PATTERN = /^[A-Za-z0-9_-]{1,16}$/

// Add a vocabulary: an empty local one or, for admins (canPull), one from a URL
class VocabularyAddModal extends Component {
  constructor(props) {
    super(props)

    this.state = {
      fromUrl: false,
      code: '',
      title: '',
      prefix: '',
      url: '',
      error: null,
      submitting: false
    }

    this.handleSubmit = this.handleSubmit.bind(this)
  }

  validate() {
    const { code, title, prefix, url } = this.state

    if (!CODE_PATTERN.test(code)) {
      return 'The code must be 2-8 uppercase letters or digits, e.g. SKQEQ'
    }

    if (!this.state.fromUrl) {
      if (!title.trim()) {
        return 'A title is required'
      }

      if (prefix && !PREFIX_PATTERN.test(prefix)) {
        return 'The prefix may only use letters, digits, - and _ (up to 16)'
      }

      return null
    }

    return /^https?:\/\/.+/.test(url) ? null : 'The URL must start with http:// or https://'
  }

  async handleSubmit(event) {
    event.preventDefault()

    const error = this.validate()
    if (error) {
      this.setState({ error })
      return
    }

    this.setState({ error: null, submitting: true })

    const { code, fromUrl, title, prefix, url } = this.state
    const response = fromUrl
      ? await add_vocabulary_source(code, url.trim())
      : await create_vocabulary({ collection: code, title: title.trim(), ...(prefix && { prefix }) })

    if (response.error) {
      this.setState({ error: apiErrorMessage(response.error), submitting: false })
      return
    }

    // Before hiding: redux-modal drops the props on hide
    this.props.handleDone(response.data, fromUrl)
    this.props.handleHide()
  }

  renderLocalFields() {
    const notation = `${this.state.prefix || '<server prefix>'}:${this.state.code || 'CODE'}::<id>`

    return (
      <React.Fragment>
        <Form.Group className='mb-2'>
          <Form.Label>Title</Form.Label>
          <Form.Control size='sm' value={this.state.title} onChange={(e) => this.setState({ title: e.target.value, error: null })} />
        </Form.Group>
        <Form.Group className='mb-2'>
          <Form.Label>Prefix (optional)</Form.Label>
          <Form.Control
            size='sm'
            value={this.state.prefix}
            placeholder="Leave blank for the server's default"
            onChange={(e) => this.setState({ prefix: e.target.value.trim(), error: null })}
          />
          <Form.Text>
            Terms will be identified as <code>{notation}</code>. The prefix can&apos;t be changed later.
          </Form.Text>
        </Form.Group>
      </React.Fragment>
    )
  }

  renderUrlFields() {
    return (
      <Form.Group className='mb-2'>
        <Form.Label>URL</Form.Label>
        <Form.Control
          size='sm'
          value={this.state.url}
          placeholder='https://data.example.org/vocabularies/skq_equipment.json'
          onChange={(e) => this.setState({ url: e.target.value, error: null })}
        />
        <Form.Text>
          A vocabulary downloaded from Sealog (.json or .json.gz), or a SKOS JSON-LD collection like those of the NERC Vocabulary Server.
          The server&apos;s vocabularySourceHosts setting must allow the site. You can hide its terms here, but not edit them.
        </Form.Text>
      </Form.Group>
    )
  }

  render() {
    const { show, handleHide, canPull } = this.props
    const { fromUrl, submitting } = this.state
    const choice = (value, label) => (
      <Form.Check
        type='radio'
        name='kind'
        id={`vocabulary_${value ? 'url' : 'local'}`}
        label={label}
        checked={fromUrl === value}
        onChange={() => this.setState({ fromUrl: value, error: null })}
      />
    )

    return (
      <Modal size='md' show={show} onHide={handleHide}>
        <Form onSubmit={this.handleSubmit}>
          <Modal.Header closeButton>
            <Modal.Title>Add Vocabulary</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {canPull ? (
              <div className='mb-2'>
                {choice(false, 'Start an empty one')}
                {choice(true, 'Get it from a URL')}
              </div>
            ) : null}
            <Form.Group className='mb-2'>
              <Form.Label>Code</Form.Label>
              <Form.Control
                size='sm'
                value={this.state.code}
                placeholder='e.g. SKQEQ'
                onChange={(e) => this.setState({ code: e.target.value.toUpperCase().trim(), error: null })}
              />
            </Form.Group>
            {fromUrl ? this.renderUrlFields() : this.renderLocalFields()}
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
            <Button size='sm' variant='primary' type='submit' disabled={submitting}>
              {submitting && fromUrl ? 'Fetching…' : 'Add'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    )
  }
}

// handleDone and canPull are only missing while the modal animates closed
VocabularyAddModal.propTypes = {
  canPull: PropTypes.bool,
  handleDone: PropTypes.func,
  handleHide: PropTypes.func.isRequired,
  show: PropTypes.bool.isRequired
}

export default connectModal({ name: 'vocabularyAdd', destroyOnHide: true })(VocabularyAddModal)
