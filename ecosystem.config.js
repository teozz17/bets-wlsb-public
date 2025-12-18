module.exports = {
  apps : [
    {
      name: "wlsb-core",
      cwd: "./services/core-service",
      script: "src/server.ts",
      interpreter: "node",
      interpreter_args: "--import tsx",
      instances: 4,
      exec_mode: "cluster",
      watch: false,
      env: {
        NODE_ENV: "production",
        PORT: 3002,
        
        //Rabbit
        QUEUE_TYPE: "RABBITMQ",
        AMQP_URL: "amqp://user:password@localhost:5672",
        AMQP_INTERNAL_URL: "amqp://user:password@localhost:5673",
        MESSAGE_SECRET: "MiClaveSuperSecreta123",

        // --- Bases de Datos ---
        MONGODB_URI: "mongodb://localhost:27017/betting_core",
        
        // Postgres Config
        DB_WRITE_HOST: "localhost",
        DB_READ_HOST: "localhost",
        DB_PORT: 5432,
        DB_WRITE_PORT: 5433,
        DB_READ_PORT: 5434,
        DB_NAME: "wlsb",
        DB_USER: "wlsb",
        DB_PASSWORD: "wlsb_password",
        
        // --- Autenticación y Seguridad
        GOOGLE_CLIENT_ID: "XXXXXXXXXXXXXXXXXXXXXXXXX.apps.googleusercontent.com",
        GOOGLE_CLIENT_SECRET: "XXXXXXXXXXXXXXXXXXXXXXXXXXXX",
        JWT_SECRET: "AguantelaPrimavera123",
        
        NODE_TLS_REJECT_UNAUTHORIZED: "0",
        PAYMENT_SERVICE_URL: "http://localhost/api/payments",
        
        // Slack
        SLACK_WEBHOOK_URL: "https://hooks.slack.com/services/XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
        
        // --- Caché ---
        CACHE_TTL_HORA: 3600,
        REDIS_HOST: "localhost",
        REDIS_PORT:6397,

        ELASTIC_URL: "http://localhost:9200",
        ELASTIC_USERNAME: "root",
        ELASTIC_PASSWORD: "secret",
      }
    },
    {
      name: "payment-service",
      cwd: "./services/mercadolibre-payment-service", 
      script: "src/server.ts",
      interpreter: "node",
      interpreter_args: "--import tsx",
      instances: 2,
      exec_mode: "cluster",
      watch: false,
      env: {
        PORT:3006
      }
    },
    {
      name: "lso-mock",
      cwd: "./services/lso-mock",
      script: "src/server.ts",
      interpreter: "node",
      interpreter_args: "--import tsx",
      instances: 1,
      exec_mode: "fork",
      watch: false,
      env: {
        PORT: 3003,
        AMQP_URL: "amqp://user:password@localhost:5672", 
        GEMINI_API_KEY: "XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
        REDIS_HOST: "localhost",
        REDIS_PORT: 6379,
        EVENTS_TO_GENERATE: 50,
        MESSAGE_SECRET: "MiClaveSuperSecreta123",
        SYSTEM_ID: "lso-mock"
      }
    }
  ]
}