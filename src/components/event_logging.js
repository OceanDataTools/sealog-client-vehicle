import React, { Component } from 'react'
import { connect } from 'react-redux'
import PropTypes from 'prop-types'
import EventTemplateList from './event_template_list'
import EventHistory from './event_history'
import EventInput from './event_input'
import EventCommentModal from './event_comment_modal'

class EventLogging extends Component {
  render() {
    if (this.props.roles && this.props.roles.some((item) => ['admin', 'cruise_manager', 'event_logger', 'power_logger'].includes(item))) {
      return (
        <div className='event-logging'>
          <EventCommentModal />
          <EventTemplateList />
          <EventInput className='event-input' />
          <EventHistory />
        </div>
      )
    } else if (this.props.roles && this.props.roles.includes('event_watcher')) {
      return (
        <div className='event-logging'>
          <EventCommentModal />
          <EventHistory />
        </div>
      )
    }
    return null
  }
}

EventLogging.propTypes = {
  roles: PropTypes.array
}

const mapStateToProps = (state) => {
  return {
    roles: state.user.profile.roles
  }
}

export default connect(mapStateToProps)(EventLogging)
