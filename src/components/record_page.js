import React, { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Card } from 'react-bootstrap'
import ConfirmModal from './confirm_modal'
import RecordAction from './record_action'
import RecordList from './record_list'
import history from '../history'

export const isCurrent = ({ start_ts, stop_ts }) => {
  const now = new Date().toISOString()
  return start_ts <= now && stop_ts >= now
}

// The first part of an address is the page, the rest can be what is open in it
const page = ({ pathname }) => pathname.split('/')[1]

const newestFirst = (a, b) => (a.start_ts < b.start_ts ? 1 : -1)

// The current ones first, then the newest
export const inOrder = (records) => [...records].sort((a, b) => isCurrent(b) - isCurrent(a) || newestFirst(a, b))

// A list of records with a form for the open one. renderActions makes the buttons for the form's title
// bar, and renderForm gets those with the Delete button. Anything that would lose changes in the form
// asks first: renderActions gets a function to wrap such actions in.
const RecordPage = ({
  className = '',
  list,
  record,
  recordID,
  singular,
  dirty,
  ready,
  deleteNote,
  deleteBlocked,
  onOpen,
  onAdd,
  onDelete,
  renderActions,
  renderForm
}) => {
  const [discarding, setDiscarding] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const formRef = useRef(null)
  // While something that the changes were discarded for is done
  const discarded = useRef(false)

  // Asks before going to another page of the client. The browser asks before a reload or closing the tab
  useEffect(() => {
    if (!dirty) {
      return
    }
    const unblock = history.block((location) => {
      // An expired login can't wait, and the menu link to this page changes nothing
      const samePage = location.pathname === history.location.pathname || location.pathname === `/${page(history.location)}`
      if (discarded.current || samePage || location.pathname === '/login') {
        return true
      }
      setDiscarding(() => () => {
        unblock()
        history.push(location)
      })
      return false
    })
    const handleUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleUnload)
    return () => {
      unblock()
      window.removeEventListener('beforeunload', handleUnload)
    }
  }, [dirty])

  const whenSaved = (action) => {
    if (!dirty) {
      return action()
    }
    setDiscarding(() => async () => {
      discarded.current = true
      try {
        return await action()
      } finally {
        discarded.current = false
      }
    })
  }

  // In narrow windows the form is below the list
  const showForm = () => {
    if (formRef.current && !window.matchMedia('(min-width: 1000px)').matches) {
      formRef.current.scrollIntoView({ block: 'start' })
    }
  }

  const actions = record.id ? (
    <span className='record-actions'>
      {renderActions ? renderActions(whenSaved) : null}
      {onDelete ? (
        <RecordAction
          danger
          icon='trash'
          label='Delete'
          disabled={!!deleteBlocked}
          title={deleteBlocked}
          onClick={() => setDeleting(true)}
        />
      ) : null}
    </span>
  ) : null

  return (
    <div className={`record-page ${list ? '' : 'form-only'} ${className}`}>
      {discarding ? (
        <ConfirmModal
          title='Discard your changes?'
          confirmLabel='Discard changes'
          onConfirm={discarding}
          onClose={() => setDiscarding(null)}
        >
          {record.id ? `The changes to ${recordID} haven't been saved.` : `The new ${singular} hasn't been saved.`}
        </ConfirmModal>
      ) : null}
      {deleting ? (
        <ConfirmModal
          title={`Delete ${recordID}?`}
          confirmLabel={`Delete ${singular}`}
          onConfirm={onDelete}
          onClose={() => setDeleting(false)}
        >
          {deleteNote}
        </ConfirmModal>
      ) : null}
      {list ? (
        <RecordList
          {...list}
          singular={singular}
          selectedID={record.id}
          onOpen={(opened) => {
            if (opened.id === record.id) {
              showForm()
            } else {
              whenSaved(async () => {
                await onOpen(opened)
                showForm()
              })
            }
          }}
          onAdd={
            onAdd
              ? () =>
                  whenSaved(async () => {
                    await onAdd()
                    showForm()
                  })
              : undefined
          }
        />
      ) : null}
      <div className='record-form' ref={formRef}>
        {ready ? (
          renderForm(actions)
        ) : (
          <Card>
            <Card.Body>Loading...</Card.Body>
          </Card>
        )}
      </div>
    </div>
  )
}

RecordPage.propTypes = {
  className: PropTypes.string,
  // Why it can't be deleted now
  deleteBlocked: PropTypes.string,
  deleteNote: PropTypes.string,
  dirty: PropTypes.bool.isRequired,
  list: PropTypes.object,
  onAdd: PropTypes.func,
  onDelete: PropTypes.func,
  onOpen: PropTypes.func.isRequired,
  ready: PropTypes.bool.isRequired,
  record: PropTypes.object.isRequired,
  recordID: PropTypes.string,
  renderActions: PropTypes.func,
  renderForm: PropTypes.func.isRequired,
  singular: PropTypes.string.isRequired
}

export default RecordPage
