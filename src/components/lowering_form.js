import React, { Component } from 'react'
import { compose } from 'redux'
import { connect } from 'react-redux'
import { reduxForm, Field, change, formValueSelector, getFormSyncErrors } from 'redux-form'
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
import { authorizationHeader, handle_lowering_file_delete, handle_lowering_file_download, LOWERING_ROUTE } from '../api'
import { API_ROOT_URL, LOWERING_ID_PLACEHOLDER, LOWERING_ID_REGEX } from '../client_settings'
import { _Lowering_, _lowering_ } from '../vocab'
import HiddenSwitch from './hidden_switch'
import FormTabs from './form_tabs'
import LoweringMilestones, { fromFormValues, toFormValues, validateMilestones, TIME_FIELDS } from './lowering_milestones'
import * as mapDispatchToProps from '../actions'

const timeFormat = 'HH:mm'

class LoweringForm extends Component {
  constructor(props) {
    super(props)

    this.state = {
      filepondPristine: true,
      tab: 'details'
    }

    this.changeValue = this.changeValue.bind(this)
    this.bodyRef = React.createRef()
  }

  componentDidMount() {
    if (!this.props.lowering.id) {
      this.initDates()
    }
  }

  componentDidUpdate(prevProps) {
    if (prevProps.lowering.id !== this.props.lowering.id) {
      // Files that were added for the last one don't belong to this one
      this.pond?.removeFiles()
      this.setState({ filepondPristine: true })
      if (this.props.lowering.id) {
        revalidateForm(this.props, validate, warn)
      } else {
        this.initDates()
      }
    }
  }

