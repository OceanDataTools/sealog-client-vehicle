import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { isDirty } from 'redux-form'
import fileDownload from 'js-file-download'
import PropTypes from 'prop-types'
import ConfirmModal from './confirm_modal'
import EventTemplateForm from './event_template_form'
import EventTemplateOptionsModal from './event_template_options_modal'
import EventTemplatesImport from './event_templates_import'
import RecordAction from './record_action'
import RecordPage from './record_page'
import { DEFAULT_EVENT_TEMPLATE_BUTTON_COLOR } from '../client_settings'
import * as mapDispatchToProps from '../actions'

const MAX_NAME_LENGTH = 32

const templateCount = (count) => `${count} template${count === 1 ? '' : 's'}`

const searchTexts = ({ event_name, event_value, template_categories }) => [event_name, event_value, template_categories]

const COLUMNS = [
  {
    label: 'Button name',
    render: ({ event_button_color, event_name }) => (
      <React.Fragment>
        <span className={`color-swatch btn-${event_button_color || DEFAULT_EVENT_TEMPLATE_BUTTON_COLOR}`} /> {event_name}
      </React.Fragment>
    )
  },
  { label: 'Event value', render: ({ event_value }) => event_value },
  { label: 'Categories', className: 'optional-column', render: ({ template_categories = [] }) => template_categories.join(', ') }
]

