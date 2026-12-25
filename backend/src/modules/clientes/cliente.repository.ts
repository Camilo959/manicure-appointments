import prisma from '../../config/prisma';
import type { Cliente, Prisma, User } from '../../../generated/prisma/client';
import { aSkipTake, type Paginacion } from '../../utils/paginacion.utils';
import type { ActualizarClienteInput, ListarClientesInput } from './cliente.validation';

export interface RegistrarClienteCuentaData {
  nombre: string;
  telefono: string;
  email: string;
  password: string;
}

export interface RegistrarClienteCuentaResult {
  user: User;
  cliente: Cliente;
}

const citasClienteInclude = {
  trabajadora: {
    select: {
      id: true,
      nombre: true,
    },
  },
  citaServicios: {
    include: {
      servicio: {
        select: {
          id: true,
          nombre: true,
          duracionMinutos: true,
        },
      },
    },
  },
} as const;

const clienteConConteo = { _count: { select: { citas: true } } } as const;

export type ClienteConConteo = Prisma.ClienteGetPayload<{ include: typeof clienteConConteo }>;

export class ClienteRepository {
  async buscarUsuarioPorEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  async buscarClientePorTelefono(telefono: string): Promise<Cliente | null> {
    return prisma.cliente.findUnique({
      where: { telefono },
    });
  }

  async buscarUsuarioClientePorId(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      include: {
        cliente: true,
      },
    });
  }

  async crearCuentaCliente(
    data: RegistrarClienteCuentaData,
    clienteExistenteId?: string
  ): Promise<RegistrarClienteCuentaResult> {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          nombre: data.nombre,
          email: data.email,
          password: data.password,
          rol: 'CLIENTE',
          activo: true,
        },
      });

      const cliente = clienteExistenteId
        ? await tx.cliente.update({
            where: { id: clienteExistenteId },
            data: {
              nombre: data.nombre,
              telefono: data.telefono,
              email: data.email,
              userId: user.id,
            },
          })
        : await tx.cliente.create({
            data: {
              nombre: data.nombre,
              telefono: data.telefono,
              email: data.email,
              userId: user.id,
            },
          });

      return { user, cliente };
    });
  }

  async listarClientes({ q, ...paginacion }: ListarClientesInput) {
    // Los teléfonos se guardan sin espacios ni guiones
    const digitos = q?.replace(/\D/g, '');
    const where: Prisma.ClienteWhereInput = q
      ? {
          OR: [
            { nombre: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            ...(digitos ? [{ telefono: { contains: digitos } }] : []),
          ],
        }
      : {};
    const [clientes, total] = await prisma.$transaction([
      prisma.cliente.findMany({
        where,
        include: clienteConConteo,
        orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        ...aSkipTake(paginacion),
      }),
      prisma.cliente.count({ where }),
    ]);

    return { clientes, total };
  }

  async buscarClientePorId(id: string) {
    return prisma.cliente.findUnique({ where: { id }, include: clienteConConteo });
  }

  async actualizarCliente(id: string, data: ActualizarClienteInput) {
    return prisma.cliente.update({ where: { id }, data, include: clienteConConteo });
  }

  async listarCitasCliente(clienteId: string, paginacion: Paginacion) {
    const where = { clienteId };
    const [citas, total] = await prisma.$transaction([
      prisma.cita.findMany({
        where,
        include: citasClienteInclude,
        orderBy: [{ fechaInicio: 'desc' }, { id: 'asc' }],
        ...aSkipTake(paginacion),
      }),
      prisma.cita.count({ where }),
    ]);

    return { citas, total };
  }
}
