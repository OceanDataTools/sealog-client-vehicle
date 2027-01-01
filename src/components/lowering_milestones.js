import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Field } from 'redux-form'
import { Button } from 'react-bootstrap'
import moment from 'moment'
import PropTypes from 'prop-types'
import { recordDepth } from './depth_profile'
import { isValidDate, renderDateTimePicker, renderTextField } from './form_elements'
import MilestoneChart from './milestone_chart'
import TracklineMap from './trackline_map'
import { get_event_aux_data_by_lowering, get_events_by_lowering } from '../api'
import { POSITION_DATASOURCES } from '../client_settings'
import { ABORT_MILESTONE, MILESTONES, START_MILESTONE, STOP_MILESTONE } from '../milestones'
import { _lowering_ } from '../vocab'

const META = 'lowering_additional_meta'
const TIME_FORMAT = 'HH:mm:ss.SSS'
const SIDES = ['north', 'east', 'south', 'west']

const TIMES = [
  { name: 'start_ts', label: START_MILESTONE.label, required: true },
  ...MILESTONES.map(({ name, label }) => ({ name: `${META}.milestones.${name}`, label })),
  { name: 'stop_ts', label: STOP_MILESTONE.label, required: true },
  { name: `${META}.milestones.${ABORT_MILESTONE.name}`, label: ABORT_MILESTONE.label }
]

const isSet = (value) => value !== undefined && value !== null && value !== ''

// The form has a field for each side of the bounding box, which is saved as a list
export const toFormValues = (lowering) => {
  const meta = lowering[META] || {}
  if (!meta.stats) {
    return { ...lowering, [META]: meta }
  }
  const box = meta.stats.bounding_box || []
  return {
    ...lowering,
    [META]: { ...meta, stats: { ...meta.stats, bounding_box: Object.fromEntries(SIDES.map((side, i) => [side, box[i]])) } }
  }
}

export const fromFormValues = (values) => {
  const meta = { ...values[META] }
  if (meta.stats) {
    const { bounding_box = {}, max_depth } = meta.stats
    const box = SIDES.map((side) => bounding_box[side])
    meta.stats = {
      ...meta.stats,
      max_depth: isSet(max_depth) ? Number(max_depth) : null,
      bounding_box: box.every(isSet) ? box.map(Number) : []
    }
  }
  if (meta.milestones) {
    meta.milestones = Object.fromEntries(
      Object.entries(meta.milestones).map(([name, ts]) => [name, isSet(ts) ? moment.utc(ts).toISOString() : null])
    )
  }
  return { ...values, [META]: meta }
}

// The errors in the milestones and stats
export const validateMilestones = ({ start_ts, stop_ts, [META]: meta = {} }) => {
  const { milestones = {}, stats = {} } = meta
  const errors = { milestones: {}, stats: { bounding_box: {} } }

  let previous = null
  ;[...MILESTONES, ABORT_MILESTONE].forEach(({ name, label }) => {
    const ts = milestones[name]
    if (!isSet(ts)) {
      return
    }
    if (!isValidDate(ts)) {
      errors.milestones[name] = 'Invalid timestamp'
      return
    }
    if (moment.utc(ts).isBefore(start_ts) || moment.utc(ts).isAfter(stop_ts)) {
      errors.milestones[name] = `Must be between ${START_MILESTONE.label} and ${STOP_MILESTONE.label}`
    } else if (previous && name !== ABORT_MILESTONE.name && moment.utc(ts).isBefore(previous.ts)) {
      errors.milestones[name] = `Must be after ${previous.label}`
    }
    previous = { ts, label }
  })

  if (isSet(stats.max_depth) && !(Number(stats.max_depth) >= 0)) {
    errors.stats.max_depth = 'Must be a number of meters'
  }

  const box = stats.bounding_box || {}
  if (SIDES.some((side) => isSet(box[side]))) {
    SIDES.forEach((side) => {
      const limit = side === 'north' || side === 'south' ? 90 : 180
      if (!isSet(box[side])) {
        errors.stats.bounding_box[side] = 'Required'
      } else if (!(Math.abs(Number(box[side])) <= limit)) {
        errors.stats.bounding_box[side] = `Must be within ±${limit}`
      }
    })
    if (Number(box.south) > Number(box.north)) {
      errors.stats.bounding_box.south = 'Must be below north'
    }
  }
  return errors
}

