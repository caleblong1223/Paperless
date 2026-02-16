import express from 'express';

const router = express.Router();

// Lightweight analytics events endpoint (stubbed for dev)
router.post('/events', (req, res) => {
  // Accept any analytics payload in dev and return 204
  return res.status(204).end();
});

router.get('/events', (req, res) => {
  // Allow GET pings/beacons from client, return 204
  return res.status(204).end();
});

export default router;


