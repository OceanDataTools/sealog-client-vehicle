import React, { Component } from 'react'
import { connect } from 'react-redux'
import { change, formValueSelector } from 'redux-form'
import moment from 'moment'
import PropTypes from 'prop-types'
import { get_id_conventions, get_next_record_id, get_sequences } from '../api'
import { conventionWarning, recordConvention } from '../id_conventions'
import { nextIdWarning } from '../sequences'

// Gives a cruise or lowering form (form) what it needs for its ID field (name)
// as the idCheck prop: { placeholder, note, error, warn(value) }. With a
// sequence, a new record's ID is filled in with the next one for its start
// time, until the user types another. Only admins create records.
export const withRecordId = (Form, { form, name, record }) => {
  class WithRecordId extends Component {
    constructor(props) {
      super(props)

      this.state = { convention: recordConvention([], name), format: undefined, next: null }
      this.filled = null
      this.idCheck = this.makeIdCheck()
    }

    async componentDidMount() {
      const convention = recordConvention(await get_id_conventions(), name)
      const sequence = convention.sequence && (await get_sequences()).find((item) => item.name === convention.sequence)
      if (!this.unmounted) {
        this.setState({ convention, format: sequence ? sequence.format : undefined }, () => this.fetchNext())
      }
    }

    componentDidUpdate(prevProps) {
      if (
        prevProps.recordId !== this.props.recordId ||
        prevProps.isAdmin !== this.props.isAdmin ||
        this.startTs(prevProps) !== this.startTs(this.props)
      ) {
        this.fetchNext()
      }
    }

    componentWillUnmount() {
      this.unmounted = true
    }

    startTs({ start_ts }) {
      const ts = start_ts && moment.utc(start_ts, moment.isMoment(start_ts) ? undefined : moment.ISO_8601)
      return ts && ts.isValid() ? ts.toISOString() : undefined
    }

    async fetchNext() {
      // Replies can arrive out of order: only the latest request's is used
      const request = (this.request = (this.request || 0) + 1)
      const suggests = this.state.convention.sequence && this.props.isAdmin && !this.props.recordId
      const response = suggests ? await get_next_record_id(name, this.startTs(this.props)) : null
      if (this.unmounted || request !== this.request) {
        return
      }

      this.setState({ next: response && (response.data || { error: response.error }) })
      const id = (response && response.data && response.data.id) || ''
      const { value } = this.props
      if (suggests && (!value || value === this.filled) && id !== (value || '')) {
        this.props.dispatch(change(form, name, id))
      }
      this.filled = suggests ? id : null
    }

    makeIdCheck() {
      const { convention, format, next } = this.state
      return {
        placeholder: convention.example,
        note: next && next.id ? `Next from the ${convention.sequence} sequence: ${next.id}. Edit it to use another ID.` : null,
        error: next && next.error ? `No ID to suggest (${next.error}): type one instead.` : null,
        warn: (value) => (next && next.id ? nextIdWarning(value, next, format, 'suggested') : conventionWarning(convention, value, 'ID'))
      }
    }

    render() {
      // The same object until something changes, so the form can tell
      if (this.checkedState !== this.state) {
        this.checkedState = this.state
        this.idCheck = this.makeIdCheck()
      }

      // eslint-disable-next-line no-unused-vars
      const { recordId, isAdmin, start_ts, value, dispatch, ...props } = this.props
      return <Form {...props} idCheck={this.idCheck} />
    }
  }

  WithRecordId.propTypes = {
    dispatch: PropTypes.func.isRequired,
    isAdmin: PropTypes.bool,
    recordId: PropTypes.string,
    start_ts: PropTypes.oneOfType([PropTypes.object, PropTypes.string]),
    value: PropTypes.string
  }

  const select = formValueSelector(form)
  return connect((state) => ({
    recordId: record(state).id,
    isAdmin: (state.user.profile.roles || []).includes('admin'),
    start_ts: select(state, 'start_ts'),
    value: select(state, name)
  }))(WithRecordId)
}

// The note under the ID field
export const renderIdNote = ({ note, error }) =>
  note || error ? <small className={`d-block pb-2 ${error ? 'text-danger' : 'text-muted'}`}>{error || note}</small> : null
