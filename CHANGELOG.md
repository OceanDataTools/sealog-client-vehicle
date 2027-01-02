# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.8.1] - unreleased

### Changed

- Dependencies updated for security alerts: `ws`, and the development tools `js-yaml` and `minimatch`. The remaining alerts are for `html-webpack-plugin`, which is used only while building the client and has no fix yet.

## [2.8.0] - 2027-01-02

Release together with sealog-server 2.8.0, which fixes serious security problems. Earlier clients get no live updates from it. This version also works with sealog-server 2.6.0 or later.

### Added
- **Conventions page** (System Management → Conventions, admins): set what new cruise and lowering IDs follow, and patterns for values in events. They are kept on the server, so they apply to every client. Patterns only warn: anything can still be saved. The edit dialog has a short guide to writing one. Needs sealog-server 2.8.0
- **New cruises and lowerings can take their IDs from a sequence.** The form fills in the next ID, which can still be edited, and warns when a typed one skips numbers. Lowerings can be numbered across all cruises or start again in each
- **Text options in event templates can be checked against a pattern** ("Check against"). The logging dialog warns about values that don't match, with the pattern's hint and example

`SEALOG_CRUISE_ID_REGEX`, `SEALOG_CRUISE_ID_PLACEHOLDER` and the same two settings for lowerings keep working. They apply while nothing is set on the Conventions page, and will be removed in 3.0.

### Changed
- **Cruise managers editing a cruise or lowering** no longer send the fields only admins can change, such as the dates. The cruise form resets the stop time to the end of the day, which the server now refuses from cruise managers
- **Milestones and stats** can be edited only by admins, so the lowering form shows the Milestones button only to them
- **Cruise managers' user management** matches what the server allows them: creating users, resetting passwords, and adding or removing the Cruise Manager, Template Manager and Event Logger roles. The other roles and other users' names are shown but locked, and deleting, disabling and editing admins are hidden
- Dependencies updated for security alerts: `axios` 1.23.0, `postcss-selector-parser` 7.2.1 and `semver`

