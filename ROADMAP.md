# Pizarron Roadmap

This document outlines the current features of Pizarron and the planned
enhancements for future releases.

## Current Features (v0.1.0)

### Core Collaboration

- **Real-Time Synchronization**
  - Conflict-free collaborative editing using Yjs CRDTs
  - Binary WebSocket protocol for efficient data transfer
  - Automatic state synchronization across all connected clients
  - Sub-100ms latency for local changes propagation

- **Session Management**
  - Create new boards with unique IDs (`board-XXXXXXXXXX` format)
  - Join existing boards via shareable URLs
  - Simple user identification with name and color
  - Session data stored in browser sessionStorage

- **User Awareness**
  - Each user assigned a unique color from predefined palette
  - User names displayed during collaboration
  - Client ID tracking for session management

### Drawing & Canvas

- **Full Excalidraw Integration**
  - Complete drawing toolkit (shapes, arrows, lines, freehand)
  - Text annotations and labels
  - Color customization for strokes and fills
  - Layer management and z-index control
  - Export capabilities (PNG, SVG, JSON)
  - Undo/redo support
  - Selection and multi-selection
  - Copy/paste/duplicate

### Persistence

- **Automatic Saving**
  - Autosave every 30 seconds
  - Final save when all users disconnect
  - CRDT state stored as binary snapshots in PostgreSQL
  - Instant restoration of previous state when rejoining boards

- **Database Storage**
  - PostgreSQL backend for reliable persistence
  - Efficient binary storage of Yjs documents
  - Timestamp tracking (created_at, updated_at)
  - Indexed for performance optimization

### Connection Management

- **Reliability Features**
  - Automatic reconnection with exponential backoff
  - Maximum 10 reconnection attempts
  - Visual connection status indicator (Connected/Connecting/Disconnected)
  - Automatic state resynchronization after reconnection
  - Graceful handling of network interruptions

- **Room Management**
  - Dynamic room creation on first client connection
  - Automatic room cleanup when empty
  - Efficient memory management
  - Broadcast optimization (updates sent to all except sender)

### Developer Experience

- **Development Tools**
  - Automated setup script (`setup.sh`)
  - Makefile with common development commands
  - mprocs TUI for process management
  - Multiple startup options (Make, mprocs, pnpm)
  - Hot reload for both frontend and backend
  - Comprehensive error messages and logging

- **Architecture**
  - pnpm workspace monorepo
  - Shared TypeScript types across apps
  - tRPC for type-safe APIs
  - Docker Compose for local development
  - Modular package structure

## Planned Features

### Phase 1: Enhanced Presence

#### User Avatars

- Display user avatars/profile pictures on canvas
- Avatar selection from preset options or custom upload
- Avatar positioning near user's active area
- Smooth avatar movement animations

#### Improved Presence Indicators

- Real-time list of connected users
- Visual indicators showing who is currently active
- Show user count in session
- "User joined/left" notifications
- Idle state detection (user inactive for N minutes)

#### Real-Time Cursor Tracking

- Display cursor positions of all connected users
- Show cursor with user's color and name label
- Smooth cursor movement interpolation
- Hide cursors of idle users
- Cursor position broadcasting via awareness state

**Technical Implementation**:

- Extend `AwarenessState` type to include cursor coordinates
- Add cursor overlay component to CollaborativeBoard
- Implement cursor position throttling (50ms updates)
- Add avatar storage (local or cloud-based)

### Phase 2: Communication

#### Chat System

- Real-time text chat within board sessions
- Chat panel (collapsible sidebar)
- Message history persistence
- User mentions and notifications
- Typing indicators

#### Comments & Annotations

- Attach comments to specific canvas elements
- Comment threads and replies
- Resolve/unresolve comment status
- Comment notifications
- Filter view (show/hide comments)

**Technical Implementation**:

- Add `Y.Array<Message>` to Yjs document for chat
- Create separate Yjs Map for comments keyed by element IDs
- Build chat UI component with auto-scroll
- Add notification system using browser Notification API

### Phase 3: User Management

#### User Authentication

- Email/password registration and login
- OAuth integration (Google, GitHub)
- User profiles and settings
- Session persistence across devices

#### Board Ownership & Permissions

- Board ownership model
- Permission levels:
  - Owner (full control)
  - Editor (can edit)
  - Viewer (read-only)
- Invite users to private boards
- Public vs private board settings

#### User Dashboard

- List of user's boards
- Recently accessed boards
- Board search and filtering
- Board folders/organization
- Board thumbnails/previews

