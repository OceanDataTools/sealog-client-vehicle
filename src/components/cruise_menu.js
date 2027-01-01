import React, { Component } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { connect } from 'react-redux'
import { Button, Card, FormControl, OverlayTrigger, Tooltip } from 'react-bootstrap'
import moment from 'moment'
import PropTypes from 'prop-types'
import CopyCruiseToClipboard from './copy_cruise_to_clipboard'
import CopyLoweringToClipboard from './copy_lowering_to_clipboard'
import CruiseMenuHelp, { shouldShowHelp } from './cruise_menu_help'
import ExpandableText from './expandable_text'
import ExportDropdown from './export_dropdown'
import { handle_cruise_file_download, handle_lowering_file_download } from '../api'
import { ABORT_MILESTONE } from '../milestones'
import { savedSelection, saveSelection } from '../review_selection'
import { _cruise_, _Cruise_, _Cruises_, _cruises_, _lowering_, _Lowering_, _lowerings_ } from '../vocab'
import * as mapDispatchToProps from '../actions'

const formatDuration = (start, stop, format = 'd [days] h [hours] m [minutes]') =>
  moment.duration(moment.utc(stop).diff(moment.utc(start))).format(format)

const formatDepth = (depth) => `${Math.round(depth).toLocaleString('en-US')} m`

const yearOf = (cruise) => moment.utc(cruise.start_ts).format('YYYY')

const contains = (text, search) => !!text && text.toLowerCase().includes(search)

// A tile with names and values, leaving out what isn't known
const Facts = ({ facts }) => (
  <Card className='event-data-card review-facts'>
    <Card.Body>
      {facts
        .filter(([, value]) => value)
        .map(([name, value]) => (
          <div key={name} className='review-fact'>
            <span className='data-name'>{name}</span>
            <span className='review-fact-value'>{value}</span>
          </div>
        ))}
    </Card.Body>
  </Card>
)

Facts.propTypes = {
  facts: PropTypes.array.isRequired
}

const Files = ({ files, onDownload }) =>
  files && files.length ? (
    <div className='review-files'>
      <span className='small-label'>Files</span>
      {files.map((file) => (
        <Button key={file} variant='link' size='sm' onClick={() => onDownload(file)}>
          {file}
        </Button>
      ))}
    </div>
  ) : null

Files.propTypes = {
  files: PropTypes.array,
  onDownload: PropTypes.func.isRequired
}

// The number of lowerings of the current cruise to show at first
const SHOWN_LOWERINGS = 8

const newestFirst = (a, b) => (a.start_ts < b.start_ts ? 1 : -1)

const isNow = ({ start_ts, stop_ts }, now) => now >= start_ts && now <= stop_ts

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

class CruiseMenu extends Component {
  constructor(props) {
    super(props)

    this.state = {
      fetching: true,
      selection: savedSelection() || {},
      openYear: undefined,
      cruiseDetails: null,
      showAll: false,
      search: '',
      showHelp: shouldShowHelp()
    }
  }

  async componentDidMount() {
    await Promise.all([this.props.fetchCruises(), this.props.fetchLowerings()])
    if (!this.unmounted) {
      this.setState({ fetching: false }, () => {
        const row = document.querySelector('.dive.active')
        row && row.scrollIntoView({ block: 'nearest' })
      })
    }
  }

  componentWillUnmount() {
    this.unmounted = true
  }

  cruiseLowerings(cruise) {
    return this.props.lowerings
      .filter((lowering) => lowering.start_ts >= cruise.start_ts && lowering.start_ts <= cruise.stop_ts)
      .sort(newestFirst)
  }

  select(changes) {
    const selection = { ...this.state.selection, ...changes }
    saveSelection(selection)
    this.setState({ selection })
  }

  toggleLowering({ id }) {
    const { loweringID, open } = this.state.selection
    this.select({ loweringID: id, open: !(loweringID === id && open) })
  }

  openReview(goto, { id }) {
    const { loweringID, open } = this.state.selection
    this.select({ loweringID: id, open: loweringID === id && !!open })
    goto(id)
  }

  // The previous cruise that is open: the one last opened, or the one of the last visited lowering
  openCruiseID(cruises) {
    const { cruiseID, loweringID } = this.state.selection
    if (cruiseID !== undefined) {
      return cruiseID
    }
    const lowering = this.props.lowerings.find(({ id }) => id === loweringID)
    const cruise = lowering && cruises.find(({ start_ts, stop_ts }) => lowering.start_ts >= start_ts && lowering.start_ts <= stop_ts)
    return cruise ? cruise.id : null
  }