### Fixed
- **Power Loggers** can log events without also being Event Loggers. Admin-only event templates are offered to them by servers that support the role
- **Live updates** send the user's login when connecting, as sealog-server 2.8.0 requires. It was left out by mistake, and earlier servers didn't check
- **Dates and times can be typed by hand.** The fields no longer rewrite the text on each keystroke, and a half-typed date can't be submitted (#165)
- **Saving, logging in or importing while the server is unreachable** now shows an error (#166)
- **Images without a filename** no longer blank the page. They are left out (#167)

### If you have your own version of this client
You can keep it and copy two small changes. Both also work with sealog-server 2.6.0 and 2.7.x, so make them before upgrading the server.

1. **Needed: send the login with live updates** (ecf53a6). Otherwise new events only show after a reload once the server is 2.8.0. Add the missing `()` in `src/utils.js` and `src/components/execute_modal.js`, and anywhere else you find it:

   ```diff
   -    await client.connect({ auth: authorizationHeader })
   +    await client.connect({ auth: authorizationHeader() })
   ```

2. **Needed if you use the Cruise Manager role: send only the fields cruise managers can edit** (8590ff8). Otherwise the server can refuse their changes to a cruise or lowering. The change is in `src/components/cruise_form.js`, `lowering_form.js` and `lowering_stats_form.js`.

To copy them with git, run `git cherry-pick ecf53a6 8590ff8` with this repository as a remote. If `CHANGELOG.md` conflicts, keep your own. Conventions and the other additions are optional, and `.env` settings keep working.

## [2.7.0] - 2026-11-30

Works with sealog-server 2.6.0 or later.

### Added
- **Duplicate cruise and lowering ID warnings**: the cruise and lowering forms warn "A cruise/lowering with this ID already exists" when the ID matches another record. It's only a warning, so saving still works (#144)

### Fixed
- The cruise, lowering, user and event template forms validate the record they load. Opening a record for editing no longer keeps the empty form's "Required" errors, and going back to a new form no longer counts the empty form as valid. A new user or template form also shows its required fields as missing from the start (#146)
- The new-cruise form pre-fills today's start date again. It had been setting the field on the lowering form instead (#144)

## [2.6.0] - 2026-11-29

Brings the vehicle client in line with sealog-client-vessel 2.6.0 (#137). Requires sealog-server 2.6.0 or later: events logged from templates send `event_template_id`, which an earlier server rejects. The version jumps from 2.4.18 to match the vessel client and the server it needs.

### Added
- **Vocabularies pages** (System Management → Vocabularies) — list the server's cached NVS, imported, URL-sourced and local vocabularies; refresh, export, import, add from a URL (admins) or create local vocabularies. The terms page chooses which terms this install shows, and edits a local vocabulary's terms. Deleting a vocabulary or term that events still record reports the terms kept, marked deprecated (#128)
- **Vocabulary-backed template options** — dropdown, radio buttons, checkboxes and static text options can take their values from a vocabulary, using all its shown terms or a ticked list, with a term picker, flags for deprecated or hidden terms ("Switch to" a replacement) and a values preview. Vocabulary term IDs are shown next to those values on events. Labels containing `,` or `;` work as checkbox defaults and values (#129)
- **ID sequences page** (System Management → Sequences, admins) — create, edit, delete, import and export sequences with a live example ID. Counters are shown per scope: the lowering or cruise in progress, where the next number can be set, with past lowerings and cruises as read-only history (#131)
- **Sequence options** — a `sequence` option type in the template editor, with "Take a new ID when" conditions and "Use sequence … when …" entries. The options dialog pre-fills the next or current ID, asks before a typed ID that skips numbers, keeps the dialog open on a duplicate, and logs templates with only static text and sequence options in one click (#132)
- **Placeholders in text and static text** — `{seq:name}`, `{cruise_id}`, `{lowering_id}` and the event's UTC date (`{yyyy}` `{yy}` `{mm}` `{dd}` `{doy}`), e.g. `{lowering_id}_{seq:sample_id}.jpg`. The options dialog shows them filled in for the event's time, lowering and cruise, following the Custom Time, and notes when there's nothing to fill in. Untouched fields are sent as the template's default so the server fills in the saved event's ID (#133)
- **Static text picked by condition** — a static text option can list values or vocabulary terms to show when conditions on other options are met (#134)
- **Template ID sent with events** — logging from a template sends its ID, so the server fills in IDs, placeholders and vocabulary IDs by that template (#135)

### Changed
- **Template editor** — visibility conditions pick the other option from a dropdown and its values as checkboxes (renames followed, stale values flagged, circular conditions warned about); options collapse to a one-line summary; Button Color shows "Default (\<color\>)" until one is chosen; the template import log names each rejected template (#130)
- **Footer Aux Data** reads `Disabled` when no lowering is active (#117)
- **Highcharts 13** for the lowering Milestones and stats charts (#141)

### Fixed
- **Event history missed updates to its oldest event**, e.g. the first event's options sent after it was created (#136)
- **Event filter couldn't be reset** after a search with no results (#119)
- **Template editor** — no crash while the form re-initializes, edits kept after a rejected save, validation not re-run on every render, and "Unable to reach server" shown when a save gets no response (#130)
- Dependencies updated for Dependabot alerts (#141)

## [2.4.18] - 2026-10-05

### Added
- **Missing aux data warning** — optional `SEALOG_REQUIRED_AUX_DATA_SOURCES` setting lists the aux data sources (e.g. `vehicleRealtimeNavData,framegrabber`) expected on every event logged during a lowering. When set, each new event is checked after a grace period (`SEALOG_REQUIRED_AUX_DATA_GRACE_PERIOD`, default 10s), or sooner once every required source has arrived. The footer shows `Aux Data: OK` or `Aux Data: Missing` (missing sources in a hover tooltip), and a warning toast lists the missing sources, at most once per `SEALOG_REQUIRED_AUX_DATA_TOAST_COOLDOWN` (default 300s) unless the set of missing sources changes. Clicking `Missing` re-shows the toast. The last result and cooldown persist in `localStorage` (scoped by `ROOT_PATH`) across page refreshes. Disabled by default, with no extra API/WebSocket traffic when unset (#112)

### Changed
- **Default basemaps in `map_tilelayers.js.dist`** — the Carto Dark and Carto Voyager layers are replaced with Esri Dark Gray (new default), Esri Light Gray and Esri Ocean, and Esri Ocean Labels is added as an optional overlay. `maxNativeZoom` is set per layer (11 for the gray layers, 10 for Ocean and Ocean Labels) so Leaflet upscales the last real tiles instead of showing Esri's "Map data not yet available" placeholder in open water. Existing deployments must update their own `src/map_tilelayers.js` to pick this up (#103)

### Fixed
- **Email logins dropped the email address** — the login form sent email addresses in a field the login action ignored, so the request went out without them; email addresses are now passed through the `username` field expected by the login action and server (#105)
- **Long static event option values were clipped** — static options rendered as disabled single-line inputs; they now render as wrapping output fields that preserve newlines and grow vertically (#107)
- **Bursts of redundant requests from aux data updates** — every aux data WebSocket notification (up to one per data source per event, including hidden ASNAP events) reloaded the event history and the displayed event, which was observed at ~300 requests per minute per client. Aux data notifications now refresh only the displayed event, debounced to 200 ms with a 1 s maximum wait (#109)

### Security
- Bumped `moment` from 2.30.1 to 2.31.0, which fixes CVE-2026-17495 (GHSA-4p3w-j4w9-5jqw) (#111)

## [2.4.17] - 2026-09-15

### Added
- **`SEALOG_HEADER_TITLE`** — the title bar text (previously hardcoded as "Sealog for Vehicles v\<package version\>") can now be overridden via `.env` like the other site-customization settings (#94)

### Fixed
- **Browser tab title was never set** — `HtmlWebpackPlugin`'s `title` option (`HEADER_TITLE`) had no effect because the custom `index.html` template had no `<title>` tag or interpolation for it to fill in, regardless of `HEADER_TITLE`/`SEALOG_HEADER_TITLE` (#96)
- **Favicon was never shown** — `favicon.ico` was copied into the build by `CopyPlugin` but never referenced from `index.html`, so a browser's default `/favicon.ico` request 404'd; now linked via `HtmlWebpackPlugin`'s `favicon` option, which resolves correctly under `SEALOG_ROOT_PATH` (#100)
- **Docker build warning** — `Dockerfile.dist` used `FROM node:lts-alpine as build` (lowercase `as`), which BuildKit flags with `FromAsCasing`; changed to `AS` to match `FROM`'s casing (#99)

## [2.4.16] - 2026-09-09

### Added
- **Deployment configuration via `.env`** — server hostname/port, vessel name, cruise/lowering ID regexes, default event-template button color, and other per-deployment `client_settings.js` settings now read from a `.env` file (`SEALOG_*` keys) at build time instead of requiring `client_settings.js` itself to be hand-edited. `.env.dist` ships fully commented out, so the default build needs no edits; a deployment only uncomments and sets the settings it wants to change (#91)

### Fixed
- **Review Gallery search silently overrode the "Hide ASNAP" toggle** — the search term and ASNAP exclusion were combined into one `fulltext` filter with OR instead of AND semantics, so typing a search term re-showed ASNAP images even with the toggle active; the same gap meant Review Map/Replay never picked up a Gallery search term, since the search handler didn't call `eventUpdateReviewReplay()` the way the ASNAP toggle did (#88)

### Security
- Pinned `qs` (pulled in transitively via `webpack-dev-server`'s `express` dependency, dev-server only) to `^6.16.0` via `overrides`, resolving 2 moderate-severity advisories (GHSA-x5fp-wj9c-mxmx, GHSA-4mjr-xmp4-gh2g) that `npm audit fix` couldn't reach because `express@4.22.2` pins `qs` below the patched version (#82)

### Internal
- Removed unused dependencies: `jquery`, `eslint-plugin-import`, `eslint-plugin-react-hooks`, `@fortawesome/fontawesome-common-types`, `@fortawesome/fontawesome-free`
- Declared `prop-types` and `history` as explicit dependencies — both were imported directly throughout the app but only ever resolved transitively via other packages
- Moved `@babel/runtime`, `@fontsource/roboto`, `@fortawesome/fontawesome-svg-core`, `@fortawesome/free-solid-svg-icons`, and `@fortawesome/react-fontawesome` from `devDependencies` to `dependencies`, since they ship in and run from the production bundle rather than being build-only tooling

## [2.4.15] - 2026-09-08

### Fixed
- **Review Gallery "Hide ASNAP" toggle didn't filter images** — `initLoweringImages()` sent the ASNAP exclusion under the retired `value` query param instead of merging it into `fulltext` alongside the search box's term, so the server never applied it and ASNAP-tagged images stayed visible regardless of the toggle (#83)
- **Review Gallery's full-text filter wasn't retained when navigating from Review Map/Replay** — the gallery's search box kept its term in local component state, disconnected from the shared `eventFilter` Redux state that Review Map/Replay read and wrote via `EventFilterForm`, so a filter set on one page was silently lost when switching to the gallery (#84)

## [2.4.14] - 2026-09-08

### Fixed
- **Export dropdown produced an empty file when the event filter form had values** — `export_dropdown.js` still referenced the `eventFilter.value` field removed when full-text search replaced `event_value`, and spread `fulltext`/`author`/`datasource` as raw comma-joined strings instead of arrays, so the server matched zero events on any filtered export (#75)
- **Event History search box didn't filter events** — `buildEventQuery()` and `event_history.js`'s event-export fallback query still sent the search term under the retired `value` query param instead of `fulltext`, so search terms had no effect on the server (#76)
- **Event Management filter form didn't filter events** — `fetchEvents()` read the nonexistent `eventFilter.value` field and spread `author`/`datasource` as unsplit comma-joined strings instead of arrays, so filtering by full text, author, or datasource had no effect (#77)

## [2.4.13] - 2026-09-04

### Added
- **Warning that button name isn't stored** — a note beside the Button Name and Event Value fields in the event template form clarifies that the button label isn't part of the saved event data or exports (#63, thanks @schmidtocean)

### Fixed
- **Deleted event attachments not removed from other clients' view** — the server now publishes a `deleteEventAuxData` websocket event when an aux_data record is deleted, but `EventHistory` only subscribed to the `new`/`update` variants, so a deleted attachment lingered in the UI for other connected clients until they manually refreshed
- **Event timestamp validation used the obsolete `event_ts` field** — the event-options modal stores a manually adjusted timestamp in `ts`, but its validator still read/wrote `event_ts`, so an invalid manual timestamp reached the server unvalidated and could leave a newly created event without its `event_options` and no useful error shown (#54, thanks @schmidtocean)
- **Failed attachment deletion could still remove its metadata** — `handle_image_file_delete` passed its callback into the file-delete helper's `id` argument, and the caller removed the aux_data record without waiting for the file request to complete, so a failed physical file delete could still leave the attachment removed from Sealog while the file remained on disk (#61, thanks @schmidtocean)
- **Pressing Enter cleared gallery searches** — the gallery search field lived in a form with no submit handler, so Enter reloaded the page and cleared the active search even though results already update live as you type (#69, thanks @schmidtocean)
- **Imported template categories bypassed case normalization** — the event template form lowercases `template_categories` on save, but templates imported from JSON went straight to `create_event_template` and skipped that step, letting mixed-case categories (e.g. imported `ROV` alongside form-edited `rov`) split what should be one category (#59)
- **Gallery attachment keys could collide for events with multiple images** — gallery items were keyed only by data source and event id, so an event with more than one attachment in the same source could get duplicate React keys, letting the wrong thumbnail be reused on re-render; the key now also includes the attachment's filepath (#57, thanks @schmidtocean)
- **Template JSON import dropped visibility/styling fields** — exported templates carry `admin_only`, `disabled`, and `event_button_color`, but re-importing them silently reset `admin_only`/`disabled` to `false` and dropped `event_button_color`, since the import path only forwarded a subset of fields to the server (#60, thanks @schmidtocean)
- **Long custom vocabulary could crash clipboard export** — cruise/lowering clipboard formatting right-pads labels to a fixed column width sized for the default "Cruise"/"Lowering" wording; a longer `CUSTOM_CRUISE_NAME`/`CUSTOM_LOWERING_NAME` made the padding count go negative, and `String.repeat()` throws on a negative count (#58, thanks @schmidtocean)
- **Depth plot domain didn't match lowering start/stop** — the milestones/stats depth chart had no explicit `xAxis` range, so it scaled to the extent of the depth data instead of the lowering's actual start/stop, making the plot's visible range inconsistent with the milestones shown alongside it (#22)
- **`SERVER_TLS` missing from `client_settings.js.dist` export** — the variable was defined but never exported, so any deployment configured off the `.dist` template had `SERVER_TLS` come through as `undefined`
- **Duplicated event template name prepended "Copy of"** — `handleEventTemplateDuplicate` now appends " Copy" to the button name instead (#73)

### Security
- Bumped `nanoid` to 3.3.18, resolving an indefinite-loop DoS advisory (GHSA-2v37-7h3g-55p8)

### Internal
- Updated `axios`, `@fontsource/roboto`, `css-loader`, `html-webpack-plugin`, `prettier`, `sass`, `webpack`, and `webpack-cli` to their latest versions within existing semver ranges

## [2.4.12] - 2026-08-18

### Added
- **Toast on failed event submission** — `createEvent`/`updateEvent` previously swallowed REST failures silently, so an event that never reached the server (or was rejected) was indistinguishable from a successful submission; failures now surface as a transient toast
- **Websocket connection status in footer** — the footer now shows "Server: Connected"/"Disconnected", reflecting the status of the websocket connection used for live status updates

## [2.4.10] - 2026-08-06

### Fixed
- **System users table pagination expanded instead of paginating** — the users table's row slicing always used the non-system table's page state for the start index regardless of which table was being paged, so paging the system users table grew the visible range instead of moving to the next page, and paging the non-system table could make the system table appear to show 0 records
- **Non-system user count used the wrong filtered list** — the displayed count for non-system users read from the system users' filtered list instead of its own

## [2.4.9] - 2026-08-06

### Fixed
- **Event template dropdown/checkbox/radio default values falsely flagged invalid** — the comma-separated options list wasn't trimmed before being compared against the default value, so whitespace after commas (e.g. `foo, bar`) caused valid defaults to fail validation
- **Only the first checkbox default value was pre-checked** — the same untrimmed split caused all but the first value in a multi-value checkbox default to fail to match against the option list, leaving them unchecked

## [2.4.8] - 2026-07-30

### Fixed
- **Broken CSS in production builds** — `MiniCssExtractPlugin`'s output filename template had a stray duplicated bracket, producing CSS files with a literal `[` in the name and a URL-encoded href in `index.html`
- **Roboto font unreachable on network-restricted deployments** — the compiled CSS pulled Roboto from `fonts.googleapis.com` at page-load time; it's now self-hosted via the `@fontsource/roboto` package and bundled by webpack

## [2.4.7] - 2026-07-25

### Added
- **Full text search in review gallery** — a debounced search field filters images by event tag, free text, and event option values via the server's fulltext query param

## [2.4.6] - 2026-07-16

### Added
- **Color-select form element** — the event template "Button Color" field now renders each option styled with its own Bootstrap variant (matching how the template button will actually appear), instead of a plain text `<select>`

### Security
- Pinned `uuid` (transitive dependency via `webpack-dev-server` → `sockjs`) to 11.1.1, resolving Dependabot alert #75

## [2.4.5] - 2026-07-14

### Added
- **Duplicate button for event templates** — a copy icon on each row in both the System and non-system event template tables creates a new template identical to the original with "Copy of " prepended to the event name
- **Per-template event button color** — event templates can set an `event_button_color` field to override the button's Bootstrap variant in the event logging UI, falling back to the new `DEFAULT_EVENT_TEMPLATE_BUTTON_COLOR` client setting (defaults to `primary`, preserving prior behavior) when unset

### Internal
- Updated `axios`, `@babel/*`, `concurrently`, `eslint-plugin-prettier`, `prettier`, `sass`, `webpack`, `webpack-cli`, and `webpack-dev-server`

## [2.4.3] - 2026-04-11

### Fixed
- **Event exports scoped to current lowering** — `ExportDropdown` in the review replay view was passing `cruiseID` instead of `loweringID`, causing exports to return all events across the cruise rather than just the current lowering
- **Event comment not saved without file attachments** — submitting a comment in the event comment modal returned early before calling `handleUpdateEvent` when no file attachments were present, silently discarding the comment

### UI
- **Clickable elements styled as interactive** — elements with `onClick` handlers now show a pointer cursor; icons acting as buttons carry `role="button"`; event list rows extend the click target to the full row width including the comment icon; event image cards show reduced opacity on hover

### Security
- Removed underline-on-hover from clickable elements to match design intent

### Internal
- Updated `babel-loader` to v10, `eslint-config-prettier` to v10, `sass-loader` to v16, and `webpack-cli` to v7
- Switched `sass-loader` to modern Sass API (`api: 'modern'`)
- Renamed `--node-env` to `--config-node-env` in npm scripts to match webpack-cli v7

## [2.4.2] - 2026-04-10

### Added
- **Event file attachments** — events can now have files attached via the event template options modal; attached files are stored as `eventFileAttachments` aux data records
- **Attachment previews in comment modal** — file attachments are displayed as thumbnail image previews with filename and delete controls in the event comment modal
- **Login via email** — users can now log in using either their username or email address
- **POWER_LOGGER user role** — new role added for users who need elevated event logging permissions
- **WebSocket live updates in Event Management** — the event list now updates in real time as events are created, modified, or deleted

### Fixed
- **Newest event not displaying** — race condition in event history caused the most recent event to not appear on load
- **Event history card stability** — the newest event card no longer changes when navigating to older pages; it always reflects the most recent event
- **Review replay stale state** — playback controls (play, fast-forward, reverse, start, end) were advancing to the wrong event due to stale state reads after `setState`; all fixed
- **Review replay timer leak** — slider debounce timer was stored in component state, preventing proper cleanup on unmount
- **Gallery tab timer** — pagination debounce timer moved from component state to instance variable, eliminating stale state reads
- **Event management pagination** — page number now adjusts correctly after an event is deleted
- **WebSocket disconnect** — execute modal now properly disconnects its WebSocket client on unmount

### Security
- Resolved all npm audit vulnerabilities
- Upgraded `@hapi/nes` to v14

### Internal
- Extracted shared utilities (`resolveStartTS`, `connectWSClient`, `buildEventQuery`) into `src/utils.js`; adopted across event history, event management, event template list, and footer
- Removed unused `lowering_dropdown.js` component
- Removed pointless `connect(null, null)` Redux wrappers from `CustomPagination` and `ExportDropdown`
- Eliminated state-mirroring-props pattern in `ExportDropdown`; extracted triplicated query building into `buildQuery()`
- Extracted repeated `findCurrentCruise()` helper in `CruiseMenu`
- Removed empty constructor and unused import in `EventLogging`
- Removed unused `replayEventIndex` state and dead code branch in `ReviewGallery`
- Updated `prettier`, `concurrently`, and `sass` to latest
