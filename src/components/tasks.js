import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { Alert, Button, Card } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import PropTypes from 'prop-types'
import ConfirmModal from './confirm_modal'
import ImportFromFileModal from './import_from_file_modal'
import { isCurrent } from './record_page'
import {
  create_event,
  create_event_aux_data,
  delete_all_events,
  get_event_templates,
  get_events_count,
  get_lowerings,
  get_users
} from '../api'
import { apiErrorData, apiErrorMessage } from '../utils'
import { _Cruises_, _lowerings_ } from '../vocab'
import { alreadyHere } from '../import_reasons'
import * as mapDispatchToProps from '../actions'

const insertEvent = async ({ id, ts, event_author, event_value, event_free_text = '', event_options = [] }) => {
  const response = await create_event({ id, ts, event_author, event_value, event_free_text, event_options })

  if (response.success) {
    return { imported: true }
  }

  const error = apiErrorData(response.error)
  return error.statusCode === 400 && error.message === 'duplicate event ID' ? { skipped: alreadyHere() } : { error }
}

const insertAuxData = async ({ id, event_id, data_source, data_array }) => {
  const response = await create_event_aux_data({ id, event_id, data_source, data_array })

  return response.success ? { imported: true } : { error: apiErrorData(response.error) }
}

const IMPORTS = [
  {
    label: 'Import events',
    description: 'Adds events from a JSON file. Events that are already here are skipped.',
    title: 'Import Events',
    nameOf: ({ event_value, ts }) => [event_value, ts].filter(Boolean).join(' '),
    insertItem: insertEvent
  },
  {
    label: 'Import aux data',
    description:
      'Adds the data recorded with events, such as positions and image names, from a JSON file. Import the events first. Aux data that is already here is updated.',
    title: 'Import Aux Data',
    nameOf: ({ data_source, event_id }) => data_source && `${data_source} for event ${event_id}`,
    insertItem: insertAuxData
  }
]

const Task = ({ children, description, done, label }) => (
  <div className='task'>
    <div>
      <b>{label}</b>
      <div className='task-description'>{description}</div>
      {done ? (
        <div className='text-success' role='status'>
          {done}
        </div>
      ) : null}
    </div>
    {children}
  </div>
)

Task.propTypes = {
  children: PropTypes.node,
  description: PropTypes.string.isRequired,
  // What was done
  done: PropTypes.string,
  label: PropTypes.string.isRequired
}

const counted = (count, singular) => `${count.toLocaleString('en-US')} ${singular}${count === 1 ? '' : 's'}`

// What could be deleted now, and the lowering in progress
const fetchData = async (ownID) => {
  const [events, templates, users, lowerings] = await Promise.all([get_events_count(), get_event_templates(), get_users(), get_lowerings()])
  return {
    events,
    templates: templates.filter(({ system_template }) => !system_template),
    users: users.filter(({ id, system_user }) => !system_user && id !== ownID),
    lowering: lowerings.find(isCurrent)
  }
}

