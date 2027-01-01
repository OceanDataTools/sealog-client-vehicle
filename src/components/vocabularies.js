import React, { useEffect, useRef, useState } from 'react'
import { connect } from 'react-redux'
import { Alert, Badge } from 'react-bootstrap'
import PropTypes from 'prop-types'
import { Client } from '@hapi/nes/lib/client'
import ImportFileModal from './import_file_modal'
import RecordAction from './record_action'
import RecordPage from './record_page'
import VocabularyAddModal from './vocabulary_add_modal'
import VocabularyForm from './vocabulary_form'
import VocabularyReportModal from './vocabulary_report_modal'
import { delete_vocabulary, export_vocabularies, get_vocabularies, import_vocabularies, refresh_vocabulary } from '../api'
import { WS_ROOT_URL } from '../client_settings'
import history from '../history'
import { apiErrorMessage, connectWSClient } from '../utils'
import { VOCABULARY_EDIT_ROLES } from '../vocabularies'
import * as mapDispatchToProps from '../actions'

// Vocabularies that can be refreshed: NVS collections (including the seed bundle's copies) and ones
// pulled from a URL
const REFRESHABLE_SOURCES = ['nvs', 'seed', 'url']

const SOURCE_LABELS = {
  nvs: 'NVS',
  seed: 'NVS (bundled)',
  import: 'Imported',
  local: 'Local',
  url: 'URL'
}

const sourceLabel = ({ source }) => SOURCE_LABELS[source] || source

const searchTexts = (vocabulary) => [vocabulary.collection, vocabulary.title, sourceLabel(vocabulary)]

const termCount = ({ visible_count, term_count }) => (visible_count === term_count ? term_count : `${visible_count} / ${term_count}`)

const COLUMNS = [
  { label: 'Code', render: ({ collection }) => collection },
  { label: 'Title', render: ({ title }) => <span title={title}>{title}</span> },
  {
    label: 'Source',
    className: 'optional-column',
    render: (vocabulary) => <Badge bg={vocabulary.source === 'local' ? 'success' : 'secondary'}>{sourceLabel(vocabulary)}</Badge>
  },
  {
    label: 'Terms',
    className: 'text-end',
    render: (vocabulary) => (
      <span title={`${vocabulary.visible_count} of ${vocabulary.term_count} terms shown`}>{termCount(vocabulary)}</span>
    )
  }
]

const errorText = (error, prefix) => {
  const unreachable = error.response && error.response.status === 502
  return `${prefix}: ${apiErrorMessage(error)}${unreachable ? ' The cached copy is unchanged.' : ''}`
}

const openVocabulary = (code) => history.push(`/vocabularies/${encodeURIComponent(code)}`)

