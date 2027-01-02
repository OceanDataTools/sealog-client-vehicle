import React, { useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Table } from 'react-bootstrap'

// [piece, what it matches, an example, a value the example matches]
const PIECES = [
  ['^', 'The start of the value', '^CTD', 'CTD12'],
  ['$', 'The end of the value', 'CTD$', 'my CTD'],
  ['abc', 'Exactly that text, capitals included', '^CTD$', 'CTD'],
  ['[0-9]', 'One digit', '^[0-9]$', '7'],
  ['[A-Z]', 'One capital letter ([a-z]: one small letter)', '^[A-Z]$', 'K'],
  ['[A-Za-z0-9]', 'One letter or digit', '^[A-Za-z0-9]$', 'x'],
  ['[PGB]', 'One of the characters listed', '^[PGB]1$', 'G1'],
  ['{3}', 'The piece before it, 3 times', '^[0-9]{3}$', '042'],
  ['{1,3}', 'The piece before it, 1 to 3 times', '^[0-9]{1,3}$', '42'],
  ['+', 'The piece before it, once or more', '^[0-9]+$', '12345'],
  ['?', 'The piece before it, or nothing', '^C-?[0-9]$', 'C-1'],
  ['(A|B)', 'Either one: A or B', '^(CTD|XBT)[0-9]$', 'XBT3'],
  ['\\.', 'A full stop. On its own, a full stop matches any character', '^[0-9]\\.[0-9]$', '2.5']
]

// [pattern, what it's for, a value that matches, one that doesn't]
const EXAMPLES = [
  ['^[A-Z]{2}[0-9]{4}$', 'Two capitals and four digits', 'CS2001', 'CS201'],
  ['^FKt[0-9]{6}$', 'FKt and a date as yymmdd', 'FKt230303', 'FKT230303'],
  ['^S[0-9]{4}$', 'S and a number in four digits', 'S0493', 'S493'],
  ['^(CTD|XBT)-[0-9]{3}$', 'One of two prefixes, a dash and three digits', 'XBT-012', 'CTD012'],
  ['^([1-9]|1[0-9]|2[0-4])$', 'A whole number from 1 to 24', '24', '25']
]

// A guide to writing a convention's pattern, closed until it's asked for
const PatternGuide = () => {
  const [open, setOpen] = useState(false)

  return (
    <div className='mb-2'>
      <button type='button' className='btn btn-link btn-sm p-0 text-decoration-none' aria-expanded={open} onClick={() => setOpen(!open)}>
        <FontAwesomeIcon icon={open ? 'chevron-down' : 'chevron-right'} fixedWidth /> How to write a pattern
      </button>
      {open && (
        <div className='small border border-secondary rounded p-2 mt-1'>
          <p className='mb-2'>
            A pattern describes a value from left to right, one piece after another. For example, <code>^S[0-9]{'{4}'}$</code> reads: start,
            the letter S, a digit four times, end.
          </p>
          <Table bordered size='sm' responsive className='mb-2'>
            <thead>
              <tr>
                <th>Piece</th>
                <th>Matches</th>
                <th>Example</th>
                <th>Accepts</th>
              </tr>
            </thead>
            <tbody>
              {PIECES.map(([piece, meaning, example, value]) => (
                <tr key={piece}>
                  <td className='text-nowrap'>
                    <code>{piece}</code>
                  </td>
                  <td>{meaning}</td>
                  <td className='text-nowrap'>
                    <code>{example}</code>
                  </td>
                  <td className='text-nowrap'>{value}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className='mb-1'>Patterns to start from:</p>
          <Table bordered size='sm' responsive className='mb-2'>
            <thead>
              <tr>
                <th>Pattern</th>
                <th>For</th>
                <th>Accepts</th>
                <th>Warns about</th>
              </tr>
            </thead>
            <tbody>
              {EXAMPLES.map(([pattern, use, good, bad]) => (
                <tr key={pattern}>
                  <td className='text-nowrap'>
                    <code>{pattern}</code>
                  </td>
                  <td>{use}</td>
                  <td className='text-nowrap'>{good}</td>
                  <td className='text-nowrap'>{bad}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className='mb-0'>
            Without <code>^</code> and <code>$</code>, a pattern also accepts values with more text around the match. Patterns check the
            shape only: <code>[0-9]{'{6}'}</code> accepts 999999 as a date.
          </p>
        </div>
      )}
    </div>
  )
}

export default PatternGuide
