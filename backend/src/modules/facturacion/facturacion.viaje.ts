import { ViajeNacionalModel, ViajeInternacionalModel } from '../viajes/viajes.model';
import { ProveedorModel } from '../proveedores/proveedores.model';
import { FleteroModel } from '../fleteros/fleteros.model';
import { AppError } from '../../shared/errors/AppError';

export async function validateInvoiceTrip(viajeId: string | null | undefined, tipo: string, cuit: string) {
    if (!viajeId) return;
    if (!/^[a-f\d]{24}$/i.test(viajeId)) throw new AppError('Viaje inválido', 400);
    const model = tipo.includes('internacionales') ? ViajeInternacionalModel : ViajeNacionalModel;
    const trip = await model.findById(viajeId);
    if (!trip) throw new AppError('El viaje no existe o no está disponible en tu empresa', 404);
    const isCarrier = tipo.startsWith('pagos') && trip.tipoAsignacion === 'fletero';
    const entityId = isCarrier ? trip.asignadoId : trip.proveedorId;
    if (!entityId || !/^[a-f\d]{24}$/i.test(entityId)) throw new AppError('El viaje no tiene una empresa asignada', 400);
    const entity = isCarrier ? await FleteroModel.findById(entityId) : await ProveedorModel.findById(entityId);
    const expected = String(cuit || '').replace(/\D/g, '');
    if (!expected || !entity || String(entity.cuil_cuit || '').replace(/\D/g, '') !== expected) {
        throw new AppError('El viaje no corresponde a la empresa de esta factura', 400);
    }
}
