import React, { Component } from 'react'
import { compose } from 'redux'
import { connect } from 'react-redux'
import { reduxForm, Field, change, getFormValues, updateSyncWarnings } from 'redux-form'
import { Button, Card, Form, Row } from 'react-bootstrap'
import {
  isValidDate,
  renderAlert,
  renderDateTimePicker,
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
import CopyLoweringToClipboard from './copy_lowering_to_clipboard'
import { authorizationHeader, handle_lowering_file_delete, handle_lowering_file_download, LOWERING_ROUTE } from '../api'
import { API_ROOT_URL } from '../client_settings'
import { _Lowering_, _lowering_ } from '../vocab'
import { renderIdNote, withRecordId } from './with_record_id'
import * as mapDispatchToProps from '../actions'

const timeFormat = 'HH:mm'

class LoweringForm extends Component {
  constructor(props) {
    super(props)

    this.state = {
      filepondPristine: true
    }

    this.handleSetLoweringStatsModal = this.handleSetLoweringStatsModal.bind(this)
  }

  componentDidMount() {
    if (!this.props.lowering.id) {
      const init_start_ts = moment.utc().set('second', 0).set('millisecond', 0)
      const init_stop_ts = init_start_ts.clone().add(1, 'days')

      this.props.dispatch(change('editLowering', 'start_ts', init_start_ts))
      this.props.dispatch(change('editLowering', 'stop_ts', init_stop_ts))
    }
  }

  componentDidUpdate(prevProps) {
    if (prevProps.lowering.id !== this.props.lowering.id) {
      revalidateForm(this.props, validate, warn)
    } else if (prevProps.idCheck !== this.props.idCheck) {
      // redux-form re-runs warn only when values change
      this.props.dispatch(updateSyncWarnings('editLowering', warn(this.props.formValues, this.props)))
    }
  }

  componentWillUnmount() {
    this.props.leaveLoweringForm()
  }

  handleFileDeleteModal(file) {
    this.props.showModal('deleteFile', {
      file: file,
      handleDelete: (file) =>
        handle_lowering_file_delete(file, this.props.lowering.id, () => {
          this.props.initLowering(this.props.lowering.id)
        })
    })
  }

  handleFormSubmit(formProps) {
    formProps.lowering_location = formProps.lowering_location || ''
    formProps.lowering_hidden = formProps.lowering_hidden || false
    formProps.lowering_additional_meta.lowering_description = formProps.lowering_additional_meta.lowering_description || ''

    formProps.lowering_tags = formProps.lowering_tags || []
    if (typeof formProps.lowering_tags === 'string') {
      formProps.lowering_tags = formProps.lowering_tags
        .trim()
        .split(',')
        .map((string) => {
          return string.trim()
        })
        .filter((tag) => {
          return tag !== '' ? tag : null
        })
    }

    formProps.lowering_additional_meta.lowering_files = this.pond.getFiles().map((file) => file.serverId)

    // Only admins can change these, and the server refuses an update that does. The metadata is
    // sent whole, as older servers replace it with what they are sent
    if (!this.props.roles.includes('admin')) {
      delete formProps.lowering_id
      delete formProps.start_ts
      delete formProps.stop_ts
      delete formProps.lowering_hidden
    }

    if (formProps.id) {
      this.props.updateLowering(formProps)
    } else {
      this.props.createLowering(formProps)
    }

    this.pond.removeFiles()
    this.props.handleFormSubmit()
  }

  renderFiles() {
    if (this.props.lowering.lowering_additional_meta && this.props.lowering.lowering_additional_meta.lowering_files) {
      let files = this.props.lowering.lowering_additional_meta.lowering_files.map((file, index) => {
        return (
          <div className='pl-2' key={`file_${index}`}>
            <a className='text-decoration-none' href='#' onClick={() => handle_lowering_file_download(file, this.props.lowering.id)}>
              {file}
            </a>{' '}
            <FontAwesomeIcon onClick={() => this.handleFileDeleteModal(file)} className='text-danger' icon='trash' fixedWidth />
          </div>
        )
      })

      return <div className='mb-2'>{files}</div>
    }

    return null
  }

  handleSetLoweringStatsModal() {
    this.props.showModal('setLoweringStats', { lowering: this.props.lowering, handleLoweringForm: this.handleFormSubmit })
  }

  render() {
    const { handleSubmit, pristine, reset, submitting, valid } = this.props
    const formHeader = (
      <div>
        {this.props.lowering.id ? 'Update' : 'Add'} {_Lowering_}
        <span className='float-end'>{this.props.lowering.id ? <CopyLoweringToClipboard lowering={this.props.lowering} /> : null}</span>
      </div>
    )

    if (
      (this.props.roles && this.props.roles.some((item) => ['admin'].includes(item))) ||
      (this.props.lowering.id && this.props.roles && this.props.roles.some((item) => ['cruise_manager'].includes(item)))
    ) {
      const not_admin = !this.props.roles.includes('admin')
      return (
        <Card className='border-secondary'>
          <Card.Header>{formHeader}</Card.Header>
          <Card.Body>
            <Form onSubmit={handleSubmit(this.handleFormSubmit.bind(this))}>
              <Row>
                <Field
                  name='lowering_id'
                  component={renderTextField}
                  label={`${_Lowering_} ID`}
                  placeholder={this.props.idCheck.placeholder || 'i.e. ROV-0042'}
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='lowering_location'
                  component={renderTextField}
                  label={`${_Lowering_} Location`}
                  placeholder='i.e. Kelvin Seamount'
                  sm={6}
                  lg={6}
                />
              </Row>
              {renderIdNote(this.props.idCheck)}
              <Row>
                <Field
                  name='lowering_additional_meta.lowering_description'
                  component={renderTextArea}
                  label={`${_Lowering_} Description`}
                  placeholder={`i.e. A brief description of the ${_Lowering_}`}
                  rows={8}
                />
              </Row>
              <Row>
                <Field
                  name='start_ts'
                  component={renderDateTimePicker}
                  label='Start Date/Time (UTC)'
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='stop_ts'
                  component={renderDateTimePicker}
                  label='Stop Date/Time (UTC)'
                  required={true}
                  disabled={not_admin}
                  sm={6}
                  lg={6}
                />
              </Row>
              <Row>
                <Field
                  name='lowering_tags'
                  component={renderTextArea}
                  label={`${_Lowering_} Tags, comma delimited`}
                  placeholder='i.e. coral,chemistry,engineering'
                  rows={2}
                />
              </Row>
              <Form.Label>{_Lowering_} Files</Form.Label>
              {this.renderFiles()}
              <FilePond
                ref={(ref) => (this.pond = ref)}
                allowMultiple={true}
                maxFiles={5}
                server={{
                  url: API_ROOT_URL,
                  process: {
                    url: LOWERING_ROUTE + '/filepond/process/' + this.props.lowering.id,
                    ...authorizationHeader()
                  },
                  revert: {
                    url: LOWERING_ROUTE + '/filepond/revert',
                    ...authorizationHeader()
                  }
                }}
                onupdatefiles={() => {
                  this.setState({ filepondPristine: false })
                  this.props.dispatch(change('editLowering', 'lowering_additional_meta.lowering_files', true))
                }}
                disabled={this.props.lowering.id ? false : true}
              ></FilePond>
              {renderAlert(this.props.errorMessage)}
              {renderMessage(this.props.message)}
              <div className='mt-4'>
                {this.props.lowering.id && !not_admin ? (
                  <Button variant='outline-warning' size='sm' onClick={this.handleSetLoweringStatsModal}>
                    Milestones
                  </Button>
                ) : null}
                <Button
                  className='float-end'
                  variant='outline-primary'
                  size='sm'
                  type='submit'
                  disabled={(submitting || !valid || pristine) && this.state.filepondPristine}
                >
                  {this.props.lowering.id ? 'Update' : 'Add'}
                </Button>
                <Button className='me-1 float-end' variant='outline-secondary' size='sm' disabled={pristine || submitting} onClick={reset}>
                  Reset Values
                </Button>
              </div>
            </Form>
          </Card.Body>
        </Card>
      )
    } else {
      return (
        <Card>
          <Card.Header>{`Please select a ${_lowering_} to edit.`}</Card.Header>
        </Card>
      )
    }
  }
}

LoweringForm.propTypes = {
  createLowering: PropTypes.func.isRequired,
  lowering: PropTypes.object.isRequired,
  lowerings: PropTypes.array,
  dispatch: PropTypes.func.isRequired,
  errorMessage: PropTypes.string.isRequired,
  formValues: PropTypes.object.isRequired,
  handleFormSubmit: PropTypes.func.isRequired,
  handleSubmit: PropTypes.func.isRequired,
  idCheck: PropTypes.object.isRequired,
  initLowering: PropTypes.func.isRequired,
  leaveLoweringForm: PropTypes.func.isRequired,
  message: PropTypes.string.isRequired,
  pristine: PropTypes.bool.isRequired,
  reset: PropTypes.func.isRequired,
  roles: PropTypes.array,
  showModal: PropTypes.func.isRequired,
  submitting: PropTypes.bool.isRequired,
  updateLowering: PropTypes.func.isRequired,
  valid: PropTypes.bool.isRequired
}

const validate = (formProps) => {
  const errors = {}

  if (!formProps.lowering_id) {
    errors.lowering_id = 'Required'
  } else if (formProps.lowering_id.length > 15) {
    errors.lowering_id = 'Must be 15 characters or less'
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
    if (moment(formProps.stop_ts, dateFormat + ' ' + timeFormat).isBefore(moment(formProps.start_ts, dateFormat + ' ' + timeFormat))) {
      errors.stop_ts = 'Stop date must be later than start data'
    }
  }

  return errors
}

const warn = (formProps, props) => {
  const warnings = {}

  if (
    formProps.lowering_id &&
    (props.lowerings || []).some((other) => other.lowering_id === formProps.lowering_id && other.id !== props.lowering.id)
  ) {
    warnings.lowering_id = `A ${_lowering_} with this ID already exists`
  } else if (props.idCheck.warn(formProps.lowering_id)) {
    warnings.lowering_id = props.idCheck.warn(formProps.lowering_id)
  }

  return warnings
}

const mapStateToProps = (state) => {
  let initialValues = {
    ...{ lowering_additional_meta: {} },
    ...state.lowering.lowering
  }

  return {
    errorMessage: state.lowering.lowering_error,
    message: state.lowering.lowering_message,
    initialValues,
    formValues: getFormValues('editLowering')(state) || initialValues,
    lowering: state.lowering.lowering,
    lowerings: state.lowering.lowerings,
    roles: state.user.profile.roles
  }
}

export default compose(
  (Form) => withRecordId(Form, { form: 'editLowering', name: 'lowering_id', record: (state) => state.lowering.lowering }),
  connect(mapStateToProps, mapDispatchToProps),
  reduxForm({
    form: 'editLowering',
    enableReinitialize: true,
    validate: validate,
    warn: warn
  })
)(LoweringForm)
