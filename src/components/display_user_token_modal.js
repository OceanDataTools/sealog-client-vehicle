import React, { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { Alert, Button, Modal } from 'react-bootstrap'
import { CopyToClipboard } from 'react-copy-to-clipboard'
import { connectModal } from 'redux-modal'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { get_user_token } from '../api'

const DisplayUserTokenModal = ({ show, handleHide, id, username }) => {
  const [token, setToken] = useState(null)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let closed = false
    if (id) {
      get_user_token(id).then((fetched) => {
        if (!closed) {
          setToken(fetched)
          setFailed(!fetched)
        }
      })
    }
    return () => {
      closed = true
    }
  }, [id])

  useEffect(() => {
    if (!copied) {
      return
    }
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  // redux-modal drops the props while the modal animates closed
  if (!id) {
    return null
  }

  return (
    <Modal size='md' show={show} onHide={handleHide}>
      <Modal.Header closeButton>
        <Modal.Title>API token for {username}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Alert variant='warning'>Anyone who has this token can act as {username}. Only use it in scripts you trust.</Alert>
        {failed ? <p className='text-danger'>Could not get the token.</p> : <code className='break-words'>{token || 'Loading...'}</code>}
      </Modal.Body>
      <Modal.Footer>
        <CopyToClipboard text={token || ''} onCopy={(text, success) => setCopied(success)}>
          <Button size='sm' variant='text' disabled={!token}>
            <FontAwesomeIcon icon='clipboard' fixedWidth /> {copied ? 'Copied' : 'Copy'}
          </Button>
        </CopyToClipboard>
        <Button size='sm' variant='secondary' onClick={handleHide}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

DisplayUserTokenModal.propTypes = {
  handleHide: PropTypes.func.isRequired,
  id: PropTypes.string,
  show: PropTypes.bool.isRequired,
  username: PropTypes.string
}

export default connectModal({ name: 'displayUserToken' })(DisplayUserTokenModal)
