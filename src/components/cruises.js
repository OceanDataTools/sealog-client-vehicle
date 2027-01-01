import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { isDirty } from 'redux-form'
import fileDownload from 'js-file-download'
import moment from 'moment'
import PropTypes from 'prop-types'
import CruiseForm from './cruise_form'
import DeleteFileModal from './delete_file_modal'
import ExportModal from './export_modal'
import ImportFromFileModal from './import_from_file_modal'
import CopyCruiseToClipboard from './copy_cruise_to_clipboard'
import CruisePermissionsModal from './cruise_permissions_modal'
import RecordAction from './record_action'
import RecordPage, { inOrder, isCurrent } from './record_page'
import { USE_ACCESS_CONTROL } from '../client_settings'
import { _Cruises_, _cruise_, _lowerings_ } from '../vocab'
import { create_cruise } from '../api'
import { apiErrorData } from '../utils'
import { alreadyHere } from '../import_reasons'
import * as mapDispatchToProps from '../actions'

// What has to be filled in by hand. A new cruise starts with the other fields filled in.
const ENTERED_FIELDS = [
  'cruise_id',
  'cruise_hidden',
  'cruise_location',
  'cruise_tags',
  'cruise_additional_meta.cruise_name',
  'cruise_additional_meta.cruise_pi',
  'cruise_additional_meta.cruise_description',
  'cruise_additional_meta.cruise_departure_location',
  'cruise_additional_meta.cruise_arrival_location',
  'cruise_additional_meta.cruise_participants'
]

const insertCruise = async ({
  id,
  cruise_id,
  start_ts,
  stop_ts,
  cruise_location = '',
  cruise_tags = [],
  cruise_hidden = false,
  cruise_additional_meta = {}
}) => {
  const response = await create_cruise({
    id,
    cruise_id,
    start_ts,
    stop_ts,
    cruise_location,
    cruise_tags,
    cruise_hidden,
    cruise_additional_meta
  })

  return response.success ? { imported: true } : { error: apiErrorData(response.error) }
}

const searchTexts = ({ cruise_id, cruise_location, cruise_tags, cruise_additional_meta: meta = {} }) => [
  cruise_id,
  cruise_location,
  cruise_tags,
  meta.cruise_name,
  meta.cruise_vessel,
  meta.cruise_pi,
  meta.cruise_departure_location,
  meta.cruise_arrival_location,
  meta.cruise_participants
]

const COLUMNS = [
  { label: 'ID', render: ({ cruise_id }) => cruise_id },
  { label: 'Name', render: ({ cruise_additional_meta: meta = {} }) => meta.cruise_name },
  { label: 'PI', className: 'optional-column', render: ({ cruise_additional_meta: meta = {} }) => meta.cruise_pi },
  {
    label: 'Dates (UTC)',
    render: ({ start_ts, stop_ts }) => `${moment.utc(start_ts).format('YYYY-MM-DD')} – ${moment.utc(stop_ts).format('YYYY-MM-DD')}`
  }
]

