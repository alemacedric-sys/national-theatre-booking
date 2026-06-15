const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const { Event, Show, User } = require('../models');

// --- Public: list events with upcoming shows ---
async function listEvents(req, res) {
  try {
    const events = await Event.findAll({
      include: [
        {
          model: Show,
          as: 'shows',
          where: { status: 'scheduled', date_time: { [Op.gte]: new Date() } },
          required: false,
          attributes: ['id', 'date_time', 'base_price', 'status'],
        },
      ],
      order: [['created_at', 'DESC']],
    });
    return res.json({ events });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch events.', details: err.message });
  }
}

async function getEvent(req, res) {
  try {
    const event = await Event.findByPk(req.params.id, {
      include: [{ model: Show, as: 'shows' }],
    });
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    return res.json({ event });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch event.', details: err.message });
  }
}

// --- Admin/Manager: create event ---
const createEventValidation = [
  body('title').trim().isLength({ min: 2 }).withMessage('Title is required.'),
  body('description').optional().trim(),
  body('poster_url').optional().trim().isString(),
];

async function createEvent(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { title, description, poster_url } = req.body;
    const event = await Event.create({
      title,
      description,
      poster_url,
      created_by: req.user.id,
    });
    return res.status(201).json({ event });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create event.', details: err.message });
  }
}

const updateEventValidation = [
  body('title').optional().trim().isLength({ min: 2 }),
  body('description').optional().trim(),
  body('poster_url').optional().trim().isString(),
];

async function updateEvent(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const event = await Event.findByPk(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found.' });

    const { title, description, poster_url } = req.body;
    if (title !== undefined) event.title = title;
    if (description !== undefined) event.description = description;
    if (poster_url !== undefined) event.poster_url = poster_url;
    await event.save();

    return res.json({ event });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update event.', details: err.message });
  }
}

async function deleteEvent(req, res) {
  try {
    const event = await Event.findByPk(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found.' });

    const showCount = await Show.count({ where: { event_id: event.id } });
    if (showCount > 0) {
      return res
        .status(409)
        .json({ error: 'Cannot delete an event that has shows. Remove its shows first.' });
    }

    await event.destroy();
    return res.json({ message: 'Event deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete event.', details: err.message });
  }
}

// --- Admin/Manager: create/update/cancel shows ---
const createShowValidation = [
  body('event_id').isInt({ min: 1 }).withMessage('A valid event_id is required.'),
  body('date_time').isISO8601().withMessage('date_time must be a valid date.'),
  body('base_price').isFloat({ min: 0 }).withMessage('base_price must be a positive number.'),
];

async function createShow(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { event_id, date_time, base_price } = req.body;
    const event = await Event.findByPk(event_id);
    if (!event) return res.status(404).json({ error: 'Event not found.' });

    const show = await Show.create({ event_id, date_time, base_price, status: 'scheduled' });
    return res.status(201).json({ show });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create show.', details: err.message });
  }
}

const updateShowValidation = [
  body('date_time').optional().isISO8601(),
  body('base_price').optional().isFloat({ min: 0 }),
  body('status').optional().isIn(['scheduled', 'completed', 'cancelled']),
];

async function updateShow(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const show = await Show.findByPk(req.params.id);
    if (!show) return res.status(404).json({ error: 'Show not found.' });

    const { date_time, base_price, status } = req.body;
    if (date_time !== undefined) show.date_time = date_time;
    if (base_price !== undefined) show.base_price = base_price;
    if (status !== undefined) show.status = status;
    await show.save();

    return res.json({ show });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update show.', details: err.message });
  }
}

async function listShows(req, res) {
  try {
    const shows = await Show.findAll({
      include: [{ model: Event, as: 'event', attributes: ['id', 'title', 'poster_url'] }],
      order: [['date_time', 'ASC']],
    });
    return res.json({ shows });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch shows.', details: err.message });
  }
}

module.exports = {
  listEvents,
  getEvent,
  createEvent,
  updateEvent,
  deleteEvent,
  listShows,
  createShow,
  updateShow,
  createEventValidation,
  updateEventValidation,
  createShowValidation,
  updateShowValidation,
};
