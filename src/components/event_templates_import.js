import React, { useEffect, useRef, useState } from 'react'
import { connectModal } from 'redux-modal'
import PropTypes from 'prop-types'
import { Button, Form, Modal } from 'react-bootstrap'
import { renderAlert } from './form_elements'
import { readRecords } from './import_from_file_modal'
import { create_event_template, get_template_requirements, update_event_template } from '../api'
import { apiErrorData } from '../utils'
import { errorReason } from '../import_reasons'
import { reviewTemplates, usedVocabularies } from '../template_import'

const GROUPS = [
  { name: 'new', title: 'New', summary: 'new' },
  { name: 'different', title: 'Already here, but different', summary: 'already here, but different', note: 'Select to overwrite' },
  { name: 'identical', title: 'Already here and the same', summary: 'already here and the same' },
  { name: 'blocked', title: "Can't be imported", summary: "can't be imported" }
]

const templateCount = (count) => `${count} template${count === 1 ? '' : 's'}`

const importRow = async ({ action, payload, record, target }) => {
  // Overwriting has to clear a button color that the file doesn't have
  const { event_button_color, ...others } = payload
  const response =
    action === 'overwrite'
      ? await update_event_template(payload, target.id)
      : await create_event_template({
          ...(record.id ? { id: record.id } : {}),
          ...others,
          ...(event_button_color ? { event_button_color } : {})
        })
  return response.success
    ? { done: action === 'overwrite' ? 'Overwritten' : 'Imported' }
    : { error: errorReason(apiErrorData(response.error).message) }
}

// Selects all templates of a group
const SelectAll = ({ rows, title, disabled, onSelect }) => {
  const selected = rows.filter((row) => row.selected).length
  return (
    <Form.Check
      id={`import_all_${title}`}
      label={`Select all ${rows.length}`}
      disabled={disabled}
      checked={selected === rows.length}
      ref={(input) => {
        if (input) {
          input.indeterminate = selected > 0 && selected < rows.length
        }
      }}
      onChange={() => onSelect(selected < rows.length)}
    />
  )
}

SelectAll.propTypes = {
  disabled: PropTypes.bool.isRequired,
  onSelect: PropTypes.func.isRequired,
  rows: PropTypes.array.isRequired,
  title: PropTypes.string.isRequired
}