  // Of a new lowering
  initDates() {
    const init_start_ts = moment.utc().set('second', 0).set('millisecond', 0)
    const init_stop_ts = init_start_ts.clone().add(1, 'days')

    this.props.dispatch(change('editLowering', 'start_ts', init_start_ts))
    this.props.dispatch(change('editLowering', 'stop_ts', init_stop_ts))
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

  changeValue(name, value) {
    this.props.dispatch(change('editLowering', name, value))
  }

  handleTabSelect(tab) {
    this.setState({ tab })
    this.bodyRef.current.scrollTop = 0
  }

  handleFormSubmit(values) {
    const formProps = fromFormValues(values)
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
    this.setState({ filepondPristine: true })
  }

  renderFiles() {
    if (this.props.lowering.lowering_additional_meta && this.props.lowering.lowering_additional_meta.lowering_files) {
      let files = this.props.lowering.lowering_additional_meta.lowering_files.map((file, index) => {
        return (
          <div key={`file_${index}`}>
            <a className='' href='#' onClick={() => handle_lowering_file_download(file, this.props.lowering.id)}>
              {file}
            </a>{' '}
            <FontAwesomeIcon onClick={() => this.handleFileDeleteModal(file)} className='text-danger' icon='trash' fixedWidth />
          </div>
        )
      })

      return <div className='record-files'>{files}</div>
    }

    return null
  }

  render() {
    const { handleSubmit, pristine, reset, submitting, valid } = this.props
    const formHeader = (
      <div className='record-header'>
        {this.props.lowering.id ? (
          <span>
            {_Lowering_} <span className='text-warning'>{this.props.lowering.lowering_id}</span>
          </span>
        ) : (
          <span>Add {_Lowering_}</span>
        )}
        {this.props.actions}
      </div>
    )

    if (
      (this.props.roles && this.props.roles.some((item) => ['admin'].includes(item))) ||
      (this.props.lowering.id && this.props.roles && this.props.roles.some((item) => ['cruise_manager'].includes(item)))
    ) {
      const not_admin = !this.props.roles.includes('admin')
      // Only admins can change the milestones, and a new lowering has none yet
      const has_tabs = !not_admin && !!this.props.lowering.id
      const show_milestones = has_tabs && this.state.tab === 'milestones'
      return (
        <Card>
          <Card.Header>{formHeader}</Card.Header>
          <Form className='record-form-fields' onSubmit={handleSubmit(this.handleFormSubmit.bind(this))}>
            {has_tabs ? (
              <FormTabs
                tabs={[
                  { name: 'details', label: 'Details', error: this.props.tabErrors.details },
                  { name: 'milestones', label: 'Milestones', error: this.props.tabErrors.milestones }
                ]}
                selected={this.state.tab}
                onSelect={(tab) => this.handleTabSelect(tab)}
              />
            ) : null}
            <Card.Body ref={this.bodyRef}>
              {has_tabs ? (
                <LoweringMilestones
                  box={this.props.box}
                  change={this.changeValue}
                  lowering={this.props.lowering}
                  times={this.props.times}
                  visible={show_milestones}
                />
              ) : null}
              <div className={show_milestones ? 'd-none' : ''}>
                {not_admin ? null : <HiddenSwitch name='lowering_hidden' singular={_lowering_} />}
                <Row>
                  <Field
                    name='lowering_id'
                    component={renderTextField}
                    label={`${_Lowering_} ID`}
                    placeholder={LOWERING_ID_PLACEHOLDER ? LOWERING_ID_PLACEHOLDER : 'i.e. ROV-0042'}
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
                  onupdatefiles={(files) => {
                    if (files.length) {
                      this.setState({ filepondPristine: false })
                      this.props.dispatch(change('editLowering', 'lowering_additional_meta.lowering_files', true))
                    }
                  }}
                  disabled={this.props.lowering.id ? false : true}
                ></FilePond>
              </div>
            </Card.Body>
            <Card.Footer>
              {renderAlert(this.props.errorMessage)}
              {renderMessage(this.props.message)}
              <div className='record-form-buttons'>
                <Button variant='text' size='sm' disabled={pristine || submitting} onClick={reset}>
                  Reset Values
                </Button>
                <Button
                  variant='primary'
                  size='sm'
                  type='submit'
                  disabled={(submitting || !valid || pristine) && this.state.filepondPristine}
                >
                  {this.props.lowering.id ? 'Update' : 'Add'}
                </Button>
              </div>
            </Card.Footer>
          </Form>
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
  actions: PropTypes.node,
  box: PropTypes.object,
  createLowering: PropTypes.func.isRequired,
  lowering: PropTypes.object.isRequired,
  lowerings: PropTypes.array,
  dispatch: PropTypes.func.isRequired,
  errorMessage: PropTypes.string.isRequired,
  handleSubmit: PropTypes.func.isRequired,
  initLowering: PropTypes.func.isRequired,
  leaveLoweringForm: PropTypes.func.isRequired,
  message: PropTypes.string.isRequired,
  pristine: PropTypes.bool.isRequired,
  reset: PropTypes.func.isRequired,
  roles: PropTypes.array,
  showModal: PropTypes.func.isRequired,
  submitting: PropTypes.bool.isRequired,
  tabErrors: PropTypes.object.isRequired,
  times: PropTypes.array.isRequired,
  updateLowering: PropTypes.func.isRequired,
  valid: PropTypes.bool.isRequired
}

// What the milestones are checked against
const checkedValues = ({ start_ts, stop_ts, lowering_additional_meta: { milestones, stats } = {} }) =>
  JSON.stringify([start_ts, stop_ts, milestones, stats])

const validate = (formProps, props) => {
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

  // Milestones that were already wrong don't keep the other fields from being saved
  if (formProps.id && (props.roles || []).includes('admin') && checkedValues(formProps) !== checkedValues(toFormValues(props.lowering))) {
    errors.lowering_additional_meta = validateMilestones(formProps)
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
  } else if (formProps.lowering_id && LOWERING_ID_REGEX && !formProps.lowering_id.match(LOWERING_ID_REGEX)) {
    warnings.lowering_id = 'Non-standard ID'
  }

  return warnings
}

const selectValue = formValueSelector('editLowering')

const hasErrors = (errors) => !!errors && Object.values(errors).some((error) => (typeof error === 'object' ? hasErrors(error) : !!error))

const mapStateToProps = (state) => {
  const { lowering_additional_meta: metaErrors, ...detailErrors } = getFormSyncErrors('editLowering')(state)
  let initialValues = {
    ...{ lowering_hidden: false, lowering_additional_meta: {} },
    ...toFormValues(state.lowering.lowering)
  }

  return {
    errorMessage: state.lowering.lowering_error,
    message: state.lowering.lowering_message,
    box: selectValue(state, 'lowering_additional_meta.stats.bounding_box'),
    initialValues,
    tabErrors: { details: hasErrors(detailErrors), milestones: hasErrors(metaErrors) },
    times: TIME_FIELDS.map((name) => selectValue(state, name)),
    lowering: state.lowering.lowering,
    lowerings: state.lowering.lowerings,
    roles: state.user.profile.roles
  }
}

export default compose(
  connect(mapStateToProps, mapDispatchToProps),
  reduxForm({
    form: 'editLowering',
    enableReinitialize: true,
    validate: validate,
    warn: warn
  })
)(LoweringForm)
