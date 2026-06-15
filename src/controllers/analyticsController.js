const { Op, fn, col, literal } = require('sequelize');
const { sequelize, Reservation, ReservationSeat, Show, Event, Seat, Payment } = require('../models');

/**
 * GET /api/analytics/revenue-by-event
 * Total confirmed revenue grouped by event (one aggregation query).
 */
async function revenueByEvent(req, res) {
  try {
    const data = await Reservation.findAll({
      attributes: [
        [col('show.event.id'), 'event_id'],
        [col('show.event.title'), 'event_title'],
        [fn('SUM', col('Reservation.total_amount')), 'revenue'],
        [fn('COUNT', col('Reservation.id')), 'bookings'],
      ],
      include: [
        {
          model: Show,
          as: 'show',
          attributes: [],
          include: [{ model: Event, as: 'event', attributes: [] }],
        },
      ],
      where: { status: 'confirmed' },
      group: ['show.event.id', 'show.event.title'],
      raw: true,
    });

    return res.json({
      data: data.map((d) => ({
        event_id: d.event_id,
        event_title: d.event_title,
        revenue: Number(d.revenue),
        bookings: Number(d.bookings),
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute revenue by event.', details: err.message });
  }
}

/**
 * GET /api/analytics/occupancy
 * For each upcoming/scheduled show: total seats vs booked/held seats.
 */
async function occupancyByShow(req, res) {
  try {
    const totalSeats = await Seat.count();

    const shows = await Show.findAll({
      include: [{ model: Event, as: 'event', attributes: ['title'] }],
      order: [['date_time', 'ASC']],
    });

    const occupied = await ReservationSeat.findAll({
      attributes: ['show_id', [fn('COUNT', col('ReservationSeat.id')), 'occupied']],
      include: [
        {
          model: Reservation,
          attributes: [],
          where: { status: { [Op.in]: ['held', 'confirmed'] } },
        },
      ],
      group: ['ReservationSeat.show_id'],
      raw: true,
    });

    const occupiedMap = new Map(occupied.map((o) => [o.show_id, Number(o.occupied)]));

    const data = shows.map((show) => {
      const occupiedCount = occupiedMap.get(show.id) || 0;
      return {
        show_id: show.id,
        event_title: show.event.title,
        date_time: show.date_time,
        total_seats: totalSeats,
        occupied_seats: occupiedCount,
        occupancy_rate: totalSeats > 0 ? Math.round((occupiedCount / totalSeats) * 1000) / 10 : 0,
      };
    });

    return res.json({ data });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute occupancy.', details: err.message });
  }
}

/**
 * GET /api/analytics/bookings-over-time
 * Daily count of confirmed bookings for the last 30 days.
 */
async function bookingsOverTime(req, res) {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 30);

    const data = await Reservation.findAll({
      attributes: [
        [fn('DATE', col('created_at')), 'date'],
        [fn('COUNT', col('id')), 'bookings'],
        [fn('SUM', col('total_amount')), 'revenue'],
      ],
      where: {
        status: 'confirmed',
        created_at: { [Op.gte]: since },
      },
      group: [fn('DATE', col('created_at'))],
      order: [[fn('DATE', col('created_at')), 'ASC']],
      raw: true,
    });

    return res.json({
      data: data.map((d) => ({
        date: d.date,
        bookings: Number(d.bookings),
        revenue: Number(d.revenue),
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute bookings over time.', details: err.message });
  }
}

/**
 * GET /api/analytics/seat-category-popularity
 * Confirmed bookings grouped by seat category (VIP/Regular/Balcony).
 */
async function seatCategoryPopularity(req, res) {
  try {
    const data = await ReservationSeat.findAll({
      attributes: [
        [col('Seat.category'), 'category'],
        [fn('COUNT', col('ReservationSeat.id')), 'count'],
        [fn('SUM', col('ReservationSeat.price')), 'revenue'],
      ],
      include: [
        { model: Seat, attributes: [] },
        {
          model: Reservation,
          attributes: [],
          where: { status: 'confirmed' },
        },
      ],
      group: ['Seat.category'],
      raw: true,
    });

    return res.json({
      data: data.map((d) => ({
        category: d.category,
        count: Number(d.count),
        revenue: Number(d.revenue),
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute seat category popularity.', details: err.message });
  }
}

/**
 * GET /api/analytics/summary
 * Quick KPI summary for the dashboard header cards.
 */
async function summary(req, res) {
  try {
    const [totalRevenue, totalBookings, totalSeats, upcomingShows] = await Promise.all([
      Reservation.sum('total_amount', { where: { status: 'confirmed' } }),
      Reservation.count({ where: { status: 'confirmed' } }),
      Seat.count(),
      Show.count({ where: { status: 'scheduled', date_time: { [Op.gte]: new Date() } } }),
    ]);

    return res.json({
      total_revenue: Number(totalRevenue) || 0,
      total_bookings: totalBookings,
      total_seats: totalSeats,
      upcoming_shows: upcomingShows,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to compute summary.', details: err.message });
  }
}

module.exports = {
  revenueByEvent,
  occupancyByShow,
  bookingsOverTime,
  seatCategoryPopularity,
  summary,
};
