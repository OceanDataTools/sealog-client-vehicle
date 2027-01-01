import React, { Component } from 'react'
import { Map, TileLayer, WMSTileLayer, Marker, Polyline, LayersControl, Rectangle, ScaleControl, CircleMarker } from 'react-leaflet'
import L from 'leaflet'
import PropTypes from 'prop-types'
import BoxHandles from './box_handles'
import { POSITION_DATASOURCES } from '../client_settings'
import { themeColor } from '../theme_colors'
import { TILE_LAYERS, OVERLAY_LAYERS, DEFAULT_LOCATION } from '../map_tilelayers'

const { BaseLayer } = LayersControl

// How close to the track a click must be to select an event, in pixels
const CLICK_TOLERANCE = 15

class TracklineMap extends Component {
  constructor(props) {
    super(props)

    this.state = {
      fetching: true,
      tracklines: {},

      posDataSource: null,

      zoom: 13,
      center: DEFAULT_LOCATION,
      position: DEFAULT_LOCATION,
      showMarker: false,
      overlay_array: []
    }

    this.fitPending = false

    this.handleClick = this.handleClick.bind(this)
    this.handleMoveEnd = this.handleMoveEnd.bind(this)
    this.handleZoomEnd = this.handleZoomEnd.bind(this)
    this.initMapView = this.initMapView.bind(this)
  }

