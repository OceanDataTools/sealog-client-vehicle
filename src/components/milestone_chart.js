import React, { useEffect, useRef, useState } from 'react'
import Highcharts from 'highcharts'
import HighchartsReact from 'highcharts-react-official'
import moment from 'moment'
import PropTypes from 'prop-types'
import { applyChartTheme, themeColor } from '../theme_colors'

const toMs = (ts) => moment.utc(ts).valueOf()

// What was logged, for the tooltip
const describe = ({ event_value, event_free_text, event_options = [] }) => {
  const milestone = event_options.find(({ event_option_name }) => event_option_name === 'milestone')
  return [event_value, milestone && milestone.event_option_value, event_free_text].filter(Boolean).join(': ')
}

// The depths of a lowering with a line for each milestone. points have a ts, depth and event. setting
// is the milestone that the next click sets.
const MilestoneChart = ({ points, lowering, milestones, setting, onHover, onSelect }) => {
  applyChartTheme(Highcharts)
  const chartRef = useRef(null)
  const resettingZoom = useRef(false)
  const current = useRef({})
  current.current = { setting, onHover, onSelect }

  const [options] = useState(() => {
    const first = points[0].ts
    const last = points[points.length - 1].ts
    const stop = toMs(lowering.stop_ts)
    return {
      title: { text: null },
      chart: {
        height: 210,
        spacingTop: 8,
        zooming: { type: 'x' },
        events: {
          click: (event) => {
            if (!resettingZoom.current) {
              current.current.onSelect(event.xAxis[0].value)
            }
          },
          // The reset zoom button's click also reaches the chart
          selection: (event) => {
            if (event.resetSelection) {
              resettingZoom.current = true
              setTimeout(() => {
                resettingZoom.current = false
              })
            }
          }
        }
      },
      credits: { enabled: false },
      exporting: { enabled: false },
      legend: { enabled: false },
      series: [{ data: points.map(({ ts, depth }) => [ts, depth]), name: 'Depth' }],
      tooltip: {
        formatter: function () {
          const { event } = points[this.point.index]
          const label = current.current.setting && current.current.setting.label
          return [
            moment.utc(this.x).format('YYYY-MM-DD HH:mm:ss'),
            `<b>${Math.round(this.y).toLocaleString('en-US')} m</b>`,
            describe(event),
            label && `<b>Click to set ${label}</b>`
          ]
            .filter(Boolean)
            .join('<br/>')
        }
      },
      xAxis: {
        type: 'datetime',
        crosshair: true,
        min: Math.min(first, toMs(lowering.start_ts)),
        // The stop time of a lowering in progress can be far away
        max: stop > Date.now() ? last : Math.max(last, stop),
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
          marker: { enabled: false },
          turboThreshold: 0,
          events: {
            click: (event) => current.current.onSelect(event.point.x),
            mouseOut: () => current.current.onHover(null)
          },
          point: {
            events: {
              mouseOver: function () {
                current.current.onHover(this.x)
              }
            }
          }
        }
      }
    }
  })

  const times = milestones.map(({ ts }) => ts).join()
  useEffect(() => {
    const axis = chartRef.current.chart.xAxis[0]
    milestones.forEach(({ name, label, ts }) => {
      axis.removePlotLine(name)
      if (!ts) {
        return
      }
      const active = !!setting && setting.name === name
      // The first and last labels are at the bottom, where they don't touch those next to them. Near the
      // right edge labels are on the other side of the line.
      const atBottom = name === 'start_ts' || name === 'stop_ts'
      const atEnd = ts > axis.min + (axis.max - axis.min) * 0.9
      axis.addPlotLine({
        id: name,
        color: themeColor(active ? 'here' : 'title'),
        width: active ? 2 : 1,
        value: ts,
        zIndex: active ? 5 : 4,
        label: {
          text: label,
          rotation: 90,
          x: atEnd ? -10 : 4,
          y: atBottom ? -4 : 4,
          verticalAlign: atBottom ? 'bottom' : 'top',
          textAlign: atBottom ? 'right' : 'left',
          style: { color: themeColor(active ? 'here' : 'label'), fontSize: '10px' }
        }
      })
    })
  }, [times, setting])

  return (
    <HighchartsReact
      ref={chartRef}
      highcharts={Highcharts}
      options={options}
      allowChartUpdate={false}
      containerProps={{ className: `milestone-chart ${setting ? 'setting' : ''}` }}
    />
  )
}

MilestoneChart.propTypes = {
  lowering: PropTypes.object.isRequired,
  milestones: PropTypes.array.isRequired,
  onHover: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  points: PropTypes.array.isRequired,
  setting: PropTypes.object
}

export default MilestoneChart
