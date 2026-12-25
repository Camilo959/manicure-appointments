import bcrypt from 'bcryptjs';
import { TrabajadoraRepository } from './trabajadora.repository';
import type { CrearTrabajadoraInput, ActualizarTrabajadoraInput } from './trabajadora.validation';
import { Rol, type Trabajadora, type User } from '../../../generated/prisma/client';
import type { Paginacion } from '../../utils/paginacion.utils';
import {
  TrabajadoraNotFoundError,
  TrabajadoraEmailDuplicateError,
  TrabajadoraWithAppointmentsError,
  LastActiveTrabajadoraError,
} from './trabajadora.errors';

/**
 * Servicio con la lógica de negocio para Trabajadoras
 */
export class TrabajadoraService {
  constructor(private repository: TrabajadoraRepository) {}

  /**
   * Crear una nueva trabajadora
   */
  async crear(data: CrearTrabajadoraInput) {
    // Validar que no exista un usuario con el mismo email
    const usuarioExistente = await this.repository.buscarUsuarioPorEmail(data.email);

    if (usuarioExistente) {
      throw new TrabajadoraEmailDuplicateError(data.email);
    }

    // Hashear contraseña
    const hashedPassword = await bcrypt.hash(data.password, 10);

    const trabajadora = await this.repository.crear({
      ...data,
      hashedPassword,
    });

    return {
      message: 'Trabajadora creada exitosamente',
      trabajadora: {
        id: trabajadora.id,
        nombre: trabajadora.nombre,
        activa: trabajadora.activa,
        user: {
          id: trabajadora.user.id,
          email: trabajadora.user.email,
          activo: trabajadora.user.activo,
        },
        createdAt: trabajadora.createdAt,
      },
    };
  }

  /**
   * Listar trabajadoras según el rol del usuario (sin rol: visitante anónimo).
   * El admin ve todas y sus citas activas; los demás, solo las activas.
   */
  async listar(rol: Rol | undefined, paginacion: Paginacion) {
    const message = 'Trabajadoras obtenidas exitosamente';

    if (rol === Rol.ADMIN) {
      const { trabajadoras, total } = await this.repository.listarTodas(paginacion);

      return {
        message,
        trabajadoras: trabajadoras.map((trabajadora) => ({
          ...this.formatearParaPersonal(trabajadora),
          citasActivas: trabajadora._count.citas,
        })),
        total,
        ...paginacion,
      };
    }

    const { trabajadoras, total } = await this.repository.listarActivas(paginacion);

    return {
      message,
      trabajadoras: trabajadoras.map((trabajadora) =>
        rol === Rol.TRABAJADORA
          ? this.formatearParaPersonal(trabajadora)
          : { id: trabajadora.id, nombre: trabajadora.nombre }
      ),
      total,
      ...paginacion,
    };
  }

  private formatearParaPersonal(
    trabajadora: Trabajadora & { user: Pick<User, 'id' | 'email'> }
  ) {
    return {
      id: trabajadora.id,
      nombre: trabajadora.nombre,
      activa: trabajadora.activa,
      email: trabajadora.user.email,
      userId: trabajadora.user.id,
      createdAt: trabajadora.createdAt,
    };
  }

  /**
   * Obtener una trabajadora por ID
   */
  async obtenerPorId(id: string) {
    const trabajadora = await this.repository.buscarPorId(id);

    if (!trabajadora) {
      throw new TrabajadoraNotFoundError(id);
    }

    // Verificar si tiene citas agendadas
    const tieneCitasAgendadas = await this.repository.tieneCitasAgendadas(id);

    return {
      message: 'Trabajadora obtenida exitosamente',
      trabajadora: {
        id: trabajadora.id,
        nombre: trabajadora.nombre,
        activa: trabajadora.activa,
        user: {
          id: trabajadora.user.id,
          email: trabajadora.user.email,
          activo: trabajadora.user.activo,
          createdAt: trabajadora.user.createdAt,
        },
        tieneCitasAgendadas,
        createdAt: trabajadora.createdAt,
        updatedAt: trabajadora.updatedAt,
      },
    };
  }

  /**
   * Actualizar una trabajadora
   */
  async actualizar(id: string, data: ActualizarTrabajadoraInput) {
    // Verificar que la trabajadora existe
    const trabajadoraExistente = await this.repository.buscarPorId(id);

    if (!trabajadoraExistente) {
      throw new TrabajadoraNotFoundError(id);
    }

    // Si se actualiza el email, verificar que no exista otro usuario con ese email
    if (data.email && data.email !== trabajadoraExistente.user.email) {
      const emailDuplicado = await this.repository.buscarUsuarioPorEmail(data.email);

      if (emailDuplicado && emailDuplicado.id !== trabajadoraExistente.user.id) {
        throw new TrabajadoraEmailDuplicateError(data.email);
      }
    }

    // Hashear nueva contraseña si se proporciona
    let hashedPassword: string | undefined;
    if (data.password) {
      hashedPassword = await bcrypt.hash(data.password, 10);
    }

    const trabajadoraActualizada = await this.repository.actualizar(id, {
      nombre: data.nombre,
      email: data.email,
      hashedPassword,
    });

    return {
      message: 'Trabajadora actualizada exitosamente',
      trabajadora: {
        id: trabajadoraActualizada!.id,
        nombre: trabajadoraActualizada!.nombre,
        activa: trabajadoraActualizada!.activa,
        user: {
          id: trabajadoraActualizada!.user.id,
          email: trabajadoraActualizada!.user.email,
          activo: trabajadoraActualizada!.user.activo,
        },
        updatedAt: trabajadoraActualizada!.updatedAt,
      },
    };
  }

  /**
   * Cambiar estado de una trabajadora (activar/desactivar)
   */
  async cambiarEstado(id: string, activa: boolean) {
    // Verificar que la trabajadora existe
    const trabajadora = await this.repository.buscarPorId(id);

    if (!trabajadora) {
      throw new TrabajadoraNotFoundError(id);
    }

    // Si se intenta DESACTIVAR, aplicar validaciones de negocio
    if (!activa && trabajadora.activa) {
      // Verificar que no tenga citas agendadas futuras
      const tieneCitas = await this.repository.tieneCitasAgendadas(id);

      if (tieneCitas) {
        throw new TrabajadoraWithAppointmentsError();
      }

      const cantidadActivas = await this.repository.contarActivas();

      if (cantidadActivas <= 1) {
        throw new LastActiveTrabajadoraError();
      }
    }

    const trabajadoraActualizada = await this.repository.cambiarEstado(id, activa);

    return {
      message: activa
        ? 'Trabajadora activada exitosamente'
        : 'Trabajadora desactivada exitosamente',
      trabajadora: {
        id: trabajadoraActualizada.id,
        nombre: trabajadoraActualizada.nombre,
        activa: trabajadoraActualizada.activa,
        user: {
          activo: trabajadoraActualizada.user.activo,
        },
        updatedAt: trabajadoraActualizada.updatedAt,
      },
    };
  }
}