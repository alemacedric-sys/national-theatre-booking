const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const {
  sequelize,
  Seat,
  Show,
  Event,
  Reservation,
  ReservationSeat,
  Payment,
} = require('../models');

const HOLD_DURATION_MS = 10 * 60 * 1000; // 10 minutes

/**
 * GET /api/shows/:showId/seatmap
 * Returns the full theatre layout with each seat's status for this show:
 * 'available' | 'held' | 'booked'
 */
async function getSeatMap(req, res) {
  try {
    const showId = req.params.showId;
    const show = await Show.findByPk(showId, {
      include: [{ model: Event, as: 'event', attributes: ['id', 'title'] }],
    });
    if (!show) return res.status(404).json({ error: 'Show not found.' });

    const allSeats = await Seat.findAll({
      order: [['row_label', 'ASC'], ['seat_number', 'ASC']],
    });

    // Release expired holds before computing the map
    await releaseExpiredHolds(showId);

    const bookedSeats = await ReservationSeat.findAll({
      where: { show_id: showId },
      include: [
        {
          model: Reservation,
          attributes: ['id', 'status', 'user_id'],
          where: { status: { [Op.in]: ['held', 'confirmed'] } },
        },
      ],
    });

    const statusBySeatId = new Map();
    for (const rs of bookedSeats) {
      const reservationStatus = rs.Reservation.status; // 'held' or 'confirmed'
      statusBySeatId.set(rs.seat_id, reservationStatus === 'confirmed' ? 'booked' : 'held');
    }

    const seatMap = allSeats.map((seat) => ({
      id: seat.id,
      row_label: seat.row_label,
      seat_number: seat.seat_number,
      category: seat.category,
      price_multiplier: Number(seat.price_multiplier),
      price: Number(show.base_price) * Number(seat.price_multiplier),
      status: statusBySeatId.get(seat.id) || 'available',
    }));

    return res.json({
      show: {
        id: show.id,
        date_time: show.date_time,
        base_price: Number(show.base_price),
        status: show.status,
        event: show.event,
      },
      seats: seatMap,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load seat map.', details: err.message });
  }
}

/**
 * Releases reservations whose hold has expired by deleting the
 * reservation_seats rows and marking the reservation cancelled.
 * This frees the unique (seat_id, show_id) slot for re-booking.
 */
async function releaseExpiredHolds(showId) {
  const expired = await Reservation.findAll({
    where: {
      show_id: showId,
      status: 'held',
      hold_expires_at: { [Op.lt]: new Date() },
    },
  });

  for (const reservation of expired) {
    await sequelize.transaction(async (t) => {
      await ReservationSeat.destroy({ where: { reservation_id: reservation.id }, transaction: t });
      reservation.status = 'cancelled';
      await reservation.save({ transaction: t });
    });
  }
}

/**
 * POST /api/shows/:showId/reservations
 * Body: { seat_ids: [1, 2, 3] }
 *
 * Concurrency-safe seat hold:
 * - Wraps the whole operation in a serializable transaction.
 * - Relies on the unique index (seat_id, show_id) on reservation_seats:
 *   if two requests race for the same seat, the second insert throws a
 *   unique constraint violation, which we catch and report as a conflict.
 */
const createReservationValidation = [
  body('seat_ids')
    .isArray({ min: 1 })
    .withMessage('seat_ids must be a non-empty array.'),
  body('seat_ids.*').isInt({ min: 1 }).withMessage('Each seat_id must be a positive integer.'),
];

async function createReservation(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const showId = req.params.showId;
  const { seat_ids } = req.body;
  const uniqueSeatIds = [...new Set(seat_ids)];

  try {
    const show = await Show.findByPk(showId);
    if (!show) return res.status(404).json({ error: 'Show not found.' });
    if (show.status !== 'scheduled') {
      return res.status(409).json({ error: 'This show is not open for booking.' });
    }

    await releaseExpiredHolds(showId);

    const seats = await Seat.findAll({ where: { id: { [Op.in]: uniqueSeatIds } } });
    if (seats.length !== uniqueSeatIds.length) {
      return res.status(404).json({ error: 'One or more seats do not exist.' });
    }

    const result = await sequelize.transaction(
      { isolationLevel: sequelize.Sequelize.Transaction.ISOLATION_LEVELS.SERIALIZABLE },
      async (t) => {
        const total = seats.reduce(
          (sum, s) => sum + Number(show.base_price) * Number(s.price_multiplier),
          0
        );

        const reservation = await Reservation.create(
          {
            user_id: req.user.id,
            show_id: showId,
            status: 'held',
            total_amount: total,
            hold_expires_at: new Date(Date.now() + HOLD_DURATION_MS),
          },
          { transaction: t }
        );

        // Bulk create will throw on the unique (seat_id, show_id) violation
        // if any seat was booked/held by another transaction in the meantime.
        await ReservationSeat.bulkCreate(
          seats.map((seat) => ({
            reservation_id: reservation.id,
            seat_id: seat.id,
            show_id: showId,
            price: Number(show.base_price) * Number(seat.price_multiplier),
          })),
          { transaction: t, validate: true }
        );

        return reservation;
      }
    );

    return res.status(201).json({
      message: `Seats held for ${HOLD_DURATION_MS / 60000} minutes. Proceed to payment to confirm.`,
      reservation_id: result.id,
      hold_expires_at: result.hold_expires_at,
      total_amount: Number(result.total_amount),
    });
  } catch (err) {
    // Unique constraint violation = seat conflict (race condition caught)
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res
        .status(409)
        .json({ error: 'One or more selected seats were just taken by another user. Please choose different seats.' });
    }
    return res.status(500).json({ error: 'Failed to create reservation.', details: err.message });
  }
}

/**
 * POST /api/reservations/:id/pay
 * Simulates payment confirmation (Mobile Money / Card / Cash).
 * On success, marks reservation 'confirmed' and creates/updates the Payment record.
 */
const payValidation = [
  body('method').isIn(['mobile_money', 'card', 'cash']).withMessage('Invalid payment method.'),
];

async function payForReservation(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const reservation = await Reservation.findByPk(req.params.id);
    if (!reservation) return res.status(404).json({ error: 'Reservation not found.' });

    if (reservation.user_id !== req.user.id && req.user.role === 'customer') {
      return res.status(403).json({ error: 'You cannot pay for another user\'s reservation.' });
    }

    if (reservation.status !== 'held') {
      return res.status(409).json({ error: `Reservation is already ${reservation.status}.` });
    }

    if (reservation.hold_expires_at && new Date(reservation.hold_expires_at) < new Date()) {
      await ReservationSeat.destroy({ where: { reservation_id: reservation.id } });
      reservation.status = 'cancelled';
      await reservation.save();
      return res.status(410).json({ error: 'Your seat hold has expired. Please select seats again.' });
    }

    const { method } = req.body;

    // Simulated payment: always succeeds
    await Payment.upsert({
      reservation_id: reservation.id,
      amount: reservation.total_amount,
      method,
      status: 'completed',
      paid_at: new Date(),
    });

    reservation.status = 'confirmed';
    reservation.hold_expires_at = null;
    await reservation.save();

    return res.json({ message: 'Payment successful. Booking confirmed.', reservation });
  } catch (err) {
    return res.status(500).json({ error: 'Payment failed.', details: err.message });
  }
}

