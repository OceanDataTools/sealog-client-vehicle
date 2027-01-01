import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { isDirty } from 'redux-form'
import fileDownload from 'js-file-download'
import PropTypes from 'prop-types'
import EventTemplateForm from './event_template_form'
import EventTemplateOptionsModal from './event_template_options_modal'
import ImportFromFileModal from './import_from_file_modal'
import RecordAction from './record_action'
import RecordPage from './record_page'
import { create_event_template, get_event_templates } from '../api'
import { DEFAULT_EVENT_TEMPLATE_BUTTON_COLOR } from '../client_settings'
import { apiErrorData } from '../utils'
import { alreadyHere } from '../import_reasons'
import * as mapDispatchToProps from '../actions'

const MAX_NAME_LENGTH = 32

const insertEventTemplate = async ({
  id,
  event_name,
  event_value,
  event_free_text_required = false,
  event_options = [],
  system_template = false,
  template_categories = [],
  admin_only = false,
  disabled = false,
  event_button_color
}) => {
  const existing = id && (await get_event_templates({}, id))
  if (existing) {
    return { skipped: alreadyHere(event_name, existing.event_name) }
  }

  const response = await create_event_template({
    id,
    event_name,
    event_value,
    event_free_text_required,
    event_options,
    system_template,
    template_categories: template_categories.map((category) => category.trim().toLowerCase()),
    admin_only,
    disabled,
    event_button_color
  })

  return response.success ? { imported: true } : { error: apiErrorData(response.error) }
}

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
  const mounted = useRef(true)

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

  return (
    <React.Fragment>
      <EventTemplateOptionsModal />
      <ImportFromFileModal
        title='Import Event Templates'
        description='Select a file downloaded from this page (.json). Templates that are already here are skipped.'
        handleExit={props.fetchEventTemplates}
        nameOf={({ event_name }) => event_name}
        insertItem={insertEventTemplate}
      />
      <RecordPage
        list={{
          title: 'Event Templates',
          layout: 'template-rows',
          columns: COLUMNS,
          groups,
          searchTexts,
          onImport: isAdmin ? () => props.showModal('importFromFileModal') : undefined,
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
