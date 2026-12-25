// Lightweight in-memory Server-Sent Events (SSE) hub for live queue updates
const clients = new Set();

function subscribeQueueClient({ date, doctorId, notify }) {
  const client = {
    date: date || null,
    doctorId: doctorId ? Number(doctorId) : null,
    notify,
  };
  clients.add(client);

  return () => {
    clients.delete(client);
  };
}

function broadcastQueueUpdate(date, meta = {}) {
  const normalizedDate = date ? String(date).slice(0, 10) : null;
  const targetDoctorId = meta.doctorId ? Number(meta.doctorId) : null;

  for (const client of clients) {
    // Only notify viewers watching this date (or all dates) and matching doctor (or All Doctors)
    const dateMatches = !normalizedDate || !client.date || client.date === normalizedDate;
    const doctorMatches = !targetDoctorId || !client.doctorId || client.doctorId === targetDoctorId;

    if (dateMatches && doctorMatches) {
      Promise.resolve(client.notify(meta)).catch((err) => {
        console.error('SSE queue broadcast error:', err.message);
      });
    }
  }
}

function getConnectedQueueClients() {
  return clients.size;
}

module.exports = {
  subscribeQueueClient,
  broadcastQueueUpdate,
  getConnectedQueueClients,
};