  renderLoweringDetails(lowering) {
    const { lowering_description, lowering_files, milestones, stats } = lowering.lowering_additional_meta
    const aborted = milestones && milestones[ABORT_MILESTONE.name]
    const [north, east, south, west] = (stats && stats.bounding_box) || []

    return (
      <div className='review-details'>
        <Facts
          facts={[
            ['Started', moment.utc(lowering.start_ts).format('YYYY-MM-DD HH:mm')],
            ['Aborted', aborted && moment.utc(aborted).format('YYYY-MM-DD HH:mm')],
            ['Ended', !isNow(lowering, this.now) && moment.utc(lowering.stop_ts).format('YYYY-MM-DD HH:mm')],
            ['Location', lowering.lowering_location],
            ['Max depth', stats && stats.max_depth && formatDepth(stats.max_depth)],
            ['North-east corner', north !== undefined && `${north}, ${east}`],
            ['South-west corner', south !== undefined && `${south}, ${west}`]
          ]}
        />
        <div className='review-text'>
          <div className='review-actions'>
            <CopyLoweringToClipboard lowering={lowering} />
            <ExportDropdown
              id='dropdown-download'
              disabled={false}
              hideASNAP={false}
              eventFilter={{}}
              loweringID={lowering.id}
              prefix={lowering.lowering_id}
            />
          </div>
          {lowering_description ? (
            <ExpandableText>{lowering_description}</ExpandableText>
          ) : (
            <span className='review-item-info'>No description</span>
          )}
          <Files files={lowering_files} onDownload={(file) => handle_lowering_file_download(file, lowering.id)} />
        </div>
      </div>
    )
  }

  renderLowering(lowering) {
    const { loweringID, open } = this.state.selection
    const active = lowering.id === loweringID
    const { max_depth } = lowering.lowering_additional_meta.stats || {}

    return (
      <div key={lowering.id} className={`dive ${active ? 'active' : ''}`}>
        <div className='dive-row'>
          <button type='button' className='dive-toggle' aria-expanded={active && !!open} onClick={() => this.toggleLowering(lowering)}>
            <span className='review-item-id'>
              <FontAwesomeIcon icon={active && open ? 'chevron-down' : 'chevron-right'} fixedWidth /> {lowering.lowering_id}
            </span>
            <span>{moment.utc(lowering.start_ts).format('YYYY-MM-DD HH:mm')}</span>
            <span>{isNow(lowering, this.now) ? 'In progress' : formatDuration(lowering.start_ts, lowering.stop_ts, 'd[d] h[h] m[m]')}</span>
            <span className='dive-depth'>{max_depth ? formatDepth(max_depth) : ''}</span>
            <span className='dive-location'>{lowering.lowering_location}</span>
          </button>
          <span className='review-actions'>
            <Button size='sm' variant='text' onClick={() => this.openReview(this.props.gotoReviewReplay, lowering)}>
              <FontAwesomeIcon icon='history' fixedWidth /> Replay
            </Button>
            <Button size='sm' variant='text' onClick={() => this.openReview(this.props.gotoReviewGallery, lowering)}>
              <FontAwesomeIcon icon='images' fixedWidth /> Gallery
            </Button>
          </span>
        </div>
        {active && open ? this.renderLoweringDetails(lowering) : null}
      </div>
    )
  }

  renderLowerings(lowerings) {
    if (!lowerings.length) {
      return <div className='empty-list'>{this.state.fetching ? 'Loading...' : `No ${_lowerings_} yet`}</div>
    }

    return (
      <div className='dives'>
        <div className='dive-row dive-labels' aria-hidden='true'>
          <span className='dive-toggle'>
            <span>{_Lowering_}</span>
            <span>Started (UTC)</span>
            <span>Duration</span>
            <span className='dive-depth'>Max depth</span>
            <span className='dive-location'>Location</span>
          </span>
        </div>
        {lowerings.map((lowering) => this.renderLowering(lowering))}
      </div>
    )
  }

