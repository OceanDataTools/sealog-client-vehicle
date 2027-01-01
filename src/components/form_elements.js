import React, { useEffect, useRef, useState } from 'react'
import { Alert, Col, Dropdown, Form, OverlayTrigger, Tooltip } from 'react-bootstrap'
import Datetime from 'react-datetime'
import moment from 'moment'
import PropTypes from 'prop-types'
import { updateSyncErrors, updateSyncWarnings } from 'redux-form'

export const dateFormat = 'YYYY-MM-DD'
export const timeFormat = 'HH:mm:ss'

const CALENDAR_HEIGHT = 290
const FOOTER_HEIGHT = 40

// With enableReinitialize, redux-form skips sync validation when it loads
// another record, leaving the previous record's errors and warnings (e.g. the
// empty new form's "Required"). Run validate and warn on the loaded values.
export const revalidateForm = (props, validate, warn) => {
  const { dispatch, form, initialValues } = props
  dispatch(updateSyncErrors(form, validate(initialValues, props)))
  if (warn) {
    dispatch(updateSyncWarnings(form, warn(initialValues, props)))
  }
}

export const renderStaticTextField = ({ input, label, xs = 12, sm = 12, md = 12, lg = 12 }) => {
  const labelComponent = label ? <Form.Label htmlFor={input.name}>{label}</Form.Label> : null

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg}>
      {labelComponent}
      <Form.Control as='output' id={input.name} className='form-static-text'>
        {input.value}
      </Form.Control>
    </Form.Group>
  )
}

export const renderTextField = ({
  input,
  className = 'pb-2',
  label,
  placeholder,
  required,
  meta: { touched, error, warning },
  type = 'text',
  note,
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  const requiredField = required ? <span className='text-danger'> *</span> : ''
  const labelComponent = label ? (
    <Form.Label>
      {label}
      {requiredField}
    </Form.Label>
  ) : null
  input.value = typeof input.value === 'object' ? input.value.join(', ') : input.value

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      {labelComponent}
      <Form.Control type={type} {...input} placeholder={placeholder} isInvalid={touched && (warning || error)} disabled={disabled} />
      <Form.Control.Feedback className={warning ? 'text-warning' : ''} type='invalid'>
        {error}
        {warning}
      </Form.Control.Feedback>
      {note ? <Form.Text>{note}</Form.Text> : null}
    </Form.Group>
  )
}

export const renderTextArea = ({
  input,
  className = 'pb-2',
  label,
  placeholder,
  required,
  meta: { touched, error },
  rows = 4,
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  let requiredField = required ? <span className='text-danger'> *</span> : ''
  input.value = typeof input.value === 'object' ? input.value.join(', ') : input.value

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Label>
        {label}
        {requiredField}
      </Form.Label>
      <Form.Control as='textarea' {...input} placeholder={placeholder} isInvalid={touched && error} disabled={disabled} rows={rows} />
      <Form.Control.Feedback type='invalid'>{error}</Form.Control.Feedback>
    </Form.Group>
  )
}

export const renderSelectField = ({
  input,
  className = 'pb-2',
  label,
  required,
  options,
  addDefaultOption = true,
  meta: { touched, error },
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  let requiredField = required ? <span className='text-danger'> *</span> : ''
  let defaultOption = <option key={`${input.name}.empty`} value=''></option>
  let optionList = options.map((option, index) => {
    return <option key={`${input.name}.${index}`} value={`${option}`}>{`${option}`}</option>
  })

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Label>
        {label}
        {requiredField}
      </Form.Label>
      <Form.Select {...input} isInvalid={touched && error} disabled={disabled}>
        {addDefaultOption ? defaultOption : null}
        {optionList}
      </Form.Select>
      <Form.Control.Feedback type='invalid'>{error}</Form.Control.Feedback>
    </Form.Group>
  )
}

