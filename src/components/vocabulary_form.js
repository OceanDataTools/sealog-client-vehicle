import React, { Component } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Alert, Badge, Button, Card, Form, Table } from 'react-bootstrap'
import PropTypes from 'prop-types'
import moment from 'moment'
import { Client } from '@hapi/nes/lib/client'
import CustomPagination from './custom_pagination'
import CategorySelect from './category_select'
import ConfirmModal from './confirm_modal'
import ExpandableText from './expandable_text'
import { renderAlert, renderMessage } from './form_elements'
import VocabularyTermModal from './vocabulary_term_modal'
import {
  delete_vocabulary_term,
  get_vocabularies,
  get_vocabulary_terms,
  get_vocabulary_visibility,
  set_vocabulary_visibility
} from '../api'
import { apiErrorMessage, connectWSClient } from '../utils'
import { WS_ROOT_URL } from '../client_settings'
import { ALL_TERMS, hasCategories } from '../vocabularies'

const TERMS_PER_PAGE = 50

const termCount = (count) => `${count} term${count === 1 ? '' : 's'}`

const sameSet = (a, b) => a.size === b.size && [...a].every((item) => b.has(item))

// Choose which terms of a vocabulary this server shows (#93), and edit the
// terms of local vocabularies (#94)
class VocabularyForm extends Component {
  constructor(props) {
    super(props)

    this.state = {
      vocabulary: null,
      terms: [],
      categories: [],
      saved: null,
      mode: 'hide_listed',
      listed: new Set(),
      // The IDs of the terms selected to be deleted, also those on other pages
      selected: new Set(),
      // The terms that the confirmation is about, if it's open
      confirmDelete: null,
      deleted: 0,
      search: '',
      category: '',
      view: 'all',
      includeDeprecated: false,
      page: 1,
      loading: true,
      saving: false,
      stale: false,
      error: null,
      message: null
    }

    this.client = new Client(`${WS_ROOT_URL}`)
    this.listRef = React.createRef()
    this.handleUpdate = this.handleUpdate.bind(this)
    this.handleSave = this.handleSave.bind(this)
  }

  componentDidMount() {
    this.load()
    connectWSClient(this.client, { '/ws/status/updateVocabularies': this.handleUpdate })
  }

  componentDidUpdate() {
    this.props.onDirty(this.isDirty())
  }

  componentWillUnmount() {
    this.unmounted = true
    this.client.disconnect()
    this.props.onDirty(false)
  }

  get code() {
    return this.props.code
  }

  // With keepChanges, what isn't saved yet stays, unless someone else changed which terms are shown
  async load(keepChanges = false) {
    const [vocabularies, terms, visibility] = await Promise.all([
      get_vocabularies(),
      get_vocabulary_terms(this.code, ALL_TERMS),
      get_vocabulary_visibility(this.code)
    ])

    if (this.unmounted) {
      return
    }

    const vocabulary = vocabularies.find((item) => item.collection === this.code)
    if (!vocabulary || !terms || !visibility) {
      this.setState({ loading: false, vocabulary: null })
      return
    }

    let categories = []
    if (hasCategories(vocabulary) && vocabularies.some((item) => item.collection === 'L05')) {
      categories = (await get_vocabulary_terms('L05')) || []
      if (this.unmounted) {
        return
      }
    }

    const exists = new Set(terms.map((term) => term.id))
    this.setState((state) => {
      const loaded = {
        vocabulary,
        terms,
        categories,
        selected: new Set([...state.selected].filter((id) => exists.has(id))),
        loading: false
      }
      const visible = visibility.terms.filter((id) => exists.has(id))

      if (keepChanges && this.isDirty(state)) {
        const before = new Set(state.saved.terms.filter((id) => exists.has(id)))
        const same = state.saved.mode === visibility.mode && sameSet(before, new Set(visible))
        return same
          ? { ...loaded, saved: { ...visibility, terms: visible }, listed: new Set([...state.listed].filter((id) => exists.has(id))) }
          : { stale: true }
      }

      return { ...loaded, saved: { ...visibility, terms: visible }, mode: visibility.mode, listed: new Set(visible), stale: false }
    })
  }

  handleUpdate(update) {
    if (update.collection === this.code && !this.deleting) {
      this.load(true)
    }
  }