// The corners of the box in the form for the map, or undefined while it isn't complete and valid
const boxCorners = (box) => {
  const stats = { bounding_box: box }
  const { bounding_box: errors } = validateMilestones({ lowering_additional_meta: { stats } }).stats
  if (!box || !SIDES.every((side) => isSet(box[side]) && !errors[side])) {
    return undefined
  }
  const [north, east, south, west] = SIDES.map((side) => Number(box[side]))
  // Leaflet needs a box across the 180th meridian to continue past it
  return [
    [south, west],
    [north, east < west ? east + 360 : east]
  ]
}

const loadPoints = async (id, getPositions) => {
  const events = new Map((await get_events_by_lowering({}, id)).map((event) => [event.id, event]))
  for (const datasource of POSITION_DATASOURCES) {
    const points = (await getPositions(datasource))
      .filter(({ event_id }) => events.has(event_id))
      .map((record) => {
        const event = events.get(record.event_id)
        const value = (name) => parseFloat((record.data_array.find((data) => data.data_name === name) || {}).data_value)
        const latLng = [value('latitude'), value('longitude')]
        return {
          event,
          record,
          ts: moment.utc(event.ts).valueOf(),
          depth: recordDepth(record),
          latLng: latLng.every((degrees) => Number.isFinite(degrees) && degrees !== 0) ? latLng : null
        }
      })
      .filter(({ depth, latLng }) => depth !== null || latLng)
      .sort((a, b) => a.ts - b.ts)
    if (points.length) {
      return points
    }
  }
  return []
}

