const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class Seat extends Model {}

Seat.init(
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    row_label: {
      type: DataTypes.STRING(2),
      allowNull: false,
    },
    seat_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    category: {
      type: DataTypes.ENUM('VIP', 'Regular', 'Balcony'),
      allowNull: false,
      defaultValue: 'Regular',
    },
    price_multiplier: {
      type: DataTypes.DECIMAL(4, 2),
      allowNull: false,
      defaultValue: 1.0,
    },
  },
  {
    sequelize,
    modelName: 'Seat',
    tableName: 'seats',
    timestamps: false,
    indexes: [
      { unique: true, fields: ['row_label', 'seat_number'] },
      { fields: ['category'] },
    ],
  }
);

module.exports = Seat;
