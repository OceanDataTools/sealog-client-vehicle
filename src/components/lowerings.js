import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { isDirty } from 'redux-form'
import fileDownload from 'js-file-download'
import moment from 'moment'
import PropTypes from 'prop-types'
import LoweringForm from './lowering_form'
import DeleteFileModal from './delete_file_modal'
import ExportModal from './export_modal'
import ImportFromFileModal from './import_from_file_modal'
import CopyLoweringToClipboard from './copy_lowering_to_clipboard'
import LoweringPermissionsModal from './lowering_permissions_modal'
import RecordAction from './record_action'
import RecordPage, { inOrder, isCurrent } from './record_page'
import { USE_ACCESS_CONTROL } from '../client_settings'
import { _Cruise_, _Lowerings_, _lowering_ } from '../vocab'
import { create_lowering, get_cruises, get_lowerings_by_cruise } from '../api'
import { apiErrorData } from '../utils'
import { alreadyHere } from '../import_reasons'
import * as mapDispatchToProps from '../actions'

// What has to be filled in by hand. A new lowering starts with the other fields filled in.
const ENTERED_FIELDS = [
  'lowering_id',
  'lowering_hidden',
  'lowering_location',
  'lowering_tags',
  'lowering_additional_meta.lowering_description'
]

const insertLowering = async ({
  id,
  lowering_id,
  start_ts,
  stop_ts,
  lowering_location = '',
  lowering_tags = [],
  lowering_hidden = false,
  lowering_additional_meta = {}
}) => {
  const response = await create_lowering({
    id,
    lowering_id,
    start_ts,
    stop_ts,
    lowering_location,
    lowering_tags,
    lowering_hidden,
    lowering_additional_meta
  })

  return response.success ? { imported: true } : { error: apiErrorData(response.error) }
}

const searchTexts = ({ lowering_id, lowering_location, lowering_tags, cruiseTexts }) => [
  lowering_id,
  lowering_location,
  lowering_tags,
  cruiseTexts
]

const COLUMNS = [
  { label: 'ID', render: ({ lowering_id }) => lowering_id },
  { label: 'Location', render: ({ lowering_location }) => lowering_location },
  { label: 'Started (UTC)', render: ({ start_ts }) => moment.utc(start_ts).format('YYYY-MM-DD HH:mm') },
  {
    label: 'Duration',
    className: 'optional-column',
    render: ({ start_ts, stop_ts }) => moment.duration(moment(stop_ts).diff(start_ts)).format('d [days] h [hr] m [min]')
  }
]

// The lowerings of each cruise, and last those that belong to none
const byCruise = (lowerings, cruises) => {
  const rest = new Set(lowerings)
  const groups = inOrder(cruises).map((cruise) => {
    const { cruise_id, cruise_additional_meta: meta = {} } = cruise
    const records = lowerings.filter(
      (lowering) => rest.has(lowering) && lowering.start_ts >= cruise.start_ts && lowering.start_ts <= cruise.stop_ts
    )
    records.forEach((lowering) => rest.delete(lowering))
    return {
      title: cruise_id,
      info: [meta.cruise_name, isCurrent(cruise) ? `(current ${_Cruise_.toLowerCase()})` : null].filter(Boolean).join(' '),
      records: records.map((lowering) => ({ ...lowering, cruiseTexts: [cruise_id, meta.cruise_name] }))
    }
  })
  groups.push({ title: cruises.length ? `Not in a ${_Cruise_.toLowerCase()}` : undefined, records: [...rest] })
  return groups.map((group) => ({
    ...group,
    records: inOrder(group.records).map((record) => ({ ...record, hidden: record.lowering_hidden }))
  }))
}

