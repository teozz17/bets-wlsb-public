import { Model, DataTypes, InferAttributes, InferCreationAttributes, CreationOptional } from 'sequelize';
import { sequelize } from '../../config/postgresdb';

export class DynamicRule extends Model<InferAttributes<DynamicRule>, InferCreationAttributes<DynamicRule>> {
  declare id: CreationOptional<number>;
  declare field_path: string;
  declare operator: string;
  declare value: string;
  declare error_message: string | null;
  declare is_active: CreationOptional<boolean>;
}

DynamicRule.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    field_path: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    operator: {
      type: DataTypes.STRING(50), 
      allowNull: false,
    },
    value: {
      type: DataTypes.STRING(255), 
      allowNull: false,
    },
    error_message: {
      type: DataTypes.TEXT,      
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'dynamic_rules',
    timestamps: false,
  }
);