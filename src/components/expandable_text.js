import React, { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Button } from 'react-bootstrap'

// Text that is cut off after some lines, with a button to show the rest
const ExpandableText = ({ children, lines = 10 }) => {
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const text = useRef(null)

  useEffect(() => {
    const measure = () => {
      if (!expanded && text.current) {
        setOverflows(text.current.scrollHeight > text.current.clientHeight + 1)
      }
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [children, expanded])

  return (
    <div className='expandable-text'>
      <div ref={text} className={expanded ? '' : 'clamped'} style={{ WebkitLineClamp: lines }}>
        {children}
      </div>
      {overflows ? (
        <Button className='p-0' variant='link' size='sm' aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show less' : 'Show more'}
        </Button>
      ) : null}
    </div>
  )
}

ExpandableText.propTypes = {
  children: PropTypes.node,
  lines: PropTypes.number
}

export default ExpandableText
