const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class ReservationSeat extends Model {}

ReservationSeat.init(
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    reservation_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'reservations', key: 'id' },
    },
    seat_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'seats', key: 'id' },
    },
    show_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'shows', key: 'id' },
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'ReservationSeat',
    tableName: 'reservation_seats',
    timestamps: false,
    indexes: [
      // Core concurrency-safety index: a seat can only be actively
      // reserved once per show. Enforced again at the service layer
      // via transaction + row lock, since SQLite partial unique
      // indexes on enum status need a raw migration (see migrations/).
      { unique: true, fields: ['seat_id', 'show_id'], name: 'uniq_seat_per_show' },
      { fields: ['reservation_id'] },
      { fields: ['show_id'] },
    ],
  }
);

module.exports = ReservationSeat;
