import React from 'react'
import PropTypes from 'prop-types'
import { Field } from 'redux-form'
import { Row } from 'react-bootstrap'
import { renderSwitch } from './form_elements'

// A switch for the top of a form, with what it does beside it
const NotedSwitch = ({ name, label, children }) => (
  <Row className='noted-switch'>
    <Field name={name} component={renderSwitch} label={label} className='' xs='auto' sm='auto' md='auto' lg='auto' />
    <div className='col noted-switch-note'>{children}</div>
  </Row>
)

NotedSwitch.propTypes = {
  children: PropTypes.node,
  label: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired
}

export default NotedSwitch
