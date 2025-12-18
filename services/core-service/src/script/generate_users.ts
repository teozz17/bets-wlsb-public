import 'dotenv/config'; // Cargar variables de entorno
import { connectDatabase } from '../config/postgresdb';
import { User, Wallet } from '../models/postgres';
import jwt from 'jsonwebtoken';
import fs from 'fs/promises';
import path from 'path';

const USER_COUNT = 10000; // Cantidad de usuarios a generar
const PASSWORD_HASH = '$2a$10$o4xVgDSbs3lwbj4WND3vpu8/sMTVEokArgjKHy8pvrKh4mPihwV76'; // El hash que me pasaste
const JWT_SECRET = process.env.JWT_SECRET || 'default_secret';
const OUTPUT_FILE = 'load-test-tokens.json';

export async function generateLoadUsers() {
    try {
        console.log('🔄 Conectando a la Base de Datos...');
        await connectDatabase();

        console.log(`🚀 Generando ${USER_COUNT} usuarios para Load Testing...`);
        const tokens: string[] = [];

        for (let i = 5; i <= USER_COUNT; i++) {
            const email = `load_user_${i}@wlsb.com`; // Emails únicos: load_user_1@...

            // 1. Crear o Buscar Usuario
            const [user] = await User.findOrCreate({
                where: { email },
                defaults: {
                    email,
                    name: `Load Tester ${i}`,
                    role: 'fiscal',
                    password_hash: PASSWORD_HASH,
                    is_active: true
                }
            });

            // 2. Asegurar Billetera Millonaria (Para evitar errores de saldo)
            const [wallet] = await Wallet.findOrCreate({
                where: { user_id: user.id },
                defaults: {
                    user_id: user.id,
                    balance: 1000000.00, // 1 Millón inicial
                    currency: 'USD'
                }
            });

            // Si la wallet ya existía pero tenía poco saldo, recargarla
            if (Number(wallet.balance) < 500000) {
                wallet.balance = 1000000.00;
                await wallet.save();
            }

            // 3. Generar Token JWT
            // Usamos la estructura correcta: roles: [user.role]
            const token = jwt.sign(
                { 
                    userId: user.id, 
                    email: user.email, 
                    roles: [user.role] 
                },
                JWT_SECRET,
                { expiresIn: '7d' } // Token de larga duración para pruebas
            );

            tokens.push(token);
            
            // Barra de progreso simple
            if (i % 10 === 0) process.stdout.write('.');
        }

        // 4. Guardar en archivo
        const outputPath = path.join(process.cwd(), OUTPUT_FILE);
        await fs.writeFile(outputPath, JSON.stringify(tokens, null, 2), 'utf8');

        console.log(`\n\n✅ ÉXITO: ${tokens.length} tokens generados.`);
        console.log(`📁 Archivo guardado en: ${outputPath}`);
        console.log(`👉 Copia el contenido de ese archivo y pégalo en tu variable 'TOKENS' de k6.`);

        process.exit(0);

    } catch (error) {
        console.error('\n❌ Error generando usuarios:', error);
        process.exit(1);
    }
}