  renderCruiseDetailsButton(cruise) {
    const open = this.state.cruiseDetails === cruise.id
    return (
      <Button variant='link' size='sm' aria-expanded={open} onClick={() => this.setState({ cruiseDetails: open ? null : cruise.id })}>
        {open ? `Hide ${_cruise_} details` : `${_Cruise_} details`}
      </Button>
    )
  }

  renderCruiseDetails(cruise) {
    if (this.state.cruiseDetails !== cruise.id) {
      return null
    }

    const meta = cruise.cruise_additional_meta
    const start = moment.utc(cruise.start_ts).format('YYYY-MM-DD')
    const stop = moment.utc(cruise.stop_ts).format('YYYY-MM-DD')

    return (
      <div className='review-details cruise-details'>
        <Facts
          facts={[
            ['Chief scientist', meta.cruise_pi],
            ['Vessel', meta.cruise_vessel],
            ['Location', cruise.cruise_location],
            ['Departed', meta.cruise_departure_location],
            ['Arrived', meta.cruise_arrival_location],
            ['Dates', `${start} to ${stop}`],
            ['Duration', formatDuration(cruise.start_ts, cruise.stop_ts, 'd [days]')]
          ]}
        />
        <div className='review-text'>
          <div className='review-actions'>
            <CopyCruiseToClipboard cruise={cruise} />
          </div>
          {meta.cruise_description ? (
            <ExpandableText>{meta.cruise_description}</ExpandableText>
          ) : (
            <span className='review-item-info'>No description</span>
          )}
          <Files files={meta.cruise_files} onDownload={(file) => handle_cruise_file_download(file, cruise.id)} />
        </div>
      </div>
    )
  }

  renderHelpButton() {
    return (
      <OverlayTrigger placement='top' overlay={<Tooltip id='reviewHelpTooltip'>How to use this page</Tooltip>}>
        <button type='button' className='review-help' aria-label='How to use this page' onClick={() => this.setState({ showHelp: true })}>
          <FontAwesomeIcon icon='question-circle' fixedWidth />
        </button>
      </OverlayTrigger>
    )
  }

  renderMainCruise(cruise) {
    const lowerings = this.cruiseLowerings(cruise)
    const { loweringID } = this.state.selection
    const showAll =
      this.state.showAll || lowerings.length <= SHOWN_LOWERINGS + 1 || lowerings.findIndex(({ id }) => id === loweringID) >= SHOWN_LOWERINGS

    return (
      <Card className='review-current'>
        <Card.Header className='title-bar'>
          <span className='review-heading'>
            {isNow(cruise, this.now) ? 'Current' : 'Latest'} {_cruise_}: <span className='text-warning'>{cruise.cruise_id}</span>
            <span className='review-cruise-name'>{cruise.cruise_additional_meta.cruise_name}</span>
          </span>
          <span className='review-actions'>
            {this.renderCruiseDetailsButton(cruise)}
            {this.renderHelpButton()}
          </span>
        </Card.Header>
        {this.renderCruiseDetails(cruise)}
        {this.renderLowerings(showAll ? lowerings : lowerings.slice(0, SHOWN_LOWERINGS))}
        {showAll ? null : (
          <Button className='review-show-all' variant='link' size='sm' onClick={() => this.setState({ showAll: true })}>
            Show all {lowerings.length} {_lowerings_}
          </Button>
        )}
      </Card>
    )
  }

  // Shows all lowerings of an open cruise, or only those that were searched for
  renderCruise(cruise, openCruiseID, matches = []) {
    const opened = cruise.id === openCruiseID
    const open = opened || matches.length > 0
    const lowerings = this.cruiseLowerings(cruise)
    const start = moment.utc(cruise.start_ts).format('YYYY-MM-DD')

    return (
      <div key={cruise.id} className='review-cruise'>
        <button
          type='button'
          className='review-item'
          aria-expanded={open}
          onClick={() => this.select({ cruiseID: opened ? null : cruise.id })}
        >
          <span className='review-item-id'>
            <FontAwesomeIcon icon={open ? 'chevron-down' : 'chevron-right'} fixedWidth /> {cruise.cruise_id}
          </span>
          <span className='review-item-name'>{cruise.cruise_additional_meta.cruise_name}</span>
          <span className='review-item-info'>
            {cruise.start_ts > this.now ? `Starts ${start}` : start} · {plural(lowerings.length, _lowering_, _lowerings_)}
          </span>
        </button>
        {open ? (
          <div className='review-lowerings'>
            {opened ? <div className='review-cruise-link'>{this.renderCruiseDetailsButton(cruise)}</div> : null}
            {opened ? this.renderCruiseDetails(cruise) : null}
            {this.renderLowerings(opened ? lowerings : matches)}
          </div>
        ) : null}
      </div>
    )
  }

