import React, { Component } from 'react'
import PropTypes from 'prop-types'
import DataCard from './data_card'

class EventOptionsCard extends Component {
  render() {
    if (!this.props.event || !this.props.event.event_options) {
      return null
    }

    const return_event_options = this.props.event.event_options.reduce((filtered, event_option, index) => {
      if (event_option.event_option_name !== 'event_comment') {
        filtered.push(
          <div key={`event_option_${index}`}>
            <span className='data-name'>{event_option.event_option_name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}:</span>{' '}
            <span className='float-end' style={{ wordWrap: 'break-word' }}>
              {event_option.event_option_value}
            </span>
            <br />
          </div>
        )
      }
      return filtered
    }, [])

    return return_event_options.length ? (
      <DataCard {...this.props} name='event_options' title='Event Options'>
        {return_event_options}
      </DataCard>
    ) : null
  }
}

EventOptionsCard.propTypes = {
  event: PropTypes.object.isRequired,
  minimizedCards: PropTypes.array,
  onToggle: PropTypes.func,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

export default EventOptionsCard