const Tasks = ({ deleteAllEventTemplates, deleteAllNonSystemUsers, ownID, roles, showModal }) => {
  const [data, setData] = useState(null)
  const [confirming, setConfirming] = useState(null)
  // What was deleted last: { kind, text }
  const [done, setDone] = useState({})
  const mounted = useRef(true)
  const isAdmin = roles.includes('admin')

  const loadData = async () => {
    const fetched = await fetchData(ownID)
    mounted.current && setData(fetched)
    return fetched
  }

  useEffect(() => {
    mounted.current = true
    isAdmin && loadData()
    return () => {
      mounted.current = false
    }
  }, [isAdmin])

  if (!roles.length) {
    return <div>Loading...</div>
  }

  if (!isAdmin) {
    return <div>What are YOU doing here?</div>
  }

  const deletions = [
    {
      kind: 'events',
      label: 'Delete all events',
      description: `Deletes every event and its aux data. ${_Cruises_}, ${_lowerings_}, templates and users are kept.`,
      singular: 'event',
      count: ({ events }) => events,
      renderDetails: ({ lowering }) => (
        <React.Fragment>
          {lowering ? (
            <Alert variant='warning'>
              <strong>{lowering.lowering_id} is in progress.</strong> The events logged on it so far are deleted too.
            </Alert>
          ) : null}
          <p>
            This also deletes their aux data. {_Cruises_}, {_lowerings_}, templates and users are kept.
          </p>
          <p>Image files stay on the server, and sequences carry on from their current number.</p>
        </React.Fragment>
      ),
      run: async () => {
        const response = await delete_all_events()
        return response.error ? { error: apiErrorMessage(response.error) } : {}
      }
    },
    {
      kind: 'templates',
      label: 'Delete all templates',
      description: 'Deletes every event template except the system templates. Events are kept.',
      singular: 'template',
      count: ({ templates }) => templates.length,
      renderDetails: ({ templates }) => (
        <React.Fragment>
          <p className='scroll-list'>{templates.map(({ event_name }) => event_name).join(', ')}</p>
          <p>System templates and events are kept.</p>
        </React.Fragment>
      ),
      run: ({ templates }) => deleteAllEventTemplates(templates)
    },
    {
      kind: 'users',
      label: 'Delete all users',
      description: 'Deletes every user account except the system users and your own. Events are kept.',
      singular: 'user',
      count: ({ users }) => users.length,
      renderDetails: ({ users }) => (
        <React.Fragment>
          <p className='scroll-list'>{users.map(({ username }) => username).join(', ')}</p>
          <p>System users, your own account and events are kept.</p>
        </React.Fragment>
      ),
      run: ({ users }) => deleteAllNonSystemUsers(users)
    }
  ]

  // With the latest data, so that the dialog says what is deleted
  const handleDelete = async (deletion) => {
    setDone({})
    const latest = await loadData()
    if (mounted.current && deletion.count(latest)) {
      setConfirming(deletion)
    }
  }

  const handleConfirm = async () => {
    const count = confirming.count(data)
    const result = await confirming.run(data)
    if (!mounted.current) {
      return
    }
    if (result.error) {
      // Some may be deleted
      await loadData()
      return result
    }
    // Closes before the new numbers are there
    setConfirming(null)
    setDone({ kind: confirming.kind, text: `${counted(count, confirming.singular)} deleted` })
    loadData()
  }

  return (
    <div className='tasks'>
      <ImportFromFileModal />
      {confirming ? (
        <ConfirmModal
          title={`Delete all ${counted(confirming.count(data), confirming.singular)}?`}
          confirmLabel={`Delete ${counted(confirming.count(data), confirming.singular)}`}
          typed='delete'
          onConfirm={handleConfirm}
          onClose={() => setConfirming(null)}
        >
          {confirming.renderDetails(data)}
          <p className='mb-0'>This can&apos;t be undone.</p>
        </ConfirmModal>
      ) : null}
      <Card>
        <Card.Header>Import data</Card.Header>
        {IMPORTS.map(({ label, description, title, nameOf, insertItem }) => (
          <Task key={label} label={label} description={description}>
            <Button
              size='sm'
              variant='text'
              onClick={() => showModal('importFromFileModal', { title, description, nameOf, insertItem, handleExit: loadData })}
            >
              <FontAwesomeIcon icon='file-import' fixedWidth /> Import
            </Button>
          </Task>
        ))}
      </Card>
      <Card className='danger-tasks'>
        <Card.Header>Delete data</Card.Header>
        {deletions.map((deletion) => {
          const { kind, label, description, singular, count } = deletion
          const none = !!data && !count(data)
          return (
            <Task
              key={kind}
              label={label}
              description={none ? `${description} There are none now.` : description}
              done={done.kind === kind ? done.text : undefined}
            >
              <Button
                size='sm'
                variant='text'
                className='btn-text-danger'
                disabled={!data || none}
                title={data ? counted(count(data), singular) : undefined}
                onClick={() => handleDelete(deletion)}
              >
                <FontAwesomeIcon icon='trash' fixedWidth /> Delete
              </Button>
            </Task>
          )
        })}
      </Card>
    </div>
  )
}

Tasks.propTypes = {
  deleteAllEventTemplates: PropTypes.func.isRequired,
  deleteAllNonSystemUsers: PropTypes.func.isRequired,
  ownID: PropTypes.string,
  roles: PropTypes.array.isRequired,
  showModal: PropTypes.func.isRequired
}

const NO_ROLES = []

const mapStateToProps = (state) => ({ ownID: state.user.profile.id, roles: state.user.profile.roles || NO_ROLES })

export default connect(mapStateToProps, mapDispatchToProps)(Tasks)
