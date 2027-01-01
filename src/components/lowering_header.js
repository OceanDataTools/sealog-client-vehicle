import React from 'react'
import PropTypes from 'prop-types'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { _Cruise_ } from '../vocab'

// The views with their icons, which links to them elsewhere also have
const VIEWS = { Replay: 'history', Gallery: 'images' }

// The top of the pages that show a lowering: which one it is, and its views. children go on the
// right.
const LoweringHeader = ({ cruise, lowering, view, onChangeView, children }) => (
  <div className='lowering-header'>
    <span className='lowering-header-id' title={cruise.cruise_id ? `${_Cruise_}: ${cruise.cruise_id}` : undefined}>
      {lowering.lowering_id || 'Loading...'}
    </span>
    <span className='view-tabs'>
      {Object.entries(VIEWS).map(([name, icon]) => (
        <button
          key={name}
          type='button'
          aria-current={name === view ? 'page' : undefined}
          onClick={() => (name === view ? null : onChangeView())}
        >
          <FontAwesomeIcon icon={icon} fixedWidth /> {name}
        </button>
      ))}
    </span>
    {children ? <span className='lowering-header-info'>{children}</span> : null}
  </div>
)

LoweringHeader.propTypes = {
  children: PropTypes.node,
  cruise: PropTypes.object.isRequired,
  lowering: PropTypes.object.isRequired,
  onChangeView: PropTypes.func.isRequired,
  view: PropTypes.oneOf(Object.keys(VIEWS)).isRequired
}

export default LoweringHeader
