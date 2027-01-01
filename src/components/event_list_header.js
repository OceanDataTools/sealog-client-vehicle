import React from 'react'
import moment from 'moment'
import PropTypes from 'prop-types'
import { Button } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { filteredLowering } from '../utils'
import { _lowering_ } from '../vocab'

const formatDate = (value) => moment.utc(value).format('YYYY-MM-DD HH:mm:ss')

const FILTERS = [
  { name: 'fulltext', label: 'text' },
  { name: 'author', label: 'author' },
  { name: 'startTS', label: 'from', format: formatDate },
  { name: 'stopTS', label: 'to', format: formatDate },
  { name: 'datasource', label: 'data source' }
]

// The active filters, each with a button to remove it. The times of a lowering are one filter.
export const EventFilterTags = ({ eventFilter, disabled, lowerings, onChangeFilter }) => {
  const lowering = filteredLowering(eventFilter, lowerings)
  const active = FILTERS.filter(({ name }) => eventFilter[name] && !(lowering && ['startTS', 'stopTS'].includes(name)))

  const removeFilter = (name) => {
    const remaining = { ...eventFilter }
    delete remaining[name]
    onChangeFilter(remaining)
  }

  return (
    <span className='event-filter-tags'>
      {lowering ? (
        <span className='event-filter-tag'>
          <span className='event-filter-tag-text'>
            {_lowering_}: <b>{lowering.lowering_id}</b>
          </span>
          <button
            type='button'
            aria-label={`Remove the ${_lowering_} filter`}
            disabled={disabled}
            onClick={() =>
              onChangeFilter(Object.fromEntries(Object.entries(eventFilter).filter(([name]) => !['startTS', 'stopTS'].includes(name))))
            }
          >
            &times;
          </button>
        </span>
      ) : null}
      {active.map(({ name, label, format }) => {
        const value = format ? format(eventFilter[name]) : String(eventFilter[name])
        return (
          <span key={name} className='event-filter-tag' title={`${label}: ${value}`}>
            <span className='event-filter-tag-text'>
              {label}: <b>{value}</b>
            </span>
            <button type='button' aria-label={`Remove the ${label} filter`} disabled={disabled} onClick={() => removeFilter(name)}>
              &times;
            </button>
          </span>
        )
      })}
    </span>
  )
}

EventFilterTags.propTypes = {
  disabled: PropTypes.bool,
  eventFilter: PropTypes.object.isRequired,
  lowerings: PropTypes.array,
  onChangeFilter: PropTypes.func.isRequired
}

export const EventFilterToggle = ({ open, onToggle }) => (
  <Button className='event-filter-toggle' variant='link' aria-expanded={open} onClick={onToggle}>
    <FontAwesomeIcon icon='filter' /> Filter
  </Button>
)

EventFilterToggle.propTypes = {
  open: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired
}

export const isFiltered = (eventFilter) => FILTERS.some(({ name }) => eventFilter[name])

// The title bar of an event list. children are the list's other controls.
const EventListHeader = ({ title, eventFilter, disabled, filterOpen, lowerings, onToggleFilter, onChangeFilter, children }) => (
  <div className='event-list-header'>
    {title || <span>{isFiltered(eventFilter) ? 'Filtered Events' : 'Events'}</span>}
    <EventFilterTags eventFilter={eventFilter} disabled={disabled} lowerings={lowerings} onChangeFilter={onChangeFilter} />
    <span className='event-list-controls'>
      <EventFilterToggle open={filterOpen} onToggle={onToggleFilter} />
      {children}
    </span>
  </div>
)

EventListHeader.propTypes = {
  children: PropTypes.node,
  disabled: PropTypes.bool,
  eventFilter: PropTypes.object.isRequired,
  filterOpen: PropTypes.bool.isRequired,
  lowerings: PropTypes.array,
  onChangeFilter: PropTypes.func.isRequired,
  onToggleFilter: PropTypes.func.isRequired,
  title: PropTypes.node
}

export default EventListHeader
