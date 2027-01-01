import React, { Component } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { connect } from 'react-redux'
import { Button, Card, Form, ListGroup, OverlayTrigger, Tooltip } from 'react-bootstrap'
import PropTypes from 'prop-types'
import EventFilterForm from './event_filter_form'
import EventListHeader, { isFiltered } from './event_list_header'
import EventCommentModal from './event_comment_modal'
import DeleteEventsModal from './delete_events_modal'
import EventListViewer from './event_list_viewer'
import CustomPagination from './custom_pagination'
import ExportDropdown from './export_dropdown'
import { get_events, get_events_count } from '../api'
import { Client } from '@hapi/nes/lib/client'
import { WS_ROOT_URL } from '../client_settings'
import {
  buildEventQuery,
  connectWSClient,
  resolveStartTS,
  savedEventFilter,
  saveEventFilter,
  savedHideASNAP,
  saveHideASNAP
} from '../utils'
import * as mapDispatchToProps from '../actions'

// Narrow windows show a fixed number of events and scroll
const NARROW_ROWS = 15
const MIN_ROWS = 10
const ROW_HEIGHT = 26
// The space below the list, for the page numbers and the footer
const SPACE_BELOW = 84
const maxEventDownload = 15000

class EventManagement extends Component {
  constructor(props) {
    super(props)

    this.state = {
      filterOpen: false,
      activePage: 1,
      eventCount: 0,
      eventFilter: savedEventFilter('management'),
      events: [],
      eventsPerPage: null,
      fetching: false,
      hideASNAP: savedHideASNAP('management', true),
      startTS: null,
      // The events selected for deletion by their ID, also those on other pages
      selected: new Map(),
      confirmDelete: false,
      // The event in the viewer, and after closing it the one that was viewed last
      viewed: null,
      viewerOpen: false
    }

    this.listRef = React.createRef()
    this.lastChecked = null
    this.fetchNumber = 0

    this.handleEventUpdate = this.handleEventUpdate.bind(this)
    this.handlePageSelect = this.handlePageSelect.bind(this)
    this.toggleASNAP = this.toggleASNAP.bind(this)
    this.fitRows = this.fitRows.bind(this)
    this.clearSelection = this.clearSelection.bind(this)
    this.deleteSelected = this.deleteSelected.bind(this)
    this.updateEventFilter = this.updateEventFilter.bind(this)
    this.connectToWS = this.connectToWS.bind(this)

    this.client = new Client(`${WS_ROOT_URL}`)
  }

  componentDidMount() {
    this.fitRows()
    window.addEventListener('resize', this.fitRows)
    this.props.fetchLowerings()
    this.initStartTS()
    this.connectToWS()
  }

  componentWillUnmount() {
    window.removeEventListener('resize', this.fitRows)
    this.client.disconnect()
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevProps.roles != this.props.roles) {
      this.initStartTS()
    }

    this.fitRows()

    if (
      prevState.activePage !== this.state.activePage ||
      (prevState.eventsPerPage !== null && prevState.eventsPerPage !== this.state.eventsPerPage)
    ) {
      this.fetchEvents()
    }

    if (prevState.eventFilter !== this.state.eventFilter) {
      this.setState({ activePage: 1 }, () => this.fetchEvents())
    }

