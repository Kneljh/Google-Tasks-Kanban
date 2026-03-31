# Architecture: Google Tasks Kanban

## Overview
This application is a full-stack Kanban board that synchronizes with the Google Tasks API. It bridges the gap between Google's binary task status and a traditional 3-column Kanban workflow.

## Tech Stack
- **Frontend**: React (TypeScript), Tailwind CSS, Framer Motion (for drag-and-drop).
- **Backend**: Node.js with Express.
- **Auth**: Google OAuth2 (Popup-based flow for iframe compatibility).
- **API**: Google Tasks API (REST).

## State Mapping Strategy
Google Tasks natively supports only two statuses: `needsAction` and `completed`. To support a 3-column Kanban, we use a **Metadata Mapping Strategy** using the `notes` field.

| Kanban Column | Google Task Status | Metadata (in `notes`) |
| :--- | :--- | :--- |
| **To Do** | `needsAction` | (None) |
| **In Progress** | `needsAction` | `[status:in-progress]` |
| **Finished** | `completed` | (None) |

### Logic Details:
- **Fetching**:
    - If `status == "completed"`, task is **Finished**.
    - If `status == "needsAction"` AND `notes` contains `[status:in-progress]`, task is **In Progress**.
    - Otherwise, task is **To Do**.
- **Updating**:
    - Moving to **In Progress**: Set `status` to `needsAction` and append/ensure `[status:in-progress]` is in `notes`.
    - Moving to **To Do**: Set `status` to `needsAction` and remove `[status:in-progress]` from `notes`.
    - Moving to **Finished**: Set `status` to `completed`.

## OAuth2 Flow
Since the app runs in an iframe, we use a popup-based OAuth2 flow:

1. **Client**: User clicks "Connect Google Tasks".
2. **Client**: Calls backend `/api/auth/url`.
3. **Backend**: Generates Google Authorization URL with `offline` access (for refresh tokens) and required scopes (`https://www.googleapis.com/auth/tasks`).
4. **Client**: Opens the URL in a popup window (`window.open`).
5. **Google**: User authenticates and authorizes the app.
6. **Google**: Redirects to `/auth/callback` on the backend with an authorization `code`.
7. **Backend**: Exchanges `code` for `access_token` and `refresh_token`.
8. **Backend**: Stores tokens in a secure, `SameSite: none; Secure: true` session cookie.
9. **Backend**: Returns a script that sends a `postMessage({ type: 'OAUTH_SUCCESS' })` to the opener window and closes the popup.
10. **Client**: Receives the message and triggers a data fetch.

## Data Synchronization
- **Initial Sync**: Fetch all tasks from the "Primary" task list.
- **Optimistic Updates**: When a user moves a card, the UI updates immediately. A background request is sent to the backend to update Google Tasks.
- **Polling/Refresh**: A manual "Sync" button or periodic polling ensures the board stays up to date with external changes.
