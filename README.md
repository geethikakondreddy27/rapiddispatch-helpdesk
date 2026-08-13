# RapidDispatch Helpdesk — Live Ops

## Real-Time Collaborative Helpdesk

RapidDispatch Helpdesk is a real-time collaborative support-ticket locking system built for RapidDispatch Freight & Logistics.

The application prevents multiple support agents from simultaneously working on the same ticket by maintaining server-authoritative, in-memory ticket locks synchronized through Socket.io.

---

# Project Overview

RapidDispatch manages thousands of freight deliveries and has multiple support agents handling delivery-related incidents.

The original helpdesk system allowed multiple agents to open and modify the same support ticket simultaneously. This created race conditions where one agent could overwrite another agent's work.

### Example

Agent A opens Ticket #105 and starts working on a resolution.

At the same time, Agent B opens Ticket #105 and starts working on a different resolution.

If Agent B saves first and Agent A saves later, Agent A can overwrite Agent B's work.

RapidDispatch Live Ops solves this problem by introducing real-time server-controlled ticket locking.

When an agent acquires a ticket:

- The server records ownership using the agent's Socket.io connection ID.
- All connected clients are immediately informed of the lock.
- Other agents cannot acquire the locked ticket.
- Only the owning agent can explicitly unlock the ticket.
- If the owning agent disconnects unexpectedly, all tickets owned by that socket are automatically released.

---

# Key Objectives

| Objective | Implementation |
|-----------|----------------|
| Prevent ticket collisions | Server-authoritative in-memory ticket locking |
| Real-time synchronization | Socket.io bidirectional communication |
| Enforce ticket ownership | Ticket mapped to `socket.id` |
| Prevent duplicate locks | Server-side `Map` validation before acquisition |
| Support multiple agents | Independent Socket.io connections |
| Recover ghost locks | Automatic cleanup on `disconnect` |
| Synchronize new clients | `join_dashboard` state synchronization |
| Validate client requests | Joi payload validation |
| Maintain clean architecture | Dedicated lock service and Socket.io event layer |

---

# Technology Stack

| Category | Technology |
|----------|------------|
| Runtime | Node.js |
| Backend Framework | Express.js |
| Real-Time Communication | Socket.io |
| Frontend | HTML5, CSS3, JavaScript |
| Client Communication | Socket.io Client |
| Validation | Joi |
| Security | Helmet |
| Environment Management | dotenv |
| State Management | JavaScript `Map` |
| Testing | Jest |

---

# Core Features

| Module | Description |
|--------|-------------|
| Live Ticket Locking | Agents can acquire available support tickets |
| Concurrent Lock Protection | Prevents multiple agents from acquiring the same ticket |
| Owner-Based Unlocking | Only the current ticket owner can release a lock |
| Real-Time Synchronization | Lock and unlock changes are immediately broadcast to all clients |
| Dashboard Synchronization | Newly connected agents receive the current lock state |
| Ghost Disconnect Recovery | Automatically releases locks belonging to disconnected agents |
| Input Validation | Validates ticket requests before processing |
| Multi-Agent Support | Supports multiple simultaneous browser connections |

---

# System Architecture

The application uses a single Node.js server to host the Express application, frontend, and Socket.io real-time communication layer.

```text
                    Browser Clients
                 ┌─────────┴─────────┐
                 │                   │
              Agent A             Agent B
                 │                   │
                 └─────────┬─────────┘
                           │
                           ▼
                 ┌───────────────────┐
                 │    Socket.io      │
                 │   Event Layer     │
                 └─────────┬─────────┘
                           │
                           ▼
                 ┌───────────────────┐
                 │ Input Validation  │
                 │       Joi         │
                 └─────────┬─────────┘
                           │
                           ▼
                 ┌───────────────────┐
                 │ Ticket Lock       │
                 │     Service       │
                 └─────────┬─────────┘
                           │
                           ▼
                 ┌───────────────────┐
                 │       Map         │
                 │ ticketId →        │
                 │ socket.id         │
                 └───────────────────┘
```

---

# Ticket Lock Model

The server maintains an in-memory `Map` containing the active ticket locks.

```text
ticketId → socket.id
```

Example:

```text
TKT-105 → socket-A
TKT-106 → socket-B
TKT-107 → socket-A
```

This makes the server the authoritative source of ticket ownership.

---

# Socket Event Contract

