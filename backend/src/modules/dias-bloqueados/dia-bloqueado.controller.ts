import type { NextFunction, Request, Response } from 'express';
import { CitaRepository } from '../citas/cita.repository';
import { DiaBloqueadoRepository } from './dia-bloqueado.repository';
import { DiaBloqueadoService } from './dia-bloqueado.service';

const service = new DiaBloqueadoService(new DiaBloqueadoRepository(), new CitaRepository());

export const listarDiasBloqueados = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({ success: true, data: await service.listar() });
  } catch (error) {
    next(error);
  }
};

export const crearDiaBloqueado = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.crear(req.body);

    res.status(201).json({ success: true, message: 'Día bloqueado exitosamente', data });
  } catch (error) {
    next(error);
  }
};

export const eliminarDiaBloqueado = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await service.eliminar(String(req.params.id));

    res.status(200).json({ success: true, message: 'Día desbloqueado exitosamente' });
  } catch (error) {
    next(error);
  }
};
