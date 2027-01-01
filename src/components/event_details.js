import React from 'react'
import PropTypes from 'prop-types'
import { Card, Row } from 'react-bootstrap'
import AuxDataCards from './aux_data_cards'
import DataCard from './data_card'
import EventCommentCard from './event_comment_card'
import EventOptionsCard from './event_options_card'
import ImageryCards from './imagery_cards'
import { AUX_DATA_SORT_ORDER, EXCLUDE_AUX_DATA_SOURCES, IMAGES_AUX_DATA_SOURCES } from '../client_settings'
import { imagePairs } from '../utils'

const excludeAuxDataSources = Array.from(new Set([...EXCLUDE_AUX_DATA_SOURCES, ...IMAGES_AUX_DATA_SOURCES]))

// Three or more images: a large one with the others as thumbnails, below it when the map is
// open and beside it when it isn't. The thumbnails get a third of the height or the width.
const imageGrid = (imageCount) => {
  const thumbnails = imageCount - 1
  const lines = thumbnails > 4 ? 2 : 1
  const perLine = Math.ceil(thumbnails / lines)
  const large = `minmax(0, ${2 * lines}fr) repeat(${lines}, minmax(0, 1fr))`
  const small = `repeat(${perLine}, minmax(0, 1fr))`
  return { '--thumbnails-below': `${large} / ${small}`, '--thumbnails-beside': `${small} / ${large}` }
}

// Two cameras and attached images: the cameras keep the places they have without attachments,
// and the attachments fill the space that leaves, beside them when the map is open and below
// them when it isn't. The tracks are halved so that two cameras can share any number of them.
const attachmentGrid = (attachments) => {
  const lines = attachments > 5 ? 2 : 1
  const perLine = Math.max(3, Math.ceil(attachments / lines))
  const cameras = (share) => `minmax(0, ${share}fr) repeat(${lines}, minmax(0, 1fr))`
  const small = `repeat(${2 * perLine}, minmax(0, 1fr))`
  return {
    '--attachments-beside': `${small} / ${cameras(lines + 2)}`,
    '--attachments-below': `${cameras(2 * lines)} / ${small}`,
    '--camera-span': `span ${perLine}`
  }
}

const isAttachment = ({ data_source }) => data_source === 'eventFileAttachments'

const countImages = (sources) => sources.reduce((total, source) => total + imagePairs(source.data_array).length, 0)

// Images attached by hand go after the cameras
const imageSources = ({ aux_data = [] }) =>
  aux_data.filter(({ data_source }) => IMAGES_AUX_DATA_SOURCES.includes(data_source)).sort((a, b) => isAttachment(a) - isAttachment(b))

const dataSources = ({ aux_data = [] }) =>
  aux_data
    .filter(({ data_source }) => !excludeAuxDataSources.includes(data_source))
    .sort((a, b) => (AUX_DATA_SORT_ORDER.indexOf(a.data_source) < AUX_DATA_SORT_ORDER.indexOf(b.data_source) ? -1 : 1))

export const ATTACHMENTS = 'Attached Images'

// An event's images with the camera each belongs to
export const eventImages = (event) =>
  imageSources(event).flatMap((source) =>
    imagePairs(source.data_array).map((image) => ({ ...image, camera: isAttachment(source) ? ATTACHMENTS : image.source }))
  )

// If an event has data other than its images
export const hasEventData = (event) =>
  !!event.event_free_text ||
  event.event_options.some(({ event_option_value }) => event_option_value !== '') ||
  dataSources(event).length > 0

const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`

export const eventDetailsSummary = (event) =>
  `${count(countImages(imageSources(event)), 'image')}, ${count(dataSources(event).length, 'data source')}`

// The images in one row, or in two if there are many
const imageRow = (imageCount) => {
  const rows = imageCount > 4 ? 2 : 1
  return { '--image-rows': rows, '--image-columns': Math.ceil(imageCount / rows) }
}

// The cards with an event's data, without its images
export const EventData = ({ event, ...cardProps }) => (
  <React.Fragment>
    <EventOptionsCard event={event} {...cardProps} />
    {event.event_free_text ? (
      <DataCard name='event_free_text' title='Free-form Text' {...cardProps}>
        {event.event_free_text}
      </DataCard>
    ) : null}
    <EventCommentCard event={event} {...cardProps} />
    <AuxDataCards aux_data={dataSources(event)} {...cardProps} />
  </React.Fragment>
)

EventData.propTypes = {
  event: PropTypes.object.isRequired
}

// An event's images, with its other data beside them. Without onMakePrimary the images are all
// the same size.
const EventDetails = ({ event, minimizedCards, primaryImages, onCardToggle, onImageClick, onMakePrimary }) => {
  const image_data_sources = imageSources(event)
  const imageCount = countImages(image_data_sources)
  const attachmentCount = countImages(image_data_sources.filter(isAttachment))
  const pairedCameras = attachmentCount > 0 && imageCount - attachmentCount === 2
  const equal = !onMakePrimary
  const imageLayout = equal ? 'row' : pairedCameras ? 'attached' : imageCount > 2 ? 'many' : imageCount
  const imageStyle = equal
    ? imageRow(imageCount)
    : pairedCameras
      ? attachmentGrid(attachmentCount)
      : imageCount > 2
        ? imageGrid(imageCount)
        : undefined
  const cardProps = { minimizedCards, onToggle: onCardToggle, sm: 4, lg: 3 }

  return (
    <Card.Body className='event-details-body'>
      <Row className={`event-details-images images-${imageLayout}`} style={imageStyle}>
        <ImageryCards
          image_data_sources={image_data_sources}
          onClick={onImageClick}
          primaryImages={primaryImages}
          onMakePrimary={imageLayout === 'many' ? onMakePrimary : undefined}
          sm={4}
          lg={3}
        />
      </Row>
      <Row className='event-details-data'>
        <EventData event={event} {...cardProps} />
      </Row>
    </Card.Body>
  )
}

EventDetails.propTypes = {
  event: PropTypes.object.isRequired,
  minimizedCards: PropTypes.array.isRequired,
  primaryImages: PropTypes.array,
  onCardToggle: PropTypes.func.isRequired,
  onImageClick: PropTypes.func.isRequired,
  onMakePrimary: PropTypes.func
}

export default EventDetails
