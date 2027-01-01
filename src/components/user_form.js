import React, { Component } from 'react'
import { compose } from 'redux'
import { connect } from 'react-redux'
import { reduxForm, Field } from 'redux-form'
import { Button, Card, Form, Row } from 'react-bootstrap'
import PropTypes from 'prop-types'
import { renderAlert, renderCheckboxGroup, renderMessage, renderTextField, revalidateForm } from './form_elements'
import NotedSwitch from './noted_switch'
import * as mapDispatchToProps from '../actions'
import { standardUserRoleOptions, systemUserRoleOptions } from '../user_role_options'

class UserForm extends Component {
  componentDidMount() {
    revalidateForm(this.props, validate)
  }

  componentDidUpdate(prevProps) {
    if (prevProps.user.id !== this.props.user.id) {
      revalidateForm(this.props, validate)
    }
  }

  componentWillUnmount() {
    this.props.leaveUserForm()
  }

  handleFormSubmit(values) {
    // A copy, as the form keeps its values if the save fails
    const formProps = { ...values }
    if (this.props.user.id) {
      formProps.id = this.props.user.id
      delete formProps.email
      delete formProps.last_login
    } else {
      formProps.system_user = formProps.system_user || false
      formProps.disabled = formProps.disabled || false
    }

    delete formProps.confirmPassword

    return formProps.id ? this.props.updateUser(formProps) : this.props.createUser(formProps)
  }

  render() {
    const { actions, handleSubmit, pristine, reset, submitting, user, valid } = this.props

    if (this.props.roles && (this.props.roles.includes('admin') || this.props.roles.includes('cruise_manager'))) {
      const isAdmin = this.props.roles.includes('admin')
      const userRoleOptions = isAdmin ? systemUserRoleOptions.concat(standardUserRoleOptions) : standardUserRoleOptions

      return (
        <Card>
          <Card.Header>
            <div className='record-header'>
              {user.id ? (
                <span>
                  User <span className='text-warning'>{user.username}</span>
                </span>
              ) : (
                <span>Add User</span>
              )}
              {actions}
            </div>
          </Card.Header>
          <Form className='record-form-fields' onSubmit={handleSubmit(this.handleFormSubmit.bind(this))}>
            <Card.Body>
              {this.props.profile.id !== user.id ? (
                <NotedSwitch name='disabled' label='Disabled'>
                  A disabled user can&apos;t log in.
                </NotedSwitch>
              ) : null}
              {isAdmin ? (
                <NotedSwitch name='system_user' label='System user'>
                  Only admins can see or change this account, and “Delete all users” keeps it.
                </NotedSwitch>
              ) : null}
              <Row>
                <Field name='username' component={renderTextField} label='Username' required={true} sm={6} lg={6} />
                <Field name='fullname' component={renderTextField} label='Full Name' required={true} sm={6} lg={6} />
              </Row>
              <Row>
                <Field
                  name='email'
                  component={renderTextField}
                  label='Email'
                  required={!user.id}
                  disabled={!!user.id}
                  note={user.id ? "Can't be changed after the account is made." : undefined}
                />
              </Row>
              <Row>
                <Field
                  name='password'
                  component={renderTextField}
                  type='password'
                  label={user.id ? 'New Password' : 'Password'}
                  required={!user.id}
                  note={user.id ? 'Leave blank to keep the current one.' : undefined}
                  sm={6}
                  lg={6}
                />
                <Field
                  name='confirmPassword'
                  component={renderTextField}
                  type='password'
                  label='Confirm Password'
                  required={!user.id}
                  sm={6}
                  lg={6}
                />
              </Row>
              <Row>
                <Field name='roles' component={renderCheckboxGroup} label='Roles' options={userRoleOptions} required={true} described />
              </Row>
            </Card.Body>
            <Card.Footer>
              {renderAlert(this.props.errorMessage)}
              {renderMessage(this.props.message)}
              <div className='record-form-buttons'>
                <Button variant='text' size='sm' disabled={pristine || submitting} onClick={reset}>
                  Reset Values
                </Button>
                <Button variant='primary' size='sm' type='submit' disabled={submitting || !valid || pristine}>
                  {user.id ? 'Update' : 'Add'}
                </Button>
              </div>
            </Card.Footer>
          </Form>
        </Card>
      )
    } else {
      return <div>What are YOU doing here?</div>
    }
  }
}

UserForm.propTypes = {
  actions: PropTypes.node,
  createUser: PropTypes.func.isRequired,
  errorMessage: PropTypes.string.isRequired,
  handleSubmit: PropTypes.func.isRequired,
  leaveUserForm: PropTypes.func.isRequired,
  message: PropTypes.string.isRequired,
  pristine: PropTypes.bool.isRequired,
  profile: PropTypes.object.isRequired,
  reset: PropTypes.func.isRequired,
  roles: PropTypes.array.isRequired,
  submitting: PropTypes.bool.isRequired,
  updateUser: PropTypes.func.isRequired,
  user: PropTypes.object.isRequired,
  valid: PropTypes.bool.isRequired
}

const validate = (formProps) => {
  const errors = {}

  if (!formProps.username) {
    errors.username = 'Required'
  } else if (formProps.username.length > 15) {
    errors.username = 'Must be 15 characters or less'
  } else if (formProps.username.match(/[A-Z]/)) {
    errors.username = 'Username must be all lowercase'
  } else if (formProps.username.match(/[ ]/)) {
    errors.username = 'Username can not include whitespace'
  }

  if (!formProps.fullname) {
    errors.fullname = 'Required'
  }

  if (!formProps.email) {
    errors.email = 'Required'
  } else if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,4}$/i.test(formProps.email)) {
    errors.email = 'Invalid email address'
  }

  // An existing user keeps the password if it's left blank
  if (!formProps.id && !formProps.password) {
    errors.password = 'Required'
  } else if ((formProps.password || '') !== (formProps.confirmPassword || '')) {
    errors.confirmPassword = 'Passwords must match'
  }

  if (!formProps.roles || formProps.roles.length === 0) {
    errors.roles = 'Must select at least one role'
  }

  return errors
}

const mapStateToProps = (state) => {
  let initialValues = { ...state.user.user }

  return {
    errorMessage: state.user.user_error,
    message: state.user.user_message,
    initialValues: initialValues,
    user: state.user.user,
    roles: state.user.profile.roles,
    profile: state.user.profile
  }
}

export default compose(
  connect(mapStateToProps, mapDispatchToProps),
  reduxForm({
    form: 'editUser',
    enableReinitialize: true,
    validate: validate
  })
)(UserForm)
