import React, { Component } from 'react'
import { compose } from 'redux'
import { connect } from 'react-redux'
import { reduxForm, Field, change, getFormValues, updateSyncWarnings } from 'redux-form'
import { Button, Card, Form, Row } from 'react-bootstrap'
import {
  isValidDate,
  renderAlert,
  renderDatePicker,
  renderMessage,
  renderTextField,
  renderTextArea,
  dateFormat,
  revalidateForm
} from './form_elements'
import moment from 'moment'
import PropTypes from 'prop-types'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { FilePond } from 'react-filepond'
import CopyCruiseToClipboard from './copy_cruise_to_clipboard'
import { authorizationHeader, handle_cruise_file_delete, handle_cruise_file_download, CRUISE_ROUTE } from '../api'
import { API_ROOT_URL, DEFAULT_VESSEL } from '../client_settings'
import { _Cruise_, _cruise_, _cruises_ } from '../vocab'
import { renderIdNote, withRecordId } from './with_record_id'
import * as mapDispatchToProps from '../actions'

class CruiseForm extends Component {
  constructor(props) {
    super(props)

    this.state = {
      filepondPristine: true
    }
  }

  componentDidMount() {
    if (!this.props.cruise.id) {
      const init_start_ts = moment.utc().set('hour', 0).set('minute', 0).set('second', 0).set('millisecond', 0)

      this.props.dispatch(change('editCruise', 'start_ts', init_start_ts))
    }
  }

  componentDidUpdate(prevProps) {
    if (prevProps.cruise.id !== this.props.cruise.id) {
      revalidateForm(this.props, validate, warn)
    } else if (prevProps.idCheck !== this.props.idCheck) {
      // redux-form re-runs warn only when values change
      this.props.dispatch(updateSyncWarnings('editCruise', warn(this.props.formValues, this.props)))
    }
  }

  componentWillUnmount() {
    this.props.leaveCruiseForm()
  }

  handleFileDeleteModal(file) {
    this.props.showModal('deleteFile', {
      file: file,
      handleDelete: (file) =>
        handle_cruise_file_delete(file, this.props.cruise.id, () => {
          this.props.initCruise(this.props.cruise.id)
        })
    })
  }

  handleFormSubmit(formProps) {
    formProps.cruise_additional_meta.cruise_name = formProps.cruise_additional_meta.cruise_name || ''
    formProps.cruise_location = formProps.cruise_location || ''
    formProps.cruise_hidden = formProps.cruise_hidden || false
    formProps.cruise_additional_meta.cruise_description = formProps.cruise_additional_meta.cruise_description || ''

    formProps.cruise_tags = formProps.cruise_tags || []
    if (typeof formProps.cruise_tags === 'string') {
      formProps.cruise_tags = formProps.cruise_tags
        .trim()
        .split(',')
        .map((string) => {
          return string.trim()
        })
        .filter((tag) => {
          return tag !== '' ? tag : null
        })
    }

    const end_of_stop_ts = moment.utc(formProps.stop_ts)
    end_of_stop_ts.set({
      hour: 23,
      minute: 59,
      second: 59
    })
    formProps.stop_ts = end_of_stop_ts.toISOString()

    formProps.cruise_additional_meta.cruise_participants = formProps.cruise_additional_meta.cruise_participants || []
    if (typeof formProps.cruise_additional_meta.cruise_participants === 'string') {
      formProps.cruise_additional_meta.cruise_participants = formProps.cruise_additional_meta.cruise_participants
        .trim()
        .split(',')
        .map((string) => {
          return string.trim()
        })
        .filter((string) => {
          return string !== '' ? string : null
        })
    }

    formProps.cruise_additional_meta.cruise_files = this.pond.getFiles().map((file) => file.serverId)

    // Only admins can change these, and the server refuses an update that does. The metadata is
    // sent whole, as older servers replace it with what they are sent
    if (!this.props.roles.includes('admin')) {
      delete formProps.cruise_id
      delete formProps.start_ts
      delete formProps.stop_ts
      delete formProps.cruise_hidden
    }

    if (formProps.id) {
      this.props.updateCruise(formProps)
    } else {
      this.props.createCruise(formProps)
    }

    this.pond.removeFiles()
    this.props.handleFormSubmit()
  }

  renderFiles() {
    if (this.props.cruise.cruise_additional_meta && this.props.cruise.cruise_additional_meta.cruise_files) {
      let files = this.props.cruise.cruise_additional_meta.cruise_files.map((file, index) => {
        return (
          <div className='ps-2' key={`file_${index}`}>
            <a className='text-decoration-none' href='#' onClick={() => handle_cruise_file_download(file, this.props.cruise.id)}>
              {file}
            </a>{' '}
            <FontAwesomeIcon
              onClick={() => this.handleFileDeleteModal(file)}
              className='text-danger'
              icon='trash'
              fixedWidth
              role='button'
            />
          </div>
        )
      })

      return <div className='mb-2'>{files}</div>
    }

    return null
  }

