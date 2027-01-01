import React, { Component } from 'react'
import Highcharts from 'highcharts'
import HighchartsReact from 'highcharts-react-official'
import moment from 'moment'
import PropTypes from 'prop-types'
import { get_events_by_lowering } from '../api'
import { POSITION_DATASOURCES } from '../client_settings'
import { applyChartTheme, themeColor } from '../theme_colors'

const SELECTED_LINE = 'selected_event'

// The depth in a position record, or null. Records that are all zeros are from
// before the vehicle had a fix.
export const recordDepth = ({ data_array }) => {
  const value = (name) => parseFloat((data_array.find((data) => data.data_name === name) || {}).data_value)
  const depth = value('depth')
  return Number.isFinite(depth) && (depth !== 0 || value('latitude') || value('longitude')) ? depth : null
}

// The selected event's depth as text, or null
export const formatEventDepth = (event) => {
  for (const datasource of POSITION_DATASOURCES) {
    const record = (event.aux_data || []).find((aux_data) => aux_data.data_source === datasource)
    const depth = record ? recordDepth(record) : null
    if (depth !== null) {
      return `${Math.round(depth).toLocaleString('en-US')} m`
    }
  }
  return null
}

class DepthProfile extends Component {
  constructor(props) {
    super(props)
    applyChartTheme(Highcharts)

    this.state = { options: null, loading: true }
    this.chartRef = React.createRef()
    this.resettingZoom = false
  }

  componentDidMount() {
    this.initProfile()
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevProps.selectedEvent !== this.props.selectedEvent || prevState.options !== this.state.options) {
      this.markSelectedEvent()
    }
  }

  componentWillUnmount() {
    this.unmounted = true
  }

  async initProfile() {
    // Position records don't include the time. Get every event, not only the filtered ones.
    const events = await get_events_by_lowering({}, this.props.id)
    const times = new Map(events.map((event) => [event.id, moment.utc(event.ts).valueOf()]))

    let data = []
    for (const datasource of POSITION_DATASOURCES) {
      data = (await this.props.getPositions(datasource))
        .map((record) => [times.get(record.event_id), recordDepth(record)])
        .filter(([ts, depth]) => ts !== undefined && depth !== null)
        .sort((a, b) => a[0] - b[0])
      if (data.length) {
        break
      }
    }

    if (!this.unmounted) {
      this.setState({ loading: false, options: data.length ? this.buildOptions(data) : null })
    }
  }

  buildOptions(data) {
    return {
      title: { text: null },
      chart: {
        zooming: { type: 'x' },
        events: {
          click: (event) => {
            if (!this.resettingZoom) {
              this.props.onSelectTime(event.xAxis[0].value)
            }
          },
          // The reset zoom button's click also reaches the chart. Don't select an event for it.
          selection: (event) => {
            if (event.resetSelection) {
              this.resettingZoom = true
              setTimeout(() => {
                this.resettingZoom = false
              })
            }
          }
        }
      },
      credits: { enabled: false },
      exporting: { enabled: false },
      legend: { enabled: false },
      series: [{ data, name: 'Depth' }],
      tooltip: {
        formatter: function () {
          return `${moment.utc(this.x).format('YYYY-MM-DD HH:mm:ss')}<br/><b>${Math.round(this.y).toLocaleString('en-US')} m</b>`
        }
      },
      xAxis: {
        type: 'datetime',
        crosshair: true,
        labels: {
          formatter: function () {
            const time = moment.utc(this.value)
            return time.format(time.format('HH:mm') === '00:00' ? 'MMM D' : 'HH:mm')
          }
        }
      },
      yAxis: { title: { text: null }, labels: { format: '{value} m' }, min: 0, endOnTick: false, reversed: true },
      plotOptions: {
        series: {
          animation: false,
          cursor: 'pointer',
          marker: { enabled: false },
          events: { click: (event) => this.props.onSelectTime(event.point.x) }
        }
      }
    }
  }

  markSelectedEvent() {
    const chart = this.chartRef.current && this.chartRef.current.chart
    if (!chart) {
      return
    }

    chart.xAxis[0].removePlotLine(SELECTED_LINE)
    if (this.props.selectedEvent.ts) {
      chart.xAxis[0].addPlotLine({
        id: SELECTED_LINE,
        color: themeColor('here'),
        width: 2,
        value: moment.utc(this.props.selectedEvent.ts).valueOf(),
        zIndex: 5
      })
    }
  }

  render() {
    if (this.state.loading) {
      return <div className='depth-profile p-2'>Loading depths...</div>
    }

    // Without depths, leave the space to the map
    if (!this.state.options) {
      return null
    }

    return (
      <HighchartsReact
        ref={this.chartRef}
        highcharts={Highcharts}
        options={this.state.options}
        allowChartUpdate={false}
        containerProps={{ className: 'depth-profile' }}
      />
    )
  }
}

DepthProfile.propTypes = {
  getPositions: PropTypes.func.isRequired,
  id: PropTypes.string.isRequired,
  onSelectTime: PropTypes.func.isRequired,
  selectedEvent: PropTypes.object.isRequired
}

export default DepthProfile
