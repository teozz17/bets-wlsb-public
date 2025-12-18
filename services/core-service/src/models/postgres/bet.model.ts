import { DataTypes, Model, InferAttributes, InferCreationAttributes, CreationOptional } from 'sequelize';
import { sequelize } from '../../config/postgresdb';

class Bet extends Model<InferAttributes<Bet>, InferCreationAttributes<Bet>> {
  declare id: CreationOptional<string>;
  declare user_id: string;
  declare event_id: number;
  declare bet_option: 'local' | 'draw' | 'visitor';
  declare amount: number;
  declare dividend_at_bet_time: number;
  declare potential_winning: number;
  declare status: 'pending' | 'won' | 'lost' | 'refunded';
  declare result_processed_at: Date | null;
  declare readonly created_at: CreationOptional<Date>;
  declare readonly updated_at: CreationOptional<Date>;
}

Bet.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    event_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    bet_option: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    dividend_at_bet_time: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    potential_winning: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(20),
      defaultValue: 'pending',
      allowNull: false,
    },
    result_processed_at: {
      type: DataTypes.DATE,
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
    tableName: 'bets',
    schema: 'wlsb_core',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

export default Bet;