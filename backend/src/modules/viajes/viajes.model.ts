import { numeroOperativo } from '../../shared/numeroOperativo';
import mongoose, { Schema, Document } from 'mongoose';

import { CargaCombustible } from './viajes.combustible';

const cargaCombustibleFields = new Schema<CargaCombustible>({
    registroId: { type: String, required: true },
    camionId: { type: String, required: true },
    patente: { type: String, required: true },
    importe: { type: Number, required: true },
    moneda: { type: String, enum: ['ARS', 'USD', 'CLP'], required: true },
    fecha: { type: String, required: true },
}, { _id: false });

export interface IViaje extends Document {
    numeroOperativo?: number;
    codigoViaje?: string;
    cargasCombustible?: CargaCombustible[];
    origen: string;
    destino: string;
    detalle?: string;
    archivoPago?: { nombre: string; tipo: string; tamaño: number; data?: Buffer };
    km?: number;
    fecha_salida?: string;
    mesPlanilla?: string;
    recorridoChoferId?: string | null;
    recorridoChoferOrden?: 'ida' | 'vuelta' | null;
    fecha_llegada?: string;
    proveedorId?: string;
    proveedor?: string;
    asignadoId?: string;
    operadorLogisticoId?: string;
    camionId?: string;
    camionPatente?: string;
    semirremolqueId?: string;
    semirremolquePatente?: string;
    tipoAsignacion?: 'chofer' | 'fletero';
    direccion_facturacion?: 'emitida' | 'recibida';
    numero_comprobante?: string;
    tipo_comprobante?: string;
    carga?: string;
    tipoCarga?: 'contenedor' | 'byl';
    estado: 'pendiente' | 'en_transito' | 'finalizado' | 'cancelado';
    notificationEvents?: { eventId: string; previous?: string; current?: string; driverId?: string; createdAt: Date }[];
    montoFleteroAr?: number;
    montoFleteroUsd?: number;
    tipo_comprobante_fletero?: string;
    numero_comprobante_fletero?: string;
    tarifaTotalAr?: number;
    montoViajeChoferAr?: number;
    montoViajeChoferUsd?: number;
    tarifaChoferPorcentaje?: number;
    tarifaChoferAr?: number;
    tarifaTotalUsd?: number;
    tarifaChoferUsd?: number;
    tarifaChoferUsdAr?: number;
    estadiaCh?: number;
    estadiaAr?: number;
    totalChofer?: number;
    viaticoChileno?: number;
    peajeCh?: number;
    devolCh?: number;
    restoCh?: number;
    restoChAr?: number;
    viaticoArgentino?: number;
    peajeAr?: number;
    devolAr?: number;
    restoAr?: number;
    adelantoEliminado?: boolean;
    adelantosAdicionales?: { id: string; adelantoFecha: string; adelantoMonto: number; adelantoMoneda: string; adelantoDetalle: string; adelantoMedioPago: string; adelantoAr: number }[];
    adelantoMonto?: number;
    adelantoMoneda?: string;
    adelantoDetalle?: string;
    adelantoFecha?: string;
    adelantoMedioPago?: string;
    adelantoAr?: number;
    pago?: number;
    subtotal?: number;
    createdAt: Date;
    updatedAt: Date;
}

