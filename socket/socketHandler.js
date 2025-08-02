const activeSockets = {};

function setupSocket(io) {
  io.on('connection', (socket) => {

    socket.on('join-transaction', (transactionId) => {
      socket.join(transactionId);
      activeSockets[transactionId] = socket;
    });

    socket.on('disconnect', () => {
    });
  });
}

module.exports = { setupSocket, activeSockets };
