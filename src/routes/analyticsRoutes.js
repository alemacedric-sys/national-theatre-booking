const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const { authenticate, authorize } = require('../middleware/auth');

// All analytics endpoints are staff-only
router.use(authenticate, authorize('admin', 'manager'));

router.get('/summary', analyticsController.summary);
router.get('/revenue-by-event', analyticsController.revenueByEvent);
router.get('/occupancy', analyticsController.occupancyByShow);
router.get('/bookings-over-time', analyticsController.bookingsOverTime);
router.get('/seat-category-popularity', analyticsController.seatCategoryPopularity);

module.exports = router;