const Cruises = (props) => {
  const { cruise, cruises, dirty, roles } = props
  const isAdmin = roles.includes('admin')
  const [loaded, setLoaded] = useState(false)
  const [opened, setOpened] = useState(false)
  const mounted = useRef(true)

  // The cruise that was selected before coming here, such as the one in the replay, is put back
  useEffect(() => {
    const previousID = cruise.id
    props.clearSelectedCruise()
    props.fetchCruises().then(() => mounted.current && setLoaded(true))
    return () => {
      mounted.current = false
      props.clearSelectedCruise()
      if (previousID) {
        props.initCruise(previousID)
      }
    }
  }, [])

  // Starts with the current cruise, or for admins the latest one if there is none
  useEffect(() => {
    if (!loaded || opened || !roles.length) {
      return
    }
    const first = inOrder(cruises)[0]
    const openFirst = async () => {
      if (first && (isAdmin || isCurrent(first))) {
        await props.initCruise(first.id)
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
    const result = await props.deleteCruise(cruise.id)
    if (!result.error) {
      setOpened(false)
    }
    return result
  }

  const handleExport = () =>
    props.showModal('export', {
      title: `Export ${cruise.cruise_id}`,
      singular: _cruise_,
      dirty,
      onExport: () => props.exportCruise(cruise.id)
    })

  return (
    <React.Fragment>
      <CruisePermissionsModal onClose={props.fetchCruises} />
      <DeleteFileModal />
      <ExportModal />
      <ImportFromFileModal
        title={`Import ${_Cruises_}`}
        description={`Select a file downloaded from this page (.json). ${_Cruises_} that are already here are skipped. Attached files and permissions aren't imported.`}
        handleExit={props.fetchCruises}
        nameOf={({ cruise_id }) => cruise_id}
        insertItem={async (item) => {
          const existing = item.id && (cruises || []).find(({ id }) => id === item.id)
          return existing ? { skipped: alreadyHere(item.cruise_id, existing.cruise_id) } : insertCruise(item)
        }}
      />
      <RecordPage
        list={
          isAdmin
            ? {
                title: _Cruises_,
                columns: COLUMNS,
                groups: [{ records: inOrder(cruises).map((record) => ({ ...record, hidden: record.cruise_hidden })) }],
                searchTexts,
                onImport: () => props.showModal('importFromFileModal'),
                onSave: (records) => {
                  const ids = records.map(({ id }) => id)
                  fileDownload(
                    JSON.stringify(
                      cruises.filter(({ id }) => ids.includes(id)),
                      null,
                      '\t'
                    ),
                    'sealog_cruisesExport.json'
                  )
                }
              }
            : undefined
        }
        record={{ id: cruise.id, hidden: !!cruise.cruise_hidden }}
        recordID={cruise.cruise_id}
        singular={_cruise_}
        dirty={dirty}
        ready={opened}
        deleteNote={`This also deletes the files attached to this ${_cruise_}, and can't be undone. Its ${_lowerings_} and events are kept.`}
        onOpen={({ id }) => props.initCruise(id)}
        onAdd={isAdmin ? props.leaveCruiseForm : undefined}
        renderActions={(whenSaved) => (
          <React.Fragment>
            <CopyCruiseToClipboard cruise={cruise} label='Copy' />
            {isAdmin && USE_ACCESS_CONTROL ? (
              <RecordAction
                icon='user-lock'
                label='Permissions'
                onClick={() => whenSaved(() => props.showModal('cruisePermissions', { cruise_id: cruise.id }))}
              />
            ) : null}
            {isAdmin ? <RecordAction icon='file-export' label='Export' title="Runs the server's export" onClick={handleExport} /> : null}
          </React.Fragment>
        )}
        onDelete={isAdmin ? handleDelete : undefined}
        renderForm={(actions) => <CruiseForm actions={actions} />}
      />
    </React.Fragment>
  )
}

Cruises.propTypes = {
  clearSelectedCruise: PropTypes.func.isRequired,
  cruise: PropTypes.object.isRequired,
  cruises: PropTypes.array.isRequired,
  deleteCruise: PropTypes.func.isRequired,
  dirty: PropTypes.bool.isRequired,
  exportCruise: PropTypes.func.isRequired,
  fetchCruises: PropTypes.func.isRequired,
  initCruise: PropTypes.func.isRequired,
  leaveCruiseForm: PropTypes.func.isRequired,
  roles: PropTypes.array.isRequired,
  showModal: PropTypes.func.isRequired
}

const NO_ROLES = []

const mapStateToProps = (state) => {
  const { cruise, cruises } = state.cruise
  return {
    cruise,
    cruises,
    dirty: isDirty('editCruise')(state, ...(cruise.id ? [] : ENTERED_FIELDS)),
    roles: state.user.profile.roles || NO_ROLES
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Cruises)
