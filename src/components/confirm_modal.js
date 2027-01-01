import React, { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Button, Form, Modal } from 'react-bootstrap'

// Asks before something that can't be undone. onConfirm may return an error, which is shown here.
// With typed, that word has to be typed first.
const ConfirmModal = ({ title, confirmLabel, typed, children, onConfirm, onClose }) => {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [entered, setEntered] = useState('')
  const mounted = useRef(true)

  useEffect(
    () => () => {
      mounted.current = false
    },
    []
  )

  const handleConfirm = async () => {
    setBusy(true)
    setError(null)
    const result = await onConfirm()
    // Confirming can lead to another page
    if (!mounted.current) {
      return
    }
    if (result && result.error) {
      setBusy(false)
      setError(result.error)
    } else {
      onClose()
    }
  }

  return (
    <Modal show onHide={busy ? undefined : onClose}>
      <Modal.Header closeButton={!busy}>
        <Modal.Title>{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error ? <p className='text-danger'>{error}</p> : null}
        {children}
        {typed ? (
          <Form.Group className='mt-2' controlId='confirm-typed'>
            <Form.Label>
              Type <code>{typed}</code> to confirm
            </Form.Label>
            <Form.Control size='sm' autoComplete='off' autoFocus value={entered} onChange={(event) => setEntered(event.target.value)} />
          </Form.Group>
        ) : null}
      </Modal.Body>
      <Modal.Footer>
        <Button size='sm' variant='secondary' disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button size='sm' variant='danger' disabled={busy || (!!typed && entered.trim().toLowerCase() !== typed)} onClick={handleConfirm}>
          {confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

ConfirmModal.propTypes = {
  children: PropTypes.node,
  confirmLabel: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
  typed: PropTypes.string
}

export default ConfirmModal
