import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import fileDownload from 'js-file-download'
import moment from 'moment'
import PropTypes from 'prop-types'
import { Client } from '@hapi/nes/lib/client'
import ImportFileModal from './import_file_modal'
import RecordPage, { isCurrent } from './record_page'
import SequenceForm, { SCOPE_LABELS } from './sequence_form'
import {
  delete_sequence,
  get_cruises,
  get_event_templates,
  get_lowerings,
  get_sequence_counters,
  get_sequences,
  import_sequences
} from '../api'
import { WS_ROOT_URL } from '../client_settings'
import { sequenceExample, usesSequence } from '../sequences'
import { apiErrorMessage, connectWSClient } from '../utils'
import * as mapDispatchToProps from '../actions'

const searchTexts = ({ name, format, scope, description }) => [name, format, scope, description]

// The ID that the next event gets from a sequence. Without a cruise or lowering that is part of it in
// progress, there is none.
const renderNextID = (sequence, { data } = {}, current) => {
  const missing = ['cruise', 'lowering'].find((name) => sequence.format.includes(`{${name}_id}`) && !current[`${name}_id`])
  if (missing) {
    return <span className='text-muted'>no {SCOPE_LABELS[missing]} in progress</span>
  }
  if (!data) {
    return null
  }

  const key = sequence.scope === 'global' ? '' : current[`${sequence.scope}_id`]
  const counter = data.find(({ scope_key }) => scope_key === key)
  const id = sequenceExample({ format: sequence.format, start: counter ? counter.next : sequence.start }, current)
  return <span title={id}>{id}</span>
}

const columns = (counters, current) => [
  { label: 'Name', render: ({ name }) => <span title={name}>{name}</span> },
  { label: 'Next ID', render: (sequence) => renderNextID(sequence, counters[sequence.name], current) },
  { label: 'Reset every', className: 'wide-column', render: ({ scope }) => SCOPE_LABELS[scope] },
  { label: 'Description', className: 'optional-column', render: ({ description }) => <span title={description}>{description}</span> }
]

// The one that events are in now
const inProgress = (records) => records.find(isCurrent)

