import React, { useEffect, useRef, useState } from 'react'
import { connectModal } from 'redux-modal'
import PropTypes from 'prop-types'
import { Button, Modal } from 'react-bootstrap'
import { renderAlert } from './form_elements'
import { errorReason, groupByReason } from '../import_reasons'

const NO_COUNTS = { total: 0, imported: 0, skipped: [], errors: [] }

// Returns the records in a file, or throws an error that says what is wrong with it
export const readRecords = async (file) => {
  let records
  try {
    records = JSON.parse(await file.text())
  } catch (err) {
    throw new Error(`${file.name} isn't a readable JSON file. Nothing was imported.`, { cause: err })
  }
  if (!Array.isArray(records)) {
    throw new Error(`${file.name} doesn't contain a list of records. Nothing was imported.`)
  }
  if (!records.length) {
    throw new Error(`${file.name} is empty: there is nothing to import.`)
  }
  return records
}

// The records that weren't imported, by the reason
const ImportReasons = ({ title, items, className = '' }) =>
  items.length ? (
    <div className='import-reasons'>
      <b className={className}>{title}</b>
      <ul>
        {groupByReason(items).map(({ reason, names }) => (
          <li key={reason}>
            {reason}
            {names.length > 1 ? ` (${names.length})` : ''}:<div className='scroll-list'>{names.join(', ')}</div>
          </li>
        ))}
      </ul>
    </div>
  ) : null

ImportReasons.propTypes = {
  className: PropTypes.string,
  items: PropTypes.array.isRequired,
  title: PropTypes.string.isRequired
}

// Explains an import, lets the user select the file and sends its records one by one. insertItem
// returns { imported: true }, { skipped: reason } or { error: { message } }. nameOf gives the name to
// list a record by.
const ImportFromFileModal = ({ show, title, description, insertItem, nameOf, handleExit, handleHide }) => {
  const [counts, setCounts] = useState(NO_COUNTS)
  const [fileName, setFileName] = useState(null)
  const [status, setStatus] = useState(null)
  const [fileError, setFileError] = useState(null)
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

  const running = status === 'running'
  const done = counts.imported + counts.skipped.length + counts.errors.length

  const handleFile = async (event) => {
    const [file] = event.target.files
    // So that the same file can be selected again
    event.target.value = ''
    if (!file) {
      return
    }

    stopped.current = false
    setCounts(NO_COUNTS)
    setStatus(null)
    setFileError(null)
    setFileName(file.name)

    let records
    try {
      records = await readRecords(file)
    } catch (error) {
      mounted.current && setFileError(error.message)
      return
    }

    setCounts({ ...NO_COUNTS, total: records.length })
    setStatus('running')
    for (const [index, record] of records.entries()) {
      if (stopped.current) {
        break
      }
      const isRecord = !!record && typeof record === 'object' && !Array.isArray(record)
      const name = (isRecord && (nameOf(record) || record.id)) || `Record ${index + 1} in the file`
      let result
      try {
        result = isRecord ? await insertItem(record) : { error: { message: 'Not a record' } }
      } catch (error) {
        console.error('Error when importing a record', error)
        result = { error: { message: 'Some of its fields are not what Sealog expects' } }
      }
      if (!mounted.current) {
        return
      }
      setCounts((previous) => ({
        ...previous,
        imported: previous.imported + (result.imported ? 1 : 0),
        skipped: result.skipped ? [...previous.skipped, { name, reason: result.skipped }] : previous.skipped,
        errors: result.error ? [...previous.errors, { name, reason: errorReason(result.error.message) }] : previous.errors
      }))
    }
    setStatus(stopped.current ? 'stopped' : 'done')
  }

  const handleClose = () => {
    stopped.current = true
    handleExit && handleExit()
    handleHide()
  }

  const statusText = {
    running: `Importing ${fileName}: ${done} of ${counts.total}...`,
    stopped: `Stopped after ${done} of ${counts.total} in ${fileName}.`,
    done: `Finished ${fileName}.`
  }[status]

  return (
    <Modal show={show} onHide={running ? undefined : handleClose} scrollable>
      <Modal.Header closeButton={!running}>
        <Modal.Title>{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>{description}</p>
        <input ref={input} type='file' accept='.json,application/json' hidden onChange={handleFile} />
        <Button size='sm' variant='primary' className='mb-2' disabled={running} onClick={() => input.current.click()}>
          Select File
        </Button>
        {renderAlert(fileError)}
        {status ? (
          <div role='status'>
            {statusText}
            <div>
              Imported: {counts.imported}, skipped: {counts.skipped.length}, errors: {counts.errors.length}
            </div>
          </div>
        ) : null}
        <ImportReasons title='Errors' items={counts.errors} className='text-danger' />
        <ImportReasons title='Skipped' items={counts.skipped} />
      </Modal.Body>
      <Modal.Footer>
        {running ? (
          <Button size='sm' variant='secondary' onClick={() => (stopped.current = true)}>
            Stop
          </Button>
        ) : (
          <Button size='sm' variant='secondary' onClick={handleClose}>
            Close
          </Button>
        )}
      </Modal.Footer>
    </Modal>
  )
}

ImportFromFileModal.propTypes = {
  description: PropTypes.node,
  handleHide: PropTypes.func.isRequired,
  handleExit: PropTypes.func,
  insertItem: PropTypes.func,
  nameOf: PropTypes.func,
  show: PropTypes.bool.isRequired,
  title: PropTypes.string
}

export default connectModal({ name: 'importFromFileModal' })(ImportFromFileModal)