**Technical Implementation**:

- Add authentication middleware (NextAuth.js or Lucia)
- Extend database schema:
  - `users` table
  - `board_permissions` table
  - `board_ownership` relationship
- Implement permission checks in tRPC and WebSocket server
- Add user session management

### Phase 4: Advanced Features

#### Board Templates

- Pre-made templates (brainstorming, flowcharts, wireframes, etc.)
- Template gallery
- Save custom templates
- Template categories and search
- Community-shared templates

#### Version History

- Automatic version snapshots
- Browse historical versions
- Restore to previous version
- Compare versions (diff view)
- Version naming and tagging

#### Export & Sharing

- PDF export with high quality
- Share boards via public link
- Embed boards in other websites (iframe)
- Export to image formats (PNG, JPEG)
- Export presentation mode

#### Mobile Support

- Responsive design for tablets
- Touch gesture support
- Mobile-optimized UI
- Native mobile apps (iOS/Android) using React Native

**Technical Implementation**:

- Store template data in database as Yjs snapshots
- Implement version history using Yjs update history
- Add API endpoints for version management
- Build responsive UI with Tailwind breakpoints
- Create embed endpoint with iframe sandbox

### Phase 5: Enterprise Features

#### Team Collaboration

- Team workspaces
- Team member management
- Shared board libraries
- Team usage analytics

#### Advanced Permissions

- Granular permissions (element-level locking)
- Guest access with limitations
- Time-limited board access
- Approval workflows

#### Integration & API

- Public API for third-party integrations
- Webhooks for board events
- Import from other tools (Figma, Miro, etc.)
- Export integrations (Notion, Confluence)

#### Performance & Scale

- Optimize for 50+ concurrent users per board
- Implement lazy loading for large boards
- Add board archiving and cleanup
- Performance monitoring and analytics

## Technical Debt & Improvements

### Short-term

- [ ] Add proper error boundaries in React components
- [ ] Implement comprehensive logging system
- [ ] Add health check endpoints for monitoring
- [ ] Write unit tests for core sync logic
- [ ] Add E2E tests for collaboration flows
- [ ] Improve TypeScript coverage (eliminate any types)
- [ ] Add rate limiting to WebSocket server
- [ ] Implement proper CORS configuration

### Medium-term

- [ ] Database migrations system (instead of init.sql)
- [ ] Implement database connection pooling
- [ ] Add Redis for caching and session storage
- [ ] Set up CI/CD pipeline
- [ ] Add error tracking (Sentry or similar)
- [ ] Implement metrics and monitoring (Prometheus/Grafana)
- [ ] Security audit and penetration testing
- [ ] Performance benchmarking suite

### Long-term

- [ ] Multi-region deployment support
- [ ] CDN integration for static assets
- [ ] Implement WebRTC for peer-to-peer mode
- [ ] Add offline support with sync on reconnect
- [ ] Explore operational transformation as alternative to CRDT
- [ ] Consider sharding strategy for massive scale

## Success Metrics

### Current Goals

- Sub-100ms synchronization latency
- 99.9% uptime for WebSocket server
- Support 10 concurrent users per board smoothly
- Zero data loss on connection interruptions

### Future Goals

- Support 50+ concurrent users per board
- 99.99% uptime
- <50ms latency for cursor updates
- 1M+ total boards created
- 10K+ monthly active users

## Contributing

We welcome contributions! Priority areas:

1. **High Priority**
   - User avatars and presence indicators
   - Real-time cursor tracking
   - Chat system
   - User authentication

2. **Medium Priority**
   - Board templates
   - Mobile responsiveness
   - Version history
   - Export improvements

3. **Nice to Have**
   - Dark mode theme
   - Keyboard shortcuts customization
   - Accessibility improvements
   - Internationalization (i18n)

## Release Schedule

- **v0.2.0** (Q1 2024): User avatars, presence indicators, cursor tracking
- **v0.3.0** (Q2 2024): Chat system, comments
- **v0.4.0** (Q3 2024): User authentication, board permissions
- **v0.5.0** (Q4 2024): Board templates, version history
- **v1.0.0** (Q1 2025): Production-ready with enterprise features

## Feedback & Requests

Have ideas for features or improvements? We'd love to hear from you!

- Open an issue on GitHub
- Tag with `enhancement` label
- Describe the use case and expected behavior
- We review all feature requests and prioritize based on community feedback

---

**Last Updated**: November 2025

**Note**: This roadmap is subject to change based on user feedback, technical
constraints, and business priorities. Dates are estimates and may shift as
development progresses.
