import React, { Component } from 'react'
import PropTypes from 'prop-types'
import { get_lowerings } from '../api'
import { isDatabaseID } from '../utils'
import { _lowering_ } from '../vocab'

// Lets a review page be opened with a lowering ID (/review_replay/CHR0001) or a
// database ID. The page itself always gets the database ID.
export default (ComposedComponent) => {
  class ResolveReviewID extends Component {
    constructor(props) {
      super(props)

      this.state = { id: null, error: null }
    }

    componentDidMount() {
      this.resolve()
    }

    componentDidUpdate(prevProps) {
      if (prevProps.match.params.id !== this.props.match.params.id) {
        this.setState({ id: null, error: null })
        this.resolve()
      }
    }

    componentWillUnmount() {
      this.unmounted = true
    }

    async resolve() {
      const param = this.props.match.params.id
      if (isDatabaseID(param)) {
        this.setState({ id: param })
        return
      }

      let name = param
      try {
        name = decodeURIComponent(param)
      } catch {
        // Not encoded, use it as it is
      }

      const matches = await get_lowerings({ lowering_id: encodeURIComponent(name) })
      if (this.unmounted || param !== this.props.match.params.id) {
        return
      }

      if (matches.length === 1) {
        this.setState({ id: matches[0].id })
      } else {
        this.setState({
          error: matches.length
            ? `More than one ${_lowering_} has the ID "${name}". Please select it from the review page.`
            : `The ${_lowering_} "${name}" wasn't found, or you don't have access to it.`
        })
      }
    }

    render() {
      if (this.state.error) {
        return <div className='pt-4 text-center text-warning'>{this.state.error}</div>
      }

      if (!this.state.id) {
        return <div className='pt-4 text-center'>Loading...</div>
      }

      const match = { ...this.props.match, params: { ...this.props.match.params, id: this.state.id } }
      return <ComposedComponent {...this.props} match={match} key={this.state.id} />
    }
  }

  ResolveReviewID.propTypes = {
    match: PropTypes.object.isRequired
  }

  return ResolveReviewID
}
