import type { Request, Response, NextFunction } from 'express';
import { CitaService } from './cita.service';
import { CitaRepository } from './cita.repository';
import { listarCitasSchema } from './cita.validation';

const repository = new CitaRepository();
const service = new CitaService(repository);

/**
 * 📌 POST /api/citas
 * Endpoint público para agendar cita
 */
export const agendarCitaPublica = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const citaCreada = await service.agendarCitaPublica(req.body);

    res.status(201).json({
      success: true,
      message: 'Cita agendada exitosamente',
      data: citaCreada,
    });
  } catch (error) {
    // Los errores personalizados son manejados por el middleware global
    next(error);
  }
};

export const confirmarCita = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const citaConfirmada = await service.confirmarCita(String(req.params.id));

    res.status(200).json({
      success: true,
      message: 'Cita confirmada exitosamente',
      data: citaConfirmada,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelarCita = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    await service.cancelarCita(String(req.params.id), req.body?.motivo);

    res.status(200).json({
      success: true,
      message: 'Cita cancelada exitosamente',
    });
  } catch (error) {
    next(error);
  }
};

export const cancelarCitaPorToken = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    await service.cancelarCitaPorToken(String(req.params.token));

    res.status(200).json({
      success: true,
      message: 'Cita cancelada exitosamente',
    });
  } catch (error) {
    next(error);
  }
};

export const listarCitas = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.listarCitas(listarCitasSchema.parse(req.query));

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const obtenerCita = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.obtenerCita(String(req.params.id));

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const reprogramarCita = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.reprogramarCita(String(req.params.id), req.body);

    res.status(200).json({
      success: true,
      message: 'Cita reprogramada exitosamente',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const registrarResultado =
  (resultado: 'COMPLETADA' | 'NO_ASISTIO') =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await service.registrarResultado(String(req.params.id), resultado);

      res.status(200).json({
        success: true,
        message: 'Resultado de la cita registrado',
        data,
      });
    } catch (error) {
      next(error);
    }
  };
