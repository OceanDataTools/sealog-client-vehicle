import { _Cruise_, _cruises_, _lowerings_ } from './vocab'

export const ADMIN = 'admin'
export const CRUISE_MANAGER = 'cruise_manager'
export const TEMPLATE_MANAGER = 'template_manager'
export const EVENT_MANAGER = 'event_manager'
export const EVENT_LOGGER = 'event_logger'
export const EVENT_WATCHER = 'event_watcher'
export const POWER_LOGGER = 'power_logger'

export const systemUserRoleOptions = [{ value: ADMIN, label: 'Admin', description: 'Can do everything, including managing users.' }]

export const standardUserRoleOptions = [
  {
    value: CRUISE_MANAGER,
    label: `${_Cruise_} Manager`,
    description: `Can edit the details of ${_cruises_} and ${_lowerings_}, event templates and users.`
  },
  { value: TEMPLATE_MANAGER, label: 'Template Manager', description: 'Can edit event templates.' },
  { value: EVENT_MANAGER, label: 'Event Manager', description: `Can review and change events across all ${_lowerings_}.` },
  { value: EVENT_LOGGER, label: 'Event Logger', description: 'Can log events.' },
  { value: EVENT_WATCHER, label: 'Event Watcher', description: 'Can view events.' },
  { value: POWER_LOGGER, label: 'Power Logger', description: 'Can log events, also with the templates for admins and power loggers only.' }
]
