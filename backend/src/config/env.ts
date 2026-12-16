import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

if (process.env.NODE_ENV === 'production') {
    if (!process.env.MONGODB_URI) throw new Error('Falta MONGODB_URI en producción');
    if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32 || /change.?me|example|admin123/i.test(process.env.JWT_SECRET)) {
        throw new Error('JWT_SECRET debe ser una clave privada aleatoria de al menos 32 bytes');
    }
}

export const env = {
    PORT: process.env.PORT || 5000,
    MONGO_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/transporte',
    JWT_SECRET: process.env.JWT_SECRET || '',
    SUPERADMIN_EMAIL: (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase(),
    NODE_ENV: process.env.NODE_ENV || 'development',
};