  render() {
    const { handleSubmit, pristine, reset, submitting, valid } = this.props
    const formHeader = (
      <div>
        {this.props.cruise.id ? 'Update' : 'Add'} {_Cruise_}
        <span className='float-end'>{this.props.cruise.id ? <CopyCruiseToClipboard cruise={this.props.cruise} /> : null}</span>
      </div>
    )

    if (
      (this.props.roles && this.props.roles.some((item) => ['admin'].includes(item))) ||
      (this.props.cruise.id && this.props.roles && this.props.roles.some((item) => ['cruise_manager'].includes(item)))
    ) {
      const not_admin = !this.props.roles.includes('admin')
      return (
        <Card className='border-secondary'>
          <Card.Header>{formHeader}</Card.Header>
          <Card.Body className='cruise_form'>
            <Form onSubmit={handleSubmit(this.handleFormSubmit.bind(this))}>
              <Row>
                <Field
                  name='cruise_id'
                  component={renderTextField}
                  label={`${_Cruise_} ID`}
                  placeholder={this.props.idCheck.placeholder || 'i.e. CS2001'}
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='cruise_additional_meta.cruise_name'
                  component={renderTextField}
                  label={`${_Cruise_} Name`}
                  placeholder='i.e. Lost City 2018'
                  sm={6}
                  lg={6}
                />
                <Field
                  name='cruise_additional_meta.cruise_vessel'
                  component={renderTextField}
                  label='Vessel Name'
                  placeholder='i.e. R/V Discovery'
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='cruise_additional_meta.cruise_pi'
                  component={renderTextField}
                  label='Primary Investigator'
                  placeholder='i.e. Dr. Susan Lang'
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='cruise_location'
                  component={renderTextField}
                  label={`${_Cruise_} Location`}
                  placeholder='i.e. Lost City, Mid Atlantic Ridge'
                />
              </Row>
              {renderIdNote(this.props.idCheck)}
              <Row>
                <Field
                  name='cruise_additional_meta.cruise_description'
                  component={renderTextArea}
                  label={`${_Cruise_} Description`}
                  placeholder={`i.e. A brief description of the ${_cruise_}`}
                  rows={8}
                />
              </Row>
              <Row>
                <Field
                  name='start_ts'
                  component={renderDatePicker}
                  label='Start Date (UTC)'
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='stop_ts'
                  component={renderDatePicker}
                  label='Stop Date (UTC)'
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
              </Row>
              <Row>
                <Field
                  name='cruise_additional_meta.cruise_departure_location'
                  component={renderTextField}
                  label='Departure Port'
                  placeholder='i.e. Norfolk, VA'
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='cruise_additional_meta.cruise_arrival_location'
                  component={renderTextField}
                  label='Arrival Port'
                  placeholder="i.e. St. George's, Bermuda"
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
              </Row>
              <Row>
                <Field
                  name='cruise_additional_meta.cruise_participants'
                  component={renderTextArea}
                  label={`${_Cruise_} Participants, comma delimited`}
                  placeholder='i.e. Dave Butterfield,Sharon Walker'
                  rows={2}
                />
                <Field
                  name='cruise_tags'
                  component={renderTextArea}
                  label={`${_Cruise_} Tags, comma delimited`}
                  placeholder='i.e. coral,chemistry,engineering'
                  rows={2}
                />
              </Row>
              <Row>
                <Form.Label>{_Cruise_} Files</Form.Label>
                {this.renderFiles()}
                <FilePond
                  ref={(ref) => (this.pond = ref)}
                  allowMultiple={true}
                  maxFiles={5}
                  server={{
                    url: API_ROOT_URL,
                    process: {
                      url: CRUISE_ROUTE + '/filepond/process/' + this.props.cruise.id,
                      ...authorizationHeader()
                    },
                    revert: {
                      url: CRUISE_ROUTE + '/filepond/revert',
                      ...authorizationHeader()
                    }
                  }}
                  onupdatefiles={() => {
                    this.setState({ filepondPristine: false })
                    this.props.dispatch(change('editCruise', 'cruise_additional_meta.cruise_files', true))
                  }}
                  disabled={this.props.cruise.id ? false : true}
                />
              </Row>
              {renderAlert(this.props.errorMessage)}
              {renderMessage(this.props.message)}
              <div className='float-end mt-2'>
                <Button className='me-2' variant='outline-secondary' size='sm' disabled={pristine || submitting} onClick={reset}>
                  Reset Values
                </Button>
                <Button
                  variant='outline-primary'
                  size='sm'
                  type='submit'
                  disabled={(submitting || !valid || pristine) && this.state.filepondPristine}
                >
                  {this.props.cruise.id ? 'Update' : 'Add'}
                </Button>
              </div>
            </Form>
          </Card.Body>
        </Card>
      )
    } else {
      return (
        <Card>
          <Card.Header>Update {_Cruise_}</Card.Header>
          <Card.Body className='cruise_form'>{`Sorry... there are no currently active ${_cruises_} for you to edit.`}</Card.Body>
        </Card>
      )
    }
  }
}

