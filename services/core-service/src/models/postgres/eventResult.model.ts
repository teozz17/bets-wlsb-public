import { DataTypes, Model, InferAttributes, InferCreationAttributes, CreationOptional } from 'sequelize';
import { sequelize } from '../../config/postgresdb';

class EventResult extends Model<InferAttributes<EventResult>, InferCreationAttributes<EventResult>> {
  declare id: CreationOptional<string>;
  declare event_id: number;
  declare fiscal_id: string | null;
  declare local_goals: number;
  declare visitor_goals: number;
  declare result: 'local' | 'draw' | 'visitor';
  declare total_bets: CreationOptional<number>;
  declare total_winning_bets: CreationOptional<number>;
  declare total_amount_received: CreationOptional<number>;
  declare total_amount_paid: CreationOptional<number>;
  declare profitability: CreationOptional<number>;
  declare confirmed_at: CreationOptional<Date>;
  declare processed_at: Date | null;
}

EventResult.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    event_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true,
    },
    fiscal_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    local_goals: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    visitor_goals: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    result: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    total_bets: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    total_winning_bets: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    total_amount_received: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
      allowNull: false,
    },
    total_amount_paid: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
      allowNull: false,
    },
    profitability: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0,
      allowNull: false,
    },
    confirmed_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      allowNull: false,
    },
    processed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'event_results',
    schema: 'wlsb_core',
    timestamps: false,
  }
);

export default EventResult;