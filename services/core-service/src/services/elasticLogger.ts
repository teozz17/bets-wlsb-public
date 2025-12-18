import { Client } from '@elastic/elasticsearch';

import dotenv from 'dotenv';

dotenv.config();

const ELASTIC_URL = process.env.ELASTIC_URL || 'http://localhost:9200';
const ELASTIC_USERNAME = process.env.ELASTIC_USERNAME || 'root';
const ELASTIC_PASSWORD = process.env.ELASTIC_PASSWORD || 'secret';
const INDEX_NAME = 'wlsb_core_logs';

/**
 * Servicio Singleton para manejar la conexión y el envío de logs a Elasticsearch.
 */
class ElasticLogger {
    private client: Client;
    private isConnected = false;

    constructor() {

        this.client = new Client({
            node: ELASTIC_URL,
            auth: {
                username: ELASTIC_USERNAME,
                password: ELASTIC_PASSWORD,
            },
        });
        this.checkConnection();
    }

    private async checkConnection() {
        try {
            await this.client.info();
            this.isConnected = true;
            console.log('[ElasticLogger] Conectado exitosamente a Elasticsearch.');
        } catch (error) {
            console.error('[ElasticLogger] ❌ Error conectando a Elasticsearch. Logs deshabilitados.', error);
            this.isConnected = false;
        }
    }

    /**
     * Envía un documento (log o métrica) a Elasticsearch.
     * @param level Nivel del log (INFO, WARN, ERROR)
     * @param message Mensaje principal
     * @param metadata Objeto JSON con detalles adicionales (ej: userId, latency, status)
     */
    public async log(level: string, message: string, metadata: any = {}) {
        if (!this.isConnected) return;

        try {
            await this.client.index({
                index: INDEX_NAME,
                document: {
                    '@timestamp': new Date(),
                    level: level.toUpperCase(),
                    service: 'wlsb-core',
                    message,
                    ...metadata,
                },
            });
        } catch (error) {
            console.error('[ElasticLogger] Fallo al indexar log.', error);
        }
    }
}

export const elasticLogger = new ElasticLogger();