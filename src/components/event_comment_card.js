import React, { Component } from 'react'
import PropTypes from 'prop-types'
import DataCard from './data_card'

class EventCommentCard extends Component {
  render() {
    if (!this.props.event || !this.props.event.event_options) {
      return null
    }

    const event_comment = this.props.event.event_options.find((event_option) => {
      if (event_option.event_option_name === 'event_comment') {
        return event_option
      }
    })

    return event_comment && event_comment.event_option_value.length > 0 ? (
      <DataCard {...this.props} name='event_comment' title='Comment'>
        {event_comment.event_option_value}
      </DataCard>
    ) : null
  }
}

EventCommentCard.propTypes = {
  event: PropTypes.object.isRequired,
  minimizedCards: PropTypes.array,
  onToggle: PropTypes.func,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

export default EventCommentCard
