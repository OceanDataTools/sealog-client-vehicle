import React, { Component } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import moment from 'moment'
import { connect } from 'react-redux'
import { Button, ButtonToolbar, Row, Col, Card, ListGroup, OverlayTrigger, Tooltip } from 'react-bootstrap'
import Slider from 'rc-slider'
import PropTypes from 'prop-types'
import AuxDataCards from './aux_data_cards'
import CollapsibleSection from './collapsible_section'
import CustomPagination from './custom_pagination'
import DataCard from './data_card'
import DepthProfile, { formatEventDepth } from './depth_profile'
import EventCommentCard from './event_comment_card'
import EventCommentModal from './event_comment_modal'
import EventFilterForm from './event_filter_form'
import EventOptionsCard from './event_options_card'
import ExportDropdown from './export_dropdown'
import ImagePreviewModal from './image_preview_modal'
import ImageryCards from './imagery_cards'
import ReviewDropdown from './review_dropdown'
import TracklineMap from './trackline_map'
import { EXCLUDE_AUX_DATA_SOURCES, IMAGES_AUX_DATA_SOURCES, AUX_DATA_SORT_ORDER } from '../client_settings'
import { get_cruise_by_lowering, get_event_aux_data_by_lowering } from '../api'
import { imagePairs } from '../utils'
import * as mapDispatchToProps from '../actions'

const SliderWithTooltip = Slider.createSliderWithTooltip(Slider)

const maxEventsPerPage = 10

const playTimer = 3000
const ffwdTimer = 1000

const PLAY = 0
const PAUSE = 1
const FFWD = 2
const FREV = 3

const excludeAuxDataSources = Array.from(new Set([...EXCLUDE_AUX_DATA_SOURCES, ...IMAGES_AUX_DATA_SOURCES]))

// Which sections are open, which images are large and which cards are minimized, remembered in the browser
const LAYOUT_KEY = 'sealogReplayLayout'
const DEFAULT_LAYOUT = { mapOpen: true, detailsOpen: true, primaryImages: [], minimizedCards: [] }

const savedLayout = () => {
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_KEY)) || {}
  } catch {
    return {}
  }
}

const saveLayout = (change) => {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ ...savedLayout(), ...change }))
  } catch {
    // Storage is unavailable, the choice lasts until the page is closed
  }
}

