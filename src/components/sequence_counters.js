import React, { useState } from 'react'
import PropTypes from 'prop-types'
import moment from 'moment'
import { Button, Form, Table } from 'react-bootstrap'
import ConfirmModal from './confirm_modal'
import { isCurrent } from './record_page'
import { renderAlert, renderMessage } from './form_elements'
import { set_sequence_counter } from '../api'
import { sequenceExample } from '../sequences'
import { apiErrorMessage } from '../utils'
import { _cruise_, _cruises_, _Cruise_, _lowering_, _lowerings_, _Lowering_ } from '../vocab'

const formatDate = (ts) => (ts ? moment.utc(ts).format('YYYY-MM-DD') : '?')

const isNumber = (value) => /^\d+$/.test(String(value).trim())

// A sequence's counters: one per cruise or lowering, as the sequence is numbered (or one for a global
// sequence), with the next number each will issue. Cruises and lowerings run one after another and take
// no events once over, so only the one in progress can be set; past ones are history.
const SequenceCounters = ({ sequence, counters, scopes, current, onReload }) => {
  // Edited next numbers, by scope key
  const [edited, setEdited] = useState({})
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)
  // A number that was issued before: { key, next, last }
  const [confirming, setConfirming] = useState(null)

  const global = sequence.scope === 'global'
  const [name, names, Name] = sequence.scope === 'lowering' ? [_lowering_, _lowerings_, _Lowering_] : [_cruise_, _cruises_, _Cruise_]
  const counterFor = (key) => counters.find((counter) => counter.scope_key === key)

  const save = async (key, next) => {
    const response = await set_sequence_counter(sequence.name, key, next)
    if (response.error) {
      return { error: apiErrorMessage(response.error) }
    }
    await onReload()
    setEdited((previous) => ({ ...previous, [key]: undefined }))
    setMessage(`The next number for ${key || sequence.name} is ${next}.`)
  }

  const handleSet = async (key, value) => {
    setError(null)
    setMessage(null)
    if (!isNumber(value)) {
      setError('The next number must be a whole number, 0 or more')
      return
    }

    // Events may have taken numbers since
    const latest = ((await onReload()) || counters).find((counter) => counter.scope_key === key)
    const next = Number(value)
    if (latest && next <= latest.last) {
      setConfirming({ key, next, last: latest.last })
      return
    }

    const result = await save(key, next)
    result && setError(result.error)
  }

  const renderNext = (key, counter) => {
    const saved = String(counter ? counter.next : sequence.start)
    const value = edited[key] !== undefined ? edited[key] : saved
    const changed = value !== saved
    const ids = sequence.scope === 'global' ? current : { ...current, [`${sequence.scope}_id`]: key }
    const again = changed && isNumber(value) && counter && Number(value) <= counter.last

    return (
      <React.Fragment>
        <div className='d-flex'>
          <Form.Control
            size='sm'
            value={value}
            aria-label={`Next number for ${key || sequence.name}`}
            isInvalid={changed && !isNumber(value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                changed && handleSet(key, value)
              }
            }}
            onChange={(event) => setEdited((previous) => ({ ...previous, [key]: event.target.value }))}
          />
          <Button size='sm' variant='text' className='ms-1' disabled={!changed} onClick={() => handleSet(key, value)}>
            Set
          </Button>
        </div>
        {changed && isNumber(value) ? (
          <Form.Text className={again ? 'text-warning' : ''}>
            {sequenceExample({ format: sequence.format, start: Number(value) }, ids)}
            {again ? ' was issued before' : ''}
          </Form.Text>
        ) : null}
      </React.Fragment>
    )
  }

  const renderLast = (counter) => (counter ? counter.last : <span className='text-muted'>none yet</span>)

  // The one in progress, else the most recent one
  const now = new Date().toISOString()
  const started = scopes.filter(({ start_ts }) => start_ts <= now).sort((a, b) => (a.start_ts < b.start_ts ? 1 : -1))
  const active = started.find(isCurrent)
  const shown = active || started[0]

  // The counters of the others (or of ones this client doesn't know), newest first
  const previous = counters
    .filter(({ scope_key }) => !global && (!shown || scope_key !== shown.key))
    .map((counter) => ({ counter, scope: scopes.find(({ key }) => key === counter.scope_key) }))
    .filter(({ scope }) => !scope || scope.start_ts <= now)
    .sort((a, b) => ((a.scope ? a.scope.start_ts : '') < (b.scope ? b.scope.start_ts : '') ? 1 : -1))

  const renderScope = ({ key, start_ts, stop_ts }) => (
    <React.Fragment>
      {key}{' '}
      <span className='small text-muted'>
        {formatDate(start_ts)} to {formatDate(stop_ts)}
      </span>
    </React.Fragment>
  )

  return (
    <div className='sequence-counters'>
      {confirming ? (
        <ConfirmModal
          title='Issue numbers again?'
          confirmLabel={`Set to ${confirming.next}`}
          onConfirm={() => save(confirming.key, confirming.next)}
          onClose={() => setConfirming(null)}
        >
          The last number issued{confirming.key ? ` for ${confirming.key}` : ''} is {confirming.last}. Starting again at {confirming.next}{' '}
          can give new events the same IDs as events that already have them.
        </ConfirmModal>
      ) : null}
      {!global && !shown ? (
        <p className='mb-2'>No {name} has started yet.</p>
      ) : (
        <Table size='sm' className='mb-2'>
          <thead>
            <tr>
              {global ? null : <th>{active ? `${Name} in progress` : `Most recent ${name}`}</th>}
              <th className='text-end'>Last issued</th>
              <th className='set-next-column'>Next number</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              {global ? null : <td>{renderScope(shown)}</td>}
              <td className='text-end'>{renderLast(counterFor(global ? '' : shown.key))}</td>
              <td>
                {global || active ? (
                  renderNext(global ? '' : shown.key, counterFor(global ? '' : shown.key))
                ) : (
                  <span className='text-muted'>No {name} in progress</span>
                )}
              </td>
            </tr>
          </tbody>
        </Table>
      )}
      {previous.length ? (
        <details className='mb-2'>
          <summary>
            Previous {names} ({previous.length})
          </summary>
          <Table size='sm' striped className='mt-1 mb-0'>
            <tbody>
              {previous.map(({ counter, scope }) => (
                <tr key={counter.scope_key}>
                  <td>{scope ? renderScope(scope) : counter.scope_key}</td>
                  <td className='text-end'>last issued {counter.last}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </details>
      ) : null}
      {renderAlert(error)}
      {renderMessage(message)}
    </div>
  )
}

SequenceCounters.propTypes = {
  counters: PropTypes.array.isRequired,
  current: PropTypes.object.isRequired,
  onReload: PropTypes.func.isRequired,
  scopes: PropTypes.array.isRequired,
  sequence: PropTypes.object.isRequired
}

export default SequenceCounters
