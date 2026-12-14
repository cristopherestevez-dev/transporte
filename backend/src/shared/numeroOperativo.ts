import mongoose, { Schema } from 'mongoose';

const counters = new Schema({ _id: String, value: Number }, { collection: 'contadoresOperativos' });
const Counter = mongoose.model('ContadorOperativo', counters);

async function siguienteNumero(collection: string) {
    const counter = await Counter.findOneAndUpdate(
        { _id: collection }, { $inc: { value: 1 } }, { upsert: true, new: true },
    ).orFail();
    return counter.value!;
}

export function numeroOperativo(schema: Schema, prefijoViaje?: 'N' | 'I') {
    schema.add({ numeroOperativo: { type: Number, immutable: true } });
    schema.index({ numeroOperativo: 1 }, { unique: true, sparse: true });
    if (prefijoViaje) {
        schema.add({ codigoViaje: { type: String, immutable: true } });
        schema.index({ codigoViaje: 1 }, { unique: true, sparse: true });
    }
    schema.pre('save', async function () {
        if (this.isNew) {
            const numero = await siguienteNumero((this.constructor as mongoose.Model<unknown>).collection.name);
            this.set('numeroOperativo', numero);
            if (prefijoViaje) this.set('codigoViaje', `${prefijoViaje}${numero}`);
        }
    });
}

export async function numerarRegistrosExistentes() {
    const collections = ['viajesNacionales', 'viajesInternacionales', 'camiones', 'semirremolques', 'choferes', mongoose.model('Usuario').collection.name];
    for (const name of collections) {
        const collection = mongoose.connection.collection(name);
        const existing = await collection.find({ numeroOperativo: { $type: 'number' } }).sort({ numeroOperativo: -1 }).limit(1).next();
        if (existing) {
            await Counter.updateOne({ _id: name }, { $max: { value: existing.numeroOperativo } }, { upsert: true });
        }
        await collection.createIndex({ numeroOperativo: 1 }, { unique: true, sparse: true });
        const pendientes = collection.find({ numeroOperativo: { $exists: false } }).sort({ createdAt: 1, _id: 1 });
        for await (const item of pendientes) {
            const numeroOperativo = await siguienteNumero(name);
            await collection.updateOne({ _id: item._id, numeroOperativo: { $exists: false } }, { $set: { numeroOperativo } });
        }
        const prefijo = name === 'viajesNacionales' ? 'N' : name === 'viajesInternacionales' ? 'I' : null;
        if (prefijo) {
            // Idempotent backfill: keep existing numbers, codes and MongoDB IDs.
            await collection.updateMany({
                numeroOperativo: { $type: 'number' },
                $or: [{ codigoViaje: { $exists: false } }, { codigoViaje: null }, { codigoViaje: '' }],
            }, [{ $set: { codigoViaje: { $concat: [prefijo, { $toString: '$numeroOperativo' }] } } }]);
            await collection.createIndex({ codigoViaje: 1 }, { unique: true, sparse: true });
        }
    }
}
