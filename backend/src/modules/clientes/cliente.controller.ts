import type { NextFunction, Request, Response } from 'express';
import { ClienteRepository } from './cliente.repository';
import { ClienteService } from './cliente.service';
import { listarClientesSchema } from './cliente.validation';
import { paginacionSchema } from '../../utils/paginacion.utils';

const repository = new ClienteRepository();
const service = new ClienteService(repository);

export const registrarCliente = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const result = await service.registrarCuenta(req.body);

    res.status(201).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const obtenerMiPerfilCliente = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const result = await service.obtenerMiPerfil(req.user!.userId);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const obtenerMisCitasCliente = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const result = await service.obtenerMisCitas(
      req.user!.userId,
      paginacionSchema.parse(req.query)
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listarClientes = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.listar(listarClientesSchema.parse(req.query));

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const obtenerCliente = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.obtener(String(req.params.id));

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const obtenerCitasCliente = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.obtenerCitas(
      String(req.params.id),
      paginacionSchema.parse(req.query)
    );

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const actualizarCliente = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await service.actualizar(String(req.params.id), req.body);

    res.status(200).json({ success: true, message: 'Cliente actualizado exitosamente', data });
  } catch (error) {
    next(error);
  }
};
