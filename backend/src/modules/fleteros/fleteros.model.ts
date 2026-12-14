import mongoose, { Schema, Document } from 'mongoose';

export interface IFletero extends Document {
    nombre: string;
    ambito?: 'NACIONAL' | 'INTERNACIONAL';
    cuil_cuit: string;
    tipo: 'persona juridica' | 'persona fisica' | 'PERSONA_FISICA' | 'EMPRESA';
    direccion?: string;
    telefono?: string;
    email?: string;
    createdAt: Date;
    updatedAt: Date;
}

const FleteroSchema: Schema = new Schema(
    {
        nombre: { type: String, required: true },
        ambito: { type: String, enum: ['NACIONAL', 'INTERNACIONAL'] },
        cuil_cuit: { type: String, required: true },
        tipo: { type: String, required: true },
        direccion: { type: String },
        telefono: { type: String },
        email: { type: String },
    },
    { timestamps: true, collection: 'fleteros' }
);

export const FleteroModel = mongoose.model<IFletero>('Fletero', FleteroSchema);
