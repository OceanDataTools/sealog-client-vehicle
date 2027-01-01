import React from 'react'
import PropTypes from 'prop-types'
import { Button } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

// A button in the title bar of a list or form
const RecordAction = ({ icon, label, danger, ...props }) => (
  <Button size='sm' variant='text' className={danger ? 'btn-text-danger record-delete' : ''} {...props}>
    <FontAwesomeIcon icon={icon} fixedWidth /> {label}
  </Button>
)

RecordAction.propTypes = {
  danger: PropTypes.bool,
  icon: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired
}

export default RecordAction
