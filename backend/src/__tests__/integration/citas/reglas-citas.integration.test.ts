import request from 'supertest';
import app from '../../../app';
import prisma from '../../../config/prisma';
import { fechaEnZona, fechaParaColumnaDate, sumarDias } from '../../../utils/fecha.utils';
import { crearServicio, crearTrabajadora, tokenDe } from '../../setup/test-helpers';

const ZONA = 'America/Bogota';
const enDias = (dias: number) => sumarDias(fechaEnZona(new Date(), ZONA), dias);

describe('Reglas de citas', () => {
  let trabajadoraId: string;
  let servicioId: string;

  beforeEach(async () => {
    trabajadoraId = (await crearTrabajadora()).id;
    servicioId = (await crearServicio({ duracionMinutos: 60 })).id;
  });

  const agendar = (cambios: object = {}) =>
    request(app)
      .post('/api/citas')
      .send({
        nombreCliente: 'Laura Gómez',
        telefono: '3001112233',
        trabajadoraId,
        fecha: enDias(5),
        horaInicio: '10:00',
        serviciosIds: [servicioId],
        ...cambios,
      });

  const consultar = (fecha: string) =>
    request(app)
      .get('/api/disponibilidad')
      .query({ fecha, trabajadoraId, serviciosIds: servicioId });

  describe('disponibilidad', () => {
    it('devuelve los horarios del día pedido, en hora de Colombia y sin login', async () => {
      const fecha = enDias(5);
      const respuesta = await consultar(fecha).expect(200);
      const slots = respuesta.body.data.slotsDisponibles;

      expect(new Date(slots[0].inicio)).toEqual(new Date(`${fecha}T08:00:00-05:00`));
      expect(new Date(slots.at(-1).fin)).toEqual(new Date(`${fecha}T19:00:00-05:00`));
    });

    it('no ofrece horarios en un día bloqueado', async () => {
      const fecha = enDias(5);
      await prisma.diaBloqueado.create({ data: { fecha: fechaParaColumnaDate(fecha) } });

      const respuesta = await consultar(fecha).expect(200);

      expect(respuesta.body.data.slotsDisponibles).toEqual([]);
      await agendar({ fecha }).expect(400);
      await agendar({ fecha: enDias(6) }).expect(201);
    });

    it('coincide con el agendamiento en el último día permitido', async () => {
      const respuesta = await consultar(enDias(90)).expect(200);
      expect(respuesta.body.data.slotsDisponibles.length).toBeGreaterThan(0);

      await agendar({ fecha: enDias(90), horaInicio: '18:00' }).expect(201);
      await agendar({ fecha: enDias(91) }).expect(400);
    });

    it('acepta serviciosIds[] como parámetro', async () => {
      await request(app)
        .get('/api/disponibilidad')
        .query({ fecha: enDias(5), trabajadoraId, 'serviciosIds[]': servicioId })
        .expect(200);
    });

    it('explica qué campo es inválido', async () => {
      const respuesta = await consultar('2026-02-30').expect(400);

      expect(respuesta.body).toMatchObject({
        error: 'VALIDATION_ERROR',
        errors: [{ field: 'fecha', message: expect.any(String) }],
      });
    });
  });

  describe('horario laboral', () => {
    it.each(['07:45', '18:15', '20:00', '23:30'])('rechaza una cita a las %s', async (horaInicio) => {
      const respuesta = await agendar({ horaInicio }).expect(409);
      expect(respuesta.body.error).toBe('HORARIO_NO_DISPONIBLE');
    });

    it('acepta una cita que termina justo al cierre', async () => {
      await agendar({ horaInicio: '18:00' }).expect(201);
    });

    it('solo acepta una de varias reservas simultáneas', async () => {
      const respuestas = await Promise.all(
        ['3001110001', '3001110002', '3001110003'].map((telefono) => agendar({ telefono }))
      );

      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    });
  });

  describe('datos del cliente', () => {
    it('no modifica ni revela los datos de un cliente existente', async () => {
      const guardado = await prisma.cliente.create({
        data: { nombre: 'Titular', telefono: '+573001112233', email: 'titular@example.com' },
      });

      const respuesta = await agendar({
        nombreCliente: 'Otra Persona',
        email: 'otra@example.com',
      }).expect(201);

      const cliente = await prisma.cliente.findUniqueOrThrow({ where: { id: guardado.id } });
      expect(cliente).toMatchObject({ nombre: 'Titular', email: 'titular@example.com' });
      expect(JSON.stringify(respuesta.body)).not.toMatch(/titular/i);
    });
  });

  describe('confirmar y cancelar', () => {
    const accion = (id: string, nombre: string, token?: string) => {
      const peticion = request(app).patch(`/api/citas/${id}/${nombre}`);
      return token ? peticion.set('Authorization', `Bearer ${token}`) : peticion;
    };

    it.each(['confirmar', 'cancelar'])('%s exige ser parte del personal', async (nombre) => {
      const { id } = (await agendar().expect(201)).body.data;

      await accion(id, nombre).expect(401);
      await accion(id, nombre, await tokenDe('CLIENTE')).expect(403);
      await accion(id, nombre, await tokenDe('TRABAJADORA')).expect(200);
    });

    it('el cliente cancela con su enlace, sin login', async () => {
      const { id, tokenCancelacion } = (await agendar().expect(201)).body.data;

      await request(app).patch(`/api/citas/cancelar/${tokenCancelacion}`).expect(200);

      const cita = await prisma.cita.findUniqueOrThrow({ where: { id } });
      expect(cita.estado).toBe('CANCELADA');
    });
  });
});
