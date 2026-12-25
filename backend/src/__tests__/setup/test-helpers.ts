import { randomUUID } from 'node:crypto';
import type { EstadoCita, Rol, User } from '../../../generated/prisma/client';
import prisma from '../../config/prisma';
import { generateToken } from '../../utils/token.utils';

/**
 * Deja la base de tests vacía, con el horario por defecto (08:00 a 19:00, Bogotá).
 */
export async function resetDatabase() {
  await prisma.$executeRaw`
    TRUNCATE TABLE
      "CitaServicio", "Cita", "Trabajadora", "Servicio", "Cliente",
      "User", "SesionCerrada", "DiaBloqueado", "ConfiguracionHoraria"
    CASCADE
  `;

  await prisma.configuracionHoraria.create({
    data: {
      horaApertura: new Date('1970-01-01T08:00:00Z'),
      horaCierre: new Date('1970-01-01T19:00:00Z'),
      duracionMaximaCitaMinutos: 180,
      intervaloSlotsMinutos: 15,
      maxDiasAnticipacion: 90,
      zonaHoraria: 'America/Bogota',
      activa: true,
    },
  });
}

export function crearServicio(datos: { duracionMinutos?: number; activo?: boolean } = {}) {
  return prisma.servicio.create({
    data: { nombre: `Servicio ${randomUUID()}`, duracionMinutos: 60, precio: 30000, ...datos },
  });
}

export function crearTrabajadora({ activa = true } = {}) {
  return prisma.trabajadora.create({
    data: {
      nombre: 'Ana Prueba',
      activa,
      user: {
        create: {
          nombre: 'Ana Prueba',
          email: `${randomUUID()}@example.com`,
          password: 'hash',
          rol: 'TRABAJADORA',
          activo: activa,
        },
      },
    },
  });
}

let secuencia = 0;

/** Crea una cita con un cliente nuevo. Lo que no se indique toma un valor por defecto. */
export async function crearCita(
  datos: {
    enHoras?: number;
    fechaInicio?: Date;
    estado?: EstadoCita;
    precio?: number;
    email?: string | null;
    clienteId?: string;
    trabajadoraId?: string;
    servicioId?: string;
  } = {}
) {
  const numero = ++secuencia;
  const { enHoras = 48, estado = 'PENDIENTE', precio = 30000, email = null } = datos;
  const fechaInicio = datos.fechaInicio ?? new Date(Date.now() + enHoras * 3_600_000);
  const trabajadoraId = datos.trabajadoraId ?? (await crearTrabajadora()).id;
  const servicioId = datos.servicioId ?? (await crearServicio()).id;

  return prisma.cita.create({
    data: {
      fechaInicio,
      fechaFin: new Date(fechaInicio.getTime() + 3_600_000),
      estado,
      duracionTotal: 60,
      precioTotal: precio,
      numeroConfirmacion: `TEST-${numero}`,
      trabajadora: { connect: { id: trabajadoraId } },
      cliente: datos.clienteId
        ? { connect: { id: datos.clienteId } }
        : { create: { nombre: 'Laura', telefono: String(3_000_000_000 + numero), email } },
      citaServicios: { create: { servicioId, precioUnitario: precio } },
    },
  });
}

type UsuarioConSesion = Pick<User, 'id' | 'rol' | 'versionSesion'>;

export function tokenPara({ id, rol, versionSesion }: UsuarioConSesion) {
  return generateToken({ userId: id, rol, versionSesion });
}

/** Crea un usuario con ese rol y devuelve su token */
export async function tokenDe(rol: Rol) {
  const usuario = await prisma.user.create({
    data: { nombre: rol, email: `${randomUUID()}@example.com`, password: 'hash', rol },
  });
  return tokenPara(usuario);
}