  renderSearchResults(openCruiseID) {
    const search = this.state.search.trim().toLowerCase()
    const results = [...this.props.cruises]
      .sort(newestFirst)
      .map((cruise) => {
        const meta = cruise.cruise_additional_meta
        const found = [cruise.cruise_id, meta.cruise_name, meta.cruise_pi, cruise.cruise_location].some((text) => contains(text, search))
        const matches = this.cruiseLowerings(cruise).filter(
          ({ lowering_id, lowering_location }) => contains(lowering_id, search) || contains(lowering_location, search)
        )
        return { cruise, found, matches }
      })
      .filter(({ found, matches }) => found || matches.length)

    return results.length ? (
      results.map(({ cruise, matches }) => this.renderCruise(cruise, openCruiseID, matches))
    ) : (
      <div className='empty-list'>Nothing found</div>
    )
  }

  renderYears(cruises, openCruiseID) {
    if (!cruises.length) {
      return <div className='empty-list'>{this.state.fetching ? 'Loading...' : `No other ${_cruises_}`}</div>
    }

    const years = [...new Set(cruises.map(yearOf))].sort().reverse()
    const openCruise = cruises.find(({ id }) => id === openCruiseID)
    const openYear = this.state.openYear === undefined ? (openCruise ? yearOf(openCruise) : years[0]) : this.state.openYear

    return years.map((year) => {
      const open = year === openYear
      const yearCruises = cruises.filter((cruise) => yearOf(cruise) === year)

      return (
        <div key={year}>
          <button
            type='button'
            className='review-year'
            aria-expanded={open}
            onClick={() => this.setState({ openYear: open ? null : year })}
          >
            <FontAwesomeIcon icon={open ? 'chevron-down' : 'chevron-right'} fixedWidth /> {year}
            <span className='review-item-info'>{plural(yearCruises.length, _cruise_, _cruises_)}</span>
          </button>
          {open ? yearCruises.map((cruise) => this.renderCruise(cruise, openCruiseID)) : null}
        </div>
      )
    })
  }

  render() {
    this.now = new Date().toISOString()
    const cruises = [...this.props.cruises].sort(newestFirst)
    // Between cruises the latest one is on top
    const main = cruises.find((cruise) => isNow(cruise, this.now)) || cruises.find(({ start_ts }) => start_ts <= this.now)
    const others = cruises.filter((cruise) => cruise !== main)
    const openCruiseID = this.openCruiseID(others)
    const heading = others.some(({ start_ts }) => start_ts > this.now) ? `Other ${_cruises_}` : `Previous ${_cruises_}`

    return (
      <div className='review-menu'>
        {this.state.showHelp ? <CruiseMenuHelp show onClose={() => this.setState({ showHelp: false })} /> : null}
        {main ? this.renderMainCruise(main) : null}
        <Card className='review-previous'>
          <Card.Header className='title-bar'>
            <span className='review-heading'>{main ? heading : _Cruises_}</span>
            <span className='review-actions'>
              <FormControl
                size='sm'
                type='search'
                placeholder={`Search all ${_cruises_} and ${_lowerings_}`}
                aria-label={`Search all ${_cruises_} and ${_lowerings_}`}
                value={this.state.search}
                onChange={(event) => this.setState({ search: event.target.value })}
              />
              {main ? null : this.renderHelpButton()}
            </span>
          </Card.Header>
          {this.state.search.trim() ? this.renderSearchResults(openCruiseID) : this.renderYears(others, openCruiseID)}
        </Card>
      </div>
    )
  }
}

CruiseMenu.propTypes = {
  cruises: PropTypes.array.isRequired,
  fetchCruises: PropTypes.func.isRequired,
  fetchLowerings: PropTypes.func.isRequired,
  gotoReviewGallery: PropTypes.func.isRequired,
  gotoReviewReplay: PropTypes.func.isRequired,
  lowerings: PropTypes.array.isRequired
}

const mapStateToProps = (state) => {
  return {
    cruises: state.cruise.cruises,
    lowerings: state.lowering.lowerings
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(CruiseMenu)
