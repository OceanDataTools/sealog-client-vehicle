import React, { Component } from 'react'
import PropTypes from 'prop-types'
import DataCard from './data_card'
import { formatAuxDataSourceName } from '../vocab'

class AuxDataCard extends Component {
  render() {
    const aux_data_points = this.props.aux_data.data_array.map((data, index) => {
      return (
        <div key={`${this.props.aux_data.data_source}_data_point_${index}`}>
          <span className='data-name'>{data.data_name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}:</span>{' '}
          <span className='float-end' style={{ wordWrap: 'break-word' }}>
            {data.data_value} {data.data_uom}
          </span>
          <br />
        </div>
      )
    })

    return (
      <DataCard {...this.props} name={this.props.aux_data.data_source} title={formatAuxDataSourceName(this.props.aux_data.data_source)}>
        {aux_data_points}
      </DataCard>
    )
  }
}

AuxDataCard.propTypes = {
  aux_data: PropTypes.object.isRequired,
  minimizedCards: PropTypes.array,
  onToggle: PropTypes.func,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

class AuxDataCards extends Component {
  render() {
    return this.props.aux_data.map((aux_data) => {
      return (
        <AuxDataCard
          aux_data={aux_data}
          key={`${aux_data.data_source}_col`}
          minimizedCards={this.props.minimizedCards}
          onToggle={this.props.onToggle}
          sm={this.props.sm}
          md={this.props.md}
          lg={this.props.lg}
          xl={this.props.xl}
        />
      )
    })
  }
}

AuxDataCards.propTypes = {
  aux_data: PropTypes.array.isRequired,
  minimizedCards: PropTypes.array,
  onToggle: PropTypes.func,
  sm: PropTypes.number,
  md: PropTypes.number,
  lg: PropTypes.number,
  xl: PropTypes.number
}

export default AuxDataCards
