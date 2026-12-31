import React from 'react'
import { Button, Card, Col } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import PropTypes from 'prop-types'

// A card with some of an event's data. With onToggle it can be minimized to its header.
const DataCard = ({ name, title, minimizedCards = [], onToggle, sm = 6, md = 4, lg = 3, xl = 3, children }) => {
  const minimized = !!onToggle && minimizedCards.includes(name)

  return (
    <Col className={`event-data-col ${minimized ? 'align-self-start' : ''}`} sm={sm} md={md} lg={lg} xl={xl}>
      <Card className='event-data-card'>
        <Card.Header className={`event-details ${minimized ? 'border-bottom-0' : ''}`}>
          {onToggle ? (
            <Button className='event-data-card-toggle' variant='link' aria-expanded={!minimized} onClick={() => onToggle(name)}>
              {title}
              <FontAwesomeIcon icon={minimized ? 'chevron-right' : 'chevron-down'} fixedWidth />
            </Button>
          ) : (
            title
          )}
        </Card.Header>
        {minimized ? null : <Card.Body>{children}</Card.Body>}
      </Card>
    </Col>
  )
}

DataCard.propTypes = {
  name: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  minimizedCards: PropTypes.array,
  onToggle: PropTypes.func,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number,
  children: PropTypes.node
}

export default DataCard