    if (prevState.hideASNAP !== this.state.hideASNAP) {
      saveHideASNAP('management', this.state.hideASNAP)
      this.setState({ activePage: 1 }, () => this.fetchEvents())
    }
  }

  async connectToWS() {
    // Deleting several events reports each of them, the list is updated once at the end
    const updateHandler = async () => {
      if (!this.deleting) {
        await this.fetchEvents()
      }
    }

    await connectWSClient(this.client, {
      '/ws/status/newEvents': updateHandler,
      '/ws/status/updateEvents': updateHandler,
      '/ws/status/deleteEvents': updateHandler
    })
  }

  // Shows as many events as fit in the window, and keeps the first one on the page
  fitRows() {
    if (!this.listRef.current) {
      return
    }

    const top = this.listRef.current.getBoundingClientRect().top + window.scrollY
    const rows = Math.max(MIN_ROWS, Math.floor((window.innerHeight - top - SPACE_BELOW) / ROW_HEIGHT))
    const eventsPerPage = window.innerWidth < 768 ? NARROW_ROWS : rows
    if (eventsPerPage !== this.state.eventsPerPage) {
      this.setState((prevState) => ({
        eventsPerPage,
        activePage: Math.floor(((prevState.activePage - 1) * (prevState.eventsPerPage || eventsPerPage)) / eventsPerPage) + 1
      }))
    }
  }

  async initStartTS() {
    const startTS = await resolveStartTS(this.props.roles)
    if (startTS === undefined) return
    if (startTS !== null) this.setState({ startTS })
    this.fetchEvents()
  }

  async fetchEvents() {
    const fetchNumber = ++this.fetchNumber
    this.setState({ fetching: true })

    if (this.props.roles && !this.props.roles.includes('admin') && !this.state.startTS) {
      this.setState({ fetching: false })
      return
    }

    const query = buildEventQuery({
      startTS: this.state.startTS,
      eventFilterValue: this.state.eventFilter.fulltext,
      hideASNAP: this.state.hideASNAP,
      activePage: this.state.activePage,
      maxPerPage: this.state.eventsPerPage || NARROW_ROWS,
      extraFilter: {
        ...this.state.eventFilter,
        author: this.state.eventFilter.author ? this.state.eventFilter.author.split(',') : null,
        datasource: this.state.eventFilter.datasource ? this.state.eventFilter.datasource.split(',') : null
      }
    })

    const [events, eventCount] = await Promise.all([get_events(query), get_events_count(query)])
    // Another page or filter may have been chosen in the meantime
    if (fetchNumber === this.fetchNumber) {
      this.setState({ events, eventCount, fetching: false })
    }
  }

  handleEventCommentModal(event) {
    this.props.showModal('eventComment', {
      event: event,
      handleUpdateEvent: this.handleEventUpdate
    })
  }

  afterDelete(ids) {
    const maxPage = Math.max(1, Math.ceil((this.state.eventCount - ids.length) / this.state.eventsPerPage))
    this.setState(
      (prevState) => ({
        activePage: Math.min(prevState.activePage, maxPage),
        selected: new Map([...prevState.selected].filter(([id]) => !ids.includes(id)))
      }),
      () => this.fetchEvents()
    )
  }

  // Deletes the selected events one by one. Those that fail stay selected.
  async deleteSelected(onProgress) {
    const ids = [...this.state.selected.keys()]
    const deleted = []
    this.deleting = true
    for (const [index, id] of ids.entries()) {
      onProgress(index)
      const { success, error } = await this.props.deleteEvent(id)
      // Someone else may have deleted it already
      if (success || (error && error.response && error.response.status === 404)) {
        deleted.push(id)
      }
    }
    this.deleting = false
    this.afterDelete(deleted)
    return ids.length - deleted.length
  }

  clearSelection() {
    this.lastChecked = null
    this.setState({ selected: new Map() })
  }

  // With shift, all events between this one and the one checked last get the same choice
  handleCheck(event, checked, extend) {
    const { events } = this.state
    const index = events.findIndex(({ id }) => id === event.id)
    const last = extend ? events.findIndex(({ id }) => id === this.lastChecked) : -1
    const range = last < 0 ? [event] : events.slice(Math.min(index, last), Math.max(index, last) + 1)
    this.lastChecked = event.id
    this.checkEvents(range, checked)
  }

  checkEvents(events, checked) {
    this.setState((prevState) => {
      const selected = new Map(prevState.selected)
      events.forEach((event) => (checked ? selected.set(event.id, event) : selected.delete(event.id)))
      return { selected }
    })
  }

  canDelete() {
    return !!this.props.roles && this.props.roles.some((role) => ['admin', 'event_manager'].includes(role))
  }

  // The lowerings with events that this user can see, newest first
  lowerings() {
    const { startTS } = this.state
    return this.props.lowerings.filter(({ stop_ts }) => !startTS || stop_ts >= startTS).sort((a, b) => (a.start_ts < b.start_ts ? 1 : -1))
  }

  handlePageSelect(eventKey) {
    this.setState({ activePage: eventKey })
  }

  async handleEventUpdate(formProps) {
    await this.props.updateEvent(formProps)
    this.fetchEvents()
  }

  // The viewed event's place in the whole list, if it's on this page
  viewedPosition() {
    const { activePage, eventCount, events, eventsPerPage, viewed } = this.state
    const index = events.findIndex(({ id }) => id === viewed.id)
    const place = (activePage - 1) * eventsPerPage + index + 1
    return index < 0 ? undefined : `${place.toLocaleString('en-US')} of ${eventCount.toLocaleString('en-US')}`
  }

  toggleASNAP() {
    this.clearSelection()
    this.setState(
      (prevState) => ({ hideASNAP: !prevState.hideASNAP, activePage: 1 }),
      () => this.fetchEvents()
    )
  }

  updateEventFilter(filter = {}) {
    saveEventFilter('management', filter)
    this.clearSelection()
    this.setState({ eventFilter: filter })
  }

  renderTitle() {
    const { events, eventFilter, selected } = this.state
    const title = isFiltered(eventFilter) ? 'Filtered Events' : 'Events'
    if (!this.canDelete()) {
      return <span>{title}</span>
    }

    const checked = events.filter(({ id }) => selected.has(id)).length

    return (
      <span className='event-selection'>
        <Form.Check
          type='checkbox'
          aria-label='Select all events on this page'
          title='Select all events on this page'
          disabled={!events.length}
          checked={events.length > 0 && checked === events.length}
          ref={(input) => {
            if (input) {
              input.indeterminate = checked > 0 && checked < events.length
            }
          }}
          onChange={(event) => this.checkEvents(events, event.target.checked)}
        />
        {selected.size ? (
          <React.Fragment>
            <span>{selected.size} selected</span>
            <Button size='sm' variant='text' className='btn-text-danger' onClick={() => this.setState({ confirmDelete: true })}>
              <FontAwesomeIcon icon='trash' fixedWidth /> Delete
            </Button>
            <Button size='sm' variant='text' onClick={this.clearSelection}>
              Clear
            </Button>
          </React.Fragment>
        ) : (
          <span>{title}</span>
        )}
      </span>
    )
  }

  renderEventListHeader() {
    return (
      <EventListHeader
        title={this.renderTitle()}
        lowerings={this.lowerings()}
        eventFilter={this.state.eventFilter}
        disabled={this.state.fetching}
        filterOpen={this.state.filterOpen}
        onToggleFilter={() => this.setState((prevState) => ({ filterOpen: !prevState.filterOpen }))}
        onChangeFilter={this.updateEventFilter}
      >
        <span className='clickable' onClick={this.toggleASNAP}>
          {this.state.hideASNAP ? 'Show ASNAP' : 'Hide ASNAP'}
        </span>
        <ExportDropdown
          id='dropdown-download'
          disabled={this.state.fetching || this.state.eventCount > maxEventDownload}
          hideASNAP={this.state.hideASNAP}
          eventFilter={this.state.eventFilter}
        />
      </EventListHeader>
    )
  }

  renderEvents() {
    if (this.state.events && this.state.events.length > 0) {
      let eventList = this.state.events.map((event) => {
        let comment_exists = false

        let eventOptionsArray = event.event_options.reduce((filtered, option) => {
          if (option.event_option_name === 'event_comment') {
            comment_exists = option.event_option_value !== '' ? true : false
          } else {
            filtered.push(`${option.event_option_name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}: "${option.event_option_value}"`)
          }
          return filtered
        }, [])

        if (event.event_free_text) {
          eventOptionsArray.push(`free_text: "${event.event_free_text}"`)
        }
        let eventOptions = eventOptionsArray.length > 0 ? eventOptionsArray.join(', ') : ''
        let commentIcon = comment_exists ? (
          <FontAwesomeIcon onClick={() => this.handleEventCommentModal(event)} icon='comment' fixedWidth transform='grow-4' role='button' />
        ) : (
          <span onClick={() => this.handleEventCommentModal(event)} className='fa-layers fa-fw' role='button'>
            <FontAwesomeIcon icon='comment' fixedWidth transform='grow-4' />
            <FontAwesomeIcon className='add-comment-plus' inverse icon='plus' fixedWidth transform='shrink-4' />
          </span>
        )
        let commentTooltip = comment_exists ? (
          <OverlayTrigger placement='top' overlay={<Tooltip id={`commentTooltip_${event.id}`}>Edit/View Comment</Tooltip>}>
            {commentIcon}
          </OverlayTrigger>
        ) : (
          <OverlayTrigger placement='top' overlay={<Tooltip id={`commentTooltip_${event.id}`}>Add Comment</Tooltip>}>
            {commentIcon}
          </OverlayTrigger>
        )

        return (
          <ListGroup.Item
            key={event.id}
            className={`event-list-item d-flex justify-content-between ${this.state.selected.has(event.id) ? 'selected' : ''} ${
              this.state.viewed && this.state.viewed.id === event.id ? 'viewed' : ''
            }`}
          >
            {this.canDelete() ? (
              <Form.Check
                type='checkbox'
                aria-label={`Select ${event.event_value} at ${event.ts}`}
                checked={this.state.selected.has(event.id)}
                onChange={(change) => this.handleCheck(event, change.target.checked, change.nativeEvent.shiftKey)}
              />
            ) : null}
            <div
              onClick={() => this.setState({ viewed: event, viewerOpen: true })}
              className='event-list-item-summary'
              title={eventOptions || undefined}
            >
              {event.ts}{' '}
              <b>
                <i>{event.event_author}</i>
              </b>
              : {event.event_value} {eventOptions ? <FontAwesomeIcon icon='arrow-right' fixedWidth /> : null} {eventOptions}
            </div>
            <div>{commentTooltip}</div>
          </ListGroup.Item>
        )
      })

      return eventList
    }

    return (
      <ListGroup.Item className='event-list-item' key='emptyHistory'>
        No events found
      </ListGroup.Item>
    )
  }

  renderEventCard() {
    if (!this.state.events) {
      return (
        <Card>
          <Card.Header>{this.renderEventListHeader()}</Card.Header>
          <Card.Body>Loading...</Card.Body>
        </Card>
      )
    }

    return (
      <Card>
        <Card.Header>{this.renderEventListHeader()}</Card.Header>
        {this.state.filterOpen ? (
          <EventFilterForm
            disabled={this.state.fetching}
            handlePostSubmit={this.updateEventFilter}
            initialValues={this.state.eventFilter}
            lowerings={this.lowerings()}
          />
        ) : null}
        <ListGroup className='event-rows' ref={this.listRef}>
          {this.renderEvents()}
        </ListGroup>
      </Card>
    )
  }

  render() {
    return (
      <React.Fragment>
        <EventCommentModal />
        {this.state.viewerOpen ? (
          <EventListViewer
            event={this.state.viewed}
            events={this.state.events}
            position={this.viewedPosition()}
            hasNewerPage={this.state.activePage > 1}
            hasOlderPage={this.state.activePage * this.state.eventsPerPage < this.state.eventCount}
            onPage={(change) => this.setState((prevState) => ({ activePage: prevState.activePage + change }))}
            onView={(viewed) => this.setState({ viewed })}
            onUpdate={this.handleEventUpdate}
            onClose={() => this.setState({ viewerOpen: false })}
          />
        ) : null}
        {this.state.confirmDelete ? (
          <DeleteEventsModal
            events={[...this.state.selected.values()]}
            onDelete={this.deleteSelected}
            onClose={() => this.setState({ confirmDelete: false })}
          />
        ) : null}
        <div className='event-management page-content'>
          {this.renderEventCard()}
          {this.state.eventsPerPage ? (
            <CustomPagination
              page={this.state.activePage}
              count={this.state.eventCount}
              pageSelectFunc={this.handlePageSelect}
              maxPerPage={this.state.eventsPerPage}
            />
          ) : null}
        </div>
      </React.Fragment>
    )
  }
}

EventManagement.propTypes = {
  deleteEvent: PropTypes.func.isRequired,
  fetchLowerings: PropTypes.func.isRequired,
  lowerings: PropTypes.array.isRequired,
  roles: PropTypes.array,
  showModal: PropTypes.func.isRequired,
  updateEvent: PropTypes.func.isRequired
}

const mapStateToProps = (state) => {
  return {
    lowerings: state.lowering.lowerings,
    roles: state.user.profile.roles
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(EventManagement)
