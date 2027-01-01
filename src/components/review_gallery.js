import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import moment from 'moment'
import { Button, Card } from 'react-bootstrap'
import Slider from 'rc-slider'
import PropTypes from 'prop-types'
import EventCommentModal from './event_comment_modal'
import { ATTACHMENTS } from './event_details'
import EventFilterForm from './event_filter_form'
import { EventFilterTags, EventFilterToggle } from './event_list_header'
import EventViewer, { arrowKeyStep } from './event_viewer'
import LoweringHeader from './lowering_header'
import { get_event_aux_data_by_lowering, get_cruise_by_lowering } from '../api'
import { IMAGES_AUX_DATA_SOURCES } from '../client_settings'
import { savedPlace, savedZoom, savePlace, saveZoom } from '../gallery_position'
import { getImageUrl, handleMissingImage, imagePairs } from '../utils'
import * as mapDispatchToProps from '../actions'

const SliderWithTooltip = Slider.createSliderWithTooltip(Slider)

const GAP = 8
const CAPTION_HEIGHT = 24
// About how wide small, medium and large images are
const IMAGE_WIDTHS = [200, 260, 360]
// The space below the images, for the page's footer
const FOOTER_HEIGHT = 44

const formatTime = (ts, format = 'MM/DD HH:mm') => moment.utc(ts).format(format)

// Each event's images, in the order of its data
const imagesByEvent = (aux_data) => {
  const images = new Map()
  aux_data.forEach(({ event_id, data_source, data_array }) => {
    const eventImages = images.get(event_id) || []
    imagePairs(data_array).forEach(({ source, filename }) =>
      eventImages.push({ camera: data_source === 'eventFileAttachments' ? ATTACHMENTS : source, source, filename })
    )
    images.set(event_id, eventImages)
  })
  return images
}

// The cameras' images in the order of the events. Attached images go last.
const imagesByCamera = (images, events) => {
  const cameras = new Map()
  images.forEach((eventImages) => eventImages.forEach(({ camera }) => cameras.has(camera) || cameras.set(camera, [])))
  events.forEach((event) => (images.get(event.id) || []).forEach((image) => cameras.get(image.camera).push({ ...image, event })))
  return new Map([...cameras].sort(([a], [b]) => (a === ATTACHMENTS) - (b === ATTACHMENTS)))
}

// The layouts for small, medium and large images. They fill the height of the space, and always
// differ by at least a row. Narrow windows scroll instead.
const layoutsFor = ({ width, height }) => {
  if (width < 700) {
    return [3, 2, 1].map((columns) => ({ columns, rows: Math.ceil(12 / columns) }))
  }

  const [small, medium, large] = IMAGE_WIDTHS.map((imageWidth) =>
    Math.round((height + GAP) / ((imageWidth * 9) / 16 + CAPTION_HEIGHT + GAP))
  )
  const middle = Math.max(2, medium)
  return [Math.max(small, middle + 1), middle, Math.max(1, Math.min(large, middle - 1))].map((rows) => {
    const imageWidth = (((height + GAP) / rows - GAP - CAPTION_HEIGHT) * 16) / 9
    return { columns: Math.max(1, Math.ceil((width + GAP) / (imageWidth + GAP))), rows }
  })
}

