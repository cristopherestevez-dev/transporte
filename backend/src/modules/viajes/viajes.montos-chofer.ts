import mongoose from 'mongoose';

// Preserve the existing driver-sheet amounts once, without moving or copying trips.
// New trips have independent defaults; subsequent supplier edits never update these fields.
export async function separarMontosChofer() {
    for (const name of ['viajesNacionales', 'viajesInternacionales']) {
        const collection = mongoose.connection.collection(name);
        for (const [driverField, oldField] of [
            ['montoViajeChoferAr', 'tarifaTotalAr'],
            ['montoViajeChoferUsd', 'tarifaTotalUsd'],
        ]) {
            await collection.updateMany({
                tipoAsignacion: 'chofer',
                [driverField]: { $exists: false },
                [oldField]: { $type: 'number' },
            }, [{ $set: { [driverField]: '$' + oldField } }]);
        }
    }
}
