import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ingresá una fecha válida').refine(value => {
    const parsed = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Ingresá una fecha válida');

export const MiPerfilSchema = z.object({
    nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(200),
    dni: z.string().trim().min(1, 'El DNI es obligatorio').max(30),
    telefono: z.string().trim().max(50),
    licencia: z.union([date, z.literal('')]),
}).partial().strict().refine(value => Object.keys(value).length > 0, 'Ingresá los datos a actualizar');
