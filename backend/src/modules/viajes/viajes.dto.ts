import { z } from 'zod';

// Estados válidos para viajes
const estadoValues = ['pendiente', 'en_transito', 'finalizado', 'cancelado'] as const;

const mesPlanilla = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Elegí un mes válido');
const mesPlanillaOpcional = z.preprocess(value => value === '' ? undefined : value, mesPlanilla.optional());

// Schema para crear viaje
export const CreateViajeSchema = z.object({
    origen: z.string().min(1, 'El origen es requerido'),
    destino: z.string().min(1, 'El destino es requerido'),
    km: z.number().finite().nonnegative().optional(),
    fecha_salida: z.string().optional(),
    mesPlanilla: mesPlanillaOpcional,
    fecha_llegada: z.string().optional(),
    estado: z.enum(estadoValues).default('pendiente'),
    direccion_facturacion: z.enum(['emitida', 'recibida']).optional(),
    numero_comprobante: z.string().trim().max(100).optional(),
    tipo_comprobante: z.enum(['', 'factura_a', 'factura_b', 'factura_c', 'factura_e']).optional(),
    carga: z.string().optional(),
    tipoCarga: z.string().optional(),
    proveedor: z.string().optional(),
    proveedorId: z.string().optional(),
    tipoAsignacion: z.enum(['chofer', 'fletero', 'ninguno']).optional(),
    asignadoId: z.string().optional(),
    operadorLogisticoId: z.union([z.literal(''), z.string().regex(/^[a-f0-9]{24}$/i)]).optional(),
    semirremolqueId: z.union([z.literal(''), z.string().regex(/^[a-f0-9]{24}$/i)]).optional(),
    tarifaTotalAr: z.number().optional(),
    tarifaChoferPorcentaje: z.number().optional(),
    tarifaChoferAr: z.number().optional(),
    tarifaTotalUsd: z.number().optional(),
    tarifaChoferUsd: z.number().optional(),
    tarifaChoferUsdAr: z.number().optional(),
    estadiaCh: z.number().optional(),
    estadiaAr: z.number().optional(),
    totalChofer: z.number().optional(),
    viaticoChileno: z.number().optional(),
    peajeCh: z.number().optional(),
    devolCh: z.number().optional(),
    restoCh: z.number().optional(),
    viaticoArgentino: z.number().optional(),
    peajeAr: z.number().optional(),
    devolAr: z.number().optional(),
    restoAr: z.number().optional(),
    adelantoMonto: z.number().optional(),
    adelantoMoneda: z.string().optional(),
    adelantoAr: z.number().optional(),
    pago: z.number().optional(),
    subtotal: z.number().optional(),
});

// Schema para actualizar viaje (todos los campos opcionales)
export const UpdateViajeSchema = z.object({
    origen: z.string().min(1).optional(),
    destino: z.string().min(1).optional(),
    km: z.number().finite().nonnegative().optional(),
    fecha_salida: z.string().optional(),
    mesPlanilla: mesPlanillaOpcional,
    fecha_llegada: z.string().optional(),
    estado: z.enum(estadoValues).optional(),
    direccion_facturacion: z.enum(['emitida', 'recibida']).optional(),
    numero_comprobante: z.string().trim().max(100).optional(),
    tipo_comprobante: z.enum(['', 'factura_a', 'factura_b', 'factura_c', 'factura_e']).optional(),
    carga: z.string().optional(),
    tipoCarga: z.string().optional(),
    proveedor: z.string().optional(),
    proveedorId: z.string().optional(),
    tipoAsignacion: z.enum(['chofer', 'fletero', 'ninguno']).optional(),
    asignadoId: z.string().optional(),
    operadorLogisticoId: z.union([z.literal(''), z.string().regex(/^[a-f0-9]{24}$/i)]).optional(),
    semirremolqueId: z.union([z.literal(''), z.string().regex(/^[a-f0-9]{24}$/i)]).optional(),
    tarifaTotalAr: z.number().optional(),
    tarifaChoferPorcentaje: z.number().optional(),
    tarifaChoferAr: z.number().optional(),
    tarifaTotalUsd: z.number().optional(),
    tarifaChoferUsd: z.number().optional(),
    tarifaChoferUsdAr: z.number().optional(),
    estadiaCh: z.number().optional(),
    estadiaAr: z.number().optional(),
    totalChofer: z.number().optional(),
    viaticoChileno: z.number().optional(),
    peajeCh: z.number().optional(),
    devolCh: z.number().optional(),
    restoCh: z.number().optional(),
    viaticoArgentino: z.number().optional(),
    peajeAr: z.number().optional(),
    devolAr: z.number().optional(),
    restoAr: z.number().optional(),
    adelantoMonto: z.number().optional(),
    adelantoMoneda: z.string().optional(),
    adelantoAr: z.number().optional(),
    pago: z.number().optional(),
    subtotal: z.number().optional(),
});

// Tipos inferidos de los schemas
export type CreateViajeDto = z.infer<typeof CreateViajeSchema>;
export type UpdateViajeDto = z.infer<typeof UpdateViajeSchema>;
