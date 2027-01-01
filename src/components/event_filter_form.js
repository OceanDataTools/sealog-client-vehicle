import React, { Component } from 'react'
import PropTypes from 'prop-types'
import { connect } from 'react-redux'
import { reduxForm, Field, formValueSelector } from 'redux-form'
import moment from 'moment'
import { Button, Form } from 'react-bootstrap'
import { filteredLowering } from '../utils'
import { _Lowering_ } from '../vocab'
import { isValidDate, renderDateTimePicker, renderTextField } from './form_elements'

const timeFormat = 'HH:mm:ss'

const trimList = (value) =>
  value
    ? value
        .split(',')
        .map((item) => item.trim())
        .join(',')
    : value

class EventFilterForm extends Component {
  constructor(props) {
    super(props)

    this.formRef = React.createRef()
    this.clearForm = this.clearForm.bind(this)
  }

  componentDidMount() {
    this.formRef.current.elements.fulltext.focus({ preventScroll: true })
  }

  handleFormSubmit(formProps) {
    const { minDate, maxDate } = this.props
    let { startTS, stopTS } = formProps

    if (startTS && typeof startTS === 'object') {
      startTS = minDate && startTS.isBefore(moment(minDate)) ? minDate : startTS.toISOString()
    }

    if (stopTS && typeof stopTS === 'object') {
      stopTS = maxDate && stopTS.isAfter(moment(maxDate)) ? maxDate : stopTS.toISOString()
    }

    const filter = { ...formProps, startTS, stopTS, fulltext: trimList(formProps.fulltext), author: trimList(formProps.author) }
    this.props.handlePostSubmit(Object.fromEntries(Object.entries(filter).filter(([, value]) => value)))
  }

  // Fills in the lowering's start and stop
  selectLowering(id) {
    const lowering = this.props.lowerings.find((option) => option.id === id)
    this.props.change('startTS', lowering ? lowering.start_ts : '')
    this.props.change('stopTS', lowering ? lowering.stop_ts : '')
  }

  renderLoweringSelect() {
    const { lowerings, startTS, stopTS } = this.props
    const selected = filteredLowering({ startTS, stopTS }, lowerings)

    return (
      <Form.Group controlId='event-filter-lowering'>
        <Form.Label>{_Lowering_}</Form.Label>
        <Form.Select value={selected ? selected.id : ''} onChange={(event) => this.selectLowering(event.target.value)}>
          <option value=''></option>
          {lowerings.map(({ id, lowering_id, start_ts }) => (
            <option key={id} value={id}>
              {lowering_id} ({moment.utc(start_ts).format('YYYY-MM-DD')})
            </option>
          ))}
        </Form.Select>
      </Form.Group>
    )
  }

  clearForm() {
    this.props.reset()
    this.props.handlePostSubmit({})
  }

  render() {
    const { disabled, handleSubmit, submitting, valid } = this.props

    // The fields stay enabled while events load, so that live updates don't interrupt typing
    return (
      <Form
        ref={this.formRef}
        className={`event-filter-form ${this.props.lowerings ? 'with-lowering' : ''}`}
        onSubmit={handleSubmit(this.handleFormSubmit.bind(this))}
      >
        <Field name='fulltext' component={renderTextField} className='' label='Full text' placeholder='i.e. SAMPLE' />
        <Field name='author' component={renderTextField} className='' label='Author' placeholder='i.e. jsmith' />
        {this.props.lowerings ? this.renderLoweringSelect() : null}
        <Field name='startTS' component={renderDateTimePicker} className='' timeFormat={timeFormat} label='Start (UTC)' />
        <Field name='stopTS' component={renderDateTimePicker} className='' timeFormat={timeFormat} label='Stop (UTC)' />
        <div className='event-filter-buttons'>
          <Button variant='text' size='sm' disabled={submitting || disabled} onClick={this.clearForm}>
            Reset
          </Button>
          <Button variant='primary' size='sm' type='submit' disabled={submitting || !valid || disabled}>
            Apply
          </Button>
        </div>
      </Form>
    )
  }
}

EventFilterForm.propTypes = {
  change: PropTypes.func.isRequired,
  disabled: PropTypes.bool.isRequired,
  handlePostSubmit: PropTypes.func.isRequired,
  handleSubmit: PropTypes.func.isRequired,
  lowerings: PropTypes.array,
  maxDate: PropTypes.string,
  minDate: PropTypes.string,
  reset: PropTypes.func.isRequired,
  startTS: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
  stopTS: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
  submitting: PropTypes.bool.isRequired,
  valid: PropTypes.bool.isRequired
}

const validate = (formProps) => {
  const errors = {}

  if (formProps.startTS && !isValidDate(formProps.startTS)) {
    errors.startTS = 'Invalid timestamp'
  }

  if (formProps.stopTS && !isValidDate(formProps.stopTS)) {
    errors.stopTS = 'Invalid timestamp'
  }

  return errors
}

const formValue = formValueSelector('eventFilterForm')

const mapStateToProps = (state) => {
  return {
    startTS: formValue(state, 'startTS'),
    stopTS: formValue(state, 'stopTS')
  }
}

export default connect(mapStateToProps)(
  reduxForm({
    form: 'eventFilterForm',
    enableReinitialize: true,
    validate: validate
  })(EventFilterForm)
)