const ReviewGallery = (props) => {
  const { event: eventState, cruise, lowering } = props
  const { events, eventFilter, hideASNAP, fetching } = eventState
  const loweringID = props.match.params.id

  const [images, setImages] = useState(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [zoom, setZoom] = useState(savedZoom)
  const [space, setSpace] = useState({ width: 0, height: 0 })
  const [dragged, setDragged] = useState(null)
  const [viewed, setViewed] = useState(null)
  // ts and offset: the first image shown, as its event's time and its place among that event's images
  const [place, setPlace] = useState(() => {
    const saved = savedPlace()
    return saved.loweringID === loweringID ? saved : { loweringID, camera: saved.camera }
  })
  const gridRef = useRef(null)
  const sliderTimer = useRef(null)

  const changePlace = (change) => {
    const changed = { ...place, ...change }
    setPlace(changed)
    savePlace(changed)
  }

  const loadImages = async (isCurrent) => {
    const aux_data = await get_event_aux_data_by_lowering({ datasource: IMAGES_AUX_DATA_SOURCES }, loweringID)
    if (isCurrent()) {
      setImages(imagesByEvent(aux_data))
    }
  }

  useEffect(() => {
    let current = true
    loadImages(() => current)
    if (lowering.id !== loweringID || events.length === 0) {
      props.initReviewReplay(loweringID)
      get_cruise_by_lowering(loweringID).then((loweringCruise) => props.initCruise(loweringCruise.id))
    }
    return () => {
      current = false
      clearTimeout(sliderTimer.current)
    }
  }, [loweringID])

  const cameras = useMemo(() => imagesByCamera(images || new Map(), events), [images, events])
  const camera = cameras.has(place.camera) ? place.camera : [...cameras.keys()][0]
  const shown = cameras.get(camera) || []
  const loading = !images || lowering.id !== loweringID || (fetching && !events.length)

  // Measures the space for the images, which also changes when the filter opens
  useLayoutEffect(() => {
    const measure = () => {
      if (gridRef.current) {
        const { width, top } = gridRef.current.getBoundingClientRect()
        const height = Math.max(240, window.innerHeight - top - window.scrollY - FOOTER_HEIGHT)
        setSpace((last) => (last.width === width && last.height === height ? last : { width, height }))
      }
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  })

  const layouts = layoutsFor(space)
  const { columns, rows } = layouts[zoom]
  const perPage = columns * rows
  const lastFirst = Math.max(0, shown.length - perPage)
  const firstAt = ({ ts, offset = 0 }) => {
    const index = ts ? shown.findIndex((image) => image.event.ts >= ts) : 0
    return Math.min(index < 0 ? lastFirst : index + (shown[index] && shown[index].event.ts === ts ? offset : 0), lastFirst)
  }
  // target: the time of an event that has to be on the page, see savePlaceAt
  const firstWith = (target) => {
    const start = firstAt(place)
    const index = target ? shown.findIndex((image) => image.event.ts >= target) : -1
    return index >= 0 && (index < start || index >= start + perPage) ? Math.min(index, lastFirst) : start
  }
  const first = firstWith(place.target)
  const page = space.width ? shown.slice(first, first + perPage) : []

  // One image is always selected: the one viewed last if it's on the page, or the first one. For an
  // event from Replay without an image it's the next one.
  const selected =
    [
      ({ event, filename }) => event.id === place.viewedID && filename === place.viewedFile,
      ({ event }) => event.id === place.viewedID,
      ({ event }) => !!place.target && event.ts >= place.target
    ]
      .map((matches) => page.findIndex(matches))
      .find((index) => index >= 0) || 0

  const placeOf = (index) => {
    const { ts } = shown[index].event
    return { ts, offset: index - shown.findIndex((image) => image.event.ts === ts), target: undefined }
  }

  const showFrom = (index) => {
    const start = Math.min(Math.max(0, index), lastFirst)
    if (shown.length && start !== first) {
      changePlace({ ...placeOf(start), viewedID: shown[start].event.id, viewedFile: shown[start].filename })
    }
  }

  const handleSliderChange = (index) => {
    setDragged(index)
    clearTimeout(sliderTimer.current)
    sliderTimer.current = setTimeout(() => {
      showFrom(index)
      setDragged(null)
    }, 200)
  }

  const viewedIndex = viewed ? shown.findIndex(({ event, filename }) => event.id === viewed.eventID && filename === viewed.filename) : -1

  // Shows an image in the viewer, and keeps the images behind it on the same page as that image
  const view = (image, list = shown) => {
    const index = list.findIndex(({ event, filename }) => event.id === image.event.id && filename === image.filename)
    setViewed({ eventID: image.event.id, filename: image.filename })
    const inPage = list === shown && index >= first && index < first + perPage
    changePlace({
      camera: image.camera,
      viewedID: image.event.id,
      viewedFile: image.filename,
      ...(inPage ? {} : { ts: image.event.ts, offset: 0, target: undefined })
    })
  }

  const step = (change) => {
    const next = shown[viewedIndex + change]
    if (next) {
      view(next)
    }
  }

  // Replay opens at the selected image, or at the event it came from if that has no image
  const openReplay = () => {
    const origin = events.find(({ id, ts }) => id === place.viewedID && ts === place.target)
    const event = origin || (page[selected] && page[selected].event)
    props.gotoReviewReplay(loweringID, event ? event.id : null)
  }

  // A comment can add or remove images. Replay shows the selected event with its data.
  const gridMounted = useRef(true)
  useEffect(
    () => () => {
      gridMounted.current = false
    },
    []
  )
  const handleCommented = (event) => {
    loadImages(() => gridMounted.current)
    props.fetchSelectedEvent(event.id)
  }

  const closeViewer = () => setViewed(null)

  // Closing the viewer leads to the selected image, which may not be the one that was clicked
  const wasViewing = useRef(false)
  useEffect(() => {
    if (wasViewing.current && !viewed && gridRef.current) {
      const image = gridRef.current.querySelector('.gallery-image.active')
      image && image.focus({ preventScroll: true })
    }
    wasViewing.current = !!viewed
  }, [viewed])

  useEffect(() => {
    const handleKeyDown = (event) => {
      const change = arrowKeyStep(event)
      if (!change) {
        return
      }
      if (viewedIndex >= 0) {
        event.preventDefault()
        step(change)
      } else if (!document.body.classList.contains('modal-open')) {
        event.preventDefault()
        showFrom(first + change * perPage)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  })

  const updateEventFilter = (filter) => {
    props.updateEventFilterForm(filter)
    props.eventUpdateReviewReplay()
  }

  const handleToggleASNAP = () => {
    props.toggleASNAP()
    props.eventUpdateReviewReplay()
  }

  const handleZoom = (level) => {
    setZoom(level)
    saveZoom(level)
  }

  const eventImages = (event) => {
    const order = [...cameras.keys()]
    return (images.get(event.id) || [])
      .map((image) => ({ ...image, event }))
      .sort((a, b) => order.indexOf(a.camera) - order.indexOf(b.camera))
  }

  const renderTimeline = () => {
    const last = Math.min(first + perPage, shown.length) - 1

    return (
      <div className='gallery-timeline replay-controls'>
        <Button size='sm' variant='link' disabled={first === 0} onClick={() => showFrom(first - perPage)}>
          Previous
        </Button>
        <span className='replay-time'>{formatTime(shown[0].event.ts)}</span>
        <SliderWithTooltip
          value={dragged === null ? first : dragged}
          max={lastFirst}
          disabled={lastFirst === 0}
          tipFormatter={(index) => (shown[index] ? formatTime(shown[index].event.ts, 'MM/DD HH:mm:ss') : '')}
          onChange={handleSliderChange}
          onAfterChange={() => document.activeElement && document.activeElement.blur()}
          ariaLabelForHandle='Position in the dive'
        />
        <span className='replay-time'>{formatTime(shown[shown.length - 1].event.ts)}</span>
        <Button size='sm' variant='link' disabled={first >= lastFirst} onClick={() => showFrom(first + perPage)}>
          Next
        </Button>
        <span className='gallery-range replay-time'>
          {(first + 1).toLocaleString('en-US')}–{(last + 1).toLocaleString('en-US')} of {shown.length.toLocaleString('en-US')}
        </span>
      </div>
    )
  }

  const renderImage = (image, index) => {
    const { event, source, filename } = image
    const name = camera === ATTACHMENTS ? source : event.event_value

    return (
      <button
        key={`${event.id}_${filename}`}
        type='button'
        className={`gallery-image ${index === selected ? 'active' : ''}`}
        aria-current={index === selected}
        title={`${event.event_value} ${event.event_author} @ ${event.ts}`}
        onClick={() => view(image)}
      >
        <img src={getImageUrl(filename)} alt='' onError={handleMissingImage} />
        <span className='gallery-caption'>
          <span>{formatTime(event.ts, 'HH:mm:ss')}</span> <b>{name}</b>
        </span>
      </button>
    )
  }

  return (
    <div className='page-content'>
      <EventCommentModal />
      {viewedIndex >= 0 ? (
        <EventViewer
          noun='image'
          event={shown[viewedIndex].event}
          image={shown[viewedIndex]}
          images={eventImages(shown[viewedIndex].event)}
          loweringID={lowering.lowering_id}
          position={`${(viewedIndex + 1).toLocaleString('en-US')} of ${shown.length.toLocaleString('en-US')}`}
          hasPrevious={viewedIndex > 0}
          hasNext={viewedIndex < shown.length - 1}
          nearby={[shown[viewedIndex + 1], shown[viewedIndex - 1]].filter(Boolean)}
          onUpdate={props.updateEvent}
          onCommented={handleCommented}
          onSelect={(image) => view(image, cameras.get(image.camera))}
          onStep={step}
          onOpenReplay={() => props.gotoReviewReplay(loweringID, shown[viewedIndex].event.id)}
          onClose={closeViewer}
        />
      ) : null}
      <LoweringHeader cruise={cruise} lowering={lowering} view='Gallery' onChangeView={openReplay} />
      <Card className='gallery'>
        <Card.Header>
          <div className='event-list-header'>
            <span className='gallery-cameras'>
              {[...cameras.keys()].map((name) => (
                <button key={name} type='button' aria-pressed={name === camera} onClick={() => changePlace({ camera: name })}>
                  {name}
                </button>
              ))}
            </span>
            <EventFilterTags eventFilter={eventFilter} disabled={fetching} onChangeFilter={updateEventFilter} />
            <span className='event-list-controls'>
              <span className='gallery-zoom' role='group' aria-label='Image size'>
                <button
                  type='button'
                  title='Smaller images'
                  aria-label='Smaller images'
                  disabled={zoom === 0}
                  onClick={() => handleZoom(zoom - 1)}
                >
                  <FontAwesomeIcon icon='search-minus' fixedWidth />
                </button>
                <Slider
                  value={zoom}
                  max={layouts.length - 1}
                  onChange={handleZoom}
                  onAfterChange={() => document.activeElement && document.activeElement.blur()}
                  ariaLabelForHandle='Image size'
                />
                <button
                  type='button'
                  title='Larger images'
                  aria-label='Larger images'
                  disabled={zoom === layouts.length - 1}
                  onClick={() => handleZoom(zoom + 1)}
                >
                  <FontAwesomeIcon icon='search-plus' fixedWidth />
                </button>
              </span>
              <EventFilterToggle open={filterOpen} onToggle={() => setFilterOpen(!filterOpen)} />
              <span className='clickable' onClick={handleToggleASNAP}>
                {hideASNAP ? 'Show ASNAP' : 'Hide ASNAP'}
              </span>
            </span>
          </div>
        </Card.Header>
        {filterOpen ? (
          <EventFilterForm
            disabled={fetching}
            handlePostSubmit={updateEventFilter}
            initialValues={eventFilter}
            minDate={cruise.start_ts}
            maxDate={cruise.stop_ts}
          />
        ) : null}
        {!loading && shown.length ? renderTimeline() : null}
        <div ref={gridRef} className='gallery-images' style={{ '--gallery-columns': columns }}>
          {loading ? <span className='empty-list'>Loading...</span> : null}
          {!loading && !shown.length ? <span className='empty-list'>No images found</span> : null}
          {loading ? null : page.map(renderImage)}
        </div>
      </Card>
    </div>
  )
}

ReviewGallery.propTypes = {
  cruise: PropTypes.object.isRequired,
  lowering: PropTypes.object.isRequired,
  event: PropTypes.object.isRequired,
  eventUpdateReviewReplay: PropTypes.func.isRequired,
  fetchSelectedEvent: PropTypes.func.isRequired,
  gotoReviewReplay: PropTypes.func.isRequired,
  initCruise: PropTypes.func.isRequired,
  initReviewReplay: PropTypes.func.isRequired,
  match: PropTypes.object.isRequired,
  toggleASNAP: PropTypes.func.isRequired,
  updateEvent: PropTypes.func.isRequired,
  updateEventFilterForm: PropTypes.func.isRequired
}

const mapStateToProps = (state) => {
  return {
    cruise: state.cruise.cruise,
    event: state.event,
    lowering: state.lowering.lowering
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(ReviewGallery)