| Event | Direction | Purpose |
|-------|-----------|---------|
| `join_dashboard` | Client → Server | Request current ticket-lock state |
| `dashboard_state` | Server → Client | Send current active locks |
| `lock_ticket` | Client → Server | Request ownership of a ticket |
| `ticket_locked` | Server → Clients | Broadcast successful ticket lock |
| `ticket_lock_error` | Server → Client | Report rejected lock request |
| `unlock_ticket` | Client → Server | Request release of an owned ticket |
| `ticket_unlocked` | Server → Clients | Broadcast ticket release |
| `ticket_unlock_error` | Server → Client | Report rejected unlock request |

---

# Lock Workflow

## Ticket Acquisition

```text
Agent requests ticket lock
          │
          ▼
   Validate payload
          │
          ▼
    Check lock Map
          │
      ┌───┴───┐
      │       │
    Free    Locked
      │       │
      ▼       ▼
  Acquire   Reject
      │
      ▼
  io.emit()
      │
      ▼
All connected clients update
```

---

# Unlock Workflow

Only the agent that owns a ticket can explicitly unlock it.

```text
Agent requests unlock
          │
          ▼
   Validate payload
          │
          ▼
 Verify socket ownership
          │
      ┌───┴────┐
      │        │
    Owner   Non-owner
      │        │
      ▼        ▼
   Unlock    Reject
      │
      ▼
  io.emit()
      │
      ▼
All connected clients update
```

---

# Ghost Disconnect Recovery

The server handles unexpected Socket.io disconnections through the `disconnect` listener.

If an agent disconnects without explicitly unlocking their tickets:

```text
Agent disconnects
       │
       ▼
socket.on('disconnect')
       │
       ▼
Search active lock Map
       │
       ▼
Find tickets owned by socket.id
       │
       ▼
Remove matching locks
       │
       ▼
Broadcast ticket_unlocked
       │
       ▼
Remaining agents see tickets as available
```

This prevents tickets from becoming permanently locked by disconnected agents.

---

# Frontend States

Each ticket can appear in one of three states:

| State | Meaning |
|-------|---------|
| 🔓 Available | Ticket is not currently locked |
| 🔒 Locked by You | Current browser owns the ticket |
| 🔒 Locked by Another Agent | Another connected agent owns the ticket |

All state changes are driven by server events rather than independent client-side decisions.

---


## Real-Time Lock

```text
Agent A
   │
   │ Locks Ticket
   ▼
Server
   │
   │ ticket_locked
   ├──────────────────► Agent B
   │
   ▼
Agent A 🔒             Agent B 🔒
```

Agent B receives the updated state without refreshing the page.

## Concurrent Lock Attempt

If Agent B attempts to acquire the ticket while Agent A owns it:

```text
Agent B → lock_ticket
        ↓
Server
        ↓
TICKET_ALREADY_LOCKED
```

## Ghost Disconnect

If Agent A closes the browser tab without unlocking:

```text
Agent A closes tab
        ↓
Socket disconnect
        ↓
Server releases Agent A's locks
        ↓
ticket_unlocked
        ↓
Agent B sees 🔓 Available
```

---

# Security & Reliability

| Feature | Purpose |
|---------|---------|
| Server-side ownership | Prevents clients from assigning themselves ownership |
| Joi validation | Rejects malformed ticket requests |
| Owner verification | Prevents unauthorized unlock operations |
| Helmet | Adds security-related HTTP headers |
| Disconnect cleanup | Prevents permanent ghost locks |
| Environment configuration | Keeps runtime configuration outside source code |

---

# Scalability Consideration

The Sprint 19 technical handoff explicitly requires an in-memory lock structure.

The current implementation therefore stores active ticket locks inside the Node.js process.

This provides fast lock checks without database round trips.

However, process-local state has a limitation when horizontally scaling the application across multiple independent server instances.

A larger distributed deployment would require shared state and coordination, such as a distributed data store and an appropriate Socket.io scaling architecture.

This is outside the scope of the current Sprint 19 implementation because the client specifically requires in-memory lock management.

---

# Future Enhancements

- Authentication and Authorization
- Role-Based Access Control (RBAC)
- Persistent Ticket Management
- Distributed Lock Management
- Redis-backed shared state
- Lock leases and heartbeat monitoring
- Reconnection grace periods
- Ticket audit history
- Persistent support-agent activity logs
- Horizontal scaling

---

# Author

**K. Geethika**

**Tech Stack:** Node.js • Express.js • Socket.io • HTML/CSS/JavaScript • Jest