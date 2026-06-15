const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class Show extends Model {}

Show.init(
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    event_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'events', key: 'id' },
    },
    date_time: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    base_price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 20000.0, // UGX
    },
    status: {
      type: DataTypes.ENUM('scheduled', 'completed', 'cancelled'),
      allowNull: false,
      defaultValue: 'scheduled',
    },
  },
  {
    sequelize,
    modelName: 'Show',
    tableName: 'shows',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      { fields: ['event_id'] },
      { fields: ['date_time'] },
      { fields: ['status'] },
    ],
  }
);

module.exports = Show;
