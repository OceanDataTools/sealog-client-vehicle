import React from 'react'
import PropTypes from 'prop-types'
import NotedSwitch from './noted_switch'
import { USE_ACCESS_CONTROL } from '../client_settings'

// Whether a cruise or lowering is hidden, for the top of its form
const HiddenSwitch = ({ name, singular, note }) => (
  <NotedSwitch name={name} label='Hidden'>
    Only admins{USE_ACCESS_CONTROL ? ' and people with permission' : ''} can see a hidden {singular} and its events. {note}
  </NotedSwitch>
)

HiddenSwitch.propTypes = {
  name: PropTypes.string.isRequired,
  note: PropTypes.string,
  singular: PropTypes.string.isRequired
}

export default HiddenSwitch
