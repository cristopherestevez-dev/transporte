import mongoose, { Schema } from 'mongoose';

const empresaSchema = new Schema({
    nombre: { type: String, required: true, trim: true, maxlength: 200 },
    cuit: { type: String, trim: true, maxlength: 30 },
    domicilio: { type: String, trim: true, maxlength: 500 },
    numero_paut: { type: String, trim: true, maxlength: 100 },
    permiso_internacional: { type: String, trim: true, maxlength: 100 },
    vencimiento_permiso: { type: String },
    codigo: { type: String, required: true, unique: true, lowercase: true, trim: true },
    activo: { type: Boolean, default: true },
    estado: { type: String, enum: ['pendiente', 'aprobada', 'rechazada'], default: 'aprobada' },
    creadaPor: { type: String, required: true },
    administradorId: { type: String, index: true },
    cotizaciones: { USD: { type: Number, min: 0.000001 }, CLP: { type: Number, min: 0.000001 } },
    logo: { type: String, select: false },
}, { timestamps: true, collection: 'empresasOperadoras' });

export const EmpresaOperadora = mongoose.model('EmpresaOperadora', empresaSchema);