  isLocal() {
    return this.state.vocabulary && this.state.vocabulary.source === 'local'
  }

  handleTermModal(term = null) {
    this.setState({ error: null, message: null })
    this.props.showModal('vocabularyTerm', {
      vocabulary: this.state.vocabulary,
      term,
      handleDone: (message) => {
        const hidden =
          !term && this.state.mode === 'show_only_listed'
            ? ' It stays hidden until you show it, as this vocabulary keeps new terms hidden.'
            : ''
        this.setState({ message: message + hidden })
        this.load(true)
        this.props.onChange()
      }
    })
  }

  setSelected(ids, checked) {
    this.setState((state) => {
      const selected = new Set(state.selected)
      ids.forEach((id) => (checked ? selected.add(id) : selected.delete(id)))
      return { selected }
    })
  }

  confirmDelete() {
    this.setState(({ selected, terms }) => ({ confirmDelete: terms.filter((term) => selected.has(term.id)), deleted: 0 }))
  }

  // Deletes the selected terms one by one. Those that fail stay selected.
  async deleteSelected() {
    const ids = this.state.confirmDelete.map((term) => term.id)
    const templates = new Set()
    let deleted = 0
    let kept = 0
    let error = null

    this.deleting = true
    this.setState({ error: null, message: null, deleted: 0 })
    for (const id of ids) {
      const response = await delete_vocabulary_term(this.code, id)
      if (this.unmounted) {
        return
      }
      if (response.error) {
        error = `${id}: ${apiErrorMessage(response.error)}`
        continue
      }
      response.data.action === 'deprecated' ? kept++ : deleted++
      ;(response.data.affected_templates || []).forEach((template) => templates.add(template.event_name))
      this.setSelected([id], false)
      this.setState({ deleted: deleted + kept })
    }
    this.deleting = false

    const parts = [
      deleted || !kept ? `${termCount(deleted)} deleted.` : '',
      kept ? `${termCount(kept)} recorded on events kept and marked deprecated.` : '',
      templates.size ? `No longer offered in: ${[...templates].join(', ')}.` : ''
    ]
    if (deleted + kept) {
      this.setState({ message: parts.filter(Boolean).join(' ') })
    }
    await this.load(true)
    this.props.onChange()

    const failed = ids.length - deleted - kept
    if (failed) {
      this.confirmDelete()
    }
    return failed ? { error: `${termCount(failed)} could not be deleted. ${error}` } : {}
  }

  isDirty({ saved, mode, listed } = this.state) {
    return Boolean(saved) && (saved.mode !== mode || !sameSet(new Set(saved.terms), listed))
  }

  isShown(id) {
    return this.state.mode === 'show_only_listed' ? this.state.listed.has(id) : !this.state.listed.has(id)
  }

  setShown(ids, shown) {
    this.setState((prevState) => {
      const listed = new Set(prevState.listed)
      // In show-only mode the list holds shown terms, otherwise hidden ones
      const list = prevState.mode === 'show_only_listed' ? shown : !shown

      ids.forEach((id) => (list ? listed.add(id) : listed.delete(id)))
      return { listed, message: null }
    })
  }

  handleModeChange(mode) {
    // The list holds the shown terms in one mode and the hidden ones in the other. What is shown stays the same.
    this.setState((state) => {
      if (state.mode === mode) {
        return null
      }
      const other = state.terms.map((term) => term.id).filter((id) => !state.listed.has(id))
      return { mode, listed: new Set(other), message: null }
    })
  }

  handleDiscard() {
    const { saved } = this.state
    this.setState({ mode: saved.mode, listed: new Set(saved.terms), message: null })
  }

  async handleSave() {
    this.setState({ saving: true, error: null, message: null })

    const response = await set_vocabulary_visibility(this.code, { mode: this.state.mode, terms: [...this.state.listed] })
    if (this.unmounted) {
      return
    }

    if (response.error) {
      this.setState({ saving: false, error: `Could not save: ${apiErrorMessage(response.error)}` })
      return
    }

    this.setState({ saving: false, saved: response.data, stale: false, message: 'Vocabulary updated' })
    this.props.onChange()
  }

