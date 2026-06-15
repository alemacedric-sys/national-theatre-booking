const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const { authenticate, authorize } = require('../middleware/auth');

// Public
router.get('/events', eventController.listEvents);
router.get('/events/:id', eventController.getEvent);
router.get('/shows', eventController.listShows);

// Admin/Manager only
router.post(
  '/events',
  authenticate,
  authorize('admin', 'manager'),
  eventController.createEventValidation,
  eventController.createEvent
);
router.patch(
  '/events/:id',
  authenticate,
  authorize('admin', 'manager'),
  eventController.updateEventValidation,
  eventController.updateEvent
);
router.delete('/events/:id', authenticate, authorize('admin'), eventController.deleteEvent);

router.post(
  '/shows',
  authenticate,
  authorize('admin', 'manager'),
  eventController.createShowValidation,
  eventController.createShow
);
router.patch(
  '/shows/:id',
  authenticate,
  authorize('admin', 'manager'),
  eventController.updateShowValidation,
  eventController.updateShow
);

module.exports = router;
