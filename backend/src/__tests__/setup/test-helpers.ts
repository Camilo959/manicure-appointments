import prisma from '../../config/prisma';

/**
 * Deja la base de tests vacía, con el horario por defecto (08:00 a 19:00, Bogotá).
 */
export async function resetDatabase() {
  await prisma.$executeRaw`
    TRUNCATE TABLE
      "CitaServicio", "Cita", "Trabajadora", "Servicio", "Cliente",
      "User", "DiaBloqueado", "ConfiguracionHoraria"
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
