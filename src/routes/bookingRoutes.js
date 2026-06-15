const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticate, authorize } = require('../middleware/auth');

// Seat map is public (so visitors can see availability before logging in)
router.get('/shows/:showId/seatmap', bookingController.getSeatMap);

// Booking actions require authentication
router.post(
  '/shows/:showId/reservations',
  authenticate,
  authorize('customer', 'manager', 'admin'),
  bookingController.createReservationValidation,
  bookingController.createReservation
);

router.post(
  '/reservations/:id/pay',
  authenticate,
  bookingController.payValidation,
  bookingController.payForReservation
);

router.post('/reservations/:id/cancel', authenticate, bookingController.cancelReservation);

router.get('/my-reservations', authenticate, bookingController.myReservations);

module.exports = router;