const Lowerings = (props) => {
  const { cruises, dirty, lowering, roles } = props
  const isAdmin = roles.includes('admin')
  // null until they are loaded
  const [lowerings, setLowerings] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [opened, setOpened] = useState(false)
  const mounted = useRef(true)

  // The lowering that was selected before coming here, such as the one in the replay, is put back
  useEffect(() => {
    const previousID = lowering.id
    props.clearSelectedLowering()
    Promise.all([props.fetchLowerings(), props.fetchCruises()]).then(() => mounted.current && setLoaded(true))
    return () => {
      mounted.current = false
      props.clearSelectedLowering()
      if (previousID) {
        props.initLowering(previousID)
      }
    }
  }, [])

  // Cruise managers can only edit the lowerings of the current cruise
  useEffect(() => {
    let current = true
    const load = async () => {
      if (isAdmin) {
        return props.lowerings
      }
      const now = moment.utc().toISOString()
      const [currentCruise] = await get_cruises({ startTS: now, stopTS: now })
      return currentCruise ? get_lowerings_by_cruise(currentCruise.id) : []
    }
    if (loaded && roles.length) {
      load().then((allowed) => current && setLowerings(allowed))
    }
    return () => {
      current = false
    }
  }, [loaded, props.lowerings, roles])

  // Starts with the current lowering, or the latest one if there is none
  useEffect(() => {
    if (!lowerings || opened) {
      return
    }
    const openFirst = async () => {
      if (lowerings.length) {
        await props.initLowering(inOrder(lowerings)[0].id)
      }
      mounted.current && setOpened(true)
    }
    openFirst()
  }, [lowerings, opened])

  if (!roles.length) {
    return <div>Loading...</div>
  }

  if (!roles.some((role) => ['admin', 'cruise_manager'].includes(role))) {
    return <div>What are YOU doing here?</div>
  }

  const handleDelete = async () => {
    const result = await props.deleteLowering(lowering.id)
    if (!result.error) {
      setLowerings((listed) => listed.filter(({ id }) => id !== lowering.id))
      setOpened(false)
    }
    return result
  }

  const handleExport = () =>
    props.showModal('export', {
      title: `Export ${lowering.lowering_id}`,
      singular: _lowering_,
      dirty,
      onExport: () => props.exportLowering(lowering.id)
    })

  return (
    <React.Fragment>
      <LoweringPermissionsModal onClose={props.fetchLowerings} />
      <DeleteFileModal />
      <ExportModal />
      <ImportFromFileModal
        title={`Import ${_Lowerings_}`}
        description={`Select a file downloaded from this page (.json). ${_Lowerings_} that are already here are skipped. Attached files and permissions aren't imported.`}
        handleExit={props.fetchLowerings}
        nameOf={({ lowering_id }) => lowering_id}
        insertItem={async (item) => {
          const existing = item.id && (lowerings || []).find(({ id }) => id === item.id)
          return existing ? { skipped: alreadyHere(item.lowering_id, existing.lowering_id) } : insertLowering(item)
        }}
      />
      <RecordPage
        list={{
          title: _Lowerings_,
          columns: COLUMNS,
          groups: byCruise(lowerings || [], cruises),
          searchTexts,
          onImport: isAdmin ? () => props.showModal('importFromFileModal') : undefined,
          onSave: (records) => {
            const ids = records.map(({ id }) => id)
            fileDownload(
              JSON.stringify(
                lowerings.filter(({ id }) => ids.includes(id)),
                null,
                '\t'
              ),
              'sealog_loweringsExport.json'
            )
          }
        }}
        record={{ id: lowering.id, hidden: !!lowering.lowering_hidden }}
        recordID={lowering.lowering_id}
        singular={_lowering_}
        dirty={dirty}
        ready={opened}
        deleteNote="This can't be undone. Its events are kept."
        onOpen={({ id }) => props.initLowering(id)}
        onAdd={isAdmin ? props.leaveLoweringForm : undefined}
        renderActions={(whenSaved) => (
          <React.Fragment>
            <CopyLoweringToClipboard lowering={lowering} label='Copy' />
            {isAdmin && USE_ACCESS_CONTROL ? (
              <RecordAction
                icon='user-lock'
                label='Permissions'
                onClick={() => whenSaved(() => props.showModal('loweringPermissions', { lowering_id: lowering.id }))}
              />
            ) : null}
            {isAdmin ? <RecordAction icon='file-export' label='Export' title="Runs the server's export" onClick={handleExport} /> : null}
          </React.Fragment>
        )}
        onDelete={isAdmin ? handleDelete : undefined}
        renderForm={(actions) => <LoweringForm actions={actions} />}
      />
    </React.Fragment>
  )
}

Lowerings.propTypes = {
  clearSelectedLowering: PropTypes.func.isRequired,
  cruises: PropTypes.array.isRequired,
  deleteLowering: PropTypes.func.isRequired,
  dirty: PropTypes.bool.isRequired,
  exportLowering: PropTypes.func.isRequired,
  fetchCruises: PropTypes.func.isRequired,
  fetchLowerings: PropTypes.func.isRequired,
  initLowering: PropTypes.func.isRequired,
  leaveLoweringForm: PropTypes.func.isRequired,
  lowering: PropTypes.object.isRequired,
  lowerings: PropTypes.array.isRequired,
  roles: PropTypes.array.isRequired,
  showModal: PropTypes.func.isRequired
}

const NO_ROLES = []

const mapStateToProps = (state) => {
  const { lowering, lowerings } = state.lowering
  return {
    cruises: state.cruise.cruises,
    dirty: isDirty('editLowering')(state, ...(lowering.id ? [] : ENTERED_FIELDS)),
    lowering,
    lowerings,
    roles: state.user.profile.roles || NO_ROLES
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Lowerings)
