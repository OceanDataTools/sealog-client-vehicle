import React, { Component } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { connect } from 'react-redux'
import { Button, Card, ListGroup, OverlayTrigger, Tooltip } from 'react-bootstrap'
import Moment from 'moment'
import PropTypes from 'prop-types'
import CollapsibleSection from './collapsible_section'
import EventDetails from './event_details'
import EventFilterForm from './event_filter_form'
import { EventFilterTags, EventFilterToggle, isFiltered } from './event_list_header'
import EventListViewer from './event_list_viewer'
import ImagePreviewModal from './image_preview_modal'
import { Client } from '@hapi/nes/lib/client'
import { WS_ROOT_URL } from '../client_settings'
import { get_events, get_event_exports, handle_image_file_download } from '../api'
import {
  buildEventQuery,
  connectWSClient,
  resolveStartTS,
  savedEventFilter,
  saveEventFilter,
  savedHideASNAP,
  saveHideASNAP
} from '../utils'
import { savedLayout, saveLayout, withToggledCard } from '../panel_layout'
import * as mapDispatchToProps from '../actions'

const maxEventsPerPage = 20

class EventHistory extends Component {
  constructor(props) {
    super(props)

    this.state = {
      activePage: 1,
      startTS: null,
      event: {},
      events: [],
      fetching: false,
      hideASNAP: savedHideASNAP('history', true),
      eventFilter: savedEventFilter('history'),
      filterOpen: false,
      historyOpen: true,
      latestOpen: true,
      minimizedCards: [],
      // The event in the viewer, and after closing it the one that was viewed last
      viewed: null,
      viewerOpen: false,
      ...savedLayout()
    }

    this.fetchNumber = 0
    this.client = new Client(`${WS_ROOT_URL}`)
    this.connectToWS = this.connectToWS.bind(this)
    this.fetchEventExport = this.fetchEventExport.bind(this)
    this.fetchEvents = this.fetchEvents.bind(this)
    this.handleImagePreviewModal = this.handleImagePreviewModal.bind(this)
    this.handleUpdateEvent = this.handleUpdateEvent.bind(this)
    this.handleCardToggle = this.handleCardToggle.bind(this)
    this.toggleASNAP = this.toggleASNAP.bind(this)
    this.updateEventFilter = this.updateEventFilter.bind(this)
  }

  componentDidMount() {
    if (this.props.authenticated) {
      this.initStartTS()
      this.fetchEvents()
      this.connectToWS()
    }
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevState.activePage !== this.state.activePage) {
      this.fetchEvents()
    }

    if (prevState.eventFilter !== this.state.eventFilter) {
      this.setState({ activePage: 1 }, () => this.fetchEvents())
    }

    if (prevState.hideASNAP !== this.state.hideASNAP) {
      saveHideASNAP('history', this.state.hideASNAP)
      this.setState({ activePage: 1 }, () => this.fetchEvents())
    }

