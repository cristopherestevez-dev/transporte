import { Request, Response, NextFunction } from 'express';
import { AppError } from '../errors/AppError';

// Client data must never be interpreted as MongoDB update/query operators.
export function requestSecurity(req: Request, _res: Response, next: NextFunction) {
    let remaining = 50000;
    function inspect(value: unknown, depth = 0): void {
        if (value === null || typeof value !== 'object') return;
        if (depth > 40) throw new AppError('Datos demasiado anidados', 400);
        for (const [key, child] of Object.entries(value)) {
            if (--remaining < 0) throw new AppError('Demasiados campos en la solicitud', 400);
            if (key.startsWith('$') || key.includes('.') || ['__proto__', 'prototype', 'constructor'].includes(key)) {
                throw new AppError('La solicitud contiene campos no permitidos', 400);
            }
            inspect(child, depth + 1);
        }
    }
    try {
        inspect(req.body);
        inspect(req.query);
        next();
    } catch (error) { next(error); }
}
