import React, { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Card, FormControl } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import RecordAction from './record_action'

// If any of the texts contains what was searched for
const matches = (texts, search) =>
  texts
    .flat()
    .filter(Boolean)
    .some((text) => String(text).toLowerCase().includes(search))

// The records of a page, of which one is open in the form beside the list. Each column has a label and
// a render function, and the first one is the ID. groups have a title and records. layout is the name
// for the columns' widths in _records.scss.
const RecordList = ({
  title,
  singular,
  layout = '',
  columns,
  groups,
  searchTexts,
  selectedID,
  addButtons,
  notice,
  note,
  onOpen,
  onAdd,
  onImport,
  onSave
}) => {
  const [search, setSearch] = useState('')
  const listRef = useRef(null)

  const wanted = search.trim().toLowerCase()
  const found = groups
    .map((group) => ({ ...group, records: group.records.filter((record) => !wanted || matches(searchTexts(record), wanted)) }))
    .filter(({ records }) => records.length)

  // Shows the open one in a long list
  useEffect(() => {
    const row = listRef.current && listRef.current.querySelector('.record-row.active')
    if (row) {
      const { top, bottom } = row.getBoundingClientRect()
      const list = listRef.current.getBoundingClientRect()
      if (top < list.top || bottom > list.bottom) {
        listRef.current.scrollTop += top - list.top - list.height / 3
      }
    }
  }, [selectedID])

  return (
    <Card className='record-list'>
      <Card.Header>
        <div className='record-header'>
          <span>{title}</span>
          <span className='record-actions'>
            <FormControl
              size='sm'
              type='search'
              placeholder='Search'
              aria-label={`Search ${title}`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {onAdd ? <RecordAction icon='plus' label='Add' onClick={onAdd} /> : null}
            {addButtons}
            {onImport ? <RecordAction icon='file-import' label='Import' onClick={onImport} /> : null}
            <RecordAction
              icon='download'
              label='Download'
              title='Save this list as a file'
              disabled={!found.length}
              onClick={() => onSave(found.flatMap(({ records }) => records))}
            />
          </span>
        </div>
      </Card.Header>
      {notice}
      <div className={`record-rows ${layout}`} ref={listRef}>
        <div className='record-columns'>
          {columns.map(({ label, className }) => (
            <span key={label} className={className}>
              {label}
            </span>
          ))}
        </div>
        {found.map(({ title: groupTitle, info, records }) => (
          <React.Fragment key={groupTitle || 'all'}>
            {groupTitle ? (
              <div className='record-group'>
                <b>{groupTitle}</b> {info}
              </div>
            ) : null}
            {records.map((record) => (
              <button
                key={record.id}
                type='button'
                className={`record-row ${record.id === selectedID ? 'active' : ''} ${record.hidden ? 'hidden-record' : ''} ${
                  record.disabled ? 'disabled-record' : ''
                }`}
                title={record.disabled ? `This ${singular} is disabled` : undefined}
                aria-current={record.id === selectedID}
                onClick={() => onOpen(record)}
              >
                {columns.map(({ label, className, render }, index) => (
                  <span key={label} className={className}>
                    {render(record)}
                    {index === 0 && record.disabled ? <span className='record-tag'>disabled</span> : null}
                    {index === 0 && record.hidden ? (
                      <FontAwesomeIcon icon='eye-slash' fixedWidth title={`This ${singular} is hidden`} />
                    ) : null}
                  </span>
                ))}
              </button>
            ))}
          </React.Fragment>
        ))}
        {found.length ? null : <div className='empty-list'>No {title.toLowerCase()} found</div>}
      </div>
      {note ? <div className='record-note'>{note}</div> : null}
    </Card>
  )
}

RecordList.propTypes = {
  addButtons: PropTypes.node,
  columns: PropTypes.array.isRequired,
  groups: PropTypes.array.isRequired,
  layout: PropTypes.string,
  note: PropTypes.node,
  notice: PropTypes.node,
  onAdd: PropTypes.func,
  onImport: PropTypes.func,
  onOpen: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  searchTexts: PropTypes.func.isRequired,
  selectedID: PropTypes.string,
  singular: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired
}

export default RecordList