  // The terms that match the search, whether they are shown or not
  foundTerms() {
    const { terms, search, category, includeDeprecated } = this.state
    const query = search.trim().toLowerCase()

    return terms.filter((term) => {
      if (term.deprecated && !includeDeprecated && !this.isShown(term.id)) {
        return false
      }

      if (category && !term.broader.includes(category)) {
        return false
      }

      return !query || [term.prefLabel, term.altLabel, term.id, term.notation].some((value) => value && value.toLowerCase().includes(query))
    })
  }

  // Lists other terms, from the top
  listTerms(changes) {
    this.setState({ page: 1, ...changes })
    if (this.listRef.current) {
      this.listRef.current.scrollTop = 0
    }
  }

  renderModes() {
    const choice = (mode, label) => (
      <Form.Check
        inline
        type='radio'
        id={`mode_${mode}`}
        name='mode'
        checked={this.state.mode === mode}
        onChange={() => this.handleModeChange(mode)}
        label={label}
      />
    )

    return (
      <div className='term-modes'>
        <b>{this.isLocal() ? 'New terms' : 'When a refresh adds new terms'}</b>
        {choice('hide_listed', this.isLocal() ? 'are shown' : 'show them')}
        {choice('show_only_listed', this.isLocal() ? 'stay hidden until you show them' : 'keep them hidden until you show them')}
        <Form.Text>
          Hidden terms aren&apos;t offered in event templates. Templates and events that already use them don&apos;t change.
        </Form.Text>
      </div>
    )
  }

  renderFilters(found, matching) {
    const { categories, search, category, view, includeDeprecated } = this.state
    const shown = found.filter((term) => this.isShown(term.id)).length
    const views = [
      ['all', 'All', found.length],
      ['shown', 'Shown', shown],
      ['hidden', 'Hidden', found.length - shown]
    ]

    return (
      <div className='term-filters'>
        <Form.Control
          size='sm'
          type='search'
          placeholder='Search name or code'
          aria-label='Search terms'
          value={search}
          onChange={(e) => this.listTerms({ search: e.target.value })}
        />
        {categories.length > 0 && (
          <CategorySelect categories={categories} value={category} onChange={(value) => this.listTerms({ category: value })} />
        )}
        <span className='term-views'>
          {views.map(([name, label, count]) => (
            <button
              key={name}
              type='button'
              className={name === view ? 'active' : ''}
              aria-pressed={name === view}
              onClick={() => this.listTerms({ view: name })}
            >
              {label} {count}
            </button>
          ))}
        </span>
        <Form.Check
          id='include_deprecated'
          label='Include deprecated'
          checked={includeDeprecated}
          onChange={(e) => this.listTerms({ includeDeprecated: e.target.checked })}
        />
        <span>
          {this.renderShowAll(matching, true)}
          {this.renderShowAll(matching, false)}
        </span>
      </div>
    )
  }

  // Shows or hides everything that was found
  renderShowAll(matching, shown) {
    const ids = matching.map((term) => term.id)
    return (
      <Button size='sm' variant='text' disabled={!ids.length} onClick={() => this.setShown(ids, shown)}>
        {shown ? 'Show' : 'Hide'} all {ids.length} found
      </Button>
    )
  }

  // The name of a category, or its code if it isn't known here
  categoryName(notation) {
    const category = this.state.categories.find((item) => item.notation === notation)
    return category ? category.prefLabel : notation
  }

