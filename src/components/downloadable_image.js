import React, { useState } from 'react'
import PropTypes from 'prop-types'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { handle_image_file_download } from '../api'
import { getImageUrl, handleMissingImage } from '../utils'

// An image with a download button in its corner once it has loaded. The button is placed in the
// image's container, which has to be positioned.
const DownloadableImage = ({ filename, alt, className }) => {
  // The image that was loaded last, and its shape
  const [loaded, setLoaded] = useState({})

  // The placeholder of a missing image loads too, but isn't worth downloading
  const handleLoad = ({ target }) => {
    if (!target.dataset.missing) {
      setLoaded({ filename, ratio: target.naturalWidth / target.naturalHeight })
    }
  }

  const handleError = (error) => {
    error.target.dataset.missing = true
    handleMissingImage(error)
  }

  return (
    <React.Fragment>
      <img key={filename} className={className} src={getImageUrl(filename)} alt={alt} onLoad={handleLoad} onError={handleError} />
      {loaded.filename === filename ? (
        <div className='image-download' style={{ '--image-ratio': loaded.ratio }}>
          <button type='button' title='Download image' aria-label='Download image' onClick={() => handle_image_file_download(filename)}>
            <FontAwesomeIcon icon='download' fixedWidth />
          </button>
        </div>
      ) : null}
    </React.Fragment>
  )
}

DownloadableImage.propTypes = {
  alt: PropTypes.string.isRequired,
  className: PropTypes.string,
  filename: PropTypes.string.isRequired
}

export default DownloadableImage