const viajeFields = {
    cargasCombustible: { type: [cargaCombustibleFields], default: undefined },
    notificationEvents: { type: [{ eventId: String, previous: String, current: String, driverId: String, createdAt: Date }], default: [], select: false },
    origen: { type: String, required: true },
    destino: { type: String, required: true },
    detalle: { type: String, trim: true, maxlength: 2000 },
    archivoPago: {
        nombre: { type: String }, tipo: { type: String }, tamaño: { type: Number },
        data: { type: Buffer, select: false },
    },
    km: { type: Number, min: 0 },
    fecha_salida: { type: String },
    mesPlanilla: { type: String },
    recorridoChoferId: { type: String, index: true },
    recorridoChoferOrden: { type: String, enum: ['ida', 'vuelta', null] },
    fecha_llegada: { type: String },
    proveedorId: { type: String },
    proveedor: { type: String },
    asignadoId: { type: String },
    operadorLogisticoId: { type: String },
    camionId: { type: String },
    camionPatente: { type: String },
    semirremolqueId: { type: String },
    semirremolquePatente: { type: String },
    tipoAsignacion: { type: String, enum: ['chofer', 'fletero', 'ninguno', null] },
    direccion_facturacion: { type: String, enum: ['emitida', 'recibida'], default: 'emitida' },
    numero_comprobante: { type: String, trim: true, maxlength: 100 },
    tipo_comprobante: { type: String, enum: ['', 'factura_a', 'factura_b', 'factura_c', 'factura_e'] },
    carga: { type: String },
    tipoCarga: { type: String, enum: ['contenedor', 'byl'] },
    estado: { type: String, enum: ['pendiente', 'en_transito', 'finalizado', 'cancelado'], default: 'pendiente' },
    montoFleteroAr: { type: Number, min: 0 },
    montoFleteroUsd: { type: Number, min: 0 },
    tipo_comprobante_fletero: { type: String, enum: ['', 'factura_a', 'factura_b', 'factura_c', 'factura_e'] },
    numero_comprobante_fletero: { type: String, trim: true, maxlength: 100 },
    tarifaTotalAr: { type: Number },
    montoViajeChoferAr: { type: Number, default: 0 },
    montoViajeChoferUsd: { type: Number, default: 0 },
    tarifaChoferPorcentaje: { type: Number },
    tarifaChoferAr: { type: Number },
    tarifaTotalUsd: { type: Number },
    tarifaChoferUsd: { type: Number },
    tarifaChoferUsdAr: { type: Number },
    estadiaCh: { type: Number },
    estadiaAr: { type: Number },
    totalChofer: { type: Number },
    viaticoChileno: { type: Number },
    peajeCh: { type: Number },
    devolCh: { type: Number },
    restoCh: { type: Number },
    restoChAr: { type: Number },
    viaticoArgentino: { type: Number },
    peajeAr: { type: Number },
    devolAr: { type: Number },
    restoAr: { type: Number },
    adelantoEliminado: { type: Boolean },
    adelantosAdicionales: { type: [new Schema({
        id: { type: String, required: true }, adelantoFecha: String,
        adelantoMonto: { type: Number, min: 0 }, adelantoMoneda: { type: String, enum: ['ARS', 'USD', 'CLP'] },
        adelantoDetalle: { type: String, maxlength: 1000 }, adelantoMedioPago: { type: String, enum: ['', 'mercado_pago', 'efectivo'] },
        adelantoAr: { type: Number, min: 0 },
    }, { _id: false })], default: undefined },
    adelantoMonto: { type: Number },
    adelantoMoneda: { type: String },
    adelantoDetalle: { type: String, trim: true, maxlength: 1000 },
    adelantoFecha: { type: String },
    adelantoMedioPago: { type: String, enum: ['', 'mercado_pago', 'efectivo'] },
    adelantoAr: { type: Number },
    pago: { type: Number },
    subtotal: { type: Number },
};

const ViajeNacionalSchema: Schema = new Schema(viajeFields, { timestamps: true, collection: 'viajesNacionales' });
const ViajeInternacionalSchema: Schema = new Schema(viajeFields, { timestamps: true, collection: 'viajesInternacionales' });

numeroOperativo(ViajeNacionalSchema, 'N');
numeroOperativo(ViajeInternacionalSchema, 'I');
export const ViajeNacionalModel = mongoose.model<IViaje>('ViajeNacional', ViajeNacionalSchema);
export const ViajeInternacionalModel = mongoose.model<IViaje>('ViajeInternacional', ViajeInternacionalSchema);