  renderTerm(term) {
    const shown = this.isShown(term.id)

    return (
      <tr key={term.id} className={`${shown ? '' : 'hidden-term'} ${this.state.selected.has(term.id) ? 'selected' : ''}`}>
        {this.isLocal() && (
          <td className='text-center'>
            <Form.Check
              id={`selected_${term.id}`}
              aria-label={`Select ${term.prefLabel}`}
              checked={this.state.selected.has(term.id)}
              onChange={(e) => this.setSelected([term.id], e.target.checked)}
            />
          </td>
        )}
        <td className='text-center'>
          <Form.Check
            type='switch'
            id={`shown_${term.id}`}
            aria-label={`Show ${term.prefLabel}`}
            title={shown ? 'Offered in event templates' : 'Not offered in event templates'}
            checked={shown}
            onChange={(e) => this.setShown([term.id], e.target.checked)}
          />
        </td>
        <td>
          {term.prefLabel}{' '}
          {term.altLabel && term.altLabel !== term.prefLabel ? <small className='text-muted'>{term.altLabel}</small> : null}
          {term.deprecated && (
            <Badge
              bg='warning'
              text='dark'
              className='ms-1'
              title={term.replacedBy.length ? `Replaced by ${term.replacedBy.join(', ')}` : ''}
            >
              deprecated{term.replacedBy.length ? ` → ${term.replacedBy.join(', ')}` : ''}
            </Badge>
          )}
          {term.definition ? (
            <div className='term-definition'>
              <ExpandableText lines={2}>{term.definition}</ExpandableText>
            </div>
          ) : null}
        </td>
        <td className='term-code'>
          {term.notation}
          {term.broader.length > 0 && (
            <div className='text-muted' title={term.broader.join(', ')}>
              {term.broader.map((notation) => this.categoryName(notation)).join(', ')}
            </div>
          )}
        </td>
        {this.isLocal() && (
          <td className='text-center'>
            <Button
              size='sm'
              variant='text'
              className='term-action'
              title={`Edit ${term.prefLabel}`}
              aria-label={`Edit ${term.prefLabel}`}
              onClick={() => this.handleTermModal(term)}
            >
              <FontAwesomeIcon icon='pencil-alt' fixedWidth />
            </Button>
          </td>
        )}
      </tr>
    )
  }

  renderSource() {
    const { vocabulary } = this.state

    if (this.isLocal()) {
      return (
        <div className='title-bar'>
          <span>
            <b>{vocabulary.title}</b>. Terms are identified as{' '}
            <code>
              {vocabulary.prefix}:{vocabulary.collection}::&lt;id&gt;
            </code>
            .
          </span>
          <Button size='sm' variant='text' onClick={() => this.handleTermModal()}>
            <FontAwesomeIcon icon='plus' fixedWidth /> Add term
          </Button>
        </div>
      )
    }

    return (
      <div className='term-source'>
        <b>{vocabulary.title}</b>. {this.renderOrigin()}
        {vocabulary.version ? `, version ${vocabulary.version}` : ''}
        {vocabulary.fetched ? `, downloaded ${moment.utc(vocabulary.fetched).format('YYYY-MM-DD')}` : ''}. Its terms can be hidden, but not
        edited.
      </div>
    )
  }

  // Where a vocabulary that isn't local is from
  renderOrigin() {
    const { source, source_url, uri } = this.state.vocabulary
    const isNerc = ['nvs', 'seed'].includes(source)
    const url = isNerc ? uri : source === 'url' && source_url
    const name = isNerc ? 'the NERC Vocabulary Server' : url
    if (!name) {
      return 'Imported from a file'
    }

    return (
      <React.Fragment>
        From{' '}
        {url ? (
          <a className='text-break' href={url} target='_blank' rel='noopener noreferrer'>
            {name}
          </a>
        ) : (
          name
        )}
      </React.Fragment>
    )
  }

  // Selects terms and deletes the selected ones
  renderSelection(matching) {
    const { selected } = this.state
    const ids = matching.map((term) => term.id)
    const checked = ids.filter((id) => selected.has(id)).length

    return (
      <div className='term-selection'>
        <Form.Check
          id='select_terms'
          label={selected.size ? `${selected.size} selected` : `Select all ${ids.length} found`}
          disabled={!ids.length}
          checked={ids.length > 0 && checked === ids.length}
          ref={(input) => {
            if (input) {
              input.indeterminate = checked > 0 && checked < ids.length
            }
          }}
          onChange={() => this.setSelected(ids, checked < ids.length)}
        />
        {selected.size ? (
          <React.Fragment>
            <Button size='sm' variant='text' className='btn-text-danger' onClick={() => this.confirmDelete()}>
              <FontAwesomeIcon icon='trash' fixedWidth /> Delete {selected.size} selected
            </Button>
            <Button size='sm' variant='text' onClick={() => this.setState({ selected: new Set() })}>
              Clear
            </Button>
          </React.Fragment>
        ) : null}
      </div>
    )
  }