CruiseForm.propTypes = {
  createCruise: PropTypes.func.isRequired,
  cruise: PropTypes.object.isRequired,
  cruises: PropTypes.array,
  dispatch: PropTypes.func.isRequired,
  errorMessage: PropTypes.string.isRequired,
  formValues: PropTypes.object.isRequired,
  handleFormSubmit: PropTypes.func.isRequired,
  handleSubmit: PropTypes.func.isRequired,
  idCheck: PropTypes.object.isRequired,
  initCruise: PropTypes.func.isRequired,
  leaveCruiseForm: PropTypes.func.isRequired,
  message: PropTypes.string.isRequired,
  pristine: PropTypes.bool.isRequired,
  reset: PropTypes.func.isRequired,
  roles: PropTypes.array,
  showModal: PropTypes.func.isRequired,
  submitting: PropTypes.bool.isRequired,
  updateCruise: PropTypes.func.isRequired,
  valid: PropTypes.bool.isRequired
}

const validate = (formProps) => {
  const errors = { cruise_additional_meta: {} }

  if (!formProps.cruise_id) {
    errors.cruise_id = 'Required'
  } else if (formProps.cruise_id.length > 15) {
    errors.cruise_id = 'Must be 15 characters or less'
  }

  if (!formProps.cruise_additional_meta.cruise_vessel) {
    errors.cruise_additional_meta.cruise_vessel = 'Required'
  }

  if (!formProps.cruise_additional_meta.cruise_pi) {
    errors.cruise_additional_meta.cruise_pi = 'Required'
  }

  if (formProps.start_ts === '') {
    errors.start_ts = 'Required'
  } else if (!isValidDate(formProps.start_ts)) {
    errors.start_ts = 'Invalid timestamp'
  }

  if (formProps.stop_ts === '') {
    errors.stop_ts = 'Required'
  } else if (!isValidDate(formProps.stop_ts)) {
    errors.stop_ts = 'Invalid timestamp'
  }

  if (formProps.start_ts !== '' && formProps.stop_ts !== '') {
    if (moment(formProps.stop_ts, dateFormat).isBefore(moment(formProps.start_ts, dateFormat))) {
      errors.stop_ts = 'Stop date must be later than start data'
    }
  }

  if (!formProps.cruise_additional_meta.cruise_departure_location) {
    errors.cruise_additional_meta.cruise_departure_location = 'Required'
  }

  if (!formProps.cruise_additional_meta.cruise_arrival_location) {
    errors.cruise_additional_meta.cruise_arrival_location = 'Required'
  }

  return errors
}

const warn = (formProps, props) => {
  const warnings = {}

  if (
    formProps.cruise_id &&
    (props.cruises || []).some((other) => other.cruise_id === formProps.cruise_id && other.id !== props.cruise.id)
  ) {
    warnings.cruise_id = `A ${_cruise_} with this ID already exists`
  } else if (props.idCheck.warn(formProps.cruise_id)) {
    warnings.cruise_id = props.idCheck.warn(formProps.cruise_id)
  }

  return warnings
}

const mapStateToProps = (state) => {
  let initialValues = {
    ...{ cruise_additional_meta: { cruise_vessel: DEFAULT_VESSEL } },
    ...state.cruise.cruise
  }

  return {
    errorMessage: state.cruise.cruise_error,
    message: state.cruise.cruise_message,
    initialValues: initialValues,
    formValues: getFormValues('editCruise')(state) || initialValues,
    cruise: state.cruise.cruise,
    cruises: state.cruise.cruises,
    roles: state.user.profile.roles
  }
}

export default compose(
  (Form) => withRecordId(Form, { form: 'editCruise', name: 'cruise_id', record: (state) => state.cruise.cruise }),
  connect(mapStateToProps, mapDispatchToProps),
  reduxForm({
    form: 'editCruise',
    enableReinitialize: true,
    validate: validate,
    warn: warn
  })
)(CruiseForm)
