const socket = io(window.APP_CONFIG.backendUrl); 

const ticketGrid = document.getElementById('ticket-grid');
const agentIdElement = document.getElementById('agent-id');
const socketStatusElement = document.getElementById('socket-status');
const connectionStatusElement = document.getElementById('connection-status');
const connectionTextElement = document.getElementById('connection-text');
const notificationElement = document.getElementById('notification');

const tickets = [
  {
    id: 'TKT-105',
    description: 'Truck breakdown — delivery delayed'
  },
  {
    id: 'TKT-106',
    description: 'Missed delivery — customer requesting support'
  },
  {
    id: 'TKT-107',
    description: 'Freight billing discrepancy'
  },
  {
    id: 'TKT-108',
    description: 'Driver unable to complete delivery'
  },
  {
    id: 'TKT-109',
    description: 'Duplicate shipment notification'
  },
  {
    id: 'TKT-110',
    description: 'Urgent customer escalation'
  }
];

const lockState = new Map();

let notificationTimer;

const renderTickets = () => {
  ticketGrid.innerHTML = '';

  tickets.forEach((ticket) => {
    const owner = lockState.get(ticket.id);
    const isLocked = Boolean(owner);
    const isLockedByCurrentAgent = owner === socket.id;

    const card = document.createElement('article');

    card.className = 'ticket-card';

    if (!isLocked) {
      card.classList.add('available');
    } else if (isLockedByCurrentAgent) {
      card.classList.add('locked-by-you');
    } else {
      card.classList.add('locked');
    }

    const statusClass = !isLocked
      ? 'available'
      : isLockedByCurrentAgent
        ? 'locked-by-you'
        : 'locked';

    const statusText = !isLocked
      ? 'Available'
      : isLockedByCurrentAgent
        ? 'Locked by you'
        : 'Locked by another agent';

    const statusIcon = !isLocked ? '🔓' : '🔒';

    const ownerText = !isLocked
      ? 'Ready for assignment'
      : isLockedByCurrentAgent
        ? 'Your active lock'
        : `Agent ${owner}`;

    card.innerHTML = `
      <div>
        <div class="ticket-header">
          <span class="ticket-number">${ticket.id}</span>
          <span class="ticket-status-icon">${statusIcon}</span>
        </div>

        <p class="ticket-description">
          ${ticket.description}
        </p>
      </div>

      <div class="ticket-footer">
        <span class="ticket-state ${statusClass}">
          ${statusText}
        </span>

        <span class="ticket-owner">
          ${ownerText}
        </span>
      </div>
    `;

    if (!isLocked) {
      card.addEventListener('click', () => {
        requestTicketLock(ticket.id);
      });
    } else if (isLockedByCurrentAgent) {
      card.addEventListener('click', () => {
        requestTicketUnlock(ticket.id);
      });
    }

    ticketGrid.appendChild(card);
  });
};

const requestTicketLock = (ticketId) => {
  socket.emit('lock_ticket', {
    ticketId
  });
};

const requestTicketUnlock = (ticketId) => {
  socket.emit('unlock_ticket', {
    ticketId
  });
};

const showNotification = (message, type = 'info') => {
  clearTimeout(notificationTimer);

  notificationElement.textContent = message;
  notificationElement.className = `notification visible ${type}`;

  notificationTimer = setTimeout(() => {
    notificationElement.className = 'notification';
  }, 3000);
};

const setConnectionState = (connected) => {
  if (connected) {
    connectionStatusElement.className =
      'connection-status connected';

    connectionTextElement.textContent = 'Connected';
    socketStatusElement.textContent = 'Online';
  } else {
    connectionStatusElement.className =
      'connection-status disconnected';

    connectionTextElement.textContent = 'Disconnected';
    socketStatusElement.textContent = 'Offline';
  }
};

socket.on('connect', () => {
  agentIdElement.textContent = socket.id;

  setConnectionState(true);

  socket.emit('join_dashboard');

  showNotification(
    'Connected to Live Ops server.',
    'success'
  );
});

socket.on('disconnect', () => {
  setConnectionState(false);

  agentIdElement.textContent = 'Disconnected';

  showNotification(
    'Connection to Live Ops server lost.',
    'error'
  );
});

socket.on('dashboard_state', ({ locks }) => {
  lockState.clear();

  Object.entries(locks).forEach(([ticketId, owner]) => {
    lockState.set(ticketId, owner);
  });

  renderTickets();
});

socket.on('ticket_locked', ({ ticketId, owner }) => {
  lockState.set(ticketId, owner);

  renderTickets();

  if (owner === socket.id) {
    showNotification(
      `${ticketId} is now locked by you.`,
      'success'
    );
  } else {
    showNotification(
      `${ticketId} was locked by another agent.`,
      'info'
    );
  }
});

socket.on('ticket_unlocked', ({ ticketId, reason }) => {
  lockState.delete(ticketId);

  renderTickets();

  if (reason === 'OWNER_DISCONNECTED') {
    showNotification(
      `${ticketId} was automatically released after the agent disconnected.`,
      'info'
    );
  } else {
    showNotification(
      `${ticketId} is now available.`,
      'success'
    );
  }
});

socket.on('ticket_lock_error', ({ reason }) => {
  if (reason === 'TICKET_ALREADY_LOCKED') {
    showNotification(
      'This ticket is already locked by another agent.',
      'error'
    );
  } else if (reason === 'INVALID_PAYLOAD') {
    showNotification(
      'Invalid ticket request.',
      'error'
    );
  } else {
    showNotification(
      'Unable to lock this ticket.',
      'error'
    );
  }
});

socket.on('ticket_unlock_error', ({ reason }) => {
  if (reason === 'NOT_TICKET_OWNER') {
    showNotification(
      'You cannot unlock a ticket owned by another agent.',
      'error'
    );
  } else if (reason === 'TICKET_NOT_LOCKED') {
    showNotification(
      'This ticket is already available.',
      'info'
    );
  } else if (reason === 'INVALID_PAYLOAD') {
    showNotification(
      'Invalid ticket request.',
      'error'
    );
  } else {
    showNotification(
      'Unable to unlock this ticket.',
      'error'
    );
  }
});

renderTickets();