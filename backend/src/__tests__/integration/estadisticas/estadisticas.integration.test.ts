import type { EstadoCita } from '../../../../generated/prisma/enums';
import request from 'supertest';
import app from '../../../app';
import { combinarFechaHora, fechaEnZona } from '../../../utils/fecha.utils';
import { crearCita, crearServicio, crearTrabajadora, tokenDe } from '../../setup/test-helpers';

const ZONA = 'America/Bogota';
const RUTA = '/api/estadisticas';

describe('Estadísticas', () => {
  const consultar = async (consulta = '') =>
    request(app)
      .get(`${RUTA}${consulta}`)
      .set('Authorization', `Bearer ${await tokenDe('ADMIN')}`);

  it('solo el admin puede consultarlas', async () => {
    await request(app).get(RUTA).expect(401);
    for (const rol of ['TRABAJADORA', 'CLIENTE'] as const) {
      await request(app)
        .get(RUTA)
        .set('Authorization', `Bearer ${await tokenDe(rol)}`)
        .expect(403);
    }
  });

  it('separa los ingresos reales de los esperados y desglosa el periodo', async () => {
    const ana = await crearTrabajadora();
    const luz = await crearTrabajadora();
    const manicure = await crearServicio();
    const pedicure = await crearServicio();
    const cita = (
      fecha: string,
      hora: string,
      estado: EstadoCita,
      precio: number,
      trabajadoraId = ana.id,
      servicioId = manicure.id
    ) =>
      crearCita({
        fechaInicio: combinarFechaHora(fecha, hora, ZONA),
        estado,
        precio,
        trabajadoraId,
        servicioId,
      });

    await cita('2026-03-01', '00:00', 'COMPLETADA', 10000);
    // 23:30 en Bogotá ya es el día siguiente en UTC
    await cita('2026-03-01', '23:30', 'COMPLETADA', 20000);
    await cita('2026-03-02', '10:00', 'NO_ASISTIO', 40000);
    await cita('2026-03-02', '12:00', 'CANCELADA', 80000);
    await cita('2026-03-31', '09:00', 'PENDIENTE', 1000, luz.id, pedicure.id);
    await cita('2026-03-31', '15:00', 'CONFIRMADA', 2000, luz.id, pedicure.id);
    await cita('2026-03-31', '23:30', 'REPROGRAMADA', 4000, luz.id, manicure.id);
    // Fuera del periodo
    await cita('2026-02-28', '23:59', 'COMPLETADA', 500000);
    await cita('2026-04-01', '00:00', 'COMPLETADA', 500000);

    const { status, body } = await consultar('?desde=2026-03-01&hasta=2026-03-31');

    expect(status).toBe(200);
    expect(body.data).toEqual({
      desde: '2026-03-01',
      hasta: '2026-03-31',
      citas: {
        total: 7,
        porEstado: {
          PENDIENTE: 1,
          CONFIRMADA: 1,
          CANCELADA: 1,
          REPROGRAMADA: 1,
          COMPLETADA: 2,
          NO_ASISTIO: 1,
        },
        tasaInasistencia: 1 / 3,
      },
      ingresos: { reales: 30000, esperados: 7000 },
      porDia: [
        { fecha: '2026-03-01', citas: 2, ingresos: 30000 },
        { fecha: '2026-03-02', citas: 1, ingresos: 0 },
        { fecha: '2026-03-31', citas: 3, ingresos: 0 },
      ],
      porTrabajadora: expect.any(Array),
      serviciosMasPedidos: [
        { id: manicure.id, nombre: manicure.nombre, cantidad: 4, ingresos: 30000 },
        { id: pedicure.id, nombre: pedicure.nombre, cantidad: 2, ingresos: 0 },
      ],
    });
    expect(body.data.porTrabajadora).toHaveLength(2);
    expect(body.data.porTrabajadora).toEqual(
      expect.arrayContaining([
        { id: ana.id, nombre: ana.nombre, citas: 3, ingresos: 30000 },
        { id: luz.id, nombre: luz.nombre, citas: 3, ingresos: 0 },
      ])
    );
  });

  it('usa el mes actual si no se indican fechas', async () => {
    const mes = fechaEnZona(new Date(), ZONA).slice(0, 7);

    const { body } = await consultar();

    expect(body.data.desde).toBe(`${mes}-01`);
    const siguiente = new Date(`${body.data.hasta}T00:00:00Z`);
    siguiente.setUTCDate(siguiente.getUTCDate() + 1);
    expect(body.data.hasta.slice(0, 7)).toBe(mes);
    expect(siguiente.getUTCDate()).toBe(1);
    expect(body.data).toMatchObject({
      citas: { total: 0, tasaInasistencia: null },
      ingresos: { reales: 0, esperados: 0 },
      porDia: [],
    });
  });

  it.each([
    ['una sola fecha', '?desde=2026-03-01'],
    ['fechas invertidas', '?desde=2026-03-02&hasta=2026-03-01'],
    ['fecha inexistente', '?desde=2026-02-30&hasta=2026-03-01'],
    ['más de 366 días', '?desde=2026-01-01&hasta=2027-01-02'],
  ])('rechaza %s', async (_caso, consulta) => {
    expect((await consultar(consulta)).status).toBe(400);
  });

  it('acepta un año completo', async () => {
    expect((await consultar('?desde=2028-01-01&hasta=2028-12-31')).status).toBe(200);
  });
});