    if (prevState.events !== this.state.events) {
      if (this.state.events.length === 0) {
        this.setState({ event: {} })
      } else if (this.state.activePage > 1) {
        this.fetchEventExport(null)
      } else if (prevState.event.id !== this.state.events[0].id) {
        this.fetchEventExport(this.state.events[0].id)
      } else {
        const cur_event = this.state.events.find((event) => event.id === this.state.event.id)
        if (cur_event) {
          this.fetchEventExport(cur_event.id)
        }
      }
    }
  }

  componentWillUnmount() {
    clearTimeout(this.auxDataRefreshTimer)
    if (this.props.authenticated) {
      this.client.disconnect()
    }
  }

  async connectToWS() {
    const updateHandler = async (update) => {
      if (this.state.events.length === 0) {
        await this.fetchEvents()
      } else {
        // Includes updates to the oldest event shown (e.g. its options,
        // sent after the event was created)
        const oldest_ts = Moment(this.state.events.slice(-1)[0].ts)
        const update_ts = Moment(update.ts)
        if (!update_ts.isBefore(oldest_ts)) {
          await this.fetchEvents()
        }
      }
    }

    const updateAuxDataHandler = (update) => {
      const isDisplayedEvent = () => update.event_id === (this.state.activePage === 1 ? this.state.events[0]?.id : this.state.event.id)
      if (!update.event_id || !isDisplayedEvent()) return

      // Refresh only the detail card, after a quiet period or at most 1s of updates.
      if (this.auxDataRefreshStartedAt == null) this.auxDataRefreshStartedAt = Date.now()
      const elapsed = Date.now() - this.auxDataRefreshStartedAt
      clearTimeout(this.auxDataRefreshTimer)
      this.auxDataRefreshTimer = setTimeout(
        () => {
          this.auxDataRefreshStartedAt = null
          if (isDisplayedEvent()) this.fetchEventExport(update.event_id)
        },
        Math.max(0, Math.min(200, 1000 - elapsed))
      )
    }

    await connectWSClient(this.client, {
      '/ws/status/newEvents': updateHandler,
      '/ws/status/updateEvents': updateHandler,
      '/ws/status/deleteEvents': updateHandler,
      '/ws/status/newEventAuxData': updateAuxDataHandler,
      '/ws/status/updateEventAuxData': updateAuxDataHandler,
      '/ws/status/deleteEventAuxData': updateAuxDataHandler
    })
  }

  async initStartTS() {
    const startTS = await resolveStartTS(this.props.roles)
    if (startTS === undefined) return
    if (startTS !== null) this.setState({ startTS })
    this.fetchEvents()
  }

  eventQuery(activePage, maxPerPage) {
    const { eventFilter, hideASNAP, startTS } = this.state
    return buildEventQuery({
      startTS,
      eventFilterValue: eventFilter.fulltext,
      hideASNAP,
      activePage,
      maxPerPage,
      extraFilter: { ...eventFilter, author: eventFilter.author ? eventFilter.author.split(',') : null }
    })
  }

  async fetchEvents() {
    const fetchNumber = ++this.fetchNumber
    this.setState({ fetching: true })

    if (this.props.roles && !this.props.roles.includes('admin') && !this.state.startTS) {
      this.setState({ fetching: false })
      return
    }

    const events = await get_events(this.eventQuery(this.state.activePage, maxEventsPerPage))
    // Another page or filter may have been chosen in the meantime
    if (fetchNumber === this.fetchNumber) {
      this.setState({ events, fetching: false })
    }
  }

  async fetchEventExport(event_id) {
    if (!event_id) {
      const event = await get_events(this.eventQuery(1, 1))
      event_id = event.length ? event[0].id : null
    }

    if (event_id) {
      const event_export = await get_event_exports({}, event_id)
      // Nothing is returned if the event was deleted in the meantime
      this.setState({ event: event_export || {} })
    } else {
      this.setState({ event: {} })
    }
  }

  handleEventCommentModal(event) {
    this.props.showModal('eventComment', {
      event,
      handleUpdateEvent: this.handleUpdateEvent
    })
  }

  async handleUpdateEvent(event) {
    await this.props.updateEvent(event)
    this.fetchEvents()
  }

  updateEventFilter(filter = {}) {
    saveEventFilter('history', filter)
    this.setState({ eventFilter: filter })
  }

  changeLayout(change) {
    this.setState(change)
    saveLayout(change)
  }

  togglePanel(name) {
    this.changeLayout({ [name]: !this.state[name] })
  }

  handleCardToggle(name) {
    this.changeLayout({ minimizedCards: withToggledCard(this.state.minimizedCards, name) })
  }

  toggleASNAP() {
    this.setState((prevState) => ({ hideASNAP: !prevState.hideASNAP }))
  }

  incrementPage() {
    this.setState((prevState) => ({ activePage: prevState.activePage + 1 }))
  }

  decrementPage() {
    this.setState((prevState) => ({ activePage: prevState.activePage - 1 }))
  }

  firstPage() {
    this.setState({ activePage: 1 })
  }

  handleImagePreviewModal(source, filepath) {
    this.props.showModal('imagePreview', { name: source, filepath: filepath })
  }

  renderEventHistory() {
    if (this.state.events && this.state.events.length > 0) {
      let eventArray = []

      for (let i = 0; i < this.state.events.length; i++) {
        let event = this.state.events[i]
        let comment_exists = false
        let eventOptionsArray = event.event_options.reduce((filtered, option) => {
          if (option.event_option_name === 'event_comment') {
            if (option.event_option_value.length > 0) {
              comment_exists = true
            }
          } else {
            filtered.push(`${option.event_option_name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}: "${option.event_option_value}"`)
          }
          return filtered
        }, [])

        if (event.event_free_text) {
          eventOptionsArray.push(`text: "${event.event_free_text}"`)
        }
        let eventOptions = eventOptionsArray.length > 0 ? eventOptionsArray.join(', ') : ''
        let commentIcon = comment_exists ? (
          <FontAwesomeIcon onClick={() => this.handleEventCommentModal(event)} icon='comment' fixedWidth transform='grow-4' role='button' />
        ) : (
          <span onClick={() => this.handleEventCommentModal(event)} className='fa-layers fa-fw'>
            <FontAwesomeIcon icon='comment' fixedWidth transform='grow-4' />
            <FontAwesomeIcon className='add-comment-plus' inverse icon='plus' fixedWidth transform='shrink-4' />
          </span>
        )
        let commentTooltip = comment_exists ? (
          <OverlayTrigger placement='left' overlay={<Tooltip id={`commentTooltip_${event.id}`}>Edit/View Comment</Tooltip>}>
            {commentIcon}
          </OverlayTrigger>
        ) : (
          <OverlayTrigger placement='left' overlay={<Tooltip id={`commentTooltip_${event.id}`}>Add Comment</Tooltip>}>
            {commentIcon}
          </OverlayTrigger>
        )

        eventArray.push(
          <ListGroup.Item
            key={event.id}
            className={`event-list-item d-flex justify-content-between ${
              this.state.viewed && this.state.viewed.id === event.id ? 'viewed' : ''
            }`}
          >
            <div onClick={() => this.setState({ viewed: event, viewerOpen: true })} className='event-list-item-summary'>
              {event.ts}{' '}
              <b>
                <i>{event.event_author}</i>
              </b>
              : {event.event_value} {eventOptions ? <FontAwesomeIcon icon='arrow-right' fixedWidth /> : null} {eventOptions}
            </div>
            <div role='button'>{commentTooltip}</div>
          </ListGroup.Item>
        )
      }
      return eventArray
    }

    return (
      <ListGroup.Item className='event-list-item' key='emptyHistory'>
        No events found
      </ListGroup.Item>
    )
  }

  renderHistoryPanel() {
    const { activePage, eventFilter, events, fetching, filterOpen, hideASNAP, historyOpen, startTS } = this.state

    return (
      <CollapsibleSection
        title='Event history'
        className='history-section'
        summary={isFiltered(eventFilter) ? 'Filtered' : null}
        open={historyOpen}
        onToggle={() => this.togglePanel('historyOpen')}
        actions={
          <React.Fragment>
            <EventFilterTags eventFilter={eventFilter} disabled={fetching} onChangeFilter={this.updateEventFilter} />
            <span className='event-list-controls'>
              <EventFilterToggle open={filterOpen} onToggle={() => this.setState((prevState) => ({ filterOpen: !prevState.filterOpen }))} />
              <span className='clickable' onClick={this.toggleASNAP}>
                {hideASNAP ? 'Show ASNAP' : 'Hide ASNAP'}
              </span>
            </span>
          </React.Fragment>
        }
      >
        {filterOpen ? (
          <EventFilterForm
            disabled={fetching}
            handlePostSubmit={this.updateEventFilter}
            initialValues={eventFilter}
            minDate={startTS || undefined}
          />
        ) : null}
        <ListGroup variant='flush' className='event-history-list'>
          {this.renderEventHistory()}
        </ListGroup>
        <Card.Footer className='event-history-nav'>
          <Button size='sm' variant='link' onClick={() => this.firstPage()} disabled={activePage === 1}>
            « Newest
          </Button>
          <Button size='sm' variant='link' onClick={() => this.decrementPage()} disabled={activePage === 1}>
            ‹ Newer
          </Button>
          <Button size='sm' variant='link' onClick={() => this.incrementPage()} disabled={events.length !== maxEventsPerPage}>
            Older ›
          </Button>
        </Card.Footer>
      </CollapsibleSection>
    )
  }

  renderLatestPanel() {
    const { event, eventFilter, latestOpen, minimizedCards } = this.state

    return (
      <CollapsibleSection
        title={isFiltered(eventFilter) ? 'Latest matching event' : 'Latest event'}
        className='details-section'
        summary={event.id ? event.event_value : null}
        open={latestOpen}
        onToggle={() => this.togglePanel('latestOpen')}
        actions={
          event.id ? (
            <span className='latest-event-summary'>
              {event.event_value} <i>{event.event_author}</i> @ {event.ts}
            </span>
          ) : null
        }
      >
        {event.id ? (
          <EventDetails
            event={event}
            minimizedCards={minimizedCards}
            onCardToggle={this.handleCardToggle}
            onImageClick={this.handleImagePreviewModal}
          />
        ) : (
          <div className='p-2'>No events found</div>
        )}
      </CollapsibleSection>
    )
  }

  render() {
    return (
      <div className='section-panels event-logging-panels'>
        <ImagePreviewModal handleDownload={handle_image_file_download} />
        {this.state.viewerOpen ? (
          <EventListViewer
            hideReplay
            event={this.state.viewed}
            events={this.state.events}
            hasNewerPage={this.state.activePage > 1}
            hasOlderPage={this.state.events.length === maxEventsPerPage}
            onPage={(change) => (change > 0 ? this.incrementPage() : this.decrementPage())}
            onView={(viewed) => this.setState({ viewed })}
            onUpdate={this.handleUpdateEvent}
            onClose={() => this.setState({ viewerOpen: false, minimizedCards: savedLayout().minimizedCards || [] })}
          />
        ) : null}
        {this.renderLatestPanel()}
        {this.renderHistoryPanel()}
      </div>
    )
  }
}

EventHistory.propTypes = {
  authenticated: PropTypes.bool.isRequired,
  roles: PropTypes.array,
  showModal: PropTypes.func.isRequired,
  updateEvent: PropTypes.func.isRequired
}

const mapStateToProps = (state) => {
  return {
    authenticated: state.auth.authenticated,
    roles: state.user.profile.roles
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(EventHistory)
