import { DataTypes, Model, InferAttributes, InferCreationAttributes, CreationOptional } from 'sequelize';
import { sequelize } from '../../config/postgresdb';

class Event extends Model<InferAttributes<Event>, InferCreationAttributes<Event>> {
  declare id: CreationOptional<number>;
  declare core_event_id: string;
  declare lso_event_id: string;
  declare local_team: string;
  declare visitor_team: string;
  declare championship: string;
  declare local_dividend: number;
  declare draw_dividend: number;
  declare visitor_dividend: number;
  declare start_date: Date;
  declare finish_date: Date | null;
  declare status: 'upcoming' | 'live' | 'finished' | 'paused' | 'force_finished';
  declare fiscal_id: string | null;
  declare readonly created_at: CreationOptional<Date>;
  declare readonly updated_at: CreationOptional<Date>;
}

Event.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    core_event_id: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    lso_event_id: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    local_team: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    visitor_team: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    championship: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    local_dividend: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    draw_dividend: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    visitor_dividend: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    start_date: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    finish_date: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(20),
      defaultValue: 'upcoming',
      allowNull: false,
    },
    fiscal_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'events',
    schema: 'wlsb_core',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

export default Event;