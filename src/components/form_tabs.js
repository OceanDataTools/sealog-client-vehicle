import React from 'react'
import PropTypes from 'prop-types'
import { Nav } from 'react-bootstrap'

// The tabs at the top of a form. Each has a name and label, and error when something in it needs
// to be corrected.
const FormTabs = ({ tabs, selected, onSelect }) => (
  <Nav variant='tabs' role='tablist' className='record-tabs'>
    {tabs.map(({ name, label, error }) => (
      <Nav.Item key={name} role='presentation'>
        <Nav.Link
          as='button'
          type='button'
          role='tab'
          active={name === selected}
          aria-selected={name === selected}
          onClick={() => onSelect(name)}
        >
          {label}
          {error ? (
            <span className='text-danger' title='Something here needs to be corrected'>
              {' '}
              !
            </span>
          ) : null}
        </Nav.Link>
      </Nav.Item>
    ))}
  </Nav>
)

FormTabs.propTypes = {
  onSelect: PropTypes.func.isRequired,
  selected: PropTypes.string.isRequired,
  tabs: PropTypes.array.isRequired
}

export default FormTabs
