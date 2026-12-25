import request from 'supertest';
import type { EstadoCita } from '../../../../generated/prisma/enums';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { RecordatorioRepository } from '../../../modules/recordatorios/recordatorio.repository';
import { RecordatorioService } from '../../../modules/recordatorios/recordatorio.service';
import { fechaEnZona, formatearEnZona } from '../../../utils/fecha.utils';
import { crearServicio, crearTrabajadora, tokenDe } from '../../setup/test-helpers';

const HORA = 60 * 60 * 1000;
const ZONA = 'America/Bogota';

describe('Recordatorios', () => {
  const notificaciones = {
    estaHabilitado: jest.fn(),
    enviarCitaRecordatorio: jest.fn(),
  };
  const service = new RecordatorioService(new RecordatorioRepository(), notificaciones);
  let trabajadoraId: string;
  let secuencia = 0;

  beforeEach(async () => {
    jest.resetAllMocks();
    notificaciones.estaHabilitado.mockReturnValue(true);
    notificaciones.enviarCitaRecordatorio.mockResolvedValue({ exito: true });
    trabajadoraId = (await crearTrabajadora()).id;
  });

  const crearCita = async (
    enHoras: number,
    { estado = 'PENDIENTE' as EstadoCita, email = 'laura@example.com' as string | null } = {}
  ) => {
    const fechaInicio = new Date(Date.now() + enHoras * HORA);
    const servicio = await crearServicio();
    return prisma.cita.create({
      data: {
        fechaInicio,
        fechaFin: new Date(fechaInicio.getTime() + HORA),
        estado,
        duracionTotal: 60,
        precioTotal: 30000,
        numeroConfirmacion: `REC-${++secuencia}`,
        trabajadora: { connect: { id: trabajadoraId } },
        cliente: { create: { nombre: 'Laura', telefono: `30000000${secuencia}`, email } },
        citaServicios: { create: { servicioId: servicio.id, precioUnitario: 30000 } },
      },
    });
  };

  const avisadas = () =>
    notificaciones.enviarCitaRecordatorio.mock.calls.map(([datos]) => datos.numeroConfirmacion);

  it('avisa una sola vez de las citas activas de las próximas 24 horas', async () => {
    const pendiente = await crearCita(2);
    const confirmada = await crearCita(12, { estado: 'CONFIRMADA' });
    const reprogramada = await crearCita(23, { estado: 'REPROGRAMADA' });
    await crearCita(25);
    await crearCita(-1);
    await crearCita(3, { estado: 'CANCELADA' });
    await crearCita(4, { email: null });

    expect(await service.enviarPendientes()).toBe(3);
    expect(await service.enviarPendientes()).toBe(0);

    expect(avisadas()).toEqual(
      [pendiente, confirmada, reprogramada].map((cita) => cita.numeroConfirmacion)
    );
  });

  it('no duplica el aviso si dos procesos se ejecutan a la vez', async () => {
    await crearCita(2);
    await crearCita(3);

    const enviados = await Promise.all([service.enviarPendientes(), service.enviarPendientes()]);

    expect(enviados[0] + enviados[1]).toBe(2);
    expect(notificaciones.enviarCitaRecordatorio).toHaveBeenCalledTimes(2);
  });

  it('reintenta si el envío falla', async () => {
    await crearCita(2);
    notificaciones.enviarCitaRecordatorio.mockResolvedValueOnce({ exito: false });

    expect(await service.enviarPendientes()).toBe(0);
    expect(await service.enviarPendientes()).toBe(1);
  });

  it('no consume los recordatorios si el email está deshabilitado', async () => {
    const { id } = await crearCita(2);
    notificaciones.estaHabilitado.mockReturnValue(false);

    expect(await service.enviarPendientes()).toBe(0);

    const cita = await prisma.cita.findUniqueOrThrow({ where: { id } });
    expect(cita.recordatorioPendiente).toBe(true);
  });

  describe('al agendar y reprogramar', () => {
    // Horario de todo el día, para que el resultado no dependa de la hora del test
    beforeEach(() =>
      prisma.configuracionHoraria.updateMany({
        data: {
          horaApertura: new Date('1970-01-01T00:00:00Z'),
          horaCierre: new Date('1970-01-01T23:59:00Z'),
        },
      })
    );

    /** Primera hora en punto que cabe en el día, a partir de las horas indicadas */
    const horario = (enHoras: number) => {
      let instante = new Date(Math.ceil(Date.now() / HORA + enHoras) * HORA);
      if (formatearEnZona(instante, ZONA, 'HH') === '23') {
        instante = new Date(instante.getTime() + HORA);
      }
      return {
        fecha: fechaEnZona(instante, ZONA),
        horaInicio: formatearEnZona(instante, ZONA, 'HH:mm'),
      };
    };

    const agendar = async (enHoras: number) => {
      const servicio = await crearServicio();
      const { body } = await request(app)
        .post('/api/citas')
        .send({
          nombreCliente: 'Laura Gómez',
          telefono: '3001112233',
          trabajadoraId,
          serviciosIds: [servicio.id],
          ...horario(enHoras),
        })
        .expect(201);
      return body.data.id as string;
    };

    const pendiente = async (id: string) =>
      (await prisma.cita.findUniqueOrThrow({ where: { id } })).recordatorioPendiente;

    it('solo deja recordatorio si faltan más de 24 horas', async () => {
      expect(await pendiente(await agendar(2))).toBe(false);
      expect(await pendiente(await agendar(48))).toBe(true);
    });

    it('vuelve a recordar una cita que se mueve a otro día', async () => {
      const id = await agendar(2);

      await request(app)
        .patch(`/api/citas/${id}/reprogramar`)
        .set('Authorization', `Bearer ${await tokenDe('ADMIN')}`)
        .send(horario(72))
        .expect(200);

      expect(await pendiente(id)).toBe(true);
    });
  });
});