  renderConfirmDelete() {
    const { confirmDelete, deleted } = this.state
    const names = confirmDelete.map((term) => term.prefLabel)
    const count = termCount(names.length)

    return (
      <ConfirmModal
        title={`Delete ${count}?`}
        confirmLabel={`Delete ${count}`}
        onConfirm={() => this.deleteSelected()}
        onClose={() => this.setState({ confirmDelete: null })}
      >
        <p className='scroll-list'>{names.join(', ')}</p>
        <p className='mb-0'>
          This can&apos;t be undone. Terms recorded on events are kept and marked deprecated, so those events still make sense. Event
          templates stop offering all of them.
        </p>
        {deleted ? <p className='mt-2 mb-0'>{`${deleted} of ${names.length} done...`}</p> : null}
      </ConfirmModal>
    )
  }

  renderTable(matching, page) {
    return (
      <div className='term-list' ref={this.listRef}>
        <Table striped size='sm' className={`term-table ${this.isLocal() ? 'is-local' : ''}`}>
          <thead>
            <tr>
              {this.isLocal() && <th aria-label='Selected' />}
              <th className='text-center'>Shown</th>
              <th>Name</th>
              <th className='term-code-column'>Code</th>
              {this.isLocal() && <th aria-label='Actions' />}
            </tr>
          </thead>
          <tbody>
            {matching.length ? (
              matching.slice((page - 1) * TERMS_PER_PAGE, page * TERMS_PER_PAGE).map((term) => this.renderTerm(term))
            ) : (
              <tr>
                <td colSpan={this.isLocal() ? 5 : 3}>No terms found</td>
              </tr>
            )}
          </tbody>
        </Table>
      </div>
    )
  }

  renderBody() {
    const { terms, saving, stale, error, message, view } = this.state
    const found = this.foundTerms()
    const matching = view === 'all' ? found : found.filter((term) => this.isShown(term.id) === (view === 'shown'))
    // The last page that has terms, if some were hidden or deleted
    const page = Math.min(this.state.page, Math.max(Math.ceil(matching.length / TERMS_PER_PAGE), 1))
    const shownCount = terms.filter((term) => this.isShown(term.id)).length
    const dirty = this.isDirty()

    return (
      <div className='record-form-fields'>
        <Card.Body className='term-body'>
          {this.props.notice}
          {stale && (
            <Alert variant='warning'>
              This vocabulary was changed elsewhere.{' '}
              <Button size='sm' variant='text' onClick={() => this.load()}>
                Reload
              </Button>{' '}
              (discards your unsaved changes)
            </Alert>
          )}
          {this.renderSource()}
          {this.renderModes()}
          {this.renderFilters(found, matching)}
          {this.isLocal() && this.renderSelection(matching)}
          {this.renderTable(matching, page)}
        </Card.Body>
        <Card.Footer>
          {renderAlert(error)}
          {dirty ? null : renderMessage(message)}
          <div className='record-form-buttons'>
            <span className='text-muted'>
              {shownCount} of {terms.length} shown
            </span>
            <CustomPagination
              page={page}
              count={matching.length}
              pageSelectFunc={(next) => this.listTerms({ page: next })}
              maxPerPage={TERMS_PER_PAGE}
            />
            <span className='record-actions'>
              <Button size='sm' variant='text' disabled={!dirty || saving} onClick={() => this.handleDiscard()}>
                Reset Values
              </Button>
            </span>
            <Button size='sm' variant='primary' disabled={!dirty || saving} onClick={this.handleSave}>
              {saving ? 'Updating…' : 'Update'}
            </Button>
          </div>
        </Card.Footer>
      </div>
    )
  }

  render() {
    const { loading, vocabulary } = this.state

    return (
      <React.Fragment>
        <VocabularyTermModal />
        {this.state.confirmDelete ? this.renderConfirmDelete() : null}
        <Card>
          <Card.Header>
            <div className='record-header'>
              <span>
                Vocabulary <span className='text-warning'>{this.code}</span>
              </span>
              {this.props.actions}
            </div>
          </Card.Header>
          {vocabulary ? this.renderBody() : <Card.Body>{loading ? 'Loading...' : `No vocabulary found for ${this.code}.`}</Card.Body>}
        </Card>
      </React.Fragment>
    )
  }
}

VocabularyForm.propTypes = {
  actions: PropTypes.node,
  code: PropTypes.string.isRequired,
  notice: PropTypes.node,
  onChange: PropTypes.func.isRequired,
  onDirty: PropTypes.func.isRequired,
  showModal: PropTypes.func.isRequired
}

export default VocabularyForm
