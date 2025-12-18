import { DataTypes, Model, InferAttributes, InferCreationAttributes, CreationOptional, Op } from 'sequelize';
import { sequelize } from '../../config/postgresdb';

class WalletTransaction extends Model<InferAttributes<WalletTransaction>, InferCreationAttributes<WalletTransaction>> {
  declare id: CreationOptional<string>;
  declare wallet_id: string;
  declare transaction_type: string;
  declare amount: number;
  declare balance_before: number;
  declare balance_after: number;
  declare bet_id: string | null;
  declare payment_method: string | null;
  declare payment_gateway_transaction_id: string | null;
  declare payment_gateway_response: string | null;
  declare description: string | null;
  declare metadata: object | null;
  declare readonly created_at: CreationOptional<Date>;
}

WalletTransaction.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    wallet_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    transaction_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    balance_before: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    balance_after: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    bet_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    payment_method: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    payment_gateway_transaction_id: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    payment_gateway_response: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'wallet_transactions',
    schema: 'wlsb_core',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['bet_id', 'transaction_type'],
        where: {
          bet_id: { [Op.ne]: null } 
        }
      }
    ]
  }
);

export default WalletTransaction;