// The controlled vocabularies, with the terms of the one in the address (or the first one) beside them
const Vocabularies = ({ match, roles, showModal }) => {
  const [vocabularies, setVocabularies] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [importing, setImporting] = useState(false)
  const [refreshing, setRefreshing] = useState(null)
  const [listError, setListError] = useState(null)
  // What happened to a vocabulary: { code, error, retained }
  const [result, setResult] = useState({})
  const lastCode = useRef(null)
  const mounted = useRef(true)
  const isAdmin = roles.includes('admin')

  const fetchVocabularies = async () => {
    const fetched = await get_vocabularies()
    mounted.current && setVocabularies(fetched)
  }

  useEffect(() => {
    const client = new Client(`${WS_ROOT_URL}`)
    fetchVocabularies()
    connectWSClient(client, { '/ws/status/updateVocabularies': fetchVocabularies })
    return () => {
      mounted.current = false
      client.disconnect()
    }
  }, [])

  const all = vocabularies || []
  // The menu link has no code, and keeps the open one
  const code = match.params.code || lastCode.current || (all[0] && all[0].collection)
  const vocabulary = all.find(({ collection }) => collection === code)

  useEffect(() => {
    lastCode.current = code
    // So that the Back button returns to it
    if (code && !match.params.code && !dirty) {
      history.replace(`/vocabularies/${encodeURIComponent(code)}`)
    }
  }, [code, match.params.code, dirty])

  if (!roles.length) {
    return <div>Loading...</div>
  }

  if (!roles.some((role) => VOCABULARY_EDIT_ROLES.includes(role))) {
    return <div>What are YOU doing here?</div>
  }

  const showReports = (reports, title) => showModal('vocabularyReport', { reports, title })

  const handleRefresh = async () => {
    setResult({})
    setRefreshing(code)
    const response = await refresh_vocabulary(code)
    if (!mounted.current) {
      return
    }
    setRefreshing(null)
    if (response.error) {
      setResult({ code, error: errorText(response.error, `Could not refresh ${code}`) })
      return
    }
    showReports([response.data], `Refreshed ${code}`)
    fetchVocabularies()
  }

  const handleDownload = async () => {
    setResult({})
    const response = await export_vocabularies([code])
    if (response.error && mounted.current) {
      setResult({ code, error: errorText(response.error, 'Could not download') })
    }
  }

  const handleDownloadList = async (records) => {
    setListError(null)
    const response = await export_vocabularies(records.length === all.length ? [] : records.map(({ collection }) => collection))
    if (response.error && mounted.current) {
      setListError(errorText(response.error, 'Could not download'))
    }
  }

  const handleDelete = async () => {
    setResult({})
    const response = await delete_vocabulary(code)
    if (response.error) {
      return { error: errorText(response.error, `Could not delete ${code}`) }
    }
    const kept = response.data && response.data.action === 'retained'
    await fetchVocabularies()
    if (!mounted.current) {
      return
    }
    if (kept) {
      setResult({ code, retained: response.data.retained })
    } else {
      lastCode.current = null
      history.push('/vocabularies')
    }
  }

  const handleImport = async (file) => {
    const response = await import_vocabularies(file)
    if (response.error) {
      return { error: errorText(response.error, `Could not import ${file.name}`) }
    }
    if (mounted.current) {
      showReports(response.data, `Imported ${file.name}`)
      fetchVocabularies()
    }
  }

  const handleAdd = () =>
    showModal('vocabularyAdd', {
      canPull: isAdmin,
      handleDone: async (added, fromUrl) => {
        if (fromUrl) {
          showReports([added], `Added ${added.collection}`)
        }
        await fetchVocabularies()
        mounted.current && openVocabulary(added.collection)
      }
    })

  // What a refresh, download or delete of the open one led to
  const renderResult = () => {
    if (result.code !== code) {
      return null
    }
    if (result.error) {
      return (
        <Alert variant='danger' dismissible onClose={() => setResult({})}>
          {result.error}
        </Alert>
      )
    }
    const { retained } = result
    return (
      <Alert variant='warning' dismissible onClose={() => setResult({})}>
        {code} wasn&apos;t deleted: {retained.length} term{retained.length === 1 ? '' : 's'} recorded on events{' '}
        {retained.length === 1 ? 'was' : 'were'} kept, marked deprecated, so those events still resolve. Its other terms were deleted.
        <details className='mt-1'>
          <summary>Kept terms</summary>
          <small className='scroll-list d-block'>{retained.join(', ')}</small>
        </details>
      </Alert>
    )
  }

  return (
    <React.Fragment>
      <VocabularyAddModal />
      <VocabularyReportModal />
      {importing ? (
        <ImportFileModal
          title='Import Vocabularies'
          accept='.json,.gz,application/json,application/gzip'
          onImport={handleImport}
          onClose={() => setImporting(false)}
        >
          <p>
            Select a vocabulary file downloaded from Sealog (.json or .json.gz). Vocabularies in it that this server already has are
            replaced.
          </p>
        </ImportFileModal>
      ) : null}
      <RecordPage
        className='wide-form'
        list={{
          title: 'Vocabularies',
          layout: 'vocabulary-rows',
          columns: COLUMNS,
          groups: [{ records: all.map((item) => ({ ...item, id: item.collection })) }],
          searchTexts,
          addButtons: <RecordAction icon='plus' label='Add' onClick={handleAdd} />,
          notice: listError ? (
            <div className='record-notice'>
              <Alert variant='danger' dismissible onClose={() => setListError(null)}>
                {listError}
              </Alert>
            </div>
          ) : null,
          note: (
            <React.Fragment>
              Vocabulary content from the NERC Vocabulary Server is licensed under{' '}
              <a href='https://creativecommons.org/licenses/by/4.0/' target='_blank' rel='noreferrer'>
                CC BY 4.0
              </a>
              .
            </React.Fragment>
          ),
          onImport: () => setImporting(true),
          onSave: handleDownloadList
        }}
        record={{ id: vocabulary ? code : undefined }}
        recordID={code}
        singular='vocabulary'
        dirty={dirty}
        ready={!!vocabularies}
        deleteNote="This also deletes its terms, and can't be undone. Terms recorded on events are kept, marked deprecated."
        onOpen={({ collection }) => openVocabulary(collection)}
        onDelete={isAdmin ? handleDelete : undefined}
        renderActions={() => (
          <React.Fragment>
            {REFRESHABLE_SOURCES.includes(vocabulary.source) ? (
              <RecordAction
                icon='sync-alt'
                label={refreshing === code ? 'Refreshing…' : 'Refresh'}
                title='Get the latest version from its source'
                disabled={!!refreshing}
                onClick={handleRefresh}
              />
            ) : null}
            <RecordAction icon='download' label='Download' title='Save this vocabulary as a file' onClick={handleDownload} />
          </React.Fragment>
        )}
        renderForm={(actions) =>
          code ? (
            <VocabularyForm
              key={code}
              actions={actions}
              code={code}
              notice={renderResult()}
              showModal={showModal}
              onChange={fetchVocabularies}
              onDirty={setDirty}
            />
          ) : null
        }
      />
    </React.Fragment>
  )
}

Vocabularies.propTypes = {
  match: PropTypes.object.isRequired,
  roles: PropTypes.array.isRequired,
  showModal: PropTypes.func.isRequired
}

const NO_ROLES = []

const mapStateToProps = (state) => ({ roles: state.user.profile.roles || NO_ROLES })

export default connect(mapStateToProps, mapDispatchToProps)(Vocabularies)
