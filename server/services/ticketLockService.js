class TicketLockService {
  constructor() {
    this.ticketLocks = new Map();
  }

  lockTicket(ticketId, socketId) {
    if (this.ticketLocks.has(ticketId)) {
      return {
        success: false,
        reason: 'TICKET_ALREADY_LOCKED',
        owner: this.ticketLocks.get(ticketId)
      };
    }

    this.ticketLocks.set(ticketId, socketId);

    return {
      success: true,
      ticketId,
      owner: socketId
    };
  }

  unlockTicket(ticketId, socketId) {
    if (!this.ticketLocks.has(ticketId)) {
      return {
        success: false,
        reason: 'TICKET_NOT_LOCKED'
      };
    }

    const owner = this.ticketLocks.get(ticketId);

    if (owner !== socketId) {
      return {
        success: false,
        reason: 'NOT_TICKET_OWNER',
        owner
      };
    }

    this.ticketLocks.delete(ticketId);

    return {
      success: true,
      ticketId,
      owner: socketId
    };
  }

  releaseLocksBySocket(socketId) {
    const releasedTickets = [];

    for (const [ticketId, owner] of this.ticketLocks.entries()) {
      if (owner === socketId) {
        this.ticketLocks.delete(ticketId);
        releasedTickets.push(ticketId);
      }
    }

    return releasedTickets;
  }

  getAllLocks() {
    return Object.fromEntries(this.ticketLocks);
  }
}

module.exports = TicketLockService;