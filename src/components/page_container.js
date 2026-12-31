import React from 'react'
import { Container } from 'react-bootstrap'
import { useRouteMatch } from 'react-router-dom'
import PropTypes from 'prop-types'

// The replay page uses the full width of the window, the other pages are easier to read with a limit
const PageContainer = ({ children }) => {
  const fullWidth = useRouteMatch('/review_replay/:id')

  return (
    <Container fluid style={{ maxWidth: fullWidth ? undefined : '1200px', paddingBottom: '70px' }}>
      {children}
    </Container>
  )
}

PageContainer.propTypes = {
  children: PropTypes.node
}

export default PageContainer
