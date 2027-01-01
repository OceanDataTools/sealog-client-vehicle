import React, { useEffect, useRef, useState } from 'react'
import { Client } from '@hapi/nes/lib/client'
import CopyToClipboard from 'react-copy-to-clipboard'
import PropTypes from 'prop-types'
import { Button, Modal } from 'react-bootstrap'
import { connectModal } from 'redux-modal'
import { authorizationHeader } from '../api'
import { WS_ROOT_URL } from '../client_settings'

// What the script's logging puts before each message
const LOG_PREFIX = /^\d{4}-\d\d-\d\d [\d:,.]+\s+(\w+) - /
const EXIT_MESSAGE = /^Process exited with code: (\S+)/

const parseLine = (line) => {
  const [prefix, level] = line.match(LOG_PREFIX) || ['']
  return {
    text: line.slice(prefix.length).replace(/\t/g, '  '),
    error: ['ERROR', 'CRITICAL'].includes(level) || /^(Traceback |\w*(Error|Exception): )/.test(line)
  }
}

const RESULTS = {
  finished: { text: 'Export finished', className: 'text-success' },
  errors: { text: 'Export finished with errors', className: 'text-warning' },
  failed: { text: 'Export failed', className: 'text-danger' },
  lost: {
    text: 'The connection to the server was lost. The export may still be running there.',
    className: 'text-warning'
  }
}

// Runs the server's export script and shows its output. onExport returns an error if the server refuses.
// The status is connecting, offline, ready, running, or one of the results.
const ExportModal = ({ show, title, singular, dirty = false, onExport, handleHide }) => {
  const [status, setStatus] = useState('connecting')
  const [lines, setLines] = useState([])
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)
  const clientRef = useRef(null)
  const outputRef = useRef(null)
  const following = useRef(true)
  // For the connection's handlers, which outlive a render
  const current = useRef({ status: 'connecting', failed: false })

  const changeStatus = (changed) => {
    current.current.status = changed
    setStatus(changed)
  }

  const connect = async () => {
    const client = new Client(WS_ROOT_URL)
    clientRef.current = client
    const isCurrent = () => clientRef.current === client
    changeStatus('connecting')
    client.onError = (err) => console.debug(err)
    client.onUpdate = (update) => {
      // Before this export starts, the output is of someone else's
      if (!isCurrent() || current.current.status !== 'running') {
        return
      }
      const received = String(update).split('\n')
      const exit = received.map((line) => line.match(EXIT_MESSAGE)).find(Boolean)
      const parsed = received.filter((line) => !EXIT_MESSAGE.test(line)).map(parseLine)
      current.current.failed = current.current.failed || parsed.some((line) => line.error)
      setLines((previous) => [...previous, ...parsed])
      if (exit) {
        changeStatus(exit[1] !== '0' ? 'failed' : current.current.failed ? 'errors' : 'finished')
      }
    }
    client.onDisconnect = () => {
      if (!isCurrent()) {
        return
      }
      if (current.current.status === 'running') {
        changeStatus('lost')
      } else if (current.current.status === 'ready') {
        // The server disconnects everyone when someone's export ends
        connect()
      }
    }
    try {
      await client.connect({ auth: authorizationHeader, reconnect: false })
      await client.request('/ws/execute_output')
      isCurrent() && changeStatus('ready')
    } catch (err) {
      console.debug(err)
      isCurrent() && changeStatus('offline')
    }
  }

  const disconnect = () => {
    const client = clientRef.current
    clientRef.current = null
    client && client.disconnect()
  }

  useEffect(() => {
    connect()
    return disconnect
  }, [])

  // Follows the newest line, unless the user scrolled up to read
  useEffect(() => {
    if (outputRef.current && following.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight
    }
  }, [lines, status])

  const handleScroll = ({ target }) => {
    following.current = target.scrollHeight - target.scrollTop - target.clientHeight < 20
  }

  const handleExport = async () => {
    setError(null)
    setLines([])
    current.current.failed = false
    following.current = true
    changeStatus('running')
    const result = await onExport()
    if (result && result.error && clientRef.current) {
      const { response } = result.error
      const busy = response && response.status === 409
      setLines([])
      setError(
        busy
          ? 'Another export is already running. Try again when it has finished.'
          : (response && response.data && response.data.message) || "The server didn't answer. Check that it is running."
      )
      changeStatus(response ? 'ready' : 'offline')
    }
  }

  const handleRetry = () => {
    setError(null)
    disconnect()
    connect()
  }

  const result = RESULTS[status]
  const started = status === 'running' || !!result

  return (
    <Modal show={show} onHide={handleHide} size={started ? 'lg' : undefined}>
      <Modal.Header closeButton>
        <Modal.Title>{title}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error ? (
          <p className='text-danger' role='alert'>
            {error}
          </p>
        ) : null}
        {!started ? (
          <React.Fragment>
            {status === 'offline' && !error ? (
              <p className='text-danger' role='alert'>
                Could not connect to the server&apos;s live updates, which show the export&apos;s progress.
              </p>
            ) : null}
            <p className='mb-0'>
              Runs the export script on the server and saves this {singular}&apos;s files there. Nothing is downloaded to this computer.
            </p>
            {dirty ? <p className='text-warning mt-2 mb-0'>Your unsaved changes won&apos;t be included.</p> : null}
          </React.Fragment>
        ) : (
          <React.Fragment>
            <p className={result ? result.className : ''} role='status'>
              {result ? result.text : 'Exporting...'}
            </p>
            <pre className='export-output' ref={outputRef} onScroll={handleScroll} tabIndex={0}>
              {lines.map((line, index) => (
                <div key={index} className={line.error ? 'text-danger' : undefined}>
                  {line.text || ' '}
                </div>
              ))}
            </pre>
            {status === 'running' ? <div className='export-note'>You can close this. The export carries on without it.</div> : null}
          </React.Fragment>
        )}
      </Modal.Body>
      <Modal.Footer>
        {started && lines.length ? (
          <CopyToClipboard text={lines.map(({ text }) => text).join('\n')} onCopy={() => setCopied(true)}>
            <Button size='sm' variant='text' className='me-auto'>
              {copied ? 'Copied' : 'Copy output'}
            </Button>
          </CopyToClipboard>
        ) : null}
        <Button size='sm' variant='secondary' onClick={handleHide}>
          {started ? 'Close' : 'Cancel'}
        </Button>
        {status === 'offline' ? (
          <Button size='sm' variant='primary' onClick={handleRetry}>
            Try again
          </Button>
        ) : null}
        {status === 'ready' || status === 'connecting' ? (
          <Button size='sm' variant='primary' disabled={status === 'connecting'} onClick={handleExport}>
            Export
          </Button>
        ) : null}
      </Modal.Footer>
    </Modal>
  )
}

ExportModal.propTypes = {
  dirty: PropTypes.bool,
  handleHide: PropTypes.func.isRequired,
  onExport: PropTypes.func.isRequired,
  show: PropTypes.bool.isRequired,
  singular: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired
}

export default connectModal({ name: 'export' })(ExportModal)
