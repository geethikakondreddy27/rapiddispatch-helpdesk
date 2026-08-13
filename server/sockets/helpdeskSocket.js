const { validateTicketPayload } = require('../utils/socketValidation');

const registerHelpdeskSocket = (io, ticketLockService) => {
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on('join_dashboard', () => {
      socket.emit('dashboard_state', {
        locks: ticketLockService.getAllLocks()
      });
    });

    socket.on('lock_ticket', (payload) => {
      const { error, value } = validateTicketPayload(payload);

      if (error) {
        socket.emit('ticket_lock_error', {
          success: false,
          reason: 'INVALID_PAYLOAD',
          details: error.details.map((detail) => detail.message)
        });

        return;
      }

      const result = ticketLockService.lockTicket(
        value.ticketId,
        socket.id
      );

      if (!result.success) {
        socket.emit('ticket_lock_error', {
          success: false,
          reason: result.reason
        });

        return;
      }

      io.emit('ticket_locked', {
        ticketId: result.ticketId,
        owner: result.owner
      });
    });

    socket.on('unlock_ticket', (payload) => {
      const { error, value } = validateTicketPayload(payload);

      if (error) {
        socket.emit('ticket_unlock_error', {
          success: false,
          reason: 'INVALID_PAYLOAD',
          details: error.details.map((detail) => detail.message)
        });

        return;
      }

      const result = ticketLockService.unlockTicket(
        value.ticketId,
        socket.id
      );

      if (!result.success) {
        socket.emit('ticket_unlock_error', {
          success: false,
          reason: result.reason
        });

        return;
      }

      io.emit('ticket_unlocked', {
        ticketId: result.ticketId
      });
    });

    socket.on('disconnect', (reason) => {
      const releasedTickets =
        ticketLockService.releaseLocksBySocket(socket.id);

      for (const ticketId of releasedTickets) {
        io.emit('ticket_unlocked', {
          ticketId,
          reason: 'OWNER_DISCONNECTED'
        });
      }

      console.log(
        `Socket disconnected: ${socket.id} | Reason: ${reason}`
      );
    });
  });
};

module.exports = registerHelpdeskSocket;