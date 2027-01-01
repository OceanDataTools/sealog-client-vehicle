import React, { useRef } from 'react'
import PropTypes from 'prop-types'
import { Button, Form } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { counterWidth, dateValues } from '../sequences'
import { _Cruise_, _Lowering_ } from '../vocab'

const COUNTER = /\{n(:\d+)?\}/
const PIECE = /\{[a-z_]+(?::\d+)?\}/g

const { yyyy, yy } = dateValues(new Date())

const PIECES = [
  { label: `${_Cruise_} ID`, piece: '{cruise_id}' },
  { label: `${_Lowering_} ID`, piece: '{lowering_id}' },
  { label: `Year (${yyyy})`, piece: '{yyyy}' },
  { label: `Year (${yy})`, piece: '{yy}' },
  { label: 'Month', piece: '{mm}' },
  { label: 'Day', piece: '{dd}' },
  { label: 'Day of year', piece: '{doy}' },
  { label: 'Counter', piece: '{n:03}' }
]

const WIDTHS = [1, 2, 3, 4, 5, 6]

// The end of the piece that position is inside of, so that adding one doesn't split it
const outsidePiece = (format, position) => {
  const around = [...format.matchAll(PIECE)].find(({ 0: piece, index }) => position > index && position < index + piece.length)
  return around ? around.index + around[0].length : position
}

// A sequence's format, with buttons for the pieces that the server fills in
const SequenceFormat = ({ value, error, onChange, onBlur }) => {
  const input = useRef(null)
  const hasCounter = COUNTER.test(value)
  const width = counterWidth(value) || 1

  const addPiece = (piece) => {
    const { selectionStart, selectionEnd } = input.current
    const start = outsidePiece(value, selectionStart)
    const end = Math.max(start, outsidePiece(value, selectionEnd))
    onChange(value.slice(0, start) + piece + value.slice(end))
    // After the field has the new value
    setTimeout(() => {
      if (input.current) {
        input.current.focus()
        input.current.setSelectionRange(start + piece.length, start + piece.length)
      }
    })
  }

  const setWidth = (digits) => onChange(value.replace(COUNTER, digits > 1 ? `{n:${String(digits).padStart(2, '0')}}` : '{n}'))

  return (
    <React.Fragment>
      <Form.Label htmlFor='sequence-format'>
        Format<span className='text-danger'> *</span>
      </Form.Label>
      <Form.Control
        id='sequence-format'
        ref={input}
        size='sm'
        value={value}
        placeholder='Type fixed text, and add pieces with the buttons'
        autoComplete='off'
        isInvalid={!!error}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      <Form.Control.Feedback type='invalid'>{error}</Form.Control.Feedback>
      <div className='format-pieces'>
        {PIECES.map(({ label, piece }) => (
          <Button
            key={piece}
            size='sm'
            variant='text'
            disabled={hasCounter && COUNTER.test(piece)}
            title={`Add ${piece}`}
            // Keeps the cursor in the field
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => addPiece(piece)}
          >
            <FontAwesomeIcon icon='plus' /> {label}
          </Button>
        ))}
        {hasCounter ? (
          <label className='form-label'>
            Digits
            <Form.Select size='sm' value={width} onChange={(event) => setWidth(Number(event.target.value))}>
              {(WIDTHS.includes(width) ? WIDTHS : [...WIDTHS, width]).map((digits) => (
                <option key={digits} value={digits}>
                  {'1'.padStart(digits, '0')}
                </option>
              ))}
            </Form.Select>
          </label>
        ) : null}
      </div>
    </React.Fragment>
  )
}

SequenceFormat.propTypes = {
  error: PropTypes.string,
  onBlur: PropTypes.func,
  onChange: PropTypes.func.isRequired,
  value: PropTypes.string.isRequired
}

export default SequenceFormat