// Lists the templates of a file with what will happen to them, before anything is imported. unsavedID is
// the template that is open with unsaved changes, if any.
const EventTemplatesImport = ({ show, unsavedID, onImported, handleHide }) => {
  const [fileName, setFileName] = useState(null)
  const [fileError, setFileError] = useState(null)
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState(null)
  const input = useRef(null)
  const stopped = useRef(false)
  const mounted = useRef(true)

  useEffect(
    () => () => {
      mounted.current = false
      stopped.current = true
    },
    []
  )

  const selected = rows.filter((row) => row.selected)
  const overwrites = selected.filter(({ action }) => action === 'overwrite').length
  const imports = selected.length - overwrites
  const finished = rows.filter(({ result }) => result)
  const reviewing = status === 'review'
  const running = status === 'running'

  const changeRows = (matches, changes) => setRows((before) => before.map((row) => (matches(row) ? { ...row, ...changes } : row)))

  const handleFile = async (event) => {
    const [file] = event.target.files
    // So that the same file can be selected again
    event.target.value = ''
    if (!file) {
      return
    }

    setRows([])
    setFileError(null)
    setFileName(file.name)
    setStatus('checking')

    let error = null
    let reviewed = []
    try {
      const records = await readRecords(file)
      const installed = await get_template_requirements(usedVocabularies(records))
      if (installed.error) {
        error = `The file couldn't be compared with the templates here. ${errorReason(apiErrorData(installed.error).message)}. Nothing was imported.`
      } else {
        reviewed = reviewTemplates(records, installed.data).map((row) => ({
          ...row,
          selected: row.group === 'new',
          action: row.target ? 'overwrite' : 'add'
        }))
      }
    } catch (err) {
      error = err.message
    }

    if (mounted.current) {
      setFileError(error)
      setRows(reviewed)
      setStatus(error ? null : 'review')
    }
  }

  const handleImport = async () => {
    stopped.current = false
    setStatus('running')
    for (const row of selected) {
      if (stopped.current) {
        break
      }
      const result = await importRow(row)
      if (!mounted.current) {
        return
      }
      changeRows(({ key }) => key === row.key, { result })
    }
    await onImported()
    mounted.current && setStatus(stopped.current ? 'stopped' : 'done')
  }

  const inGroup = (group) => rows.filter((row) => row.group === group)

  const renderStatus = () => {
    const count = (matches) => finished.filter(({ result }) => matches(result)).length
    const failed = count(({ error }) => error)
    const result = [
      `${count(({ done }) => done === 'Imported')} imported`,
      `${count(({ done }) => done === 'Overwritten')} overwritten`,
      ...(failed ? [`${failed} failed`] : [])
    ].join(', ')

    return {
      checking: `Checking ${fileName}...`,
      review: `${fileName} has ${templateCount(rows.length)}: ${GROUPS.filter(({ name }) => inGroup(name).length)
        .map(({ name, summary }) => `${inGroup(name).length} ${summary}`)
        .join('; ')}. Nothing has been imported yet.`,
      running: `Importing ${Math.min(finished.length + 1, selected.length)} of ${selected.length}...`,
      stopped: `Stopped: ${result}.`,
      done: `Finished: ${result}.`
    }[status]
  }

  const renderDetails = (row) => {
    if (row.result) {
      return row.result.error ? (
        <span className='text-danger'>{row.result.error}</span>
      ) : (
        <span className='text-success'>{row.result.done}</span>
      )
    }
    if (row.group === 'blocked') {
      return row.reasons.map((reason) => <div key={reason}>{reason}</div>)
    }
    if (!reviewing) {
      return <span className='text-muted'>{row.selected ? (running ? 'Waiting' : 'Not imported') : 'Not selected'}</span>
    }
    if (row.group === 'new') {
      return row.value
    }

    return (
      <React.Fragment>
        <div>Differs in: {row.differences.join(', ')}</div>
        {row.target && row.target.event_name !== row.payload.event_name ? <div>Here it is called {row.target.event_name}</div> : null}
        {row.target ? null : <div>Several here have this name, or another one in the file overwrites it. It can only be added.</div>}
        {row.target && row.canAdd ? (
          <Form.Select
            size='sm'
            aria-label={`What to do with ${row.name}`}
            value={row.action}
            onChange={(event) => changeRows(({ key }) => key === row.key, { action: event.target.value, selected: true })}
          >
            <option value='overwrite'>Overwrite the one here</option>
            <option value='add'>Add as a separate template</option>
          </Form.Select>
        ) : null}
        {row.target && row.target.id === unsavedID && row.selected && row.action === 'overwrite' ? (
          <div className='text-warning'>It is open with unsaved changes, which will be lost.</div>
        ) : null}
      </React.Fragment>
    )
  }

  const renderGroup = ({ name, title, note }) => {
    const group = inGroup(name)
    const selectable = name === 'new' || name === 'different'
    if (!group.length) {
      return null
    }

    return (
      <section key={name} className={`import-group import-${name}`}>
        <div className='record-group'>
          <b>{title}</b> {selectable ? null : group.length}
          {selectable ? (
            <SelectAll
              rows={group}
              title={name}
              disabled={!reviewing}
              onSelect={(checked) => changeRows((row) => row.group === name, { selected: checked })}
            />
          ) : null}
          {note && reviewing ? <span className='import-note'>{note}</span> : null}
        </div>
        {name === 'identical' ? (
          <div className='import-names'>{group.map((row) => row.name).join(', ')}</div>
        ) : (
          group.map((row) => (
            <div key={row.key} className='import-row'>
              {selectable ? (
                <Form.Check
                  id={`import_${row.key}`}
                  aria-label={`Import ${row.name}`}
                  disabled={!reviewing}
                  checked={row.selected}
                  onChange={(event) => changeRows(({ key }) => key === row.key, { selected: event.target.checked })}
                />
              ) : (
                <span />
              )}
              <label htmlFor={selectable ? `import_${row.key}` : undefined}>
                <b>{row.name}</b>
                {row.system ? <span className='record-tag text-warning'>system</span> : null}
              </label>
              <div className='import-details'>{renderDetails(row)}</div>
            </div>
          ))
        )}
      </section>
    )
  }

  const actionLabel = [
    imports || !overwrites ? `Import ${imports || ''}`.trim() : '',
    overwrites ? `${imports ? 'overwrite' : 'Overwrite'} ${overwrites}` : ''
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <Modal show={show} onHide={running ? undefined : handleHide} size={rows.length ? 'lg' : undefined} scrollable>
      <Modal.Header closeButton={!running}>
        <Modal.Title>Import Event Templates</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>Select a file downloaded from this page (.json). You can choose what to import after the file has been checked.</p>
        <input ref={input} type='file' accept='.json,application/json' hidden onChange={handleFile} />
        <Button
          size='sm'
          variant={rows.length ? 'text' : 'primary'}
          className='mb-2'
          disabled={running || status === 'checking'}
          onClick={() => input.current.click()}
        >
          {rows.length ? 'Select Another File' : 'Select File'}
        </Button>
        {renderAlert(fileError)}
        {status ? <p role='status'>{renderStatus()}</p> : null}
        {GROUPS.map(renderGroup)}
      </Modal.Body>
      <Modal.Footer>
        {reviewing && overwrites ? <span className='import-warning text-warning'>Overwriting can&apos;t be undone.</span> : null}
        {running ? (
          <Button size='sm' variant='secondary' onClick={() => (stopped.current = true)}>
            Stop
          </Button>
        ) : (
          <Button size='sm' variant='secondary' onClick={handleHide}>
            {reviewing ? 'Cancel' : 'Close'}
          </Button>
        )}
        {reviewing ? (
          <Button size='sm' variant='primary' disabled={!selected.length} onClick={handleImport}>
            {actionLabel}
          </Button>
        ) : null}
      </Modal.Footer>
    </Modal>
  )
}

EventTemplatesImport.propTypes = {
  handleHide: PropTypes.func.isRequired,
  onImported: PropTypes.func.isRequired,
  show: PropTypes.bool.isRequired,
  unsavedID: PropTypes.string
}

export default connectModal({ name: 'importEventTemplates' })(EventTemplatesImport)
