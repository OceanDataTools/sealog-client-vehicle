import React, { useEffect, useState } from 'react'
import { connect } from 'react-redux'
import PropTypes from 'prop-types'
import EventViewer from './event_viewer'
import * as mapDispatchToProps from '../actions'

// The event before (-1) or after (1) another one in a list with the newest first. New events move
// the list, so that the other one may be on another page by now.
const neighborOf = (events, { id, ts }, change) => {
  const index = events.findIndex((event) => event.id === id)
  if (index >= 0) {
    return events[index + change]
  }
  return change > 0 ? events.find((event) => event.ts <= ts) : [...events].reverse().find((event) => event.ts >= ts)
}

// Shows an event of a list with pages, and goes through the list from there
const EventListViewer = (props) => {
  const { event, events, hasNewerPage, hasOlderPage, lowerings, onPage, onUpdate, onView, onClose, position } = props
  // The step that waits for another page
  const [pending, setPending] = useState(0)

  const shown = events.find(({ id }) => id === event.id) || event
  const lowering = lowerings.find(({ start_ts, stop_ts }) => event.ts >= start_ts && event.ts <= stop_ts)
  const previous = neighborOf(events, event, -1)
  const next = neighborOf(events, event, 1)

  useEffect(() => {
    props.fetchLowerings()
  }, [])

  const step = (change) => {
    const neighbor = change > 0 ? next : previous
    if (neighbor) {
      setPending(0)
      onView(neighbor)
    } else if (events.length && (change > 0 ? hasOlderPage : hasNewerPage)) {
      setPending(change)
      onPage(change)
    } else {
      setPending(0)
      // The last page was full, and there is nothing after it
      if (!events.length && pending) {
        onPage(-pending)
      }
    }
  }

  useEffect(() => {
    if (pending) {
      step(pending)
    }
  }, [events])

  return (
    <EventViewer
      event={shown}
      loweringID={lowering && lowering.lowering_id}
      position={position}
      hasPrevious={!!previous || hasNewerPage}
      hasNext={!!next || hasOlderPage}
      nearby={[next, previous].filter(Boolean)}
      onStep={(change) => pending || step(change)}
      onUpdate={onUpdate}
      onOpenReplay={lowering && !props.hideReplay ? () => props.gotoReviewReplay(lowering.id, event.id) : undefined}
      onClose={onClose}
    />
  )
}

EventListViewer.propTypes = {
  event: PropTypes.object.isRequired,
  events: PropTypes.array.isRequired,
  fetchLowerings: PropTypes.func.isRequired,
  gotoReviewReplay: PropTypes.func.isRequired,
  hasNewerPage: PropTypes.bool.isRequired,
  hasOlderPage: PropTypes.bool.isRequired,
  hideReplay: PropTypes.bool,
  lowerings: PropTypes.array.isRequired,
  onClose: PropTypes.func.isRequired,
  onPage: PropTypes.func.isRequired,
  onUpdate: PropTypes.func.isRequired,
  onView: PropTypes.func.isRequired,
  position: PropTypes.string
}

const mapStateToProps = (state) => {
  return {
    lowerings: state.lowering.lowerings
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(EventListViewer)