const EventTemplates = (props) => {
  const { dirty, event_template, event_templates, roles } = props
  const isAdmin = roles.includes('admin')
  const readOnly = !isAdmin && !!event_template.id && !!event_template.system_template
  const [loaded, setLoaded] = useState(false)
  const [opened, setOpened] = useState(false)
  const [selected, setSelected] = useState(new Set())
  // The templates that the confirmation is about, if it's open, and how many of them are done
  const [deleting, setDeleting] = useState(null)
  const [done, setDone] = useState(0)
  const mounted = useRef(true)
  // The open template now, for after something took a while
  const openID = useRef(null)
  openID.current = event_template.id

  useEffect(() => {
    props.fetchEventTemplates().then(() => mounted.current && setLoaded(true))
    return () => {
      mounted.current = false
    }
  }, [])

  const groups = [
    {
      title: 'System templates',
      info: isAdmin ? '' : '(only admins can change these)',
      records: event_templates.filter(({ system_template }) => system_template)
    },
    { title: 'Other templates', records: event_templates.filter(({ system_template }) => !system_template) }
  ]

  // Forgets the selected ones that no longer exist
  useEffect(() => {
    const ids = new Set(event_templates.map(({ id }) => id))
    setSelected((before) => ([...before].every((id) => ids.has(id)) ? before : new Set([...before].filter((id) => ids.has(id)))))
    // After a failure the confirmation is about those that are left
    setDeleting((before) => {
      const left = (before || []).filter(({ id }) => ids.has(id))
      return left.length ? left : before
    })
  }, [event_templates])

  // Starts with the first one, or the one that another page opened
  useEffect(() => {
    if (!loaded || opened) {
      return
    }
    const openFirst = async () => {
      const [first] = groups.flatMap(({ records }) => records)
      if (first && !event_template.id) {
        await props.initEventTemplate(first.id)
      }
      mounted.current && setOpened(true)
    }
    openFirst()
  }, [loaded, opened])

  if (!roles.length) {
    return <div>Loading...</div>
  }

  if (!roles.some((role) => ['admin', 'cruise_manager', 'template_manager'].includes(role))) {
    return <div>What are YOU doing here?</div>
  }

  const handleCopy = () => {
    const copy = { ...event_template }
    delete copy.id
    return props.createEventTemplate({ ...copy, event_name: `${copy.event_name.slice(0, MAX_NAME_LENGTH - 5)} Copy` })
  }

  const handleDelete = async () => {
    const result = await props.deleteEventTemplate(event_template.id)
    if (!result.error) {
      setOpened(false)
    }
    return result
  }

  const handleSelect = (records, checked) =>
    setSelected((before) => {
      const after = new Set(before)
      records.forEach(({ id }) => (checked ? after.add(id) : after.delete(id)))
      return after
    })

  const handleDeleteSelected = async () => {
    setDone(0)
    const result = await props.deleteEventTemplates(deleting, (count) => mounted.current && setDone(count))
    if (mounted.current) {
      setDone(0)
      // Opens the first one if the open one was deleted. Otherwise its form keeps any changes.
      if (event_template.id && !openID.current) {
        setOpened(false)
      }
    }
    return result
  }

  const names = (records) => records.map(({ event_name }) => event_name).join(', ')
  const systemOnes = (deleting || []).filter(({ system_template }) => system_template)
  const otherOnes = (deleting || []).filter(({ system_template }) => !system_template)
  const losesChanges = !!deleting && dirty && deleting.some(({ id }) => id === event_template.id)

  return (
    <React.Fragment>
      {deleting ? (
        <ConfirmModal
          title={`Delete ${templateCount(deleting.length)}?`}
          confirmLabel={done ? `${done} of ${deleting.length} done...` : `Delete ${templateCount(deleting.length)}`}
          onConfirm={handleDeleteSelected}
          onClose={() => setDeleting(null)}
        >
          {systemOnes.length ? (
            <React.Fragment>
              <p className='mb-0 text-warning'>
                <b>This includes {systemOnes.length === 1 ? '1 system template' : `${systemOnes.length} system templates`}:</b>
              </p>
              <p className='scroll-list'>{names(systemOnes)}</p>
              {otherOnes.length ? <b>Other templates:</b> : null}
            </React.Fragment>
          ) : null}
          {otherOnes.length ? <p className='scroll-list'>{names(otherOnes)}</p> : null}
          {losesChanges ? <p className='text-warning'>{`The changes to ${event_template.event_name} haven't been saved.`}</p> : null}
          <p className='mb-0'>This can&apos;t be undone. Events that were logged with them are kept.</p>
        </ConfirmModal>
      ) : null}
      <EventTemplateOptionsModal />
      <EventTemplatesImport onImported={props.fetchEventTemplates} unsavedID={dirty ? event_template.id : undefined} />
      <RecordPage
        list={{
          title: 'Event Templates',
          layout: 'template-rows',
          columns: COLUMNS,
          groups,
          searchTexts,
          selection: {
            selected,
            onSelect: handleSelect,
            onDelete: isAdmin ? () => setDeleting(event_templates.filter(({ id }) => selected.has(id))) : undefined
          },
          onImport: isAdmin ? () => props.showModal('importEventTemplates') : undefined,
          onSave: (records) => {
            const ids = records.map(({ id }) => id)
            fileDownload(
              JSON.stringify(
                event_templates.filter(({ id }) => ids.includes(id)),
                null,
                2
              ),
              'sealog_eventTemplateExport.json'
            )
          }
        }}
        record={{ id: event_template.id }}
        recordID={event_template.event_name}
        singular='template'
        dirty={dirty}
        ready={opened}
        deleteNote="This can't be undone. Events that were logged with it are kept."
        onOpen={({ id }) => props.initEventTemplate(id)}
        onAdd={props.leaveEventTemplateForm}
        onDelete={readOnly ? undefined : handleDelete}
        renderActions={(whenSaved) => (readOnly ? null : <RecordAction icon='copy' label='Copy' onClick={() => whenSaved(handleCopy)} />)}
        renderForm={(actions) => <EventTemplateForm actions={actions} readOnly={readOnly} />}
      />
    </React.Fragment>
  )
}

EventTemplates.propTypes = {
  createEventTemplate: PropTypes.func.isRequired,
  deleteEventTemplate: PropTypes.func.isRequired,
  deleteEventTemplates: PropTypes.func.isRequired,
  dirty: PropTypes.bool.isRequired,
  event_template: PropTypes.object.isRequired,
  event_templates: PropTypes.array.isRequired,
  fetchEventTemplates: PropTypes.func.isRequired,
  initEventTemplate: PropTypes.func.isRequired,
  leaveEventTemplateForm: PropTypes.func.isRequired,
  roles: PropTypes.array.isRequired,
  showModal: PropTypes.func.isRequired
}

const NO_ROLES = []

const mapStateToProps = (state) => ({
  dirty: isDirty('editEventTemplate')(state),
  event_template: state.event_template.event_template,
  event_templates: state.event_template.event_templates,
  roles: state.user.profile.roles || NO_ROLES
})

export default connect(mapStateToProps, mapDispatchToProps)(EventTemplates)