// The milestones and stats of the lowering in the form. visible is false while the other tab is open,
// the fields stay part of the form then. The chart and track load when it is first visible.
const LoweringMilestones = ({ box, change, lowering, times, visible }) => {
  const { id } = lowering
  const [loaded, setLoaded] = useState({})
  const [setting, setSetting] = useState(null)
  const [hovered, setHovered] = useState(null)
  const [editingBox, setEditingBox] = useState(false)
  const points = loaded.id === id ? loaded.points : null

  const getPositions = useMemo(() => {
    const positions = {}
    return (datasource) => {
      positions[datasource] = positions[datasource] || get_event_aux_data_by_lowering({ datasource }, id)
      return positions[datasource]
    }
  }, [id])

  useEffect(() => {
    setSetting(null)
    setHovered(null)
    setEditingBox(false)
  }, [id, visible])

  useEffect(() => {
    if (!visible || points) {
      return
    }
    let current = true
    loadPoints(id, getPositions).then((found) => current && setLoaded({ id, points: found }))
    return () => {
      current = false
    }
  }, [id, visible])

  const depths = useMemo(() => (points || []).filter(({ depth }) => depth !== null), [points])
  const positions = useMemo(() => (points || []).filter(({ latLng }) => latLng), [points])
  const events = useMemo(() => positions.map(({ event }) => event), [positions])
  const shown = useMemo(() => (hovered ? { aux_data: [hovered.record] } : undefined), [hovered])

  const corners = useMemo(() => boxCorners(box), [box])
  const mapRef = useRef(null)

  const setTo = (event) => {
    if (setting) {
      change(setting.name, event.ts)
      setSetting(null)
    }
  }

  const closest = (ts) => depths.reduce((best, point) => (Math.abs(point.ts - ts) < Math.abs(best.ts - ts) ? point : best))

  const calculateBox = () => {
    const values = (index) => positions.map(({ latLng }) => latLng[index])
    const extreme = (compare, index) => values(index).reduce((a, b) => compare(a, b))
    change(`${META}.stats.bounding_box`, {
      north: extreme(Math.max, 0),
      east: extreme(Math.max, 1),
      south: extreme(Math.min, 0),
      west: extreme(Math.min, 1)
    })
    mapRef.current.scrollIntoView({ block: 'nearest' })
  }

  // Without a box it starts with the one around the track
  const editBox = () => {
    setSetting(null)
    setEditingBox(true)
    if (!corners) {
      calculateBox()
    }
    mapRef.current.scrollIntoView({ block: 'nearest' })
  }

  const handleBoxChange = ([[south, west], [north, east]]) =>
    change(`${META}.stats.bounding_box`, { north, east: east > 180 ? east - 360 : east, south, west })

  const where = [depths.length && 'the chart', positions.length && 'the track'].filter(Boolean).join(' or ')

  return (
    <div className={visible ? '' : 'd-none'}>
      <div className='milestone-chart-area'>
        {!points ? <div className='milestone-hint'>Loading depths...</div> : null}
        {points && !depths.length ? <div className='milestone-hint'>No depths were recorded during this {_lowering_}</div> : null}
        {depths.length ? (
          <MilestoneChart
            key={id}
            points={depths}
            lowering={lowering}
            milestones={TIMES.map(({ name, label }, i) => ({
              name,
              label,
              ts: isSet(times[i]) && isValidDate(times[i]) ? moment.utc(times[i]).valueOf() : null
            }))}
            setting={setting}
            onHover={(ts) => setHovered(ts === null ? null : closest(ts))}
            onSelect={(ts) => setTo(closest(ts).event)}
          />
        ) : null}
        {where ? (
          <div className={`milestone-hint ${setting || editingBox ? 'text-warning' : ''}`} role='status'>
            {setting
              ? `Click ${where} to set ${setting.label}`
              : editingBox
                ? 'Drag the corners or sides of the box on the map'
                : depths.length
                  ? 'Drag across the chart to zoom in'
                  : null}
          </div>
        ) : null}
      </div>

      <div className='milestone-heading'>Milestones (UTC)</div>
      {TIMES.map((time) => {
        const active = !!setting && setting.name === time.name
        return (
          <div key={time.name} className={`milestone-row ${active ? 'active' : ''}`} role='group' aria-label={time.label}>
            <span>
              {time.label}
              {time.required ? <span className='text-danger'> *</span> : null}
            </span>
            <Field name={time.name} component={renderDateTimePicker} timeFormat={TIME_FORMAT} className='' />
            {where ? (
              <Button
                size='sm'
                variant='text'
                onClick={() => {
                  setSetting(active ? null : time)
                  setEditingBox(false)
                }}
              >
                {active ? 'Cancel' : depths.length ? 'Set on chart' : 'Set on track'}
              </Button>
            ) : null}
          </div>
        )
      })}

      <div className='milestone-heading'>Stats</div>
      <div className='milestone-row' role='group' aria-label='Max depth'>
        <span>Max depth (m)</span>
        <Field name={`${META}.stats.max_depth`} component={renderTextField} className='' />
        {depths.length ? (
          <Button
            size='sm'
            variant='text'
            title='From the recorded depths'
            onClick={() =>
              change(
                `${META}.stats.max_depth`,
                depths.reduce((max, { depth }) => Math.max(max, depth), 0)
              )
            }
          >
            Calculate
          </Button>
        ) : null}
      </div>
      <div className={`milestone-row ${editingBox ? 'active' : ''}`} role='group' aria-label='Bounding box'>
        <span>Bounding box</span>
        <div className='bounding-box'>
          {SIDES.map((side) => (
            <Field
              key={side}
              name={`${META}.stats.bounding_box.${side}`}
              component={renderTextField}
              label={side[0].toUpperCase() + side.slice(1)}
              className=''
            />
          ))}
        </div>
        {positions.length ? (
          <div className='milestone-buttons'>
            <Button size='sm' variant='text' title='From the recorded positions' onClick={calculateBox}>
              Calculate
            </Button>
            <Button size='sm' variant='text' onClick={() => (editingBox ? setEditingBox(false) : editBox())}>
              {editingBox ? 'Done' : 'Edit on map'}
            </Button>
          </div>
        ) : null}
      </div>

      {positions.length ? (
        <div className='milestone-map' ref={mapRef}>
          <TracklineMap
            key={id}
            box={corners}
            events={events}
            getPositions={getPositions}
            onBoxChange={editingBox ? handleBoxChange : undefined}
            onSelectEvent={(index) => setTo(events[index])}
            selectedEvent={shown}
          />
        </div>
      ) : null}
    </div>
  )
}

LoweringMilestones.propTypes = {
  box: PropTypes.object,
  change: PropTypes.func.isRequired,
  lowering: PropTypes.object.isRequired,
  times: PropTypes.array.isRequired,
  visible: PropTypes.bool.isRequired
}

export const TIME_FIELDS = TIMES.map(({ name }) => name)

export default LoweringMilestones
