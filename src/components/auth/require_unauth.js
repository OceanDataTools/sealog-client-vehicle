import React, { Component } from 'react'
import { connect } from 'react-redux'
import PropTypes from 'prop-types'
import * as mapDispatchToProps from '../../actions'

export default (ComposedComponent) => {
  class Unauthentication extends Component {
    constructor(props, context) {
      super(props, context)
    }

    returnToPage() {
      const { state } = this.props.location
      this.props.gotoAfterLogin(state && state.returnTo)
    }

    componentDidMount() {
      if (this.props.authenticated) {
        this.returnToPage()
      }
    }

    componentDidUpdate() {
      if (this.props.authenticated) {
        this.returnToPage()
      }
    }

    render() {
      return <ComposedComponent {...this.props} />
    }
  }

  Unauthentication.contextTypes = {
    router: PropTypes.object
  }

  Unauthentication.propTypes = {
    authenticated: PropTypes.bool.isRequired,
    gotoAfterLogin: PropTypes.func.isRequired,
    location: PropTypes.object.isRequired
  }

  const mapStateToProps = (state) => {
    return { authenticated: state.auth.authenticated }
  }

  return connect(mapStateToProps, mapDispatchToProps)(Unauthentication)
}
