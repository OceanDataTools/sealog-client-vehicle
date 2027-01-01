import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { isDirty } from 'redux-form'
import fileDownload from 'js-file-download'
import moment from 'moment'
import PropTypes from 'prop-types'
import DisplayUserTokenModal from './display_user_token_modal'
import ImportFromFileModal from './import_from_file_modal'
import RecordAction from './record_action'
import RecordPage from './record_page'
import UserForm from './user_form'
import UserPermissionsModal from './user_permissions_modal'
import { create_user } from '../api'
import { USE_ACCESS_CONTROL } from '../client_settings'
import { apiErrorData, generateRandomCharacters } from '../utils'
import { resetURL } from '../actions/index'
import { standardUserRoleOptions, systemUserRoleOptions } from '../user_role_options'
import { alreadyHere } from '../import_reasons'
import * as mapDispatchToProps from '../actions'

// The server needs these accounts
const PERMANENT_ACCOUNTS = ['admin', 'guest', 'pi']

const insertUser = async ({ id, username, fullname, email, password = generateRandomCharacters(12), roles = [], system_user = false }) => {
  const response = await create_user({ id, username, fullname, email, password, roles, system_user, resetURL })

  if (response.success) {
    return { imported: true }
  }

  const error = apiErrorData(response.error)
  return error.statusCode === 409 ? { skipped: 'Username already in use' } : { error }
}

const roleLabels = ({ roles = [] }) =>
  [...systemUserRoleOptions, ...standardUserRoleOptions].filter(({ value }) => roles.includes(value)).map(({ label }) => label)

const searchTexts = (user) => [user.username, user.fullname, user.email, roleLabels(user)]

const COLUMNS = [
  { label: 'Username', render: ({ username }) => username },
  { label: 'Full name', render: ({ fullname }) => fullname },
  { label: 'Roles', render: (user) => <span title={roleLabels(user).join(', ')}>{roleLabels(user).join(', ')}</span> },
  {
    label: 'Last login',
    className: 'optional-column',
    render: ({ last_login }) => {
      const time = moment.utc(last_login)
      // New accounts have the year 1970
      return last_login && time.year() > 1970 ? (
        <span title={`${time.format('YYYY-MM-DD HH:mm')} UTC`}>{time.format('YYYY-MM-DD')}</span>
      ) : (
        'Never'
      )
    }
  }
]

const Users = (props) => {
  const { dirty, profileID, roles, user, users } = props
  const isAdmin = roles.includes('admin')
  const [loaded, setLoaded] = useState(false)
  const [opened, setOpened] = useState(false)
  const mounted = useRef(true)

  useEffect(() => {
    props.fetchUsers().then(() => mounted.current && setLoaded(true))
    return () => {
      mounted.current = false
    }
  }, [])

  const groups = [
    { title: 'System users', records: isAdmin ? users.filter(({ system_user }) => system_user) : [] },
    { title: 'Users', records: users.filter(({ system_user }) => !system_user) }
  ]

  useEffect(() => {
    if (!loaded || opened || !roles.length) {
      return
    }
    const openFirst = async () => {
      const [first] = groups.flatMap(({ records }) => records)
      if (first) {
        await props.initUser(first.id)
      }
      mounted.current && setOpened(true)
    }
    openFirst()
  }, [loaded, opened, roles])

  if (!roles.length) {
    return <div>Loading...</div>
  }

  if (!roles.some((role) => ['admin', 'cruise_manager'].includes(role))) {
    return <div>What are YOU doing here?</div>
  }

  const handleDelete = async () => {
    const result = await props.deleteUser(user.id)
    if (!result.error) {
      setOpened(false)
    }
    return result
  }

  return (
    <React.Fragment>
      <DisplayUserTokenModal />
      <ImportFromFileModal
        title='Import Users'
        description="Select a file downloaded from this page (.json). Usernames that are already here are skipped. Passwords aren't in the file: new users get a link by email if the server sends email, otherwise set one for them."
        handleExit={props.fetchUsers}
        nameOf={({ username }) => username}
        insertItem={async (item) => {
          // The server only reports a database error for these
          const existing = item.id && props.users.find(({ id }) => id === item.id)
          return existing ? { skipped: alreadyHere(item.username, existing.username) } : insertUser(item)
        }}
      />
      <UserPermissionsModal onClose={props.fetchCruises} />
      <RecordPage
        list={{
          title: 'Users',
          layout: 'user-rows',
          columns: COLUMNS,
          groups,
          searchTexts,
          onImport: isAdmin ? () => props.showModal('importFromFileModal') : undefined,
          onSave: (records) => {
            const ids = records.map(({ id }) => id)
            fileDownload(
              JSON.stringify(
                users.filter(({ id }) => ids.includes(id)),
                null,
                2
              ),
              'sealog_userExport.json'
            )
          }
        }}
        record={{ id: user.id }}
        recordID={user.username}
        singular='user'
        dirty={dirty}
        ready={opened}
        deleteNote="This can't be undone. The events they logged are kept."
        onOpen={({ id }) => props.initUser(id)}
        onAdd={props.leaveUserForm}
        onDelete={user.id !== profileID && !PERMANENT_ACCOUNTS.includes(user.username) ? handleDelete : undefined}
        renderActions={(whenSaved) =>
          isAdmin ? (
            <React.Fragment>
              <RecordAction
                icon='eye'
                label='Show token'
                onClick={() => props.showModal('displayUserToken', { id: user.id, username: user.username })}
              />
              {USE_ACCESS_CONTROL ? (
                <RecordAction
                  icon='user-lock'
                  label='Permissions'
                  onClick={() => whenSaved(() => props.showModal('userPermissions', { user_id: user.id }))}
                />
              ) : null}
            </React.Fragment>
          ) : null
        }
        renderForm={(actions) => <UserForm actions={actions} />}
      />
    </React.Fragment>
  )
}

Users.propTypes = {
  deleteUser: PropTypes.func.isRequired,
  dirty: PropTypes.bool.isRequired,
  fetchCruises: PropTypes.func.isRequired,
  fetchUsers: PropTypes.func.isRequired,
  initUser: PropTypes.func.isRequired,
  leaveUserForm: PropTypes.func.isRequired,
  profileID: PropTypes.string,
  roles: PropTypes.array.isRequired,
  showModal: PropTypes.func.isRequired,
  user: PropTypes.object.isRequired,
  users: PropTypes.array.isRequired
}

const NO_ROLES = []

const mapStateToProps = (state) => ({
  dirty: isDirty('editUser')(state),
  profileID: state.user.profile.id,
  roles: state.user.profile.roles || NO_ROLES,
  user: state.user.user,
  users: state.user.users
})

export default connect(mapStateToProps, mapDispatchToProps)(Users)