  componentDidMount() {
    // Leaflet notices only when the window is resized, not when the page's layout changes
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.isVisible()) {
        return
      }
      this.map.leafletElement.invalidateSize()
      if (this.fitPending) {
        this.initMapView()
      } else {
        this.followEvent()
      }
    })
    this.resizeObserver.observe(this.map.container)

    this.initTrackline()
    this.initOverLayers()
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevProps.selectedEvent !== this.props.selectedEvent || prevState.posDataSource !== this.state.posDataSource) {
      this.followEvent()
    }

    if (!prevProps.onBoxChange && this.props.onBoxChange) {
      this.zoomToBox()
    } else if (prevProps.box !== this.props.box) {
      this.followBox()
    }
  }

  // Leaves room around the box to make it larger
  zoomToBox() {
    if (this.props.box && this.isVisible()) {
      this.map.leafletElement.fitBounds(this.props.box, { padding: [40, 40] })
    }
  }

  // Zooms out when the box doesn't fit in the view
  followBox() {
    const { box } = this.props
    if (box && !this.draggingBox && this.isVisible() && !this.map.leafletElement.getBounds().contains(box)) {
      const trackline = this.state.tracklines[this.state.posDataSource]
      const bounds = L.latLngBounds(box)
      this.map.leafletElement.fitBounds(trackline ? bounds.extend(trackline.polyline.getBounds()) : bounds)
    }
  }

  isVisible() {
    return !!this.map && this.map.container.offsetWidth > 0
  }

  // Shows the selected event, keeping the zoom and moving only when it is out of view
  followEvent() {
    const position = this.getPosition()
    if (position && this.isVisible() && !this.map.leafletElement.getBounds().contains(position)) {
      this.map.leafletElement.panTo(position)
    }
  }

  componentWillUnmount() {
    this.resizeObserver.disconnect()
  }

  async fetchOverlayLayers() {
    try {
      const response = await fetch(OVERLAY_LAYERS, {
        headers: { 'Content-Type': 'application/json' },
        mode: 'cors'
      })
      if (!response.ok) {
        throw new Error('Network response was not ok')
      }
      const data = await response.json()
      return data
    } catch (error) {
      console.error('Error fetching data:', error)
      return []
    }
  }

  initMapView() {
    // The map may have been closed while the track was loading
    if (!this.map) {
      return
    }

    // The track can't be fitted while the map is hidden, do it when the map appears
    this.fitPending = !this.isVisible()
    if (this.fitPending) {
      return
    }

    if (this.state.tracklines[this.state.posDataSource] && !this.state.tracklines[this.state.posDataSource].polyline.isEmpty()) {
      this.map.leafletElement.panTo(this.state.tracklines[this.state.posDataSource].polyline.getBounds().getCenter())
      this.map.leafletElement.fitBounds(this.state.tracklines[this.state.posDataSource].polyline.getBounds())
    }
    this.followBox()
  }

  async initTrackline() {
    this.setState({ fetching: true })

    let tracklines = {}

    for (const datasource of POSITION_DATASOURCES) {
      let trackline = {
        eventIDs: [],
        polyline: L.polyline([]),
        startPoint: null,
        endPoint: null
      }

      const aux_data = await this.props.getPositions(datasource)

      if (!aux_data.length) {
        console.debug(`No data found for ${datasource}`)
        continue
      }

      aux_data.forEach((r_data) => {
        try {
          const latLng = [
            parseFloat(r_data['data_array'].find((data) => data['data_name'] == 'latitude')['data_value']),
            parseFloat(r_data['data_array'].find((data) => data['data_name'] == 'longitude')['data_value'])
          ]

          if (latLng[0] != 0 && latLng[1] != 0) {
            trackline.polyline.addLatLng(latLng)
            trackline.eventIDs.push(r_data['event_id'])
            if (trackline.startPoint === null) {
              trackline.startPoint = latLng
            }
            trackline.endPoint = latLng
          }
        } catch {
          console.error('Problem parsing', r_data['data_array'])
        }
      })

      // Use the first source with a valid position; otherwise try the next
      if (!trackline.eventIDs.length) {
        console.debug(`No valid positions found for ${datasource}`)
        continue
      }

      tracklines[datasource] = trackline
      this.setState({ tracklines, posDataSource: datasource })
      break
    }

    this.setState({ fetching: false })
    this.initMapView()
  }

  initOverLayers() {
    if (Array.isArray(OVERLAY_LAYERS)) {
      this.setState({ overlay_array: OVERLAY_LAYERS })
    } else if (typeof OVERLAY_LAYERS === 'string') {
      const getOverlayData = async () => {
        const overlay_array = await this.fetchOverlayLayers() // Await the promise to get the resolved data
        this.setState({ overlay_array })
      }

      getOverlayData()
    }
  }

  // Selects the listed event closest to a click on or near the track
  handleClick({ containerPoint }) {
    const trackline = this.state.tracklines[this.state.posDataSource]
    if (!trackline) {
      return
    }

    const points = trackline.polyline.getLatLngs().map((latLng) => this.map.leafletElement.latLngToContainerPoint(latLng))
    const onTrack = points.some(
      (point, i) => L.LineUtil.pointToSegmentDistance(containerPoint, points[Math.max(i - 1, 0)], point) <= CLICK_TOLERANCE
    )
    if (!onTrack) {
      return
    }

    // The filter may hide some of the track's events
    const listed = {}
    this.props.events.forEach((event, index) => {
      listed[event.id] = index
    })
    let closest = null
    points.forEach((point, i) => {
      const index = listed[trackline.eventIDs[i]]
      const distance = containerPoint.distanceTo(point)
      if (index !== undefined && (closest === null || distance < closest.distance)) {
        closest = { index, distance }
      }
    })

    if (closest) {
      this.props.onSelectEvent(closest.index)
    }
  }

  handleZoomEnd() {
    if (this.map) {
      this.setState({ zoom: this.map.leafletElement.getZoom() })
    }
  }

  handleMoveEnd() {
    if (this.map) {
      this.setState({ center: this.map.leafletElement.getCenter() })
    }
  }

  // The selected event's position, or null
  getPosition() {
    const { selectedEvent } = this.props
    const posData = ((selectedEvent && selectedEvent.aux_data) || []).find((data) => data['data_source'] === this.state.posDataSource)
    if (!posData) {
      return null
    }

    const value = (name) => parseFloat((posData['data_array'].find((data) => data['data_name'] === name) || {})['data_value'])
    const latLng = [value('latitude'), value('longitude')]
    return latLng.every((degrees) => Number.isFinite(degrees) && degrees !== 0) ? latLng : null
  }

  renderMarker(position) {
    // Not interactive, so that clicks reach the track underneath
    return position ? <Marker position={position} interactive={false} /> : null
  }

  renderNotice(position) {
    let notice = null
    if (this.state.fetching) {
      notice = 'Loading track...'
    } else if (!this.state.posDataSource) {
      notice = 'No positions found'
    } else if (!position && this.props.selectedEvent && this.props.selectedEvent.aux_data) {
      notice = 'This event has no position'
    }

    return notice ? <div className='trackline-map-notice'>{notice}</div> : null
  }

  render() {
    const baseLayers = TILE_LAYERS.map((layer, index) => {
      /* eslint-disable react/jsx-no-duplicate-props */
      if (layer.wms) {
        return (
          <BaseLayer checked={layer.default} key={`baseLayer_${index}`} name={layer.name} key={layer.name}>
            <WMSTileLayer attribution={layer.attribution} url={layer.url} layers={layer.layers} transparent={layer.transparent} />
          </BaseLayer>
        )
      } else {
        return (
          <BaseLayer checked={layer.default} key={`baseLayer_${index}`} name={layer.name} key={layer.name}>
            <TileLayer
              attribution={layer.attribution}
              url={layer.url}
              tms={layer.tms ?? false}
              zoomOffset={layer.zoomOffset ?? 0}
              maxNativeZoom={layer.maxNativeZoom}
            />
          </BaseLayer>
        )
      }
      /* eslint-disable react/jsx-no-duplicate-props */
    })

    const overLayers = this.state.overlay_array.map((layer) => {
      // console.log("layer:", layer)
      if (layer.wms) {
        return (
          <LayersControl.Overlay name={layer.name} key={layer.name}>
            <WMSTileLayer attribution={layer.attribution} url={layer.url} layers={layer.layers} transparent={layer.transparent} />
          </LayersControl.Overlay>
        )
      } else {
        return (
          <LayersControl.Overlay name={layer.name} key={layer.name}>
            <TileLayer
              attribution={layer.attribution}
              url={layer.url}
              tms={layer.tms ?? false}
              zoomOffset={layer.zoomOffset ?? 0}
              maxNativeZoom={layer.maxNativeZoom}
            />
          </LayersControl.Overlay>
        )
      }
    })

    let trackLine = null

    for (const datasource of POSITION_DATASOURCES) {
      if (this.state.tracklines[datasource] && !this.state.tracklines[datasource].polyline.isEmpty()) {
        trackLine = <Polyline color={themeColor('track')} positions={this.state.tracklines[datasource].polyline.getLatLngs()} />
        break
      }
    }

    const startMarker = //null
      this.state.tracklines[this.state.posDataSource] && this.state.tracklines[this.state.posDataSource].startPoint !== null ? (
        <CircleMarker center={this.state.tracklines[this.state.posDataSource].startPoint} radius={3} color={'green'} />
      ) : null

    const endMarker = //null
      this.state.tracklines[this.state.posDataSource] && this.state.tracklines[this.state.posDataSource].endPoint !== null ? (
        <CircleMarker center={this.state.tracklines[this.state.posDataSource].endPoint} radius={3} color={'red'} />
      ) : null

    const position = this.getPosition()

    return (
      <div className='trackline-map'>
        <Map
          center={this.state.center}
          zoom={this.state.zoom}
          onClick={this.handleClick}
          onMoveEnd={this.handleMoveEnd}
          onZoomEnd={this.handleZoomEnd}
          scrollWheelZoom={false}
          keyboard={false} // The arrow keys select events
          ref={(map) => (this.map = map)}
        >
          <ScaleControl position='bottomleft' />
          <LayersControl position='topright'>
            {baseLayers}
            {overLayers}
          </LayersControl>
          {this.props.box ? (
            <Rectangle
              bounds={this.props.box}
              color={themeColor(this.props.onBoxChange ? 'here' : 'box')}
              weight={2}
              dashArray='6 5'
              fillOpacity={0.06}
              interactive={false}
            />
          ) : null}
          {trackLine}
          {startMarker}
          {endMarker}
          {this.renderMarker(position)}
          {this.props.box && this.props.onBoxChange ? (
            <BoxHandles
              box={this.props.box}
              onChange={this.props.onBoxChange}
              onDragStart={() => {
                this.draggingBox = true
              }}
              onDragEnd={() => {
                this.draggingBox = false
                this.followBox()
              }}
            />
          ) : null}
        </Map>
        {this.renderNotice(position)}
      </div>
    )
  }
}

TracklineMap.propTypes = {
  box: PropTypes.array, // The south-west and north-east corners of a box to draw
  events: PropTypes.array.isRequired,
  getPositions: PropTypes.func.isRequired,
  onBoxChange: PropTypes.func, // Shows handles to change the box
  onSelectEvent: PropTypes.func.isRequired,
  selectedEvent: PropTypes.object
}

export default TracklineMap