export const renderColorSelectField = ({
  input,
  className = 'pb-2',
  label,
  required,
  options,
  addDefaultOption = true,
  defaultColor,
  meta: { touched, error },
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  const requiredField = required ? <span className='text-danger'> *</span> : ''
  // With a default color, an unset value shows (and picks) that color
  const defaultLabel = defaultColor ? `Default (${defaultColor})` : 'Choose...'

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Label>
        {label}
        {requiredField}
      </Form.Label>
      <Dropdown onSelect={(eventKey) => input.onChange(eventKey || '')}>
        <Dropdown.Toggle
          id={input.name}
          variant={input.value || defaultColor || 'outline-secondary'}
          disabled={disabled}
          className='color-select-toggle'
        >
          {input.value || defaultLabel}
        </Dropdown.Toggle>
        <Dropdown.Menu className='color-select-menu'>
          {addDefaultOption ? (
            <Dropdown.Item eventKey='' active={!input.value} className={defaultColor ? `btn-${defaultColor}` : undefined}>
              {defaultColor ? defaultLabel : <>&nbsp;</>}
            </Dropdown.Item>
          ) : null}
          {options.map((option, index) => (
            <Dropdown.Item key={`${input.name}.${index}`} eventKey={option} active={input.value === option} className={`btn-${option}`}>
              {option}
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown>
      {touched && error ? <div className='field-error'>{error}</div> : null}
    </Form.Group>
  )
}

// Dates loaded from the server are ISO strings, dates picked or fully typed are
// moment objects. Anything else is a date the user is still typing.
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/

const isCompleteDate = (value) => {
  if (typeof value === 'string') {
    return ISO_TIMESTAMP.test(value) && moment.utc(value, moment.ISO_8601, true).isValid()
  }
  return Boolean(value) && moment.utc(value).isValid()
}

// For validating date fields. moment.utc() alone also accepts half-typed dates,
// e.g. "2026-1" becomes January 1st. A field that isn't set yet is valid.
export const isValidDate = (value) => value === undefined || isCompleteDate(value)

const DateTimeInput = ({ input, dateFormat, timeFormat, disabled }) => {
  // Holds the typed text until the form has the new value. Without it the old
  // value is briefly put back, which moves the cursor to the end.
  const [typed, setTyped] = useState(null)
  const [openUp, setOpenUp] = useState(false)
  const wrapper = useRef(null)
  useEffect(() => setTyped(null), [input.value])

  const format = timeFormat ? `${dateFormat} ${timeFormat}` : dateFormat
  const complete = isCompleteDate(input.value)
  const value = complete ? moment.utc(input.value).format(format) : null
  const text = typed ?? value ?? input.value ?? ''

  // Open the calendar above the field when it doesn't fit between the field and the footer
  const handleOpen = () => {
    const { top, bottom } = wrapper.current.getBoundingClientRect()
    const below = window.innerHeight - FOOTER_HEIGHT - bottom
    setOpenUp(below < CALENDAR_HEIGHT && top > below)
  }

  // Accept times typed without seconds or milliseconds
  const handleBlur = () => {
    if (timeFormat && !complete && typeof input.value === 'string') {
      const date = moment.utc(input.value.trim(), ['YYYY-MM-DD HH:mm:ss.SSS', 'YYYY-MM-DD HH:mm:ss', 'YYYY-MM-DD HH:mm'], true)
      if (date.isValid()) {
        input.onChange(date)
      }
    }
  }

  return (
    <div ref={wrapper}>
      <Datetime
        className={`rdtPicker-sealog ${openUp ? 'open-up' : ''}`}
        utc={true}
        value={value}
        onChange={input.onChange}
        onOpen={handleOpen}
        dateFormat={dateFormat}
        timeFormat={timeFormat}
        inputProps={{ disabled, onChange: (event) => setTyped(event.target.value), onBlur: handleBlur }}
        renderInput={(props) => <input {...props} name={input.name} value={text} />}
      />
    </div>
  )
}

DateTimeInput.propTypes = {
  input: PropTypes.object.isRequired,
  dateFormat: PropTypes.string.isRequired,
  timeFormat: PropTypes.oneOfType([PropTypes.string, PropTypes.bool]).isRequired,
  disabled: PropTypes.bool
}

export const renderDatePicker = ({
  input,
  className = 'pb-2',
  label,
  required,
  meta: { error },
  dateFormat = 'YYYY-MM-DD',
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  let requiredField = required ? <span className='text-danger'> *</span> : ''

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Label>
        {label}
        {requiredField}
      </Form.Label>
      <DateTimeInput input={input} dateFormat={dateFormat} timeFormat={false} disabled={disabled} />
      {error ? <div className='field-error w-100 mt-1'>{error}</div> : ''}
    </Form.Group>
  )
}

export const renderDateTimePicker = ({
  input,
  className = 'pb-2',
  label,
  required,
  meta: { error },
  dateFormat = 'YYYY-MM-DD',
  timeFormat = 'HH:mm:ss',
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  let requiredField = required ? <span className='text-danger'> *</span> : ''

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      {label ? (
        <Form.Label>
          {label}
          {requiredField}
        </Form.Label>
      ) : null}
      <DateTimeInput input={input} dateFormat={dateFormat} timeFormat={timeFormat} disabled={disabled} />
      {error ? <div className='field-error w-100 mt-1'>{error}</div> : ''}
    </Form.Group>
  )
}

export const renderCheckboxGroup = ({
  input,
  className = 'pb-2',
  label,
  options,
  required,
  meta: { dirty, error },
  disabled = false,
  inline = false,
  indication = false,
  described = false,
  note,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  const requiredField = required ? <span className='text-danger'> *</span> : ''
  const checkboxList = options.map((option, index) => {
    const tooltip = option.description ? <Tooltip id={`${option.value}_Tooltip`}>{option.description}</Tooltip> : null

    const checkbox = (
      <Form.Check
        label={
          indication && input.value.includes(option.value) ? (
            <span className='text-warning'>{option.value}</span>
          ) : (
            option.label || option.value
          )
        }
        name={`${option.label}[${index}]`}
        key={`${label}.${index}`}
        id={`${label}.${index}`}
        value={option.value}
        checked={input.value.indexOf(option.value) !== -1}
        disabled={disabled}
        inline={inline}
        onChange={(event) => {
          const newValue = [...input.value]
          if (event.target.checked) {
            newValue.push(option.value)
          } else {
            newValue.splice(newValue.indexOf(option.value), 1)
          }
          return input.onChange(newValue)
        }}
      />
    )

    if (described) {
      return (
        <React.Fragment key={`${label}.${index}`}>
          {checkbox}
          <span className='choice-description'>{option.description}</span>
        </React.Fragment>
      )
    }

    return tooltip ? (
      <span key={`${label}.${index}`}>
        <OverlayTrigger placement='right' overlay={tooltip}>
          {checkbox}
        </OverlayTrigger>
      </span>
    ) : (
      <span key={`${label}.${index}`}>{checkbox}</span>
    )
  })

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Label>
        <span>
          {label}
          {requiredField}
        </span>{' '}
        {dirty && error && (
          <span className='field-error'>
            {error}
            <br />
          </span>
        )}
      </Form.Label>
      <br />
      {described ? <div className='described-choices'>{checkboxList}</div> : checkboxList}
      {note ? <Form.Text>{note}</Form.Text> : null}
    </Form.Group>
  )
}

export const renderCheckbox = ({
  input,
  className = 'pb-2',
  label,
  meta: { dirty, error },
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Check
        {...input}
        label={label}
        id={label}
        checked={input.value ? true : false}
        onChange={(e) => input.onChange(e.target.checked)}
        isInvalid={dirty && error}
        disabled={disabled}
        inline
      ></Form.Check>
      <Form.Control.Feedback type='invalid'>{error}</Form.Control.Feedback>
    </Form.Group>
  )
}

export const renderRadioGroup = ({
  label,
  options,
  input,
  className,
  required,
  meta: { dirty, error },
  disabled = false,
  inline = false,
  indication = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  const requiredField = required ? <span className='text-danger'> *</span> : ''
  const radioList = options.map((option, index) => {
    const tooltip = option.description ? <Tooltip id={`${option.value}_Tooltip`}>{option.description}</Tooltip> : null
    const radio = (
      <Form.Check
        label={indication && input.value === option.value ? <span className='text-warning'>{option.value}</span> : option.value}
        name={`${label}`}
        key={`${label}.${index}`}
        id={`${label}.${index}`}
        value={option.value}
        checked={input.value === option.value}
        disabled={disabled}
        type='radio'
        inline={inline}
        onChange={() => {
          return input.onChange(option.value)
        }}
      />
    )

    return tooltip ? (
      <span key={`${label}.${index}`}>
        <OverlayTrigger placement='right' overlay={tooltip}>
          {radio}
        </OverlayTrigger>
      </span>
    ) : (
      <span key={`${label}.${index}`}>{radio}</span>
    )
  })

  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Label>
        <span>
          {label}
          {requiredField}
        </span>{' '}
        {dirty && error && (
          <span className='field-error'>
            {error}
            <br />
          </span>
        )}
      </Form.Label>
      <br />
      {radioList}
    </Form.Group>
  )
}

export const renderSwitch = ({
  input,
  className = 'pb-2',
  label,
  meta: { dirty, error },
  disabled = false,
  xs = 12,
  sm = 12,
  md = 12,
  lg = 12
}) => {
  return (
    <Form.Group as={Col} xs={xs} sm={sm} md={md} lg={lg} className={className}>
      <Form.Switch
        {...input}
        id={input.name}
        checked={input.value ? true : false}
        onChange={(e) => input.onChange(e.target.checked)}
        isInvalid={dirty && error}
        label={label}
        disabled={disabled}
      ></Form.Switch>
      <Form.Control.Feedback type='invalid'>{error}</Form.Control.Feedback>
    </Form.Group>
  )
}

export const renderHidden = ({ input }) => {
  return <input type='hidden' {...input} id={input.name} />
}

export const renderAlert = (message) => {
  if (message) {
    return (
      <Alert variant='danger'>
        <strong>Oops!</strong> {message}
      </Alert>
    )
  }
}

export const renderMessage = (message) => {
  if (message) {
    return (
      <Alert variant='success'>
        <strong>Success!</strong> {message}
      </Alert>
    )
  }
}
