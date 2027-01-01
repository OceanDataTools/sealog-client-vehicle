import React, { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Button, Modal } from 'react-bootstrap'
import { renderAlert, renderMessage } from './form_elements'

// Explains an import that the server does in one go, and lets the user select the file. onImport
// returns { error } or { message } to show here, or nothing to close the dialog.
const ImportFileModal = ({ title, accept, children, onImport, onClose }) => {
  const [busy, setBusy] = useState(null)
  const [result, setResult] = useState({})
  const input = useRef(null)
  const mounted = useRef(true)

  useEffect(
    () => () => {
      mounted.current = false
    },
    []
  )

  const handleFile = async (event) => {
    const [file] = event.target.files
    // So that the same file can be selected again
    event.target.value = ''
    if (!file) {
      return
    }

    setResult({})
    setBusy(file.name)
    const outcome = await onImport(file)
    if (!mounted.current) {
      return
    }
    setBusy(null)
    outcome ? setResult(outcome) : onClose()
  }

  return (
    <Modal show onHide={busy ? undefined : onClose}>
      <Modal.Header closeButton={!busy}>
        <Modal.Title>{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {children}
        <input ref={input} type='file' accept={accept} hidden onChange={handleFile} />
        <Button size='sm' variant='primary' className='mb-2' disabled={!!busy} onClick={() => input.current.click()}>
          Select File
        </Button>
        {busy ? <div>Importing {busy}...</div> : null}
        {renderAlert(result.error)}
        {renderMessage(result.message)}
      </Modal.Body>
      <Modal.Footer>
        <Button size='sm' variant='secondary' disabled={!!busy} onClick={onClose}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

ImportFileModal.propTypes = {
  accept: PropTypes.string,
  children: PropTypes.node,
  onClose: PropTypes.func.isRequired,
  onImport: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired
}

export default ImportFileModal
