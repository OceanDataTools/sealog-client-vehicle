import React, { Component } from 'react'
import PropTypes from 'prop-types'
import { Modal } from 'react-bootstrap'
import { connectModal } from 'redux-modal'
import DownloadableImage from './downloadable_image'

class ImagePreviewModal extends Component {
  constructor(props) {
    super(props)

    this.handleClose = this.handleClose.bind(this)
  }

  handleClose() {
    this.props.handleHide()
  }

  render() {
    const { show, handleHide, name } = this.props

    if (name) {
      return (
        <Modal size='xl' show={show} onHide={handleHide}>
          <Modal.Header closeButton>
            <Modal.Title as='h5'>Image Preview - {this.props.name}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <div className='text-center'>
              <div className='image-preview'>
                <DownloadableImage className='img-fluid' filename={this.props.filepath} alt={name} />
              </div>
            </div>
          </Modal.Body>
        </Modal>
      )
    } else {
      return null
    }
  }
}

ImagePreviewModal.propTypes = {
  name: PropTypes.string,
  filepath: PropTypes.string,
  handleHide: PropTypes.func.isRequired,
  show: PropTypes.bool.isRequired
}

export default connectModal({ name: 'imagePreview' })(ImagePreviewModal)
