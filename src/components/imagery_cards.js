import React, { Component } from 'react'
import PropTypes from 'prop-types'
import { getImageUrl, handleMissingImage, imagePairs } from '../utils'
import { Card, Col, Image } from 'react-bootstrap'

class ImageryCard extends Component {
  constructor(props) {
    super(props)

    this.state = { validImage: true }
    this.handleMissingImage = this.handleMissingImage.bind(this)
    this.handleOnClick = this.handleOnClick.bind(this)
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
        className='px-1 pb-2'
        key={this.props.source}
        sm={this.props.sm || 6}
        md={this.props.md || 4}
        lg={this.props.lg || 3}
        xl={this.props.xl || 3}
      >
        <Card className='event-image-data-card' id={`image_${this.props.source}`}>
          <Image fluid onError={this.handleMissingImage} src={this.props.filepath} onClick={this.handleOnClick} />
          <span className='ps-2'>{this.props.source}</span>
        </Card>
      </Col>
    )
  }
}

ImageryCard.propTypes = {
  source: PropTypes.string.isRequired,
  filepath: PropTypes.string.isRequired,
  onClick: PropTypes.func,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

class ImageryCards extends Component {
  render() {
    let imageryCards = []
    this.props.image_data_sources.forEach((image_data_source) => {
      imagePairs(image_data_source.data_array).forEach(({ source, filename }, index) => {
        imageryCards.push(
          <ImageryCard
            source={source}
            filepath={getImageUrl(filename)}
            onClick={() => this.props.onClick(source, filename)}
            key={`${image_data_source.data_source}_${index}_col`}
            sm={this.props.sm}
            md={this.props.md}
            lg={this.props.lg}
            xl={this.props.xl}
          />
        )
      })
    })

    return imageryCards
  }
}

ImageryCards.propTypes = {
  image_data_sources: PropTypes.array.isRequired,
  onClick: PropTypes.func,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

export default ImageryCards
