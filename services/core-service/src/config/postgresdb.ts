import { Sequelize } from 'sequelize';

const sequelize = new Sequelize({
  dialect: 'postgres',
  replication: {
    write: {
      host: process.env.DB_WRITE_HOST || 'localhost',
      port: parseInt(process.env.DB_WRITE_PORT || '5433'),
      username: process.env.DB_USER || 'wlsb',
      password: process.env.DB_PASSWORD || 'wlsb_password',
      database: process.env.DB_NAME || 'wlsb',
    },
    read: [
      {
        host: process.env.DB_READ_HOST || 'localhost',
        port: parseInt(process.env.DB_READ_PORT || '5434'),
        username: process.env.DB_USER || 'wlsb',
        password: process.env.DB_PASSWORD || 'wlsb_password',
        database: process.env.DB_NAME || 'wlsb',
      }
    ]
  },
  logging: process.env.NODE_ENV === 'development' 
  ? (sql, timing) => {
      console.log("[BASE DE DATOS POSTGRES]")
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('SQL Query:');
      console.log(sql);
      if (timing) {
        console.log('Timing:', timing);
      }
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    }
  : false,
  pool: {
    max: 90,
    min: 5,
    acquire: 60000,
    idle: 10000
  },
  define: {
    schema: 'wlsb_core'
  },
   dialectOptions: {
    options: '-c search_path=wlsb_core,public'
  } 
});

export const connectDatabase = async () => {
  try {
    await sequelize.authenticate();
    console.log('Connected to PostgreSQL (with replication)');
  } catch (error) {
    console.error('Database connection error:', error);
    throw error;
  }
};

export { sequelize };
