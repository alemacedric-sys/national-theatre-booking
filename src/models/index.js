const sequelize = require('../config/database');
const User = require('./User');
const Seat = require('./Seat');
const Event = require('./Event');
const Show = require('./Show');
const Reservation = require('./Reservation');
const ReservationSeat = require('./ReservationSeat');
const Payment = require('./Payment');

// User -> Events (creator)
User.hasMany(Event, { foreignKey: 'created_by', as: 'createdEvents' });
Event.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

// Event -> Shows
Event.hasMany(Show, { foreignKey: 'event_id', as: 'shows' });
Show.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });

// User -> Reservations
User.hasMany(Reservation, { foreignKey: 'user_id', as: 'reservations' });
Reservation.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Show -> Reservations
Show.hasMany(Reservation, { foreignKey: 'show_id', as: 'reservations' });
Reservation.belongsTo(Show, { foreignKey: 'show_id', as: 'show' });

// Reservation <-> Seat (through ReservationSeat)
Reservation.belongsToMany(Seat, {
  through: ReservationSeat,
  foreignKey: 'reservation_id',
  otherKey: 'seat_id',
  as: 'seats',
});
Seat.belongsToMany(Reservation, {
  through: ReservationSeat,
  foreignKey: 'seat_id',
  otherKey: 'reservation_id',
  as: 'reservations',
});

// Direct associations for ReservationSeat (needed for eager loading with extra fields)
ReservationSeat.belongsTo(Reservation, { foreignKey: 'reservation_id' });
ReservationSeat.belongsTo(Seat, { foreignKey: 'seat_id' });
ReservationSeat.belongsTo(Show, { foreignKey: 'show_id' });
Show.hasMany(ReservationSeat, { foreignKey: 'show_id', as: 'bookedSeats' });

// Reservation -> Payment (1:1)
Reservation.hasOne(Payment, { foreignKey: 'reservation_id', as: 'payment' });
Payment.belongsTo(Reservation, { foreignKey: 'reservation_id', as: 'reservation' });

module.exports = {
  sequelize,
  User,
  Seat,
  Event,
  Show,
  Reservation,
  ReservationSeat,
  Payment,
};
