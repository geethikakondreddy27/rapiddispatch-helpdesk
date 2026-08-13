const { io: createClient } = require('socket.io-client');

const { createServer } = require('../server/server');

describe('RapidDispatch Helpdesk - Socket Concurrency', () => {
  let httpServer;
  let serverUrl;
  let clientA;
  let clientB;

  beforeEach(async () => {
    const server = createServer();
    httpServer = server.httpServer;

    await new Promise((resolve) => {
      httpServer.listen(0, resolve);
    });

    const { port } = httpServer.address();
    serverUrl = `http://localhost:${port}`;

    clientA = createClient(serverUrl);
    clientB = createClient(serverUrl);

    await Promise.all([
      new Promise((resolve) => clientA.once('connect', resolve)),
      new Promise((resolve) => clientB.once('connect', resolve))
    ]);
  });

  afterEach(async () => {
    clientA.disconnect();
    clientB.disconnect();

    await new Promise((resolve) => {
      httpServer.close(resolve);
    });
  });

  test('allows only one agent to lock the same ticket', async () => {
    const ticketId = 'TDR-TEST-001';

    const agentALock = new Promise((resolve) => {
      clientA.once('ticket_locked', resolve);
    });

    const agentBLock = new Promise((resolve) => {
      clientB.once('ticket_locked', resolve);
    });

    clientA.emit('lock_ticket', { ticketId });

    const [lockFromA, lockFromB] = await Promise.all([
      agentALock,
      agentBLock
    ]);

    expect(lockFromA).toEqual({
      ticketId,
      owner: clientA.id
    });

    expect(lockFromB).toEqual({
      ticketId,
      owner: clientA.id
    });

    const rejection = new Promise((resolve) => {
      clientB.once('ticket_lock_error', resolve);
    });

    clientB.emit('lock_ticket', { ticketId });

    await expect(rejection).resolves.toEqual({
      success: false,
      reason: 'TICKET_ALREADY_LOCKED'
    });
  });

  test('prevents a non-owner from unlocking a ticket', async () => {
    const ticketId = 'TDR-TEST-002';

    const lockConfirmation = new Promise((resolve) => {
      clientA.once('ticket_locked', resolve);
    });

    clientA.emit('lock_ticket', { ticketId });

    await expect(lockConfirmation).resolves.toEqual({
      ticketId,
      owner: clientA.id
    });

    const unlockRejection = new Promise((resolve) => {
      clientB.once('ticket_unlock_error', resolve);
    });

    clientB.emit('unlock_ticket', { ticketId });

    await expect(unlockRejection).resolves.toEqual({
      success: false,
      reason: 'NOT_TICKET_OWNER'
    });
  });

  test('allows the ticket owner to unlock a ticket and broadcasts the release', async () => {
    const ticketId = 'TDR-TEST-003';

    const lockConfirmation = new Promise((resolve) => {
      clientA.once('ticket_locked', resolve);
    });

    clientA.emit('lock_ticket', { ticketId });

    await expect(lockConfirmation).resolves.toEqual({
      ticketId,
      owner: clientA.id
    });

    const agentAUnlock = new Promise((resolve) => {
      clientA.once('ticket_unlocked', resolve);
    });

    const agentBUnlock = new Promise((resolve) => {
      clientB.once('ticket_unlocked', resolve);
    });

    clientA.emit('unlock_ticket', { ticketId });

    const [unlockFromA, unlockFromB] = await Promise.all([
      agentAUnlock,
      agentBUnlock
    ]);

    expect(unlockFromA).toEqual({
      ticketId
    });

    expect(unlockFromB).toEqual({
      ticketId
    });
  });

  test('sends the current lock state when an agent joins the dashboard', async () => {
    const ticketId = 'TDR-TEST-004';

    const lockConfirmation = new Promise((resolve) => {
      clientA.once('ticket_locked', resolve);
    });

    clientA.emit('lock_ticket', { ticketId });

    await expect(lockConfirmation).resolves.toEqual({
      ticketId,
      owner: clientA.id
    });

    const dashboardState = new Promise((resolve) => {
      clientB.once('dashboard_state', resolve);
    });

    clientB.emit('join_dashboard');

    await expect(dashboardState).resolves.toEqual({
      locks: {
        [ticketId]: clientA.id
      }
    });
  });

  test('releases all tickets owned by a disconnected agent', async () => {
    const ticketIds = [
      'TDR-TEST-005',
      'TDR-TEST-006',
      'TDR-TEST-007'
    ];

    for (const ticketId of ticketIds) {
      const lockConfirmation = new Promise((resolve) => {
        clientA.once('ticket_locked', resolve);
      });

      clientA.emit('lock_ticket', { ticketId });

      await expect(lockConfirmation).resolves.toEqual({
        ticketId,
        owner: clientA.id
      });
    }

    const unlockEvents = ticketIds.map(
      (ticketId) =>
        new Promise((resolve) => {
          const handleUnlock = (payload) => {
            if (
              payload.ticketId === ticketId &&
              payload.reason === 'OWNER_DISCONNECTED'
            ) {
              clientB.off('ticket_unlocked', handleUnlock);
              resolve(payload);
            }
          };

          clientB.on('ticket_unlocked', handleUnlock);
        })
    );

    clientA.disconnect();

    const releasedTickets = await Promise.all(unlockEvents);

    expect(releasedTickets).toEqual(
      expect.arrayContaining(
        ticketIds.map((ticketId) => ({
          ticketId,
          reason: 'OWNER_DISCONNECTED'
        }))
      )
    );
  });

  test('allows another agent to acquire a ticket after the previous owner disconnects', async () => {
    const ticketId = 'TDR-TEST-008';

    const lockConfirmation = new Promise((resolve) => {
      clientA.once('ticket_locked', resolve);
    });

    clientA.emit('lock_ticket', { ticketId });

    await expect(lockConfirmation).resolves.toEqual({
      ticketId,
      owner: clientA.id
    });

    const unlockConfirmation = new Promise((resolve) => {
      const handleUnlock = (payload) => {
        if (
          payload.ticketId === ticketId &&
          payload.reason === 'OWNER_DISCONNECTED'
        ) {
          clientB.off('ticket_unlocked', handleUnlock);
          resolve(payload);
        }
      };

      clientB.on('ticket_unlocked', handleUnlock);
    });

    clientA.disconnect();

    await expect(unlockConfirmation).resolves.toEqual({
      ticketId,
      reason: 'OWNER_DISCONNECTED'
    });

    const newLockConfirmation = new Promise((resolve) => {
      clientB.once('ticket_locked', resolve);
    });

    clientB.emit('lock_ticket', { ticketId });

    await expect(newLockConfirmation).resolves.toEqual({
      ticketId,
      owner: clientB.id
    });
  });

  test('rejects invalid ticket payloads', async () => {
    const invalidPayloads = [
      {},
      { ticketId: '' },
      { ticketId: '   ' },
      { ticketId: null },
      { ticketId: 105 }
    ];

    for (const payload of invalidPayloads) {
      const rejection = new Promise((resolve) => {
        clientA.once('ticket_lock_error', resolve);
      });

      clientA.emit('lock_ticket', payload);

      await expect(rejection).resolves.toMatchObject({
        success: false,
        reason: 'INVALID_PAYLOAD'
      });
    }
  });

  test('does not allow an already unlocked ticket to be unlocked by an agent', async () => {
    const ticketId = 'TDR-TEST-009';

    const rejection = new Promise((resolve) => {
      clientA.once('ticket_unlock_error', resolve);
    });

    clientA.emit('unlock_ticket', { ticketId });

    await expect(rejection).resolves.toEqual({
      success: false,
      reason: 'TICKET_NOT_LOCKED'
    });
  });
});