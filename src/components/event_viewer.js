import React, { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import PropTypes from 'prop-types'
import { Button, Modal } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { show as showModal } from 'redux-modal'
import DownloadableImage from './downloadable_image'
import { EventData, eventImages, hasEventData } from './event_details'
import { get_event_exports } from '../api'
import { savedLayout, saveLayout, withToggledCard } from '../panel_layout'
import { getImageUrl, handleMissingImage } from '../utils'

// The step that a key press asks for in a viewer or a gallery, 0 if it's meant for something else
export const arrowKeyStep = (event) => {
  const change = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
  const ignored =
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.defaultPrevented ||
    // Such as the comment dialog on top of the viewer
    document.querySelectorAll('.modal.show').length > 1
  return change && !ignored ? change : 0
}

const selectCommenting = (state) => !!(state.modal.eventComment && state.modal.eventComment.show)

// The image chosen last, or else that camera, or else the camera that is primary in the replay
const pickImage = (images, choice) =>
  (choice && images.find(({ camera, filename }) => camera === choice.camera && filename === choice.filename)) ||
  (choice && images.find(({ camera }) => camera === choice.camera)) ||
  (savedLayout().primaryImages || []).map((name) => images.find(({ source }) => source === name)).find(Boolean) ||
  images[0]

// An event's data with a large image and its other images below it, or only its data if it has no
// images. A gallery passes the image and the event's images, otherwise they come with the data.
const EventViewer = (props) => {
  const {
    event,
    loweringID,
    noun,
    position,
    hasPrevious,
    hasNext,
    nearby,
    onStep,
    onSelect,
    onUpdate,
    onCommented,
    onOpenReplay,
    onClose
  } = props
  const dispatch = useDispatch()
  const commenting = useSelector(selectCommenting)
  const [details, setDetails] = useState({})
  const [reloads, setReloads] = useState(0)
  const [choice, setChoice] = useState(null)
  const [minimizedCards, setMinimizedCards] = useState(savedLayout().minimizedCards || [])
  const mounted = useRef(true)
  const wasPlain = useRef(false)
  const wasCommenting = useRef(false)
  const latest = useRef({})

  const loaded = details[event.id]
  const images = props.images || (loaded ? eventImages(loaded) : null)
  const image = props.image || (images && pickImage(images, choice))
  // Keeps its shape until the next event's data is there
  const plain = images ? !images.length : wasPlain.current
  latest.current = { details, nearby, choice: choice || image }

  useEffect(() => {
    wasPlain.current = plain
  }, [plain])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Waits a moment, so that going through the events quickly doesn't load all their data. Then
  // loads what is next to it, so that it's ready when it's asked for.
  useEffect(() => {
    let current = true
    const load = async (wanted) => {
      const response = await get_event_exports({}, wanted.id)
      const found = response && response.id ? response : null
      if (mounted.current) {
        setDetails((known) => ({ ...known, [wanted.id]: found || known[wanted.id] || { ...wanted, failed: true } }))
      }
      return found
    }
    const timer = setTimeout(
      async () => {
        await load(event)
        for (const neighbor of latest.current.nearby) {
          if (!current) {
            return
          }
          if (neighbor.filename) {
            new Image().src = getImageUrl(neighbor.filename)
          } else if (!latest.current.details[neighbor.id]) {
            const found = await load(neighbor)
            const next = found && pickImage(eventImages(found), latest.current.choice)
            if (next) {
              new Image().src = getImageUrl(next.filename)
            }
          }
        }
      },
      Object.keys(details).length ? 120 : 0
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [event.id, reloads])

  // Attached images are saved just before the comment dialog closes
  useEffect(() => {
    if (wasCommenting.current && !commenting) {
      setReloads((count) => count + 1)
      onCommented && onCommented(event)
    }
    wasCommenting.current = commenting
  }, [commenting])

  const handleComment = () => {
    const commented = { ...(loaded || event) }
    delete commented.aux_data
    delete commented.failed
    dispatch(
      showModal('eventComment', {
        event: commented,
        handleUpdateEvent: async (formProps) => {
          await onUpdate(formProps)
          mounted.current && setReloads((count) => count + 1)
        }
      })
    )
  }

  const handleSelect = (selected) => {
    setChoice(selected)
    onSelect && onSelect({ ...selected, event })
  }

  const handleStep = (change) => {
    // The next event opens with the same camera
    image && setChoice(choice || image)
    onStep(change)
  }

  const handleCardToggle = (name) => {
    const cards = withToggledCard(minimizedCards, name)
    setMinimizedCards(cards)
    saveLayout({ minimizedCards: cards })
  }

  // The arrow keys of an event list. A gallery has its own.
  useEffect(() => {
    if (props.image) {
      return undefined
    }
    const handleKeyDown = (keyEvent) => {
      const change = arrowKeyStep(keyEvent)
      if (change) {
        keyEvent.preventDefault()
        ;(change < 0 ? hasPrevious : hasNext) && handleStep(change)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  })

  const shownEvent = loaded || event
  const hasComment = shownEvent.event_options.some(
    ({ event_option_name, event_option_value }) => event_option_name === 'event_comment' && event_option_value
  )
  const columns = plain ? { sm: 6, md: 6, lg: 4, xl: 3 } : { sm: 12, md: 12, lg: 12, xl: 12 }

  return (
    <Modal
      show
      restoreFocus={false}
      onHide={onClose}
      dialogClassName={`event-viewer ${plain ? 'event-viewer-plain' : ''}`}
      animation={false}
      aria-label='Event viewer'
    >
      <Modal.Header closeButton>
        <span className='event-viewer-title'>
          {event.event_value} <i>{event.event_author}</i> @ {event.ts}
          {loweringID ? <span className='event-lowering'>{loweringID}</span> : null}
        </span>
        <span className='event-viewer-actions'>
          <Button size='sm' variant='text' onClick={handleComment}>
            <FontAwesomeIcon icon='comment' fixedWidth /> {hasComment ? 'Edit comment' : 'Comment'}
          </Button>
          {onOpenReplay ? (
            <Button size='sm' variant='text' onClick={onOpenReplay}>
              <FontAwesomeIcon icon='history' fixedWidth /> Open in Replay
            </Button>
          ) : null}
          <span className='event-viewer-steps'>
            <button
              type='button'
              title={`Previous ${noun}`}
              aria-label={`Previous ${noun}`}
              disabled={!hasPrevious}
              onClick={() => handleStep(-1)}
            >
              <FontAwesomeIcon icon='chevron-left' fixedWidth />
            </button>
            {position ? <span className='replay-time'>{position}</span> : null}
            <button type='button' title={`Next ${noun}`} aria-label={`Next ${noun}`} disabled={!hasNext} onClick={() => handleStep(1)}>
              <FontAwesomeIcon icon='chevron-right' fixedWidth />
            </button>
          </span>
        </span>
      </Modal.Header>
      <Modal.Body>
        {plain ? null : (
          <div className='event-viewer-images'>
            <div className='event-viewer-image'>
              {image ? (
                <DownloadableImage filename={image.filename} alt={`${image.source} at ${event.ts}`} />
              ) : (
                <span className='event-viewer-loading'>Loading...</span>
              )}
            </div>
            {images && images.length > 1 ? (
              <div className='event-viewer-cameras'>
                {images.map((other) => {
                  const active = other.filename === image.filename && other.camera === image.camera
                  return (
                    <button
                      key={`${other.camera}_${other.filename}`}
                      type='button'
                      className={`gallery-image ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      title={other.source}
                      onClick={() => handleSelect(other)}
                    >
                      <img src={getImageUrl(other.filename)} alt='' onError={handleMissingImage} />
                      <span className='gallery-caption'>{other.source}</span>
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
        )}
        <div className='event-viewer-data'>
          {loaded && loaded.failed ? <p className='text-danger'>The rest of this event&apos;s data could not be loaded.</p> : null}
          {loaded && !loaded.failed && plain && !hasEventData(loaded) ? <p>No other data was recorded with this event.</p> : null}
          <EventData event={shownEvent} minimizedCards={minimizedCards} onToggle={handleCardToggle} {...columns} />
        </div>
      </Modal.Body>
    </Modal>
  )
}

EventViewer.defaultProps = {
  nearby: [],
  noun: 'event'
}

EventViewer.propTypes = {
  event: PropTypes.object.isRequired,
  hasNext: PropTypes.bool.isRequired,
  hasPrevious: PropTypes.bool.isRequired,
  image: PropTypes.object,
  images: PropTypes.array,
  loweringID: PropTypes.string,
  nearby: PropTypes.array,
  noun: PropTypes.string,
  onClose: PropTypes.func.isRequired,
  onCommented: PropTypes.func,
  onOpenReplay: PropTypes.func,
  onSelect: PropTypes.func,
  onStep: PropTypes.func.isRequired,
  onUpdate: PropTypes.func.isRequired,
  position: PropTypes.string
}

export default EventViewer
