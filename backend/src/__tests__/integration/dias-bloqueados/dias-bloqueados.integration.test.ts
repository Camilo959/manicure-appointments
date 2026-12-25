import request from 'supertest';
import app from '../../../app';
import { fechaEnZona, sumarDias } from '../../../utils/fecha.utils';
import { crearServicio, crearTrabajadora, tokenDe } from '../../setup/test-helpers';

const enDias = (dias: number) => sumarDias(fechaEnZona(new Date(), 'America/Bogota'), dias);
const RUTA = '/api/dias-bloqueados';

describe('Días bloqueados', () => {
  let admin: string;
  let trabajadora: string;

  beforeEach(async () => {
    admin = `Bearer ${await tokenDe('ADMIN')}`;
    trabajadora = `Bearer ${await tokenDe('TRABAJADORA')}`;
  });

  const bloquear = (fecha: string, motivo?: string) =>
    request(app).post(RUTA).set('Authorization', admin).send({ fecha, motivo });

  it('el admin bloquea, consulta y desbloquea un día', async () => {
    const fecha = enDias(5);
    const { body } = await bloquear(fecha, 'Festivo').expect(201);
    expect(body.data).toMatchObject({ fecha, motivo: 'Festivo', citasActivas: 0 });

    const lista = await request(app).get(RUTA).set('Authorization', trabajadora).expect(200);
    expect(lista.body.data).toEqual({
      dias: [{ id: body.data.id, fecha, motivo: 'Festivo' }],
      total: 1,
      pagina: 1,
      limite: 20,
    });

    const eliminar = () =>
      request(app).delete(`${RUTA}/${body.data.id}`).set('Authorization', admin);
    await eliminar().expect(200);
    await eliminar().expect(404);
  });

  it('informa cuántas citas activas tiene el día e impide agendar más', async () => {
    const trabajadoraId = (await crearTrabajadora()).id;
    const servicioId = (await crearServicio()).id;
    const agendar = (horaInicio: string) =>
      request(app).post('/api/citas').send({
        nombreCliente: 'Laura Gómez',
        telefono: '3001112233',
        trabajadoraId,
        fecha: enDias(5),
        horaInicio,
        serviciosIds: [servicioId],
      });
    await agendar('18:00').expect(201);

    const { body } = await bloquear(enDias(5)).expect(201);

    expect(body.data.citasActivas).toBe(1);
    await agendar('10:00').expect(400);
  });

  it('rechaza fechas pasadas, repetidas o inválidas', async () => {
    await bloquear(enDias(-1)).expect(400);
    await bloquear('2027-02-30').expect(400);
    await bloquear(enDias(5)).expect(201);
    await bloquear(enDias(5)).expect(409);
  });

  it('solo el admin puede modificar', async () => {
    await request(app).get(RUTA).expect(401);
    await request(app)
      .post(RUTA)
      .set('Authorization', trabajadora)
      .send({ fecha: enDias(5) })
      .expect(403);
  });
});
