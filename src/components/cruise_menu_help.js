import React, { useState } from 'react'
import PropTypes from 'prop-types'
import { Button, Form, Modal } from 'react-bootstrap'
import { MAIN_SCREEN_HEADER, MAIN_SCREEN_TXT } from '../client_settings'
import { _cruise_, _cruises_, _lowering_, _lowerings_ } from '../vocab'

const HIDE_KEY = 'sealogHideReviewHelp'
const SEEN_KEY = 'sealogReviewHelpSeen'
// Shown again if the installation's text changes
const VERSION = MAIN_SCREEN_TXT || 'default'

const read = (storage, key) => {
  try {
    return window[storage].getItem(key)
  } catch {
    return null
  }
}

const write = (storage, key, value) => {
  try {
    if (value === null) {
      window[storage].removeItem(key)
    } else {
      window[storage].setItem(key, value)
    }
  } catch {
    // Storage is unavailable, the choice lasts until the page is closed
  }
}

const isHidden = () => read('localStorage', HIDE_KEY) === VERSION

// Opens by itself once per browser tab, until someone chooses not to see it again
export const shouldShowHelp = () => !isHidden() && read('sessionStorage', SEEN_KEY) !== VERSION

const DefaultText = () => (
  <ol className='mb-0 ps-3'>
    <li>
      The {_lowerings_} of the current {_cruise_} are at the top, newest first.
    </li>
    <li>
      Open one with <b>Replay</b>, to step through its events with images, map and depth, or with <b>Gallery</b>, to browse all of its
      images.
    </li>
    <li>Click a {_lowering_} to see its details, copy them, or export its events.</li>
    <li>
      For older {_lowerings_}, search or open one of the previous {_cruises_} further down.
    </li>
  </ol>
)

const CruiseMenuHelp = ({ show, onClose }) => {
  const [hide, setHide] = useState(isHidden())

  const handleClose = () => {
    write('localStorage', HIDE_KEY, hide ? VERSION : null)
    write('sessionStorage', SEEN_KEY, VERSION)
    onClose()
  }

  return (
    <Modal show={show} onHide={handleClose}>
      <Modal.Header closeButton>
        <Modal.Title>{MAIN_SCREEN_HEADER}</Modal.Title>
      </Modal.Header>
      <Modal.Body>{MAIN_SCREEN_TXT ? <div className='keep-lines'>{MAIN_SCREEN_TXT}</div> : <DefaultText />}</Modal.Body>
      <Modal.Footer className='justify-content-between'>
        <Form.Check
          type='checkbox'
          id='hide-review-help'
          label="Don't show this again"
          checked={hide}
          onChange={(event) => setHide(event.target.checked)}
        />
        <Button variant='primary' size='sm' onClick={handleClose}>
          Got it
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

CruiseMenuHelp.propTypes = {
  show: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired
}

export default CruiseMenuHelp
