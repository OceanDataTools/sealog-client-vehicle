import React, { useState } from 'react'
import PropTypes from 'prop-types'
import { Button, Modal } from 'react-bootstrap'

// Lists the events before deleting them. onDelete gets a function to report its progress with, and
// returns the number of events that couldn't be deleted.
const DeleteEventsModal = ({ events, onDelete, onClose }) => {
  const [deleted, setDeleted] = useState(null)
  const [failed, setFailed] = useState(0)
  const busy = deleted !== null
  const description = events.length === 1 ? '1 event' : `${events.length} events`

  const handleDelete = async () => {
    setFailed(0)
    setDeleted(0)
    const failures = await onDelete(setDeleted)
    if (failures) {
      setDeleted(null)
      setFailed(failures)
    } else {
      onClose()
    }
  }

  return (
    <Modal show onHide={busy ? undefined : onClose} size='lg'>
      <Modal.Header closeButton={!busy}>
        <Modal.Title>Delete {description}?</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {failed ? (
          <p className='text-danger'>
            {failed === 1 ? '1 event' : `${failed} events`} could not be deleted. You can try again, or cancel to keep what is listed.
          </p>
        ) : null}
        <p>This also deletes the data recorded with {events.length === 1 ? 'it' : 'them'}, and can&apos;t be undone.</p>
        <ul className='delete-events-list'>
          {events.map(({ id, ts, event_author, event_value, event_free_text }) => (
            <li key={id}>
              {ts} <i>{event_author}</i> <b>{event_value}</b> {event_free_text}
            </li>
          ))}
        </ul>
      </Modal.Body>
      <Modal.Footer>
        <Button size='sm' variant='secondary' disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button size='sm' variant='danger' disabled={busy} onClick={handleDelete}>
          {busy ? `Deleting ${Math.min(deleted + 1, events.length)} of ${events.length}...` : `Delete ${description}`}
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

DeleteEventsModal.propTypes = {
  events: PropTypes.array.isRequired,
  onClose: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired
}

export default DeleteEventsModal