const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`

class ReviewReplay extends Component {
  constructor(props) {
    super(props)

    // Old links to the map page open the map without changing the saved choices
    const showMap = props.location.state && props.location.state.view === 'map'

    this.state = {
      ...DEFAULT_LAYOUT,
      ...savedLayout(),
      ...(showMap ? { mapOpen: true, detailsOpen: false } : {}),

      replayTimer: null,
      replayState: PAUSE,

      replayEventIndex: 0,
      activePage: 1
    }

    this.sliderTimer = null
    this.addressTimer = null
    this.positions = {}
    this.sliderRef = React.createRef() // Reference to the slider

    this.handleImagePreviewModal = this.handleImagePreviewModal.bind(this)
    this.handleReviewReplayPause = this.handleReviewReplayPause.bind(this)
    this.getPositions = this.getPositions.bind(this)
    this.handleEventClick = this.handleEventClick.bind(this)
    this.handleTimeSelect = this.handleTimeSelect.bind(this)
    this.handleCardToggle = this.handleCardToggle.bind(this)
    this.handleMakePrimary = this.handleMakePrimary.bind(this)
    this.handleKeyDown = this.handleKeyDown.bind(this)
    this.handlePageSelect = this.handlePageSelect.bind(this)
    this.handleSliderChange = this.handleSliderChange.bind(this)
    this.handleSliderChangeComplete = this.handleSliderChangeComplete.bind(this)
    this.renderEventListHeader = this.renderEventListHeader.bind(this)
    this.replayAdvance = this.replayAdvance.bind(this)
    this.replayReverse = this.replayReverse.bind(this)
    this.sliderTooltipFormatter = this.sliderTooltipFormatter.bind(this)
    this.toggleASNAP = this.toggleASNAP.bind(this)
    this.updateEventFilter = this.updateEventFilter.bind(this)
  }

  componentDidMount() {
    this.initReplay()
    document.addEventListener('keydown', this.handleKeyDown)
  }

  componentDidUpdate(prevProps) {
    if (prevProps.event.selected_event.id !== this.props.event.selected_event.id) {
      this.updateAddress()
    }
  }

  componentWillUnmount() {
    this.unmounted = true
    if (this.state.replayTimer) {
      clearInterval(this.state.replayTimer)
    }

    clearTimeout(this.sliderTimer)
    clearTimeout(this.addressTimer)
    document.removeEventListener('keydown', this.handleKeyDown)
  }

  async initReplay() {
    const { id } = this.props.match.params
    const requestedID = this.addressEventID()

    if (!this.props.lowering.id || this.props.lowering.id !== id || this.props.event.events.length === 0) {
      get_cruise_by_lowering(id).then((cruise) => this.props.initCruise(cruise.id))
      const startEvent = await this.props.initReviewReplay(id, requestedID)
      if (startEvent && !this.unmounted) {
        this.showEventInList(startEvent.id)
      }
      return
    }

    // Already loaded, such as when coming back from the gallery
    if (requestedID && requestedID !== this.props.event.selected_event.id && this.showEventInList(requestedID)) {
      this.props.advanceReviewReplayTo(requestedID)
    } else {
      this.showEventInList(this.props.event.selected_event.id)
      this.updateAddress()
    }
  }

  // Moves the slider and the event list to an event. Returns false if it isn't listed.
  showEventInList(id) {
    const index = this.props.event.events.findIndex((event) => event.id === id)
    if (index >= 0) {
      this.setState({ replayEventIndex: index, activePage: Math.ceil((index + 1) / maxEventsPerPage) })
    }
    return index >= 0
  }

  addressEventID() {
    return new URLSearchParams(this.props.location.search).get('event')
  }

  // Keeps the selected event in the page's address, so that reloading or sharing it
  // returns to the same event. Waits for a pause, as browsers limit how often it can change.
  updateAddress() {
    clearTimeout(this.addressTimer)
    this.addressTimer = setTimeout(() => {
      const { events, selected_event } = this.props.event
      const index = events.findIndex((event) => event.id === selected_event.id)
      const current = this.addressEventID()
      // A replay that is still at the start doesn't need it
      if (index < 0 || current === selected_event.id || (index === 0 && !current)) {
        return
      }
      this.props.history.replace({ search: `?event=${selected_event.id}`, state: this.props.location.state })
    }, 400)
  }

  updateEventFilter(filter) {
    this.handleReviewReplayPause()
    this.setState({ activePage: 1, replayEventIndex: 0 })
    this.props.updateEventFilterForm(filter)
    this.props.eventUpdateReviewReplay()
  }

  toggleASNAP() {
    this.handleReviewReplayPause()
    this.props.toggleASNAP()
    this.setState({ activePage: 1, replayEventIndex: 0 })
    this.props.eventUpdateReviewReplay()
  }

  sliderTooltipFormatter(v) {
    if (this.props.event.events && this.props.event.events[v]) {
      return moment.utc(this.props.event.events[v].ts).format('MM/DD HH:mm')
    }

    return ''
  }

  handleSliderChange(index) {
    this.handleReviewReplayPause()
    if (this.props.event.events && this.props.event.events[index]) {
      this.setState({ replayEventIndex: index })
      clearTimeout(this.sliderTimer)
      this.sliderTimer = setTimeout(() => {
        this.props.advanceReviewReplayTo(this.props.event.events[index].id)
        this.setState({ activePage: Math.ceil((index + 1) / maxEventsPerPage) })
      }, 250)
    }
  }

  handleEventClick(index) {
    this.handleReviewReplayPause()
    this.setState({ replayEventIndex: index })
    this.props.advanceReviewReplayTo(this.props.event.events[index].id)
    if (this.props.event.events && this.props.event.events.length > index) {
      this.setState({ activePage: Math.ceil((index + 1) / maxEventsPerPage) })
    }
  }

  handleEventCommentModal(index) {
    this.handleReviewReplayPause()
    this.setState({ replayEventIndex: index })
    this.props.showModal('eventComment', {
      event: this.props.event.events[index],
      handleUpdateEvent: async (formProps) => {
        await this.props.updateEvent(formProps)
        this.props.advanceReviewReplayTo(this.props.event.events[index].id)
      }
    })
  }

  handleImagePreviewModal(source, filepath) {
    this.props.showModal('imagePreview', {
      name: source,
      filepath: filepath
    })
  }

  handlePageSelect(page) {
    this.handleReviewReplayPause()
    this.setState({
      activePage: page,
      replayEventIndex: (page - 1) * maxEventsPerPage
    })
    this.props.advanceReviewReplayTo(this.props.event.events[(page - 1) * maxEventsPerPage].id)
  }

  handleKeyDown(event) {
    if (
      !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key) ||
      ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)
    ) {
      return
    }

    // Leave browser shortcuts, open menus, the slider and dialogs to handle their own keys
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || document.body.classList.contains('modal-open')) {
      return
    }

    // Nothing to navigate when the filter matched no events.
    if (!this.props.event.events || !this.props.event.events.length) {
      return
    }

    // Don't scroll the page as well
    event.preventDefault()

    let newIndex = this.state.replayEventIndex

    if (event.key === 'ArrowRight' && this.state.activePage < Math.ceil(this.props.event.events.length / maxEventsPerPage)) {
      newIndex = this.state.activePage * maxEventsPerPage
      this.setState({ replayEventIndex: newIndex, activePage: this.state.activePage + 1 })
    } else if (event.key === 'ArrowLeft' && this.state.activePage > 1) {
      newIndex = (this.state.activePage - 2) * maxEventsPerPage
      this.setState({ replayEventIndex: newIndex, activePage: this.state.activePage - 1 })
    } else if (event.key === 'ArrowDown' && this.state.replayEventIndex < this.props.event.events.length - 1) {
      newIndex = this.state.replayEventIndex + 1
      this.setState({ replayEventIndex: newIndex, activePage: Math.ceil((newIndex + 1) / maxEventsPerPage) })
    } else if (event.key === 'ArrowUp' && this.state.replayEventIndex > 0) {
      newIndex = this.state.replayEventIndex - 1
      this.setState({ replayEventIndex: newIndex, activePage: Math.ceil((newIndex + 1) / maxEventsPerPage) })
    }

    this.props.advanceReviewReplayTo(this.props.event.events[newIndex].id)
  }

  // Selects the listed event closest to a time, as the filter may hide the exact one
  handleTimeSelect(time) {
    const { events } = this.props.event
    if (!events.length) {
      return
    }

    const distance = (event) => Math.abs(moment.utc(event.ts).valueOf() - time)
    this.handleEventClick(events.reduce((closest, event, index) => (distance(event) < distance(events[closest]) ? index : closest), 0))
  }

  // A datasource's position records, downloaded once and shared by the sections that use them
  async getPositions(datasource) {
    if (!this.positions[datasource]) {
      this.positions[datasource] = get_event_aux_data_by_lowering({ datasource }, this.props.match.params.id)
    }
    const records = await this.positions[datasource]
    if (!records.length) {
      // None yet, or the download failed. Try again next time
      delete this.positions[datasource]
    }
    return records
  }

  changeLayout(change) {
    this.setState(change)
    saveLayout(change)
  }

  toggleLayout(name) {
    this.changeLayout({ [name]: !this.state[name] })
  }

  handleCardToggle(name) {
    const { minimizedCards } = this.state
    this.changeLayout({
      minimizedCards: minimizedCards.includes(name) ? minimizedCards.filter((card) => card !== name) : [...minimizedCards, name]
    })
  }

  // Keeps the earlier choices too, for events that don't have an image with this name
  handleMakePrimary(source) {
    const others = this.state.primaryImages.filter((name) => name !== source)
    this.changeLayout({ primaryImages: [source, ...others].slice(0, 10) })
  }

  // The button that gives a section the other's space, by closing the other
  renderExpandButton(other) {
    const expanded = !this.state[other]
    return (
      <Button className='p-0 text-decoration-none' variant='link' size='sm' onClick={() => this.toggleLayout(other)}>
        <FontAwesomeIcon icon={expanded ? 'compress' : 'expand'} fixedWidth /> {expanded ? 'Shrink' : 'Expand'}
      </Button>
    )
  }

  handleSliderChangeComplete() {
    const sliderHandle = this.sliderRef.current?.querySelector('.rc-slider-handle')
    if (sliderHandle) {
      sliderHandle.blur()
    }
  }

  handleReviewReplayStart() {
    this.handleReviewReplayPause()
    this.props.advanceReviewReplayTo(this.props.event.events[0].id)
    this.setState({ replayEventIndex: 0, activePage: 1 })
  }

  handleReviewReplayEnd() {
    this.handleReviewReplayPause()
    const lastIndex = this.props.event.events.length - 1
    this.props.advanceReviewReplayTo(this.props.event.events[lastIndex].id)
    this.setState({ replayEventIndex: lastIndex, activePage: Math.ceil((lastIndex + 1) / maxEventsPerPage) })
  }

  handleReviewReplayFRev() {
    this.setState({ replayState: FREV })
    if (this.state.replayTimer !== null) {
      clearInterval(this.state.replayTimer)
    }
    this.setState({ replayTimer: setInterval(this.replayReverse, ffwdTimer) })
  }

  handleReviewReplayPlay() {
    this.setState({ replayState: PLAY })
    if (this.state.replayTimer !== null) {
      clearInterval(this.state.replayTimer)
    }
    this.setState({ replayTimer: setInterval(this.replayAdvance, playTimer) })
  }

  handleReviewReplayPause() {
    this.setState({ replayState: PAUSE })
    if (this.state.replayTimer !== null) {
      clearInterval(this.state.replayTimer)
    }
    this.setState({ replayTimer: null })
  }

  handleReviewReplayFFwd() {
    this.setState({ replayState: FFWD })
    if (this.state.replayTimer !== null) {
      clearInterval(this.state.replayTimer)
    }
    this.setState({ replayTimer: setInterval(this.replayAdvance, ffwdTimer) })
  }

  replayAdvance() {
    if (this.state.replayEventIndex < this.props.event.events.length - 1) {
      const nextIndex = this.state.replayEventIndex + 1
      this.props.advanceReviewReplayTo(this.props.event.events[nextIndex].id)
      this.setState({ replayEventIndex: nextIndex, activePage: Math.ceil((nextIndex + 1) / maxEventsPerPage) })
    } else {
      this.setState({ replayState: PAUSE })
    }
  }

  replayReverse() {
    if (this.state.replayEventIndex > 0) {
      const prevIndex = this.state.replayEventIndex - 1
      this.props.advanceReviewReplayTo(this.props.event.events[prevIndex].id)
      this.setState({ replayEventIndex: prevIndex, activePage: Math.ceil((prevIndex + 1) / maxEventsPerPage) })
    } else {
      this.setState({ replayState: PAUSE })
    }
  }

  renderControlsCard() {
    if (this.props.event && this.props.event.events.length > 0) {
      const cruiseStartTime = moment.utc(this.props.event.events[0].ts).format('MM/DD HH:mm')
      const cruiseEndTime = moment.utc(this.props.event.events[this.props.event.events.length - 1].ts).format('MM/DD HH:mm')

      const playPause =
        this.state.replayState !== 1 ? (
          <FontAwesomeIcon
            className='text-primary'
            key={`pause_${this.props.cruise.id}`}
            onClick={() => this.handleReviewReplayPause()}
            icon='pause'
            role='button'
          />
        ) : (
          <FontAwesomeIcon
            className='text-primary'
            key={`play_${this.props.cruise.id}`}
            onClick={() => this.handleReviewReplayPlay()}
            icon='play'
            role='button'
          />
        )

      const buttons =
        this.props.event.selected_event.ts && !this.props.event.fetching ? (
          <span>
            <FontAwesomeIcon
              className='text-primary'
              key={`start_${this.props.cruise.id}`}
              onClick={() => this.handleReviewReplayStart()}
              icon='step-backward'
              role='button'
            />{' '}
            <FontAwesomeIcon
              className='text-primary'
              key={`frev_${this.props.cruise.id}`}
              onClick={() => this.handleReviewReplayFRev()}
              icon='backward'
              role='button'
            />{' '}
            {playPause}{' '}
            <FontAwesomeIcon
              className='text-primary'
              key={`ffwd_${this.props.cruise.id}`}
              onClick={() => this.handleReviewReplayFFwd()}
              icon='forward'
              role='button'
            />{' '}
            <FontAwesomeIcon
              className='text-primary'
              key={`end_${this.props.cruise.id}`}
              onClick={() => this.handleReviewReplayEnd()}
              icon='step-forward'
              role='button'
            />
          </span>
        ) : (
          <span className='text-center'>
            <FontAwesomeIcon icon='step-backward' /> <FontAwesomeIcon icon='backward' /> <FontAwesomeIcon icon='play' />{' '}
            <FontAwesomeIcon icon='forward' /> <FontAwesomeIcon icon='step-forward' />
          </span>
        )

      return (
        <Card className='border-secondary p-1'>
          <div className='d-flex justify-content-between text-primary'>
            {cruiseStartTime}
            {buttons}
            {cruiseEndTime}
          </div>
          <div className='d-flex justify-content-between' ref={this.sliderRef}>
            <SliderWithTooltip
              className='mx-2'
              value={this.state.replayEventIndex}
              tipFormatter={this.sliderTooltipFormatter}
              trackStyle={{ opacity: 0.5 }}
              railStyle={{ opacity: 0.5 }}
              onBeforeChange={this.handleReviewReplayPause}
              onChange={this.handleSliderChange}
              onAfterChange={this.handleSliderChangeComplete}
              max={this.props.event.events.length - 1}
            />
          </div>
        </Card>
      )
    }
  }

  renderEventListHeader() {
    return (
      <div>
        Filtered Events
        <span className='float-end'>
          <span className='me-2 text-primary clickable' style={{ fontSize: '.85rem' }} onClick={this.toggleASNAP}>
            {this.props.event.hideASNAP ? 'Show ASNAP' : 'Hide ASNAP'}
          </span>
          <ExportDropdown
            id='dropdown-download'
            disabled={this.props.event.fetching}
            hideASNAP={this.props.event.hideASNAP}
            eventFilter={this.props.event.eventFilter}
            loweringID={this.props.lowering.id}
            prefix={this.props.lowering.lowering_id}
          />
        </span>
      </div>
    )
  }

  renderEvents() {
    if (this.props.event.events && this.props.event.events.length > 0) {
      let eventList = this.props.event.events.map((event, index) => {
        if (index >= (this.state.activePage - 1) * maxEventsPerPage && index < this.state.activePage * maxEventsPerPage) {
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
          let active = this.props.event.selected_event.id === event.id ? true : false

          let eventOptions = eventOptionsArray.length > 0 ? eventOptionsArray.join(', ') : ''

          let eventComment = comment_exists ? (
            <OverlayTrigger placement='left' overlay={<Tooltip id={`commentTooltip_${event.id}`}>Edit/View Comment</Tooltip>}>
              <FontAwesomeIcon
                onClick={() => this.handleEventCommentModal(index)}
                icon='comment'
                fixedWidth
                transform='grow-4'
                role='button'
              />
            </OverlayTrigger>
          ) : (
            <OverlayTrigger placement='top' overlay={<Tooltip id={`commentTooltip_${event.id}`}>Add Comment</Tooltip>}>
              <span onClick={() => this.handleEventCommentModal(index)} className='fa-layers fa-fw' role='button'>
                <FontAwesomeIcon icon='comment' fixedWidth transform='grow-4' />
                <FontAwesomeIcon
                  style={active ? { color: 'var(--bs-gray-700' } : { color: 'var(--bs-gray-800' }}
                  icon='plus'
                  fixedWidth
                  transform='shrink-4'
                />
              </span>
            </OverlayTrigger>
          )

          return (
            <ListGroup.Item key={event.id} className='event-list-item d-flex justify-content-between' active={active}>
              <div onClick={() => this.handleEventClick(index)} className='event-list-item-summary'>
                {event.ts}{' '}
                <b>
                  <i>{event.event_author}</i>
                </b>
                : {event.event_value} {eventOptions ? <FontAwesomeIcon icon='arrow-right' fixedWidth /> : null} {eventOptions}
              </div>
              {this.props.roles && this.props.roles.some((role) => ['admin', 'event_logger'].includes(role)) ? (
                <div>{eventComment}</div>
              ) : null}
            </ListGroup.Item>
          )
        }
      })

      return eventList
    }

    return this.props.event.fetching ? (
      <ListGroup.Item className='event-list-item'>Loading...</ListGroup.Item>
    ) : (
      <ListGroup.Item className='event-list-item'>No events found</ListGroup.Item>
    )
  }

  renderEventCard() {
    return (
      <Card className='border-secondary'>
        <Card.Header>{this.renderEventListHeader()}</Card.Header>
        <ListGroup variant='flush' tabIndex='-1'>
          {this.renderEvents()}
        </ListGroup>
      </Card>
    )
  }

  render() {
    const cardProps = { minimizedCards: this.state.minimizedCards, onToggle: this.handleCardToggle, sm: 4, lg: 3 }
    const { event_free_text } = this.props.event.selected_event

    const image_data_sources = this.props.event.selected_event.aux_data
      ? this.props.event.selected_event.aux_data.filter((aux_data) => IMAGES_AUX_DATA_SOURCES.includes(aux_data.data_source))
      : []
    const aux_data = this.props.event.selected_event.aux_data
      ? this.props.event.selected_event.aux_data.filter((data) => !excludeAuxDataSources.includes(data.data_source))
      : []
    const depth = formatEventDepth(this.props.event.selected_event)
    const eventDepth = depth ? `${depth} at this event` : null
    const imageCount = image_data_sources.reduce((total, source) => total + imagePairs(source.data_array).length, 0)
    aux_data.sort((a, b) => {
      return AUX_DATA_SORT_ORDER.indexOf(a.data_source) < AUX_DATA_SORT_ORDER.indexOf(b.data_source) ? -1 : 1
    })

    // On wide windows a closed section is a drawer at its side of the open one
    const { mapOpen, detailsOpen } = this.state
    const layout = mapOpen && detailsOpen ? 'side-by-side' : mapOpen ? 'map-only' : detailsOpen ? 'details-only' : ''

    return (
      <div className='pt-2 px-1'>
        <EventCommentModal />
        <ImagePreviewModal />
        <div className={`review-replay-main ${mapOpen || detailsOpen ? 'open' : ''}`}>
          <div className='d-flex flex-wrap justify-content-between align-items-center mb-2 px-1'>
            <ButtonToolbar className='align-items-center'>
              <span onClick={() => this.props.gotoCruiseMenu()} className='text-warning'>
                {this.props.cruise.cruise_id || 'Loading...'}
              </span>
              <FontAwesomeIcon icon='chevron-right' fixedWidth />
              <span className='text-warning'>{this.props.lowering.lowering_id || 'Loading...'}</span>
              <FontAwesomeIcon icon='chevron-right' fixedWidth />
              <ReviewDropdown loweringID={this.props.lowering.id} activeMode={'Replay'} />
            </ButtonToolbar>
            {this.props.event.selected_event.ts ? (
              <span className='review-replay-event'>
                <b>{this.props.event.selected_event.event_value}</b> <i>{this.props.event.selected_event.event_author}</i> @{' '}
                {this.props.event.selected_event.ts}
              </span>
            ) : null}
          </div>
          <div className={`review-replay-panels ${layout}`}>
            <CollapsibleSection
              title='Event details'
              className='details-section'
              summary={`${count(imageCount, 'image')}, ${count(aux_data.length, 'data source')}`}
              open={detailsOpen}
              onToggle={() => this.toggleLayout('detailsOpen')}
              actions={<span className='d-none d-xl-flex'>{this.renderExpandButton('mapOpen')}</span>}
            >
              <Card.Body className='event-details-body pt-2 pb-0'>
                <Row className={`event-details-images images-${Math.min(imageCount, 4)}`}>
                  <ImageryCards
                    image_data_sources={image_data_sources}
                    onClick={this.handleImagePreviewModal}
                    primaryImages={this.state.primaryImages}
                    onMakePrimary={imageCount === 3 ? this.handleMakePrimary : undefined}
                    sm={4}
                    lg={3}
                  />
                </Row>
                <Row className='event-details-data'>
                  <EventOptionsCard event={this.props.event.selected_event} {...cardProps} />
                  {event_free_text ? (
                    <DataCard name='event_free_text' title='Free-form Text' {...cardProps}>
                      {event_free_text}
                    </DataCard>
                  ) : null}
                  <EventCommentCard event={this.props.event.selected_event} {...cardProps} />
                  <AuxDataCards aux_data={aux_data} {...cardProps} />
                </Row>
              </Card.Body>
            </CollapsibleSection>
            <CollapsibleSection
              title='Map and depth'
              className='track-section'
              keepContent
              summary={eventDepth}
              open={mapOpen}
              onToggle={() => this.toggleLayout('mapOpen')}
              actions={
                <span className='d-flex align-items-center'>
                  <span className='text-muted me-3'>{eventDepth}</span>
                  {this.renderExpandButton('detailsOpen')}
                </span>
              }
            >
              <TracklineMap
                events={this.props.event.events}
                onSelectEvent={this.handleEventClick}
                selectedEvent={this.props.event.selected_event}
                getPositions={this.getPositions}
              />
              <DepthProfile
                selectedEvent={this.props.event.selected_event}
                id={this.props.match.params.id}
                getPositions={this.getPositions}
                onSelectTime={this.handleTimeSelect}
              />
            </CollapsibleSection>
          </div>
          {this.renderControlsCard()}
        </div>
        <Row>
          <Col className='px-1' sm={12} md={8} lg={9}>
            {this.renderEventCard()}
            <CustomPagination
              className='mt-2'
              page={this.state.activePage}
              count={this.props.event.events.length}
              pageSelectFunc={this.handlePageSelect}
              maxPerPage={maxEventsPerPage}
            />
          </Col>
          <Col className='px-1' sm={12} md={4} lg={3}>
            <EventFilterForm
              disabled={this.props.event.fetching}
              hideASNAP={this.props.event.hideASNAP}
              handlePostSubmit={this.updateEventFilter}
              minDate={this.props.cruise.start_ts}
              maxDate={this.props.cruise.stop_ts}
              initialValues={this.props.event.eventFilter}
            />
          </Col>
        </Row>
      </div>
    )
  }
}

ReviewReplay.propTypes = {
  advanceReviewReplayTo: PropTypes.func.isRequired,
  cruise: PropTypes.object.isRequired,
  event: PropTypes.object.isRequired,
  eventUpdateReviewReplay: PropTypes.func.isRequired,
  gotoCruiseMenu: PropTypes.func.isRequired,
  history: PropTypes.object.isRequired,
  initCruise: PropTypes.func.isRequired,
  initReviewReplay: PropTypes.func.isRequired,
  location: PropTypes.object.isRequired,
  match: PropTypes.object.isRequired,
  lowering: PropTypes.object.isRequired,
  roles: PropTypes.array,
  showModal: PropTypes.func.isRequired,
  toggleASNAP: PropTypes.func.isRequired,
  updateEvent: PropTypes.func.isRequired,
  updateEventFilterForm: PropTypes.func.isRequired
}

const mapStateToProps = (state) => {
  return {
    cruise: state.cruise.cruise,
    event: state.event,
    lowering: state.lowering.lowering,
    roles: state.user.profile.roles
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(ReviewReplay)
