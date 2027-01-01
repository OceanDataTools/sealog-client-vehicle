import React, { Component } from 'react'
import PropTypes from 'prop-types'
import { getImageUrl, handleMissingImage, imagePairs } from '../utils'
import { Button, Card, Col, Image } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

class ImageryCard extends Component {
  constructor(props) {
    super(props)

    this.state = { validImage: true }
    this.handleMissingImage = this.handleMissingImage.bind(this)
    this.handleOnClick = this.handleOnClick.bind(this)
  }

  componentDidUpdate(prevProps) {
    // Another image may be available even if the last one wasn't
    if (prevProps.filepath !== this.props.filepath) {
      this.setState({ validImage: true })
    }
  }

  handleMissingImage(ev) {
    this.setState({ validImage: false })
    handleMissingImage(ev)
  }

  handleOnClick() {
    if (this.state.validImage) {
      this.props.onClick() || null
    }
  }

  render() {
    return (
      <Col
        className='event-image-col'
        key={this.props.source}
        sm={this.props.sm || 6}
        md={this.props.md || 4}
        lg={this.props.lg || 3}
        xl={this.props.xl || 3}
      >
        <Card className='event-image-data-card' id={`image_${this.props.source}`}>
          <Image fluid onError={this.handleMissingImage} src={this.props.filepath} onClick={this.handleOnClick} />
          <div className='event-image-caption'>
            <span className='text-truncate'>{this.props.source}</span>
            {this.props.onMakePrimary ? (
              <Button
                className='make-primary'
                variant='link'
                title='Make primary'
                aria-label={`Make ${this.props.source} primary`}
                onClick={this.props.onMakePrimary}
              >
                {this.props.small ? <FontAwesomeIcon icon='expand' fixedWidth /> : 'Make primary'}
              </Button>
            ) : null}
          </div>
        </Card>
      </Col>
    )
  }
}

ImageryCard.propTypes = {
  source: PropTypes.string.isRequired,
  filepath: PropTypes.string.isRequired,
  onClick: PropTypes.func,
  onMakePrimary: PropTypes.func,
  small: PropTypes.bool,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

class ImageryCards extends Component {
  render() {
    const { image_data_sources, primaryImages, onMakePrimary } = this.props
    const images = image_data_sources.flatMap(({ data_source, data_array }) =>
      imagePairs(data_array).map((image, index) => ({ ...image, key: `${data_source}_${index}_col` }))
    )

    // The primary image goes first, the others keep their order
    if (onMakePrimary) {
      const primary = primaryImages.find((name) => images.some(({ source }) => source === name))
      const index = images.findIndex(({ source }) => source === primary)
      if (index > 0) {
        images.unshift(...images.splice(index, 1))
      }
    }

    return images.map(({ source, filename, key }, index) => (
      <ImageryCard
        source={source}
        filepath={getImageUrl(filename)}
        onClick={() => this.props.onClick(source, filename)}
        onMakePrimary={onMakePrimary && index > 0 ? () => onMakePrimary(source) : undefined}
        small={images.length > 4}
        key={key}
        sm={this.props.sm}
        md={this.props.md}
        lg={this.props.lg}
        xl={this.props.xl}
      />
    ))
  }
}

ImageryCards.defaultProps = {
  primaryImages: []
}

ImageryCards.propTypes = {
  image_data_sources: PropTypes.array.isRequired,
  onClick: PropTypes.func,
  onMakePrimary: PropTypes.func,
  primaryImages: PropTypes.array,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

export default ImageryCards
