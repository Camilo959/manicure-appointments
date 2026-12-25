import request from 'supertest';
import type { EstadoCita } from '../../../../generated/prisma/enums';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { notificacionesService } from '../../../modules/notificaciones';
import {
  combinarFechaHora,
  fechaEnZona,
  fechaParaColumnaDate,
  sumarDias,
} from '../../../utils/fecha.utils';
import {
  crearCita as crearCitaConServicio,
  crearServicio,
  crearTrabajadora,
  tokenDe,
} from '../../setup/test-helpers';

const ZONA = 'America/Bogota';
const enDias = (dias: number) => sumarDias(fechaEnZona(new Date(), ZONA), dias);

describe('Gestión de citas por el personal', () => {
  let trabajadoraId: string;
  let clienteId: string;
  let secuencia = 0;
  let token: string;

  beforeEach(async () => {
    token = await tokenDe('TRABAJADORA');
    trabajadoraId = (await crearTrabajadora()).id;
    clienteId = (
      await prisma.cliente.create({
        data: { nombre: 'Laura', telefono: '3001112233', email: 'laura@example.com' },
      })
    ).id;
  });

  afterEach(() => jest.restoreAllMocks());

  /** Crea una cita de una hora directamente en la base */
  const crearCita = (dia: number, hora: string, estado: EstadoCita = 'PENDIENTE') => {
    const fechaInicio = combinarFechaHora(enDias(dia), hora, ZONA);
    return prisma.cita.create({
      data: {
        fechaInicio,
        fechaFin: new Date(fechaInicio.getTime() + 60 * 60 * 1000),
        estado,
        duracionTotal: 60,
        precioTotal: 30000,
        numeroConfirmacion: `TEST-${++secuencia}`,
        clienteId,
        trabajadoraId,
      },
    });
  };

  const get = (ruta: string) =>
    request(app).get(ruta).set('Authorization', `Bearer ${token}`);
  const patch = (ruta: string, body?: object) =>
    request(app).patch(ruta).set('Authorization', `Bearer ${token}`).send(body);

  it('solo permite el acceso al personal', async () => {
    const { id } = await crearCita(2, '10:00');
    const rutas = [
      ['get', '/api/citas'],
      ['get', `/api/citas/${id}`],
      ['patch', `/api/citas/${id}/reprogramar`],
      ['patch', `/api/citas/${id}/completar`],
      ['patch', `/api/citas/${id}/no-asistio`],
    ] as const;

    for (const [metodo, ruta] of rutas) {
      await request(app)[metodo](ruta).expect(401);
      await request(app)
        [metodo](ruta)
        .set('Authorization', `Bearer ${await tokenDe('CLIENTE')}`)
        .expect(403);
    }
  });

  describe('consultar', () => {
    it('filtra por día del negocio, con ambos extremos incluidos', async () => {
      await crearCita(1, '18:00');
      const primera = await crearCita(2, '08:00');
      const ultima = await crearCita(2, '18:00'); // 23:00 UTC
      await crearCita(3, '08:00');

      const { body } = await get(`/api/citas?desde=${enDias(2)}&hasta=${enDias(2)}`).expect(200);

      expect(body.data.citas.map((c: { id: string }) => c.id)).toEqual([primera.id, ultima.id]);
    });

    it('filtra por estado y pagina', async () => {
      await crearCita(2, '08:00', 'CANCELADA');
      await crearCita(2, '09:00');
      const segunda = await crearCita(2, '10:00');

      const { body } = await get('/api/citas?estado=PENDIENTE&limite=1&pagina=2').expect(200);

      expect(body.data).toMatchObject({ total: 2, pagina: 2, limite: 1 });
      expect(body.data.citas.map((c: { id: string }) => c.id)).toEqual([segunda.id]);
    });

    it('no expone el token de cancelación', async () => {
      const cita = await crearCita(2, '10:00');

      const { body } = await get(`/api/citas/${cita.id}`).expect(200);

      expect(body.data.id).toBe(cita.id);
      expect(JSON.stringify(body)).not.toContain(cita.tokenCancelacion);
    });

    it('rechaza filtros inválidos', async () => {
      await get('/api/citas?estado=OTRO').expect(400);
      await get('/api/citas?limite=1000').expect(400);
    });
  });

  describe('registrar el resultado', () => {
    it.each([
      ['completar', 'COMPLETADA'],
      ['no-asistio', 'NO_ASISTIO'],
    ])('%s deja la cita en %s', async (accion, estado) => {
      const { id } = await crearCita(-1, '10:00', 'CONFIRMADA');

      const { body } = await patch(`/api/citas/${id}/${accion}`).expect(200);

      expect(body.data.estado).toBe(estado);
      await patch(`/api/citas/${id}/${accion}`).expect(409);
    });

    it('rechaza citas futuras o canceladas', async () => {
      const futura = await crearCita(1, '10:00', 'CONFIRMADA');
      const cancelada = await crearCita(-1, '10:00', 'CANCELADA');

      await patch(`/api/citas/${futura.id}/completar`).expect(409);
      await patch(`/api/citas/${cancelada.id}/completar`).expect(409);
    });
  });

  describe('reprogramar', () => {
    it('mueve la cita, avisa al cliente y permite confirmarla de nuevo', async () => {
      const aviso = jest.spyOn(notificacionesService, 'enviarCitaReprogramada');
      const cita = await crearCita(2, '10:00', 'CONFIRMADA');
      const fecha = enDias(3);

      const { body } = await patch(`/api/citas/${cita.id}/reprogramar`, {
        fecha,
        horaInicio: '15:00',
      }).expect(200);

      expect(body.data).toMatchObject({
        estado: 'REPROGRAMADA',
        fechaInicio: new Date(`${fecha}T15:00:00-05:00`).toISOString(),
        fechaFin: new Date(`${fecha}T16:00:00-05:00`).toISOString(),
      });
      expect(aviso).toHaveBeenCalledWith(
        expect.objectContaining({
          destinatario: 'laura@example.com',
          fechaAnterior: cita.fechaInicio,
        })
      );

      await patch(`/api/citas/${cita.id}/confirmar`).expect(200);
    });

    it('puede solaparse con su propio horario, pero no con otra cita', async () => {
      const cita = await crearCita(2, '10:00');
      await crearCita(2, '12:00');
      const fecha = enDias(2);

      await patch(`/api/citas/${cita.id}/reprogramar`, { fecha, horaInicio: '10:30' }).expect(200);

      const { body } = await patch(`/api/citas/${cita.id}/reprogramar`, {
        fecha,
        horaInicio: '11:30',
      }).expect(409);
      expect(body.error).toBe('SOLAPAMIENTO_CITA');
    });

    it('puede cambiar de trabajadora', async () => {
      const cita = await crearCita(2, '10:00');
      const otra = await crearTrabajadora();
      const inactiva = await crearTrabajadora({ activa: false });
      const horario = { fecha: enDias(2), horaInicio: '10:00' };
      const ruta = `/api/citas/${cita.id}/reprogramar`;

      const { body } = await patch(ruta, { ...horario, trabajadoraId: otra.id }).expect(200);
      expect(body.data.trabajadora.id).toBe(otra.id);

      await patch(ruta, { ...horario, trabajadoraId: inactiva.id }).expect(400);
    });

    it('aplica las mismas reglas que el agendamiento', async () => {
      const cita = await crearCita(2, '10:00');
      const cancelada = await crearCita(2, '14:00', 'CANCELADA');
      await prisma.diaBloqueado.create({ data: { fecha: fechaParaColumnaDate(enDias(4)) } });
      const mover = (id: string, fecha: string, horaInicio: string) =>
        patch(`/api/citas/${id}/reprogramar`, { fecha, horaInicio });

      await mover(cita.id, enDias(-1), '10:00').expect(400);
      await mover(cita.id, enDias(4), '10:00').expect(400);
      await mover(cita.id, enDias(3), '23:30').expect(409);
      await mover(cancelada.id, enDias(3), '10:00').expect(409);
    });

    it('el cliente puede cancelar una cita reprogramada con su enlace', async () => {
      const cita = await crearCita(3, '10:00', 'REPROGRAMADA');

      await request(app).patch(`/api/citas/cancelar/${cita.tokenCancelacion}`).expect(200);
    });
  });

  it('no permite desactivar un servicio con una cita reprogramada pendiente', async () => {
    const servicio = await crearServicio();
    await crearServicio();
    const cita = await crearCita(2, '10:00', 'REPROGRAMADA');
    await prisma.citaServicio.create({
      data: { citaId: cita.id, servicioId: servicio.id, precioUnitario: 30000 },
    });

    await request(app)
      .patch(`/api/servicios/${servicio.id}/estado`)
      .set('Authorization', `Bearer ${await tokenDe('ADMIN')}`)
      .send({ activo: false })
      .expect(409);
  });

  it('conserva el precio cobrado aunque el servicio cambie de precio', async () => {
    const { id } = await crearCitaConServicio({ precio: 30000 });
    await prisma.servicio.updateMany({ data: { precio: 99000 } });

    const { body } = await get(`/api/citas/${id}`).expect(200);

    expect(body.data.precioTotal).toBe(30000);
    expect(body.data.servicios[0].precio).toBe(30000);
  });
});
