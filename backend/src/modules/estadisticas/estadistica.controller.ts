import type { NextFunction, Request, Response } from 'express';
import { CitaRepository } from '../citas/cita.repository';
import { EstadisticaRepository } from './estadistica.repository';
import { EstadisticaService } from './estadistica.service';
import { consultarEstadisticasSchema } from './estadistica.validation';

const service = new EstadisticaService(new EstadisticaRepository(), new CitaRepository());

export const consultarEstadisticas = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.consultar(consultarEstadisticasSchema.parse(req.query));

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