// ID sequences (sealog-server lib/sequences.js): the formats that sequence options in event templates
// take their IDs from. Admin only.
const Sequences = ({ gotoEventTemplates, initEventTemplate, roles }) => {
  const [sequences, setSequences] = useState(null)
  // The name of the open one, or null for a new one
  const [selected, setSelected] = useState(undefined)
  // Changes each time one is opened, so that Add always starts with an empty form
  const [opening, setOpening] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState(null)
  const [cruises, setCruises] = useState([])
  const [lowerings, setLowerings] = useState([])
  const [templates, setTemplates] = useState(null)
  // By the name of their sequence: { data } or { error }
  const [counters, setCounters] = useState({})
  const [importing, setImporting] = useState(false)
  const mounted = useRef(true)
  // For the websocket handlers, which are set up once
  const names = useRef([])
  const isAdmin = roles.includes('admin')

  // Returns the counters of a sequence
  const fetchCounters = async (name) => {
    const response = await get_sequence_counters(name)
    if (mounted.current) {
      const fetched = response.error ? { error: apiErrorMessage(response.error) } : { data: response.data }
      setCounters((previous) => ({ ...previous, [name]: fetched }))
    }
    return response.data
  }

  // Also after each event, as it can take a number
  const fetchAllCounters = () => Promise.all(names.current.map(fetchCounters))

  const fetchSequences = async () => {
    const fetched = await get_sequences()
    if (mounted.current) {
      names.current = fetched.map(({ name }) => name)
      setSequences(fetched)
      fetchAllCounters()
    }
  }

  const fetchTemplates = async () => {
    const fetched = await get_event_templates()
    mounted.current && setTemplates(fetched)
  }

  const fetchScopes = async () => {
    const [fetchedCruises, fetchedLowerings] = await Promise.all([get_cruises(), get_lowerings()])
    if (mounted.current) {
      setCruises(fetchedCruises)
      setLowerings(fetchedLowerings)
    }
  }

  useEffect(() => {
    const client = new Client(`${WS_ROOT_URL}`)
    fetchSequences()
    fetchTemplates()
    fetchScopes()
    connectWSClient(client, {
      '/ws/status/updateSequences': fetchSequences,
      '/ws/status/newEventTemplates': fetchTemplates,
      '/ws/status/updateEventTemplates': fetchTemplates,
      '/ws/status/newEvents': fetchAllCounters,
      '/ws/status/updateEvents': fetchAllCounters
    })
    return () => {
      mounted.current = false
      client.disconnect()
    }
  }, [])

  if (!roles.length) {
    return <div>Loading...</div>
  }

  if (!isAdmin) {
    return <div>What are YOU doing here?</div>
  }

  const all = sequences || []
  // Starts with the first one, also when someone else deleted the open one
  const sequence = selected === null ? undefined : all.find(({ name }) => name === selected) || all[0]

  const current = { cruise_id: (inProgress(cruises) || {}).cruise_id, lowering_id: (inProgress(lowerings) || {}).lowering_id }
  const usedBy = sequence && templates ? templates.filter((template) => usesSequence(template, sequence.name)) : null

  const openTemplate = async (id) => {
    await initEventTemplate(id)
    gotoEventTemplates()
  }

  const open = (name) => {
    setMessage(null)
    setSelected(name)
    setOpening((count) => count + 1)
  }

  const handleSaved = async (name, text) => {
    await fetchSequences()
    if (mounted.current) {
      setSelected(name)
      setMessage(text)
    }
  }

  const handleDelete = async () => {
    const response = await delete_sequence(sequence.name)
    if (response.error) {
      return { error: apiErrorMessage(response.error) }
    }
    await fetchSequences()
    mounted.current && open(undefined)
  }

  const handleImport = async (file) => {
    const response = await import_sequences(file)
    if (response.error) {
      return { error: `Could not import ${file.name}: ${apiErrorMessage(response.error)}` }
    }

    mounted.current && fetchSequences()
    const { created, updated } = response.data
    const parts = [created.length && `created ${created.join(', ')}`, updated.length && `updated ${updated.join(', ')}`].filter(Boolean)
    return { message: `Imported ${file.name}: ${parts.join('; ') || 'nothing to add'}.` }
  }

  return (
    <React.Fragment>
      {importing ? (
        <ImportFileModal
          title='Import Sequences'
          accept='.json,application/json'
          onImport={handleImport}
          onClose={() => setImporting(false)}
        >
          <p>
            Select a sequences file downloaded from Sealog (.json). Sequences with the same name get the definition from the file. Counters
            don&apos;t change.
          </p>
        </ImportFileModal>
      ) : null}
      <RecordPage
        list={{
          title: 'Sequences',
          layout: 'sequence-rows',
          columns: columns(counters, current),
          groups: [{ records: all.map((item) => ({ ...item, id: item.name })) }],
          searchTexts,
          note: 'A sequence option in an event template takes its ID from one of these: the server fills in the next one when an event is saved. Loggers can type their own instead.',
          onImport: () => setImporting(true),
          onSave: (records) => {
            const names = records.map(({ name }) => name)
            fileDownload(
              JSON.stringify(
                all.filter(({ name }) => names.includes(name)),
                null,
                2
              ),
              `sealog_sequences_${moment.utc().format('YYYYMMDD')}.json`
            )
          }
        }}
        record={{ id: sequence ? sequence.name : undefined }}
        recordID={sequence ? sequence.name : undefined}
        singular='sequence'
        dirty={dirty}
        ready={!!sequences}
        deleteNote="This also deletes its counters, and can't be undone. IDs already on events are unchanged."
        deleteBlocked={usedBy && usedBy.length ? "Event templates use it, so it can't be deleted. Change their options first." : undefined}
        onOpen={({ name }) => open(name)}
        onAdd={() => open(null)}
        onDelete={handleDelete}
        renderForm={(actions) => (
          <SequenceForm
            key={`${opening} ${sequence ? sequence.name : ''}`}
            actions={actions}
            message={message}
            sequence={sequence}
            names={all.map(({ name }) => name)}
            current={current}
            cruises={cruises}
            lowerings={lowerings}
            counters={sequence && (counters[sequence.name] || {}).data}
            countersError={sequence && (counters[sequence.name] || {}).error}
            onReloadCounters={() => fetchCounters(sequence.name)}
            usedBy={usedBy}
            onOpenTemplate={openTemplate}
            onDirty={setDirty}
            onSaved={handleSaved}
          />
        )}
      />
    </React.Fragment>
  )
}

Sequences.propTypes = {
  gotoEventTemplates: PropTypes.func.isRequired,
  initEventTemplate: PropTypes.func.isRequired,
  roles: PropTypes.array.isRequired
}

const NO_ROLES = []

const mapStateToProps = (state) => ({ roles: state.user.profile.roles || NO_ROLES })

export default connect(mapStateToProps, mapDispatchToProps)(Sequences)
