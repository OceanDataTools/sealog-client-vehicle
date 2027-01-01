import React from 'react'
import { Marker } from 'react-leaflet'
import L from 'leaflet'
import PropTypes from 'prop-types'

// The sides that each handle moves, and its mouse pointer
const HANDLES = [
  { sides: ['north', 'west'], cursor: 'nwse-resize' },
  { sides: ['north'], cursor: 'ns-resize' },
  { sides: ['north', 'east'], cursor: 'nesw-resize' },
  { sides: ['east'], cursor: 'ew-resize' },
  { sides: ['south', 'east'], cursor: 'nwse-resize' },
  { sides: ['south'], cursor: 'ns-resize' },
  { sides: ['south', 'west'], cursor: 'nesw-resize' },
  { sides: ['west'], cursor: 'ew-resize' }
].map(({ sides, cursor }) => ({
  sides,
  // The dot is drawn inside a larger area, which is easier to grab
  icon: L.divIcon({ className: 'box-handle', html: `<span style="cursor: ${cursor}"></span>`, iconSize: [24, 24] })
}))

const round = (degrees) => Math.round(degrees * 1e6) / 1e6

// Handles on the corners and sides of a box on the map. box has the south-west and north-east corners.
const BoxHandles = ({ box, onChange, onDragEnd, onDragStart }) => {
  const [[south, west], [north, east]] = box
  const limits = { north, east, south, west }

  // A handle that moves only one side stays in the middle of it
  const position = (sides, { north, east, south, west }) => [
    sides.includes('north') ? north : sides.includes('south') ? south : (north + south) / 2,
    sides.includes('east') ? east : sides.includes('west') ? west : (east + west) / 2
  ]

  const handleDrag = (sides, marker) => {
    const { lat, lng } = marker.getLatLng()
    const moved = { ...limits }
    // A side stops at the opposite one
    if (sides.includes('north')) moved.north = Math.min(90, Math.max(south, round(lat)))
    if (sides.includes('south')) moved.south = Math.max(-90, Math.min(north, round(lat)))
    if (sides.includes('east')) moved.east = Math.min(west + 360, Math.max(west, round(lng)))
    if (sides.includes('west')) moved.west = Math.max(-180, Math.min(east, round(lng)))
    marker.setLatLng(position(sides, moved))
    onChange([
      [moved.south, moved.west],
      [moved.north, moved.east]
    ])
  }

  return HANDLES.map(({ sides, icon }) => (
    <Marker
      key={sides.join()}
      position={position(sides, limits)}
      icon={icon}
      draggable={true}
      keyboard={false}
      zIndexOffset={sides.length * 100}
      onDragStart={onDragStart}
      onDrag={(event) => handleDrag(sides, event.target)}
      onDragEnd={onDragEnd}
    />
  ))
}

BoxHandles.propTypes = {
  box: PropTypes.array.isRequired,
  onChange: PropTypes.func.isRequired,
  onDragEnd: PropTypes.func.isRequired,
  onDragStart: PropTypes.func.isRequired
}

export default BoxHandles