/**
 * POST /api/reservations/:id/cancel
 * Cancels a held or confirmed reservation and frees the seats.
 */
async function cancelReservation(req, res) {
  try {
    const reservation = await Reservation.findByPk(req.params.id);
    if (!reservation) return res.status(404).json({ error: 'Reservation not found.' });

    const isOwner = reservation.user_id === req.user.id;
    const isStaff = ['admin', 'manager'].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return res.status(403).json({ error: 'You cannot cancel another user\'s reservation.' });
    }

    if (reservation.status === 'cancelled') {
      return res.status(409).json({ error: 'Reservation is already cancelled.' });
    }

    await sequelize.transaction(async (t) => {
      await ReservationSeat.destroy({ where: { reservation_id: reservation.id }, transaction: t });
      reservation.status = 'cancelled';
      reservation.hold_expires_at = null;
      await reservation.save({ transaction: t });

      const payment = await Payment.findOne({ where: { reservation_id: reservation.id }, transaction: t });
      if (payment && payment.status === 'completed') {
        payment.status = 'refunded';
        await payment.save({ transaction: t });
      }
    });

    return res.json({ message: 'Reservation cancelled.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to cancel reservation.', details: err.message });
  }
}

/**
 * GET /api/my-reservations
 */
async function myReservations(req, res) {
  try {
    const reservations = await Reservation.findAll({
      where: { user_id: req.user.id },
      include: [
        {
          model: Show,
          as: 'show',
          include: [{ model: Event, as: 'event', attributes: ['id', 'title', 'poster_url'] }],
        },
        { model: require('../models').Seat, as: 'seats', through: { attributes: [] } },
        { model: Payment, as: 'payment' },
      ],
      order: [['created_at', 'DESC']],
    });
    return res.json({ reservations });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch reservations.', details: err.message });
  }
}

module.exports = {
  getSeatMap,
  createReservation,
  payForReservation,
  cancelReservation,
  myReservations,
  createReservationValidation,
  payValidation,
};
