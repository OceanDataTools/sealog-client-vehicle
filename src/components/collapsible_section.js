import React, { useState } from 'react'
import { Button, Card } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import PropTypes from 'prop-types'

// A card that can be closed down to its header. summary is shown only while it is
// closed, actions only while it is open. The content isn't rendered while closed, unless
// keepContent is set: then it is only hidden once it has been opened.
const CollapsibleSection = ({ title, summary, actions, className = '', keepContent = false, open, onToggle, children }) => {
  const [opened, setOpened] = useState(open)
  if (open && !opened) {
    setOpened(true)
  }

  return (
    <Card className={`collapsible-section ${open ? 'open' : ''} ${className}`}>
      <Card.Header>
        <Button
          className='section-toggle'
          variant='link'
          size='sm'
          title={`${open ? 'Hide' : 'Show'} ${title.toLowerCase()}`}
          aria-expanded={open}
          onClick={onToggle}
        >
          <FontAwesomeIcon className='section-arrow' icon={open ? 'chevron-down' : 'chevron-right'} fixedWidth /> {title}
          {!open && summary ? <span className='section-summary'>{summary}</span> : null}
        </Button>
        {open ? actions : null}
      </Card.Header>
      {open || (keepContent && opened) ? <div className={`collapsible-section-body ${open ? '' : 'd-none'}`}>{children}</div> : null}
    </Card>
  )
}

CollapsibleSection.propTypes = {
  title: PropTypes.string.isRequired,
  summary: PropTypes.string,
  actions: PropTypes.node,
  className: PropTypes.string,
  keepContent: PropTypes.bool,
  open: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
  children: PropTypes.node
}

export default CollapsibleSection
