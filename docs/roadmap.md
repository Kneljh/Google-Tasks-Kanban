# Roadmap: Google Tasks Kanban MVP

## Phase 1: Project Initialization & Documentation
- [x] Define project architecture and state mapping.
- [x] Set up `metadata.json` and `.env.example`.
- [ ] Initialize Express server alongside Vite.

## Phase 2: Authentication (OAuth2)
- [ ] Implement backend `/api/auth/url` endpoint.
- [ ] Implement backend `/auth/callback` with token exchange.
- [ ] Implement frontend "Connect" button and popup handling.
- [ ] Set up secure session management (Cookies).

## Phase 3: Kanban UI & Local State
- [ ] Build the 3-column Kanban layout with Tailwind CSS.
- [ ] Implement local state management (useReducer or similar).
- [ ] Integrate Framer Motion for drag-and-drop interactions.
- [ ] Add "Add Task" and "Edit Task" modals.

## Phase 4: Google Tasks Integration
- [ ] Implement backend proxy for Google Tasks API calls.
- [ ] Implement frontend data fetching and mapping logic.
- [ ] Implement bi-directional sync (Update/Move/Delete).
- [ ] Handle "In Progress" metadata tagging in the `notes` field.

## Phase 5: Polish & Error Handling
- [ ] Add loading states and skeletons.
- [ ] Implement robust error handling for API failures.
- [ ] Add a "Sync" status indicator.
- [ ] Final UI/UX refinements.
