import bcrypt from 'bcryptjs';
import {
  ClienteCuentaYaExisteError,
  ClienteEmailDuplicadoError,
  ClienteNoEncontradoError,
  ClienteTelefonoDuplicadoError,
} from './cliente.errors';
import type { Paginacion } from '../../utils/paginacion.utils';
import { ClienteRepository, type ClienteConConteo } from './cliente.repository';
import type {
  ActualizarClienteInput,
  ListarClientesInput,
  RegistrarClienteInput,
} from './cliente.validation';

export class ClienteService {
  constructor(private repository: ClienteRepository) {}

  async registrarCuenta(data: RegistrarClienteInput) {
    const usuarioExistente = await this.repository.buscarUsuarioPorEmail(data.email);

    if (usuarioExistente) {
      throw new ClienteEmailDuplicadoError(data.email);
    }

    const clienteExistente = await this.repository.buscarClientePorTelefono(data.telefono);

    if (clienteExistente?.userId) {
      throw new ClienteCuentaYaExisteError(data.telefono);
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    const creado = await this.repository.crearCuentaCliente(
      {
        ...data,
        password: hashedPassword,
      },
      clienteExistente?.id
    );

    return {
      message: clienteExistente
        ? 'Cuenta de cliente creada y vinculada exitosamente'
        : 'Cuenta de cliente creada exitosamente',
      cliente: {
        id: creado.cliente.id,
        nombre: creado.cliente.nombre,
        telefono: creado.cliente.telefono,
        email: creado.cliente.email,
      },
      user: {
        id: creado.user.id,
        nombre: creado.user.nombre,
        email: creado.user.email,
        rol: creado.user.rol,
        activo: creado.user.activo,
        createdAt: creado.user.createdAt,
      },
    };
  }

  async obtenerMiPerfil(userId: string) {
    const user = await this.obtenerUsuarioCliente(userId);

    return {
      id: user.cliente!.id,
      nombre: user.cliente!.nombre,
      telefono: user.cliente!.telefono,
      email: user.cliente!.email,
      user: {
        id: user.id,
        email: user.email,
        rol: user.rol,
        activo: user.activo,
      },
    };
  }

  async obtenerMisCitas(userId: string, paginacion: Paginacion) {
    const user = await this.obtenerUsuarioCliente(userId);
    return this.obtenerHistorial(user.cliente!.id, paginacion);
  }

  /** Listado para el personal, con búsqueda por nombre, teléfono o email */
  async listar(filtros: ListarClientesInput) {
    const { clientes, total } = await this.repository.listarClientes(filtros);

    return {
      clientes: clientes.map((cliente) => this.formatear(cliente)),
      total,
      pagina: filtros.pagina,
      limite: filtros.limite,
    };
  }

  async obtener(id: string) {
    return this.formatear(await this.obtenerCliente(id));
  }

  async obtenerCitas(id: string, paginacion: Paginacion) {
    await this.obtenerCliente(id);
    return this.obtenerHistorial(id, paginacion);
  }

  /**
   * Corregir los datos de contacto. No cambia el email con el que el cliente
   * inicia sesión: ese pertenece a su cuenta.
   */
  async actualizar(id: string, data: ActualizarClienteInput) {
    const actual = await this.obtenerCliente(id);

    if (data.telefono && data.telefono !== actual.telefono) {
      if (await this.repository.buscarClientePorTelefono(data.telefono)) {
        throw new ClienteTelefonoDuplicadoError(data.telefono);
      }
    }

    return this.formatear(await this.repository.actualizarCliente(id, data));
  }

  private async obtenerCliente(id: string) {
    const cliente = await this.repository.buscarClientePorId(id);

    if (!cliente) {
      throw new ClienteNoEncontradoError();
    }

    return cliente;
  }

  private formatear(cliente: ClienteConConteo) {
    return {
      id: cliente.id,
      nombre: cliente.nombre,
      telefono: cliente.telefono,
      email: cliente.email,
      tieneCuenta: cliente.userId !== null,
      totalCitas: cliente._count.citas,
      createdAt: cliente.createdAt,
    };
  }

  private async obtenerHistorial(clienteId: string, paginacion: Paginacion) {
    const { citas, total } = await this.repository.listarCitasCliente(clienteId, paginacion);

    return {
      clienteId,
      total,
      ...paginacion,
      citas: citas.map((cita) => ({
        id: cita.id,
        numeroConfirmacion: cita.numeroConfirmacion,
        estado: cita.estado,
        fechaInicio: cita.fechaInicio,
        fechaFin: cita.fechaFin,
        duracionTotal: cita.duracionTotal,
        precioTotal: Number(cita.precioTotal),
        trabajadora: {
          id: cita.trabajadora.id,
          nombre: cita.trabajadora.nombre,
        },
        servicios: cita.citaServicios.map((citaServicio) => ({
          id: citaServicio.servicio.id,
          nombre: citaServicio.servicio.nombre,
          duracionMinutos: citaServicio.servicio.duracionMinutos,
          precio: citaServicio.precioUnitario,
        })),
      })),
    };
  }

  private async obtenerUsuarioCliente(userId: string) {
    const user = await this.repository.buscarUsuarioClientePorId(userId);

    if (!user || user.rol !== 'CLIENTE' || !user.cliente) {
      throw new ClienteNoEncontradoError();
    }

    return user;
  }
}
