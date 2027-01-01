import { DISABLE_EVENT_LOGGING } from '../client_settings'
import React from 'react'
import { Container } from 'react-bootstrap'
import { useRouteMatch } from 'react-router-dom'
import PropTypes from 'prop-types'

// These pages use the full width of the window, the others are easier to read with a limit. Without event logging the home page is the review page.
const FULL_WIDTH_PATHS = [
  '/review_replay/:id',
  '/review_gallery/:id',
  '/event_management',
  '/cruises',
  '/lowerings',
  '/event_templates',
  '/users',
  '/vocabularies/:code?',
  '/sequences',
  ...(DISABLE_EVENT_LOGGING ? [] : ['/'])
]

const PageContainer = ({ children }) => {
  const fullWidth = useRouteMatch({ path: FULL_WIDTH_PATHS, exact: true })

  return (
    <Container fluid className={`page ${fullWidth ? '' : 'page-narrow'}`}>
      {children}
    </Container>
  )
}

PageContainer.propTypes = {
  children: PropTypes.node
}

export default PageContainer
